import type {
  GameState, GameSettings, Player, Property, Railroad, Utility,
  Card, LogEntry, TradeOffer, ColorGroup, Debt,
} from './types'
import {
  SQUARES, INITIAL_PROPERTIES, INITIAL_RAILROADS, INITIAL_UTILITIES,
  COLOR_GROUPS, RAILROAD_INDEXES, UTILITY_INDEXES,
} from './board-data'
import {
  createShuffledChanceDeck, createShuffledCommunityDeck, shuffleDeck,
  CHANCE_CARDS, COMMUNITY_CARDS,
} from './cards'

// Bank supply of buildings (standard Monopoly)
export const HOUSE_SUPPLY = 32
export const HOTEL_SUPPLY = 12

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
  card?: LogEntry['card'],
): GameState {
  const entry: LogEntry = { id: genId(), timestamp: Date.now(), playerId, message, type, ...(card && { card }) }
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

// Houses count 1-4, a hotel counts 5 (a hotel is stored as houses: 0, hasHotel: true)
function buildLevel(p: Property): number {
  return p.hasHotel ? 5 : p.houses
}

function housesInUse(state: GameState): number {
  return Object.values(state.properties).reduce((n, p) => n + p.houses, 0)
}

function hotelsInUse(state: GameState): number {
  return Object.values(state.properties).filter(p => p.hasHotel).length
}

function groupHasBuildings(state: GameState, colorGroup: ColorGroup): boolean {
  return getGroupProperties(state, colorGroup).some(p => p.houses > 0 || p.hasHotel)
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

/**
 * Rent a visitor would owe right now for an owned asset (houses, monopoly doubling and railroad
 * count included). Null when nothing is owed or it depends on the dice (utilities).
 */
export function getRentNow(state: GameState, id: string): number | null {
  const prop = state.properties[id]
  if (prop) return prop.ownerId && !prop.isMortgaged ? calculatePropertyRent(state, prop) : null
  const rail = state.railroads[id]
  if (rail) return rail.ownerId && !rail.isMortgaged ? calculateRailroadRent(state, rail) : null
  return null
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

// ─── Ownership (single writer) ────────────────────────────────────────────────
// Ownership is stored twice (`asset.ownerId` and `Player.properties`). Every change goes
// through setOwner so the two can never disagree.

type AssetPatch = Partial<Pick<Property, 'ownerId' | 'isMortgaged'>>

function patchAsset(state: GameState, id: string, patch: AssetPatch): GameState {
  if (state.properties[id]) {
    return { ...state, properties: { ...state.properties, [id]: { ...state.properties[id], ...patch } } }
  }
  if (state.railroads[id]) {
    return { ...state, railroads: { ...state.railroads, [id]: { ...state.railroads[id], ...patch } } }
  }
  if (state.utilities[id]) {
    return { ...state, utilities: { ...state.utilities, [id]: { ...state.utilities[id], ...patch } } }
  }
  return state
}

function patchProperty(state: GameState, id: string, patch: Partial<Property>): GameState {
  const prop = state.properties[id]
  return prop ? { ...state, properties: { ...state.properties, [id]: { ...prop, ...patch } } } : state
}

function setOwner(state: GameState, assetId: string, newOwnerId: string | null): GameState {
  const asset = getAsset(state, assetId)
  if (!asset) return state
  const prevOwnerId = asset.ownerId
  let s = patchAsset(state, assetId, { ownerId: newOwnerId })
  s = {
    ...s,
    players: s.players.map(p => {
      if (p.id === prevOwnerId) return { ...p, properties: p.properties.filter(id => id !== assetId) }
      if (p.id === newOwnerId) return { ...p, properties: [...p.properties.filter(id => id !== assetId), assetId] }
      return p
    }),
  }
  return s
}

// ─── Payments & Debt ──────────────────────────────────────────────────────────

interface Charge {
  debtorId: string
  amount: number
  creditorId: string | null // null = bank
  splitAmong?: string[]
  message: string
  logType: LogEntry['type']
}

function payNow(state: GameState, debt: Debt): GameState {
  let s = state
  if (debt.splitAmong && debt.splitAmong.length > 0) {
    // `amount` is built as share × payees, so the split is exact
    const share = Math.floor(debt.amount / debt.splitAmong.length)
    for (const id of debt.splitAmong) s = transferFunds(s, debt.debtorId, id, share)
  } else if (debt.creditorId) {
    s = transferFunds(s, debt.debtorId, debt.creditorId, debt.amount)
  } else {
    s = transferFunds(s, debt.debtorId, null, debt.amount)
    if (s.settings.freeParkingJackpot) s = { ...s, freeParking: s.freeParking + debt.amount }
  }
  return addLog(s, debt.debtorId, debt.message, debt.logType)
}

// Pay immediately if the debtor can cover it (and nothing is queued ahead); otherwise queue a
// debt and put the turn in the `debt` phase. Cash can never go negative.
function charge(state: GameState, c: Charge): GameState {
  const debtor = state.players.find(p => p.id === c.debtorId)
  if (!debtor) return state
  if (c.amount <= 0) return addLog(state, c.debtorId, c.message, c.logType)

  const debt: Debt = { ...c }
  if (state.debts.length === 0 && debtor.cash >= c.amount) return payNow(state, debt)

  const s = addLog(state, c.debtorId, `${debtor.name} owes $${c.amount} and must raise cash`, 'system')
  return { ...s, debts: [...s.debts, debt], turnPhase: 'debt' }
}

function payBank(state: GameState, playerId: string, amount: number, message: string, logType: LogEntry['type']): GameState {
  return charge(state, { debtorId: playerId, amount, creditorId: null, message, logType })
}

// Pays queued debts (oldest first) while the debtor's cash allows; once the queue is empty the
// turn resumes. Called by applyAction after every successful action, so mortgaging, selling or
// a trade that raises enough cash settles the debt without a separate "pay" step.
export function settleDebts(state: GameState): GameState {
  if (state.debts.length === 0) return state
  let s = state
  while (s.debts.length > 0) {
    const [debt, ...rest] = s.debts
    const debtor = s.players.find(p => p.id === debt.debtorId)
    if (!debtor || debtor.isBankrupt) { s = { ...s, debts: rest }; continue }
    if (debtor.cash < debt.amount) break
    s = payNow({ ...s, debts: rest }, debt)
  }
  return s.debts.length === 0 && s.turnPhase === 'debt' ? settleAfterRoll(s) : s
}

function goToJail(state: GameState): GameState {
  const player = currentPlayer(state)
  const s = updateCurrentPlayer(state, { position: 10, inJail: true, jailTurns: 0 })
  return addLog(s, player.id, `${player.name} is sent to Jail!`, 'jail')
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

    case 'pay':
      return payBank(state, player.id, effect.amount, `${player.name} pays $${effect.amount}`, 'card')

    case 'collect_from_players': {
      // Simplification: a payer who can't cover it pays what they have (no debt phase for
      // players whose turn it isn't), so cash never goes negative.
      let s = state
      let total = 0
      for (const other of state.players.filter(p => p.id !== player.id && !p.isBankrupt)) {
        const paid = Math.min(other.cash, effect.amount)
        s = transferFunds(s, other.id, player.id, paid)
        total += paid
      }
      return addLog(s, player.id, `${player.name} collects up to $${effect.amount} from each player ($${total} total)`, 'card')
    }

    case 'pay_to_players': {
      const payees = state.players.filter(p => p.id !== player.id && !p.isBankrupt).map(p => p.id)
      const total = effect.amount * payees.length
      return charge(state, {
        debtorId: player.id, amount: total, creditorId: null, splitAmong: payees,
        message: `${player.name} pays $${effect.amount} to each player ($${total} total)`, logType: 'card',
      })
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
      return payBank(state, player.id, amount, `${player.name} pays $${amount} for ${houses} houses and ${hotels} hotels`, 'card')
    }
  }
}

// ─── Initial State Factory ─────────────────────────────────────────────────────

export const DEFAULT_SETTINGS: GameSettings = {
  maxPlayers: 5,
  startingCash: 1500,
  freeParkingJackpot: false,
  auctionEnabled: true,
  speedMode: false,
  maxTurnMinutes: null,
}

export const SPEED_STARTING_CASH = 2000

export function createInitialState(
  roomId: string,
  players: Player[],
  settings: Partial<GameSettings> = {},
): GameState {
  // Wire startingCash: an explicit value (or speed mode's $2000) seeds every player's cash
  const seedsCash = settings.startingCash !== undefined || settings.speedMode === true
  const merged: GameSettings = { ...DEFAULT_SETTINGS, ...settings }
  if (settings.startingCash === undefined && settings.speedMode) merged.startingCash = SPEED_STARTING_CASH
  const seeded = seedsCash ? players.map(p => ({ ...p, cash: merged.startingCash })) : players

  return {
    roomId,
    phase: 'playing',
    players: seeded,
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
    settings: merged,
    turnPhase: 'pre_roll',
    debts: [],
    startedAt: Date.now(),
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
    connected: true,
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
      // Forced out after 3 turns — pay $50 fine (becomes a debt if they can't cover it)
      s = payBank(s, player.id, 50, `${player.name} pays $50 forced jail fine after 3 turns`, 'jail')
      s = updateCurrentPlayer(s, { inJail: false, jailTurns: 0 })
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
  if (state.debts.length > 0) return { ...state, turnPhase: 'debt' }
  const rollsAgain = state.doublesCount > 0 && !player.inJail
  return { ...state, turnPhase: rollsAgain ? 'pre_roll' : 'post_roll' }
}

// After a roll has fully resolved (movement, cards, rent): offer a purchase or continue.
export function settleAfterRoll(state: GameState): GameState {
  if (state.phase === 'game_over') return { ...state, turnPhase: 'game_over' }
  if (currentPlayer(state).isBankrupt) return endTurn(state)
  if (state.debts.length > 0) return { ...state, turnPhase: 'debt' }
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
      return payBank(state, player.id, amount, `${player.name} pays $${amount} ${label}`, 'card')
    }

    case 'chance': {
      return drawCard(state, 'chance').state
    }

    case 'community_chest': {
      return drawCard(state, 'community').state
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
  const asset = getAsset(state, squareId)
  if (!player || !asset || asset.ownerId || asset.isMortgaged) return state
  if (player.cash < asset.price) return state

  let s = setOwner(state, squareId, playerId)
  s = updatePlayer(s, playerId, { cash: player.cash - asset.price })
  return addLog(s, playerId, `${player.name} buys ${asset.name} for $${asset.price}`, 'buy')
}

// Rent the payer can't cover becomes a debt to the owner (they may mortgage / sell / trade,
// or go bankrupt to the owner) instead of an instant bankruptcy.
export function payRent(
  state: GameState,
  payerId: string,
  ownerId: string,
  amount: number,
): GameState {
  const payer = state.players.find(p => p.id === payerId)
  const owner = state.players.find(p => p.id === ownerId)
  if (!payer || !owner || amount <= 0) return state
  return charge(state, {
    debtorId: payerId, amount, creditorId: ownerId,
    message: `${payer.name} pays $${amount} rent to ${owner.name}`, logType: 'rent',
  })
}

export function buildHouse(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const prop = state.properties[squareId]
  if (!prop || prop.ownerId !== playerId || prop.hasHotel || prop.houses >= 4) return state
  if (!ownsFullGroup(state, playerId, prop.colorGroup)) return state

  const group = getGroupProperties(state, prop.colorGroup)
  if (group.some(p => p.isMortgaged)) return state // can't build while any sibling is mortgaged
  if (housesInUse(state) >= HOUSE_SUPPLY) return state // bank is out of houses

  const player = state.players.find(p => p.id === playerId)
  if (!player || player.cash < prop.houseCost) return state

  // Even building: this property must be at the lowest level in the group
  if (buildLevel(prop) > Math.min(...group.map(buildLevel))) return state

  let s = patchProperty(state, squareId, { houses: prop.houses + 1 })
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

  const group = getGroupProperties(state, prop.colorGroup)
  if (group.some(p => p.isMortgaged)) return state
  if (group.some(p => buildLevel(p) < 4)) return state // even building: whole group needs 4+ first
  if (hotelsInUse(state) >= HOTEL_SUPPLY) return state

  const player = state.players.find(p => p.id === playerId)
  if (!player || player.cash < prop.hotelCost) return state

  let s = patchProperty(state, squareId, { houses: 0, hasHotel: true }) // the 4 houses return to the bank
  s = updatePlayer(s, playerId, { cash: player.cash - prop.hotelCost })
  return addLog(s, playerId, `${player.name} builds a hotel on ${prop.name}`, 'build')
}

// Selling returns half the build cost. Must sell evenly: only from the most-built property.
export function sellHouse(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const prop = state.properties[squareId]
  if (!prop || prop.ownerId !== playerId || prop.hasHotel || prop.houses < 1) return state
  const group = getGroupProperties(state, prop.colorGroup)
  if (buildLevel(prop) < Math.max(...group.map(buildLevel))) return state

  const player = state.players.find(p => p.id === playerId)
  if (!player) return state
  const refund = Math.floor(prop.houseCost / 2)
  let s = patchProperty(state, squareId, { houses: prop.houses - 1 })
  s = updatePlayer(s, playerId, { cash: player.cash + refund })
  return addLog(s, playerId, `${player.name} sells a house on ${prop.name} for $${refund}`, 'build')
}

// Hotel → 4 houses (needs 4 houses in the bank's supply).
export function sellHotel(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const prop = state.properties[squareId]
  if (!prop || prop.ownerId !== playerId || !prop.hasHotel) return state
  if (housesInUse(state) + 4 > HOUSE_SUPPLY) return state

  const player = state.players.find(p => p.id === playerId)
  if (!player) return state
  const refund = Math.floor(prop.hotelCost / 2)
  let s = patchProperty(state, squareId, { houses: 4, hasHotel: false })
  s = updatePlayer(s, playerId, { cash: player.cash + refund })
  return addLog(s, playerId, `${player.name} sells the hotel on ${prop.name} for $${refund}`, 'build')
}

export function mortgageProperty(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const player = state.players.find(p => p.id === playerId)
  const asset = getAsset(state, squareId)
  if (!player || !asset || asset.ownerId !== playerId || asset.isMortgaged) return state
  // A street can't be mortgaged while any street in its colour group has buildings
  const prop = state.properties[squareId]
  if (prop && groupHasBuildings(state, prop.colorGroup)) return state

  let s = patchAsset(state, squareId, { isMortgaged: true })
  s = updatePlayer(s, playerId, { cash: player.cash + asset.mortgageValue })
  return addLog(s, playerId, `${player.name} mortgages ${asset.name} for $${asset.mortgageValue}`, 'system')
}

export function unmortgageProperty(
  state: GameState,
  playerId: string,
  squareId: string,
): GameState {
  const player = state.players.find(p => p.id === playerId)
  const asset = getAsset(state, squareId)
  if (!player || !asset || asset.ownerId !== playerId || !asset.isMortgaged) return state
  const cost = Math.ceil(asset.mortgageValue * 1.1)
  if (player.cash < cost) return state

  let s = patchAsset(state, squareId, { isMortgaged: false })
  s = updatePlayer(s, playerId, { cash: player.cash - cost })
  return addLog(s, playerId, `${player.name} unmortgages ${asset.name} for $${cost}`, 'system')
}

export function executeTrade(state: GameState, trade: TradeOffer): GameState {
  if (trade.status !== 'accepted') return state

  const from = state.players.find(p => p.id === trade.fromPlayerId)
  const to = state.players.find(p => p.id === trade.toPlayerId)
  if (!from || !to) return state

  let s = state
  for (const id of trade.giving.properties) s = setOwner(s, id, trade.toPlayerId)
  for (const id of trade.receiving.properties) s = setOwner(s, id, trade.fromPlayerId)

  if (trade.giving.cash > 0) s = transferFunds(s, trade.fromPlayerId, trade.toPlayerId, trade.giving.cash)
  if (trade.receiving.cash > 0) s = transferFunds(s, trade.toPlayerId, trade.fromPlayerId, trade.receiving.cash)

  // Get Out of Jail Free cards: net movement between the two players
  const cardsToTo = trade.giving.getOutOfJailCards - trade.receiving.getOutOfJailCards
  if (cardsToTo !== 0) {
    s = updatePlayer(s, trade.fromPlayerId, { getOutOfJailCards: from.getOutOfJailCards - cardsToTo })
    s = updatePlayer(s, trade.toPlayerId, { getOutOfJailCards: to.getOutOfJailCards + cardsToTo })
  }

  return addLog(s, trade.fromPlayerId, `Trade accepted! ${from.name} and ${to.name} swapped assets`, 'trade')
}

// Mortgage interest the creditor owes the bank when inheriting a mortgaged asset (10%).
const INHERIT_INTEREST = 0.1

// Creditor inherits everything (mortgaged assets stay mortgaged; the creditor pays 10% interest
// to the bank on each, capped at their cash). No creditor = the bank: buildings and
// mortgages are cleared and the assets become unowned again.
export function declareBankruptcy(
  state: GameState,
  playerId: string,
  creditorId?: string,
): GameState {
  const bankrupt = state.players.find(p => p.id === playerId)
  if (!bankrupt) return state
  const creditor = creditorId ? state.players.find(p => p.id === creditorId) : undefined

  let s = state

  // Cash
  s = creditor ? transferFunds(s, playerId, creditor.id, bankrupt.cash) : updatePlayer(s, playerId, { cash: 0 })

  // Assets (buildings always go back to the bank's supply)
  for (const assetId of bankrupt.properties) {
    s = patchProperty(s, assetId, { houses: 0, hasHotel: false })
    if (creditor) {
      s = setOwner(s, assetId, creditor.id)
      const asset = getAsset(s, assetId)
      if (asset?.isMortgaged) {
        const c = s.players.find(p => p.id === creditor.id)!
        const interest = Math.min(Math.ceil(asset.mortgageValue * INHERIT_INTEREST), c.cash)
        s = updatePlayer(s, creditor.id, { cash: c.cash - interest })
      }
    } else {
      s = setOwner(s, assetId, null)
      s = patchAsset(s, assetId, { isMortgaged: false })
    }
  }

  // Get Out of Jail Free cards go to the creditor, or back into their decks
  if (bankrupt.getOutOfJailCards > 0) {
    if (creditor) {
      const c = s.players.find(p => p.id === creditor.id)!
      s = updatePlayer(s, creditor.id, { getOutOfJailCards: c.getOutOfJailCards + bankrupt.getOutOfJailCards })
    } else {
      s = returnJailCards(s, bankrupt.getOutOfJailCards)
    }
  }

  s = updatePlayer(s, playerId, { isBankrupt: true, isActive: false, cash: 0, properties: [], getOutOfJailCards: 0 })
  s = { ...s, debts: s.debts.filter(d => d.debtorId !== playerId) }
  if (s.activeTrade && (s.activeTrade.fromPlayerId === playerId || s.activeTrade.toPlayerId === playerId)) {
    s = { ...s, activeTrade: null }
  }
  s = addLog(s, playerId, `${bankrupt.name} is bankrupt!${creditor ? ` Assets transferred to ${creditor.name}` : ' Assets returned to bank.'}`, 'bankrupt')

  const winner = checkWinCondition(s)
  if (winner) {
    s = { ...s, winner, phase: 'game_over', turnPhase: 'game_over' }
    const winnerPlayer = s.players.find(p => p.id === winner)
    s = addLog(s, winner, `${winnerPlayer?.name} wins the game!`, 'system')
  }

  return s
}

// ─── Jail Cards & Decks ────────────────────────────────────────────────────────

// A Get Out of Jail Free card is "held" while it is in neither its deck nor its discard pile.
// Players only track a count, so a returned card goes back to whichever deck is missing one.
function returnJailCards(state: GameState, count: number): GameState {
  let s = state
  for (let i = 0; i < count; i++) {
    for (const [cards, deckKey, discardKey] of [
      [CHANCE_CARDS, 'chanceCards', 'chanceDiscardPile'],
      [COMMUNITY_CARDS, 'communityCards', 'communityDiscardPile'],
    ] as const) {
      const jailCard = cards.find(c => c.effect.type === 'get_out_of_jail_free')
      if (!jailCard) continue
      if ([...s[deckKey], ...s[discardKey]].some(c => c.id === jailCard.id)) continue
      s = { ...s, [discardKey]: [...s[discardKey], jailCard] }
      break
    }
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
    cards = shuffleDeck(discard)
    discard = []
  }

  const [card, ...remaining] = cards
  let s: GameState = { ...state, [deckKey]: remaining, [discardKey]: [...discard, card] }
  // Log the draw before the effect so the feed reads "draws → sent to Jail", not the reverse
  const drawer = currentPlayer(s)
  const deckName = deck === 'chance' ? 'Chance' : 'Community Chest'
  s = addLog(s, drawer.id, `${drawer.name} draws ${deckName}: "${card.text}"`, 'card', { deck, text: card.text })
  s = applyCardEffect(s, card)
  if (card.effect.type === 'get_out_of_jail_free') {
    // The player holds it; it re-enters the discard pile when used (see returnJailCards)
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
    s = setOwner(s, asset.id, winner.id)
    s = updatePlayer(s, winner.id, { cash: winner.cash - auction.currentBid })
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

  const s = payBank(state, player.id, 50, `${player.name} pays $50 to get out of jail`, 'jail')
  return updateCurrentPlayer(s, { inJail: false, jailTurns: 0 })
}

export function applyJailCard(state: GameState): GameState {
  const player = currentPlayer(state)
  if (!player.inJail || player.getOutOfJailCards < 1) return state

  let s = updateCurrentPlayer(state, {
    inJail: false,
    jailTurns: 0,
    getOutOfJailCards: player.getOutOfJailCards - 1,
  })
  s = returnJailCards(s, 1)
  return addLog(s, player.id, `${player.name} uses a Get Out of Jail Free card`, 'jail')
}

// ─── Net Worth, Time Limit & Invariants ────────────────────────────────────────

// Cash + assets (mortgaged assets at mortgage value) + buildings at purchase cost.
export function netWorth(state: GameState, playerId: string): number {
  const player = state.players.find(p => p.id === playerId)
  if (!player) return 0
  return player.properties.reduce((total, id) => {
    const asset = getAsset(state, id)
    if (!asset) return total
    const base = asset.isMortgaged ? asset.mortgageValue : asset.price
    const prop = state.properties[id]
    const buildings = prop
      ? prop.houses * prop.houseCost + (prop.hasHotel ? 4 * prop.houseCost + prop.hotelCost : 0)
      : 0
    return total + base + buildings
  }, player.cash)
}

// When `settings.maxTurnMinutes` has elapsed the richest player (by net worth) wins.
// applyAction runs this after every action; the server can also call it from a timer.
export function checkTimeLimit(state: GameState, now: number = Date.now()): GameState {
  const limit = state.settings.maxTurnMinutes
  if (state.phase !== 'playing' || !limit || now - state.startedAt < limit * 60_000) return state

  const ranked = state.players
    .filter(p => !p.isBankrupt)
    .map(p => ({ player: p, worth: netWorth(state, p.id) }))
    .sort((a, b) => b.worth - a.worth)
  const best = ranked[0]
  if (!best) return state

  const s: GameState = {
    ...state,
    winner: best.player.id,
    phase: 'game_over',
    turnPhase: 'game_over',
    activeAuction: null,
    activeTrade: null,
    debts: [],
  }
  return addLog(s, best.player.id, `Time's up! ${best.player.name} wins with a net worth of $${best.worth}`, 'system')
}

// Structural sanity checks for tests / debugging. Returns human-readable violations (empty = healthy).
export function checkInvariants(state: GameState): string[] {
  const errors: string[] = []

  for (const p of state.players) {
    if (p.cash < 0) errors.push(`${p.id} has negative cash (${p.cash})`)
    if (p.isBankrupt && (p.properties.length > 0 || p.cash !== 0)) errors.push(`${p.id} is bankrupt but holds assets`)
    if (new Set(p.properties).size !== p.properties.length) errors.push(`${p.id} lists a property twice`)
    for (const id of p.properties) {
      if (getAsset(state, id)?.ownerId !== p.id) errors.push(`${p.id} lists ${id} but it is owned by ${getAsset(state, id)?.ownerId}`)
    }
  }

  const allAssets = [...Object.values(state.properties), ...Object.values(state.railroads), ...Object.values(state.utilities)]
  for (const a of allAssets) {
    if (a.ownerId && !state.players.find(p => p.id === a.ownerId)?.properties.includes(a.id)) {
      errors.push(`${a.id} is owned by ${a.ownerId} who does not list it`)
    }
    if (!a.ownerId && a.isMortgaged) errors.push(`${a.id} is mortgaged but unowned`)
  }

  for (const prop of Object.values(state.properties)) {
    if (prop.houses > 4 || (prop.hasHotel && prop.houses > 0)) errors.push(`${prop.id} has an impossible building state`)
    if (prop.isMortgaged && (prop.houses > 0 || prop.hasHotel)) errors.push(`${prop.id} is mortgaged with buildings`)
  }
  if (housesInUse(state) > HOUSE_SUPPLY) errors.push(`${housesInUse(state)} houses in use (max ${HOUSE_SUPPLY})`)
  if (hotelsInUse(state) > HOTEL_SUPPLY) errors.push(`${hotelsInUse(state)} hotels in use (max ${HOTEL_SUPPLY})`)

  // Exactly two Get Out of Jail Free cards exist: held by players, or in a deck / discard pile
  const inDecks = [...state.chanceCards, ...state.chanceDiscardPile, ...state.communityCards, ...state.communityDiscardPile]
    .filter(c => c.effect.type === 'get_out_of_jail_free').length
  const held = state.players.reduce((n, p) => n + p.getOutOfJailCards, 0)
  if (inDecks + held !== 2) errors.push(`Get Out of Jail Free cards: ${held} held + ${inDecks} in decks ≠ 2`)

  if (state.debts.length > 0 && state.phase === 'playing' && state.turnPhase !== 'debt') {
    errors.push(`debts pending but turnPhase is ${state.turnPhase}`)
  }
  return errors
}
