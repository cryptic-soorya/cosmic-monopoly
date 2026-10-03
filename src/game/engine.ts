import type {
  GameState, GameSettings, Player, Property, Railroad, Utility,
  Card, LogEntry, TradeOffer, ColorGroup,
} from './types'
import {
  SQUARES, INITIAL_PROPERTIES, INITIAL_RAILROADS, INITIAL_UTILITIES,
  COLOR_GROUPS, RAILROAD_INDEXES, UTILITY_INDEXES,
} from './board-data'
import { createShuffledChanceDeck, createShuffledCommunityDeck } from './cards'

// ─── Private Helpers ──────────────────────────────────────────────────────────

let _logCounter = 0

function genId(): string {
  return `${Date.now()}-${++_logCounter}`
}

export function addLog(
  state: GameState,
  playerId: string | null,
  message: string,
  type: LogEntry['type'],
): GameState {
  const entry: LogEntry = { id: genId(), timestamp: Date.now(), playerId, message, type }
  return { ...state, log: [...state.log, entry] }
}

function currentPlayer(state: GameState): Player {
  return state.players[state.currentPlayerIndex]
}

function updateCurrentPlayer(state: GameState, updates: Partial<Player>): GameState {
  return {
    ...state,
    players: state.players.map((p, i) =>
      i === state.currentPlayerIndex ? { ...p, ...updates } : p,
    ),
  }
}

function updatePlayer(state: GameState, playerId: string, updates: Partial<Player>): GameState {
  return {
    ...state,
    players: state.players.map(p => (p.id === playerId ? { ...p, ...updates } : p)),
  }
}

function getGroupProperties(state: GameState, colorGroup: ColorGroup): Property[] {
  const ids = COLOR_GROUPS[colorGroup] ?? []
  return ids.map(id => state.properties[id]).filter(Boolean)
}

function ownsFullGroup(state: GameState, playerId: string, colorGroup: ColorGroup): boolean {
  const props = getGroupProperties(state, colorGroup)
  return props.length > 0 && props.every(p => p.ownerId === playerId)
}

function countRailroadsOwned(state: GameState, ownerId: string): number {
  return Object.values(state.railroads).filter(r => r.ownerId === ownerId && !r.isMortgaged).length
}

function countUtilitiesOwned(state: GameState, ownerId: string): number {
  return Object.values(state.utilities).filter(u => u.ownerId === ownerId && !u.isMortgaged).length
}

function calculatePropertyRent(state: GameState, prop: Property): number {
  if (prop.isMortgaged || !prop.ownerId) return 0
  if (prop.hasHotel) return prop.rents[5]
  if (prop.houses > 0) return prop.rents[prop.houses]
  // Unimproved: double rent if owner has full color group
  if (ownsFullGroup(state, prop.ownerId, prop.colorGroup)) return prop.rents[0] * 2
  return prop.rents[0]
}

function calculateRailroadRent(state: GameState, railroad: Railroad): number {
  if (railroad.isMortgaged || !railroad.ownerId) return 0
  const count = countRailroadsOwned(state, railroad.ownerId)
  return 25 * Math.pow(2, count - 1) // 25, 50, 100, 200
}

function calculateUtilityRent(state: GameState, utility: Utility, diceTotal: number): number {
  if (utility.isMortgaged || !utility.ownerId) return 0
  const count = countUtilitiesOwned(state, utility.ownerId)
  return diceTotal * (count === 2 ? 10 : 4)
}

function transferFunds(
  state: GameState,
  fromId: string,
  toId: string | null,
  amount: number,
): GameState {
  return {
    ...state,
    players: state.players.map(p => {
      if (p.id === fromId) return { ...p, cash: p.cash - amount }
      if (toId && p.id === toId) return { ...p, cash: p.cash + amount }
      return p
    }),
  }
}

function goToJail(state: GameState): GameState {
  const player = currentPlayer(state)
  const s = updateCurrentPlayer(state, { position: 10, inJail: true, jailTurns: 0 })
  return addLog(s, player.id, `${player.name} is sent to Jail!`, 'jail')
}

function payTax(state: GameState, playerId: string, amount: number): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state

  let s = updatePlayer(state, playerId, { cash: player.cash - amount })
  if (s.settings.freeParkingJackpot) {
    s = { ...s, freeParking: s.freeParking + amount }
  }
  return s
}

// Find the next square index of a given type going forward from position
function getNextSquareOfType(position: number, indexes: number[]): number {
  for (let offset = 1; offset <= 40; offset++) {
    const next = (position + offset) % 40
    if (indexes.includes(next)) return next
  }
  return indexes[0]
}

function applyCardEffect(state: GameState, card: Card): GameState {
  const player = currentPlayer(state)
  const effect = card.effect

  switch (effect.type) {
    case 'advance_to': {
      // Collect $200 when the target is behind the player (wrapped past GO)
      const wraps = effect.position < player.position || (player.position === 0 && effect.position === 0)
      let s = updateCurrentPlayer(state, { position: effect.position })
      if (effect.collectGo && wraps && effect.position !== player.position) {
        s = updateCurrentPlayer(s, { cash: currentPlayer(s).cash + 200 })
        s = addLog(s, player.id, `${player.name} passes GO and collects $200`, 'move')
      }
      s = addLog(s, player.id, `${player.name} moves to ${SQUARES[effect.position].name}`, 'move')
      return handleSquareLanding(s)
    }

    case 'advance_to_nearest': {
      const indexes = effect.squareType === 'railroad' ? RAILROAD_INDEXES : UTILITY_INDEXES
      const nextPos = getNextSquareOfType(player.position, indexes)
      const wraps = nextPos < player.position
      let s = updateCurrentPlayer(state, { position: nextPos })
      if (wraps) {
        s = updateCurrentPlayer(s, { cash: currentPlayer(s).cash + 200 })
        s = addLog(s, player.id, `${player.name} passes GO and collects $200`, 'move')
      }
      const squareName = SQUARES[nextPos].name
      s = addLog(s, player.id, `${player.name} advances to nearest ${effect.squareType}: ${squareName}`, 'move')

      // Apply the card's special rent rules
      const sq = SQUARES[nextPos]
      if (effect.squareType === 'railroad') {
        const railroad = s.railroads[sq.propertyId!]
        if (railroad?.ownerId && railroad.ownerId !== player.id && !railroad.isMortgaged) {
          const rent = calculateRailroadRent(s, railroad) * 2
          s = payRent(s, player.id, railroad.ownerId, rent)
        }
        return s
      } else {
        const utility = s.utilities[sq.propertyId!]
        if (utility?.ownerId && utility.ownerId !== player.id && !utility.isMortgaged) {
          const diceTotal = s.dice[0] + s.dice[1]
          const rent = diceTotal * 10
          s = payRent(s, player.id, utility.ownerId, rent)
        }
        return s
      }
    }

    case 'go_to_jail':
      return goToJail(state)

    case 'collect': {
      const s = updateCurrentPlayer(state, { cash: player.cash + effect.amount })
      return addLog(s, player.id, `${player.name} collects $${effect.amount}`, 'card')
    }

    case 'pay': {
      const s = payTax(state, player.id, effect.amount)
      return addLog(s, player.id, `${player.name} pays $${effect.amount}`, 'card')
    }

    case 'collect_from_players': {
      let s = state
      const activeOthers = state.players.filter(p => p.id !== player.id && !p.isBankrupt)
      for (const other of activeOthers) {
        s = transferFunds(s, other.id, player.id, effect.amount)
      }
      const total = effect.amount * activeOthers.length
      return addLog(s, player.id, `${player.name} collects $${effect.amount} from each player ($${total} total)`, 'card')
    }

    case 'pay_to_players': {
      let s = state
      const activeOthers = state.players.filter(p => p.id !== player.id && !p.isBankrupt)
      for (const other of activeOthers) {
        s = transferFunds(s, player.id, other.id, effect.amount)
      }
      const total = effect.amount * activeOthers.length
      return addLog(s, player.id, `${player.name} pays $${effect.amount} to each player ($${total} total)`, 'card')
    }

    case 'get_out_of_jail_free': {
      const s = updateCurrentPlayer(state, { getOutOfJailCards: player.getOutOfJailCards + 1 })
      return addLog(s, player.id, `${player.name} receives a Get Out of Jail Free card`, 'card')
    }

    case 'move_back': {
      const newPos = (player.position - effect.spaces + 40) % 40
      let s = updateCurrentPlayer(state, { position: newPos })
      s = addLog(s, player.id, `${player.name} moves back ${effect.spaces} spaces to ${SQUARES[newPos].name}`, 'move')
      return handleSquareLanding(s)
    }

    case 'pay_per_house': {
      const allProps = Object.values(state.properties).filter(p => p.ownerId === player.id)
      const houses = allProps.reduce((n, p) => n + (p.hasHotel ? 0 : p.houses), 0)
      const hotels = allProps.filter(p => p.hasHotel).length
      const amount = houses * effect.houseAmount + hotels * effect.hotelAmount
      const s = payTax(state, player.id, amount)
      return addLog(s, player.id, `${player.name} pays $${amount} for ${houses} houses and ${hotels} hotels`, 'card')
    }
  }
}

// ─── Initial State Factory ─────────────────────────────────────────────────────

const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 5,
  startingCash: 1500,
  freeParkingJackpot: false,
  auctionEnabled: true,
  speedMode: false,
  maxTurnMinutes: null,
}

export function createInitialState(
  roomId: string,
  players: Player[],
  settings: Partial<GameSettings> = {},
): GameState {
  return {
    roomId,
    phase: 'playing',
    players,
    currentPlayerIndex: 0,
    dice: [1, 1],
    lastRoll: null,
    doublesCount: 0,
    properties: { ...INITIAL_PROPERTIES },
    railroads: { ...INITIAL_RAILROADS },
    utilities: { ...INITIAL_UTILITIES },
    chanceCards: createShuffledChanceDeck(),
    communityCards: createShuffledCommunityDeck(),
    chanceDiscardPile: [],
    communityDiscardPile: [],
    freeParking: 0,
    activeAuction: null,
    activeTrade: null,
    winner: null,
    turnCount: 0,
    log: [],
    settings: { ...DEFAULT_SETTINGS, ...settings },
    turnPhase: 'pre_roll',
  }
}

export function createPlayer(
  id: string,
  name: string,
  token: Player['token'],
  startingCash = 1500,
  overrides: Partial<Player> = {},
): Player {
  return {
    id, name, token,
    isBot: false,
    botDifficulty: undefined,
    position: 0,
    cash: startingCash,
    properties: [],
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: 0,
    isBankrupt: false,
    isActive: true,
    ...overrides,
  }
}

// ─── Core Engine Functions ─────────────────────────────────────────────────────

export function rollDice(state: GameState, fixedDice?: [number, number]): GameState {
  const player = currentPlayer(state)
  const [d1, d2] = fixedDice ?? [randDie(), randDie()]
  const isDoubles = d1 === d2

  // Player is in jail — roll for doubles only
  if (player.inJail) {
    let s: GameState = { ...state, dice: [d1, d2], lastRoll: [d1, d2] }
    s = addLog(s, player.id, `${player.name} rolls ${d1}+${d2} in jail${isDoubles ? ' — doubles! Free!' : ''}`, 'roll')

    if (isDoubles) {
      s = updateCurrentPlayer(s, { inJail: false, jailTurns: 0 })
      s = movePlayer(s, d1 + d2)
      s = handleSquareLanding(s)
      return settleAfterRoll(s)
    }

    const newJailTurns = player.jailTurns + 1
    s = updateCurrentPlayer(s, { jailTurns: newJailTurns })

    if (newJailTurns >= 3) {
      // Forced out after 3 turns — pay $50 fine
      s = payTax(s, player.id, 50)
      s = updateCurrentPlayer(s, { inJail: false, jailTurns: 0 })
      s = addLog(s, player.id, `${player.name} pays $50 forced jail fine after 3 turns`, 'jail')
      s = movePlayer(s, d1 + d2)
      s = handleSquareLanding(s)
    } else {
      s = addLog(s, player.id, `${player.name} remains in jail (turn ${newJailTurns}/3)`, 'jail')
    }
    return settleAfterRoll(s)
  }

  const newDoublesCount = isDoubles ? state.doublesCount + 1 : 0

  let s: GameState = {
    ...state,
    dice: [d1, d2],
    lastRoll: [d1, d2],
    doublesCount: newDoublesCount,
  }
  s = addLog(s, player.id, `${player.name} rolls ${d1}+${d2}=${d1 + d2}${isDoubles ? ' (doubles!)' : ''}`, 'roll')

  if (newDoublesCount >= 3) {
    s = addLog(goToJail({ ...s, doublesCount: 0 }), player.id, `${player.name} rolls 3 doubles — Go to Jail!`, 'jail')
    return settleAfterRoll(s)
  }

  s = movePlayer(s, d1 + d2)
  s = handleSquareLanding(s)
  return settleAfterRoll(s)
}

// ─── Turn State Machine ────────────────────────────────────────────────────────

export function getAsset(state: GameState, id: string): Property | Railroad | Utility | undefined {
  return state.properties[id] ?? state.railroads[id] ?? state.utilities[id]
}

// The unowned square the current player is standing on and may buy (null if none).
export function getPendingPurchase(state: GameState): string | null {
  const player = currentPlayer(state)
  if (!player || player.isBankrupt || player.inJail) return null
  const id = SQUARES[player.position].propertyId
  if (!id) return null
  const asset = getAsset(state, id)
  return asset && asset.ownerId === null ? id : null
}

// After a purchase / auction / bankruptcy: roll again on doubles, otherwise wrap up the turn.
export function continueTurn(state: GameState): GameState {
  if (state.phase === 'game_over') return { ...state, turnPhase: 'game_over' }
  const player = currentPlayer(state)
  if (player.isBankrupt) return endTurn(state)
  const rollsAgain = state.doublesCount > 0 && !player.inJail
  return { ...state, turnPhase: rollsAgain ? 'pre_roll' : 'post_roll' }
}

// After a roll has fully resolved (movement, cards, rent): offer a purchase or continue.
export function settleAfterRoll(state: GameState): GameState {
  if (state.phase === 'game_over') return { ...state, turnPhase: 'game_over' }
  if (currentPlayer(state).isBankrupt) return endTurn(state)
  if (getPendingPurchase(state)) return { ...state, turnPhase: 'awaiting_buy' }
  return continueTurn(state)
}

function randDie(): number {
  return Math.floor(Math.random() * 6) + 1
}

export function movePlayer(state: GameState, steps: number): GameState {
  const player = currentPlayer(state)
  const oldPos = player.position
  const newPos = (oldPos + steps) % 40
  const passedGo = newPos < oldPos || (steps > 0 && newPos === 0 && oldPos !== 0)

  let s = updateCurrentPlayer(state, { position: newPos })

  if (passedGo) {
    s = updateCurrentPlayer(s, { cash: currentPlayer(s).cash + 200 })
    s = addLog(s, player.id, `${player.name} passes GO and collects $200`, 'move')
  }

  return addLog(s, player.id, `${player.name} moves to ${SQUARES[newPos].name}`, 'move')
}

export function handleSquareLanding(state: GameState): GameState {
  const player = currentPlayer(state)
  const square = SQUARES[player.position]

  switch (square.type) {
    case 'go':
    case 'jail':
      return state

    case 'free_parking': {
      if (state.settings.freeParkingJackpot && state.freeParking > 0) {
        const amount = state.freeParking
        let s = updateCurrentPlayer(state, { cash: player.cash + amount })
        s = { ...s, freeParking: 0 }
        return addLog(s, player.id, `${player.name} collects $${amount} jackpot from Free Parking!`, 'system')
      }
      return state
    }

    case 'go_to_jail':
      return goToJail(state)

    case 'tax': {
      // Square 4 = Income Tax ($200), square 38 = Luxury Tax ($75)
      const amount = square.index === 4 ? 200 : 75
      const label = square.index === 4 ? 'Income Tax' : 'Luxury Tax'
      const s = payTax(state, player.id, amount)
      return addLog(s, player.id, `${player.name} pays $${amount} ${label}`, 'card')
    }

    case 'chance': {
      const { state: s, card } = drawCard(state, 'chance')
      return addLog(s, player.id, `${player.name} draws Chance: "${card.text}"`, 'card')
    }

    case 'community_chest': {
      const { state: s, card } = drawCard(state, 'community')
      return addLog(s, player.id, `${player.name} draws Community Chest: "${card.text}"`, 'card')
    }

    case 'property': {
      const prop = state.properties[square.propertyId!]
      if (!prop || !prop.ownerId || prop.ownerId === player.id || prop.isMortgaged) return state
      const rent = calculatePropertyRent(state, prop)
      return payRent(state, player.id, prop.ownerId, rent)
    }

    case 'railroad': {
      const railroad = state.railroads[square.propertyId!]
      if (!railroad || !railroad.ownerId || railroad.ownerId === player.id || railroad.isMortgaged) return state
      const rent = calculateRailroadRent(state, railroad)
      return payRent(state, player.id, railroad.ownerId, rent)
    }

    case 'utility': {
      const utility = state.utilities[square.propertyId!]
      if (!utility || !utility.ownerId || utility.ownerId === player.id || utility.isMortgaged) return state
      const diceTotal = state.dice[0] + state.dice[1]
      const rent = calculateUtilityRent(state, utility, diceTotal)
      return payRent(state, player.id, utility.ownerId, rent)
    }
  }
}

export function buyProperty(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state

  // Try property first, then railroad, then utility
  if (state.properties[squareId]) {
    const prop = state.properties[squareId]
    if (prop.ownerId || prop.isMortgaged) return state
    if (player.cash < prop.price) return state

    let s: GameState = {
      ...state,
      properties: {
        ...state.properties,
        [squareId]: { ...prop, ownerId: playerId },
      },
    }
    s = updatePlayer(s, playerId, {
      cash: player.cash - prop.price,
      properties: [...player.properties, squareId],
    })
    return addLog(s, playerId, `${player.name} buys ${prop.name} for $${prop.price}`, 'buy')
  }

  if (state.railroads[squareId]) {
    const rr = state.railroads[squareId]
    if (rr.ownerId) return state
    if (player.cash < rr.price) return state

    let s: GameState = {
      ...state,
      railroads: { ...state.railroads, [squareId]: { ...rr, ownerId: playerId } },
    }
    s = updatePlayer(s, playerId, {
      cash: player.cash - rr.price,
      properties: [...player.properties, squareId],
    })
    return addLog(s, playerId, `${player.name} buys ${rr.name} for $${rr.price}`, 'buy')
  }

  if (state.utilities[squareId]) {
    const util = state.utilities[squareId]
    if (util.ownerId) return state
    if (player.cash < util.price) return state

    let s: GameState = {
      ...state,
      utilities: { ...state.utilities, [squareId]: { ...util, ownerId: playerId } },
    }
    s = updatePlayer(s, playerId, {
      cash: player.cash - util.price,
      properties: [...player.properties, squareId],
    })
    return addLog(s, playerId, `${player.name} buys ${util.name} for $${util.price}`, 'buy')
  }

  return state
}

export function payRent(
  state: GameState,
  payerId: string,
  ownerId: string,
  amount: number,
): GameState {
  const payer = state.players.find(p => p.id === payerId)
  const owner = state.players.find(p => p.id === ownerId)
  if (!payer || !owner || amount <= 0) return state

  if (payer.cash < amount) {
    // Player can't pay — bankrupt to the owner
    return declareBankruptcy(state, payerId, ownerId)
  }

  const s = transferFunds(state, payerId, ownerId, amount)
  return addLog(s, payerId, `${payer.name} pays $${amount} rent to ${owner.name}`, 'rent')
}

export function buildHouse(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const prop = state.properties[squareId]
  if (!prop || prop.ownerId !== playerId || prop.hasHotel || prop.houses >= 4) return state
  if (!ownsFullGroup(state, playerId, prop.colorGroup)) return state

  const player = state.players.find(p => p.id === playerId)
  if (!player || player.cash < prop.houseCost) return state

  // Enforce even building: this property must have the minimum house count in the group
  const groupProps = getGroupProperties(state, prop.colorGroup)
  const minHouses = Math.min(...groupProps.map(p => p.houses))
  if (prop.houses > minHouses) return state

  let s: GameState = {
    ...state,
    properties: {
      ...state.properties,
      [squareId]: { ...prop, houses: prop.houses + 1 },
    },
  }
  s = updatePlayer(s, playerId, { cash: player.cash - prop.houseCost })
  return addLog(s, playerId, `${player.name} builds a house on ${prop.name}`, 'build')
}

export function buildHotel(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const prop = state.properties[squareId]
  if (!prop || prop.ownerId !== playerId || prop.hasHotel || prop.houses !== 4) return state
  if (!ownsFullGroup(state, playerId, prop.colorGroup)) return state

  const player = state.players.find(p => p.id === playerId)
  if (!player || player.cash < prop.hotelCost) return state

  let s: GameState = {
    ...state,
    properties: {
      ...state.properties,
      [squareId]: { ...prop, houses: 0, hasHotel: true },
    },
  }
  s = updatePlayer(s, playerId, { cash: player.cash - prop.hotelCost })
  return addLog(s, playerId, `${player.name} builds a hotel on ${prop.name}`, 'build')
}

export function mortgageProperty(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state

  if (state.properties[squareId]) {
    const prop = state.properties[squareId]
    if (prop.ownerId !== playerId || prop.isMortgaged || prop.houses > 0 || prop.hasHotel) return state

    let s: GameState = {
      ...state,
      properties: { ...state.properties, [squareId]: { ...prop, isMortgaged: true } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash + prop.mortgageValue })
    return addLog(s, playerId, `${player.name} mortgages ${prop.name} for $${prop.mortgageValue}`, 'system')
  }

  if (state.railroads[squareId]) {
    const rr = state.railroads[squareId]
    if (rr.ownerId !== playerId || rr.isMortgaged) return state

    let s: GameState = {
      ...state,
      railroads: { ...state.railroads, [squareId]: { ...rr, isMortgaged: true } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash + rr.mortgageValue })
    return addLog(s, playerId, `${player.name} mortgages ${rr.name} for $${rr.mortgageValue}`, 'system')
  }

  if (state.utilities[squareId]) {
    const util = state.utilities[squareId]
    if (util.ownerId !== playerId || util.isMortgaged) return state

    let s: GameState = {
      ...state,
      utilities: { ...state.utilities, [squareId]: { ...util, isMortgaged: true } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash + util.mortgageValue })
    return addLog(s, playerId, `${player.name} mortgages ${util.name} for $${util.mortgageValue}`, 'system')
  }

  return state
}

export function unmortgageProperty(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return state

  if (state.properties[squareId]) {
    const prop = state.properties[squareId]
    if (prop.ownerId !== playerId || !prop.isMortgaged) return state
    const cost = Math.ceil(prop.mortgageValue * 1.1)
    if (player.cash < cost) return state

    let s: GameState = {
      ...state,
      properties: { ...state.properties, [squareId]: { ...prop, isMortgaged: false } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash - cost })
    return addLog(s, playerId, `${player.name} unmortgages ${prop.name} for $${cost}`, 'system')
  }

  if (state.railroads[squareId]) {
    const rr = state.railroads[squareId]
    if (rr.ownerId !== playerId || !rr.isMortgaged) return state
    const cost = Math.ceil(rr.mortgageValue * 1.1)
    if (player.cash < cost) return state

    let s: GameState = {
      ...state,
      railroads: { ...state.railroads, [squareId]: { ...rr, isMortgaged: false } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash - cost })
    return addLog(s, playerId, `${player.name} unmortgages ${rr.name} for $${cost}`, 'system')
  }

  if (state.utilities[squareId]) {
    const util = state.utilities[squareId]
    if (util.ownerId !== playerId || !util.isMortgaged) return state
    const cost = Math.ceil(util.mortgageValue * 1.1)
    if (player.cash < cost) return state

    let s: GameState = {
      ...state,
      utilities: { ...state.utilities, [squareId]: { ...util, isMortgaged: false } },
    }
    s = updatePlayer(s, playerId, { cash: player.cash - cost })
    return addLog(s, playerId, `${player.name} unmortgages ${util.name} for $${cost}`, 'system')
  }

  return state
}

export function executeTrade(state: GameState, trade: TradeOffer): GameState {
  if (trade.status !== 'accepted') return state

  const from = state.players.find(p => p.id === trade.fromPlayerId)
  const to = state.players.find(p => p.id === trade.toPlayerId)
  if (!from || !to) return state

  let s = state

  // Transfer properties from → to
  for (const propId of trade.giving.properties) {
    s = {
      ...s,
      properties: s.properties[propId]
        ? { ...s.properties, [propId]: { ...s.properties[propId], ownerId: trade.toPlayerId } }
        : s.properties,
      railroads: s.railroads[propId]
        ? { ...s.railroads, [propId]: { ...s.railroads[propId], ownerId: trade.toPlayerId } }
        : s.railroads,
      utilities: s.utilities[propId]
        ? { ...s.utilities, [propId]: { ...s.utilities[propId], ownerId: trade.toPlayerId } }
        : s.utilities,
    }
    s = updatePlayer(s, trade.fromPlayerId, {
      properties: s.players.find(p => p.id === trade.fromPlayerId)!.properties.filter(id => id !== propId),
    })
    s = updatePlayer(s, trade.toPlayerId, {
      properties: [...s.players.find(p => p.id === trade.toPlayerId)!.properties, propId],
    })
  }

  // Transfer properties to → from
  for (const propId of trade.receiving.properties) {
    s = {
      ...s,
      properties: s.properties[propId]
        ? { ...s.properties, [propId]: { ...s.properties[propId], ownerId: trade.fromPlayerId } }
        : s.properties,
      railroads: s.railroads[propId]
        ? { ...s.railroads, [propId]: { ...s.railroads[propId], ownerId: trade.fromPlayerId } }
        : s.railroads,
      utilities: s.utilities[propId]
        ? { ...s.utilities, [propId]: { ...s.utilities[propId], ownerId: trade.fromPlayerId } }
        : s.utilities,
    }
    s = updatePlayer(s, trade.toPlayerId, {
      properties: s.players.find(p => p.id === trade.toPlayerId)!.properties.filter(id => id !== propId),
    })
    s = updatePlayer(s, trade.fromPlayerId, {
      properties: [...s.players.find(p => p.id === trade.fromPlayerId)!.properties, propId],
    })
  }

  // Transfer cash
  if (trade.giving.cash > 0) s = transferFunds(s, trade.fromPlayerId, trade.toPlayerId, trade.giving.cash)
  if (trade.receiving.cash > 0) s = transferFunds(s, trade.toPlayerId, trade.fromPlayerId, trade.receiving.cash)

  // Transfer Get Out of Jail cards
  if (trade.giving.getOutOfJailCards > 0) {
    const f = s.players.find(p => p.id === trade.fromPlayerId)!
    const t = s.players.find(p => p.id === trade.toPlayerId)!
    s = updatePlayer(s, trade.fromPlayerId, { getOutOfJailCards: f.getOutOfJailCards - trade.giving.getOutOfJailCards })
    s = updatePlayer(s, trade.toPlayerId, { getOutOfJailCards: t.getOutOfJailCards + trade.giving.getOutOfJailCards })
  }
  if (trade.receiving.getOutOfJailCards > 0) {
    const f = s.players.find(p => p.id === trade.fromPlayerId)!
    const t = s.players.find(p => p.id === trade.toPlayerId)!
    s = updatePlayer(s, trade.toPlayerId, { getOutOfJailCards: t.getOutOfJailCards - trade.receiving.getOutOfJailCards })
    s = updatePlayer(s, trade.fromPlayerId, { getOutOfJailCards: f.getOutOfJailCards + trade.receiving.getOutOfJailCards })
  }

  return addLog(s, trade.fromPlayerId, `Trade completed between ${from.name} and ${to.name}`, 'trade')
}

export function declareBankruptcy(
  state: GameState,
  playerId: string,
  creditorId?: string,
): GameState {
  const bankrupt = state.players.find(p => p.id === playerId)
  if (!bankrupt) return state

  let s = state

  // Transfer all cash
  if (creditorId) {
    s = transferFunds(s, playerId, creditorId, bankrupt.cash)
  } else {
    s = updatePlayer(s, playerId, { cash: 0 })
  }

  // Transfer all properties to creditor (or back to bank)
  for (const propId of bankrupt.properties) {
    if (s.properties[propId]) {
      const prop = s.properties[propId]
      // Remove houses/hotels first (returned to bank)
      const cleanProp = { ...prop, houses: 0, hasHotel: false, isMortgaged: false }
      s = {
        ...s,
        properties: {
          ...s.properties,
          [propId]: creditorId
            ? { ...cleanProp, ownerId: creditorId }
            : { ...cleanProp, ownerId: null },
        },
      }
      if (creditorId) {
        const creditor = s.players.find(p => p.id === creditorId)!
        s = updatePlayer(s, creditorId, { properties: [...creditor.properties, propId] })
      }
    } else if (s.railroads[propId]) {
      s = {
        ...s,
        railroads: {
          ...s.railroads,
          [propId]: { ...s.railroads[propId], ownerId: creditorId ?? null, isMortgaged: false },
        },
      }
      if (creditorId) {
        const creditor = s.players.find(p => p.id === creditorId)!
        s = updatePlayer(s, creditorId, { properties: [...creditor.properties, propId] })
      }
    } else if (s.utilities[propId]) {
      s = {
        ...s,
        utilities: {
          ...s.utilities,
          [propId]: { ...s.utilities[propId], ownerId: creditorId ?? null, isMortgaged: false },
        },
      }
      if (creditorId) {
        const creditor = s.players.find(p => p.id === creditorId)!
        s = updatePlayer(s, creditorId, { properties: [...creditor.properties, propId] })
      }
    }
  }

  // Transfer Get Out of Jail cards
  if (bankrupt.getOutOfJailCards > 0 && creditorId) {
    const creditor = s.players.find(p => p.id === creditorId)!
    s = updatePlayer(s, creditorId, {
      getOutOfJailCards: creditor.getOutOfJailCards + bankrupt.getOutOfJailCards,
    })
  }

  s = updatePlayer(s, playerId, { isBankrupt: true, isActive: false, cash: 0, properties: [] })
  if (s.activeTrade && (s.activeTrade.fromPlayerId === playerId || s.activeTrade.toPlayerId === playerId)) {
    s = { ...s, activeTrade: null }
  }
  s = addLog(s, playerId, `${bankrupt.name} is bankrupt!${creditorId ? ` Assets transferred to ${state.players.find(p => p.id === creditorId)?.name}` : ' Assets returned to bank.'}`, 'bankrupt')

  const winner = checkWinCondition(s)
  if (winner) {
    s = { ...s, winner, phase: 'game_over', turnPhase: 'game_over' }
    const winnerPlayer = s.players.find(p => p.id === winner)
    s = addLog(s, winner, `${winnerPlayer?.name} wins the game!`, 'system')
  }

  return s
}

export function drawCard(
  state: GameState,
  deck: 'chance' | 'community',
): { state: GameState; card: Card } {
  const deckKey = deck === 'chance' ? 'chanceCards' : 'communityCards'
  const discardKey = deck === 'chance' ? 'chanceDiscardPile' : 'communityDiscardPile'

  let cards = state[deckKey]
  let discard = state[discardKey]

  // Reshuffle when deck is exhausted
  if (cards.length === 0) {
    cards = [...discard].sort(() => Math.random() - 0.5)
    discard = []
  }

  const [card, ...remaining] = cards
  let s: GameState = { ...state, [deckKey]: remaining, [discardKey]: [...discard, card] }

  // Apply card effect (Get Out of Jail Free is kept, not discarded until used)
  if (card.effect.type !== 'get_out_of_jail_free') {
    s = applyCardEffect(s, card)
  } else {
    s = applyCardEffect(s, card)
    // Move the card out of discard (player holds it)
    s = { ...s, [discardKey]: discard }
  }

  return { state: s, card }
}

export function startAuction(state: GameState, squareId: string): GameState {
  const activePlayers = state.players.filter(p => !p.isBankrupt)
  return {
    ...state,
    turnPhase: 'auction',
    activeTrade: null,
    activeAuction: {
      squareId,
      currentBid: 0,
      currentBidderId: null,
      participants: activePlayers.map(p => p.id),
      endTime: Date.now() + 30_000,
    },
  }
}

// Auction is over once nobody is left to outbid the leader (or nobody is left at all).
function auctionResolved(auction: NonNullable<GameState['activeAuction']>): boolean {
  if (auction.participants.length === 0) return true
  return auction.currentBidderId !== null
    && auction.participants.length === 1
    && auction.participants[0] === auction.currentBidderId
}

export function placeBid(
  state: GameState,
  playerId: string,
  amount: number,
): GameState {
  const auction = state.activeAuction
  if (!auction) return state
  const player = state.players.find(p => p.id === playerId)
  if (!player || !auction.participants.includes(playerId)) return state
  if (!Number.isInteger(amount) || amount < 1 || player.cash < amount) return state
  if (amount <= auction.currentBid) return state

  let s: GameState = {
    ...state,
    activeAuction: { ...auction, currentBid: amount, currentBidderId: playerId },
  }
  s = addLog(s, playerId, `${player.name} bids $${amount}`, 'system')
  return auctionResolved(s.activeAuction!) ? closeAuction(s) : s
}

// A participant drops out. The current high bidder cannot drop out.
export function passAuction(state: GameState, playerId: string): GameState {
  const auction = state.activeAuction
  if (!auction || !auction.participants.includes(playerId)) return state
  if (auction.currentBidderId === playerId) return state
  const player = state.players.find(p => p.id === playerId)

  let s: GameState = {
    ...state,
    activeAuction: { ...auction, participants: auction.participants.filter(id => id !== playerId) },
  }
  s = addLog(s, playerId, `${player?.name} passes`, 'system')
  return auctionResolved(s.activeAuction!) ? closeAuction(s) : s
}

// Ends the auction: highest bidder pays and receives the asset; no bids → stays with the bank.
// Also called by the server when the auction timer expires.
export function closeAuction(state: GameState): GameState {
  const auction = state.activeAuction
  if (!auction) return state
  let s: GameState = { ...state, activeAuction: null }

  const winner = auction.currentBidderId
    ? s.players.find(p => p.id === auction.currentBidderId)
    : undefined
  const asset = getAsset(s, auction.squareId)

  if (winner && asset) {
    s = {
      ...s,
      properties: s.properties[asset.id] ? { ...s.properties, [asset.id]: { ...s.properties[asset.id], ownerId: winner.id } } : s.properties,
      railroads: s.railroads[asset.id] ? { ...s.railroads, [asset.id]: { ...s.railroads[asset.id], ownerId: winner.id } } : s.railroads,
      utilities: s.utilities[asset.id] ? { ...s.utilities, [asset.id]: { ...s.utilities[asset.id], ownerId: winner.id } } : s.utilities,
    }
    s = updatePlayer(s, winner.id, {
      cash: winner.cash - auction.currentBid,
      properties: [...winner.properties, asset.id],
    })
    s = addLog(s, winner.id, `${winner.name} wins ${asset.name} at auction for $${auction.currentBid}`, 'buy')
  } else {
    s = addLog(s, null, `${asset?.name ?? 'Property'} goes unsold`, 'system')
  }
  return continueTurn(s)
}

export function endTurn(state: GameState): GameState {
  const activePlayers = state.players.filter(p => !p.isBankrupt)
  if (activePlayers.length <= 1) return state

  // Find next active player
  let nextIndex = (state.currentPlayerIndex + 1) % state.players.length
  while (state.players[nextIndex].isBankrupt) {
    nextIndex = (nextIndex + 1) % state.players.length
  }

  const s: GameState = {
    ...state,
    currentPlayerIndex: nextIndex,
    doublesCount: 0,
    turnPhase: 'pre_roll',
    turnCount: state.turnCount + 1,
    activeTrade: null,
    activeAuction: null,
  }

  const nextPlayer = s.players[nextIndex]
  return addLog(s, nextPlayer.id, `${nextPlayer.name}'s turn`, 'system')
}

export function checkWinCondition(state: GameState): string | null {
  const active = state.players.filter(p => !p.isBankrupt)
  if (active.length === 1) return active[0].id
  return null
}

export function payJailFine(state: GameState): GameState {
  const player = currentPlayer(state)
  if (!player.inJail || player.cash < 50) return state

  let s = payTax(state, player.id, 50)
  s = updateCurrentPlayer(s, { inJail: false, jailTurns: 0 })
  return addLog(s, player.id, `${player.name} pays $50 to get out of jail`, 'jail')
}

export function applyJailCard(state: GameState): GameState {
  const player = currentPlayer(state)
  if (!player.inJail || player.getOutOfJailCards < 1) return state

  const s = updateCurrentPlayer(state, {
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: player.getOutOfJailCards - 1,
  })
  return addLog(s, player.id, `${player.name} uses a Get Out of Jail Free card`, 'jail')
}
