// ─── Core Enums ──────────────────────────────────────────────────────────────

export type TokenType = 'ship' | 'planet' | 'rocket' | 'satellite' | 'comet'

export type SquareType =
  | 'property'
  | 'railroad'
  | 'utility'
  | 'tax'
  | 'chance'
  | 'community_chest'
  | 'go'
  | 'jail'
  | 'free_parking'
  | 'go_to_jail'

export type ColorGroup =
  | 'brown'
  | 'light_blue'
  | 'pink'
  | 'orange'
  | 'red'
  | 'yellow'
  | 'green'
  | 'dark_blue'

export type BotDifficulty = 'easy' | 'medium' | 'hard'

export type GamePhase = 'lobby' | 'playing' | 'game_over'

// Where we are inside the current player's turn (only meaningful while GamePhase is 'playing').
// 'debt': the current player owes more than their cash and must mortgage / sell / trade
// (or go bankrupt) until `GameState.debts` is cleared.
export type TurnPhase = 'pre_roll' | 'awaiting_buy' | 'auction' | 'post_roll' | 'debt' | 'game_over'

// ─── Player ──────────────────────────────────────────────────────────────────

export interface Player {
  id: string
  name: string
  isBot: boolean
  botDifficulty?: BotDifficulty
  token: TokenType
  position: number
  cash: number
  properties: string[]
  inJail: boolean
  jailTurns: number
  getOutOfJailCards: number
  isBankrupt: boolean
  isActive: boolean
  // false while the player has no open connection. A disconnect is not a leave: the seat is kept.
  connected: boolean
}

// ─── Board Squares ────────────────────────────────────────────────────────────

export interface Property {
  id: string
  squareIndex: number
  name: string
  colorGroup: ColorGroup
  price: number
  rents: [number, number, number, number, number, number]
  houseCost: number
  hotelCost: number
  mortgageValue: number
  ownerId: string | null
  houses: number
  hasHotel: boolean
  isMortgaged: boolean
}

export interface Railroad {
  id: string
  squareIndex: number
  name: string
  price: number
  mortgageValue: number
  ownerId: string | null
  isMortgaged: boolean
}

export interface Utility {
  id: string
  squareIndex: number
  name: string
  price: number
  mortgageValue: number
  ownerId: string | null
  isMortgaged: boolean
}

export interface Square {
  index: number
  type: SquareType
  name: string
  propertyId?: string
}

// ─── Cards ────────────────────────────────────────────────────────────────────

export type CardEffect =
  | { type: 'advance_to'; position: number; collectGo: boolean }
  | { type: 'advance_to_nearest'; squareType: 'railroad' | 'utility' }
  | { type: 'go_to_jail' }
  | { type: 'collect'; amount: number }
  | { type: 'pay'; amount: number }
  | { type: 'collect_from_players'; amount: number }
  | { type: 'pay_to_players'; amount: number }
  | { type: 'pay_per_house'; houseAmount: number; hotelAmount: number }
  | { type: 'get_out_of_jail_free' }
  | { type: 'move_back'; spaces: number }

export interface Card {
  id: string
  deck: 'chance' | 'community'
  text: string
  effect: CardEffect
}

// ─── Trade ────────────────────────────────────────────────────────────────────

export interface TradeOffer {
  id: string
  fromPlayerId: string
  toPlayerId: string
  giving: {
    properties: string[]
    cash: number
    getOutOfJailCards: number
  }
  receiving: {
    properties: string[]
    cash: number
    getOutOfJailCards: number
  }
  status: 'pending' | 'accepted' | 'rejected' | 'countered'
  expiresAt?: number // ms epoch; the server withdraws an unanswered offer then. Unset = never expires
}

// ─── Auction ─────────────────────────────────────────────────────────────────

export interface Auction {
  squareId: string
  currentBid: number
  currentBidderId: string | null
  participants: string[]
  endTime: number
}

// ─── Debt ────────────────────────────────────────────────────────────────────

// A payment the debtor could not cover from cash. Settled automatically (oldest first)
// as soon as their cash allows. creditorId null = the bank (or the Free Parking pot).
export interface Debt {
  debtorId: string
  amount: number
  creditorId: string | null
  // pay_to_players cards: `amount` is the total, split evenly among these players
  splitAmong?: string[]
  message: string // logged when the debt is finally paid
  logType: LogEntry['type']
}

// ─── Game Log ─────────────────────────────────────────────────────────────────

export interface LogEntry {
  id: string
  timestamp: number
  playerId: string | null
  message: string
  type: 'roll' | 'move' | 'buy' | 'rent' | 'card' | 'trade' | 'build' | 'bankrupt' | 'jail' | 'system'
  // Set on Chance / Community Chest draws so the UI can show the card without parsing `message`
  card?: { deck: Card['deck']; text: string }
}

// ─── Game Settings ────────────────────────────────────────────────────────────

export interface GameSettings {
  maxPlayers: number
  startingCash: number
  freeParkingJackpot: boolean
  auctionEnabled: boolean
  speedMode: boolean
  maxTurnMinutes: number | null // total game time limit in minutes (name kept for compatibility); null = unlimited
}

// ─── Game State ───────────────────────────────────────────────────────────────

export interface GameState {
  roomId: string
  phase: GamePhase
  players: Player[]
  currentPlayerIndex: number
  dice: [number, number]
  lastRoll: [number, number] | null
  doublesCount: number
  properties: Record<string, Property>
  railroads: Record<string, Railroad>
  utilities: Record<string, Utility>
  chanceCards: Card[]
  communityCards: Card[]
  chanceDiscardPile: Card[]
  communityDiscardPile: Card[]
  freeParking: number
  activeAuction: Auction | null
  activeTrade: TradeOffer | null
  winner: string | null
  turnCount: number
  lastProposedTurn?: Record<string, number> // playerId -> turnCount of their latest trade offer (bots use it as a cooldown)
  log: LogEntry[]
  settings: GameSettings
  turnPhase: TurnPhase
  debts: Debt[]
  startedAt: number // ms epoch; drives the `maxTurnMinutes` game time limit
  pausedAt?: number // ms epoch while the host has the game paused; absent = running
}

// ─── Game Actions ─────────────────────────────────────────────────────────────

export type GameAction =
  | { type: 'ROLL_DICE' }
  | { type: 'BUY_PROPERTY'; squareId: string }
  | { type: 'DECLINE_PROPERTY' }
  | { type: 'BUILD_HOUSE'; squareId: string }
  | { type: 'BUILD_HOTEL'; squareId: string }
  | { type: 'SELL_HOUSE'; squareId: string }
  | { type: 'SELL_HOTEL'; squareId: string }
  | { type: 'MORTGAGE_PROPERTY'; squareId: string }
  | { type: 'UNMORTGAGE_PROPERTY'; squareId: string }
  | { type: 'PAY_JAIL_FINE' }
  | { type: 'USE_JAIL_CARD' }
  | { type: 'PROPOSE_TRADE'; offer: Omit<TradeOffer, 'id' | 'status'> }
  | { type: 'RESPOND_TO_TRADE'; tradeId: string; response: 'accept' | 'reject' }
  | { type: 'CANCEL_TRADE' }
  | { type: 'PLACE_BID'; amount: number }
  | { type: 'PASS_AUCTION' }
  | { type: 'END_TURN' }
  | { type: 'DECLARE_BANKRUPTCY' }

export type ActionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: string }

// ─── Multiplayer Messages ─────────────────────────────────────────────────────

export type ServerMessage =
  | { type: 'GAME_STATE'; state: GameState }
  | { type: 'ROOM_EMPTY' } // sent instead of GAME_STATE when nobody has created this room yet
  | { type: 'ACTION_RESULT'; action: GameAction; newState: GameState }
  | { type: 'CHAT'; playerId: string; message: string }
  | { type: 'ERROR'; message: string }

// The sender's playerId is the PartySocket connection id (persisted client-side), never a payload field.
export type ClientMessage =
  | { type: 'JOIN'; playerName: string; token: TokenType }
  | { type: 'LEAVE' } // lobby only; in a running game a closed socket is just a disconnect
  | { type: 'CONFIGURE'; settings: Partial<GameSettings> } // host, lobby only
  | { type: 'ADD_BOT'; difficulty: BotDifficulty } // host, lobby only
  | { type: 'REMOVE_PLAYER'; playerId: string } // host, lobby only
  | { type: 'START_GAME' } // host, lobby only
  | { type: 'PAUSE' } // host, running game only
  | { type: 'RESUME' } // host, paused game only
  | { type: 'UNDO' } // host, only shortly after a human's last action
  | { type: 'ACTION'; action: GameAction }
  | { type: 'CHAT'; message: string }
  | { type: 'REQUEST_STATE' }

// ─── Bot AI Types ─────────────────────────────────────────────────────────────

export interface CompressedState {
  botName: string
  cash: number
  assets: string
  boardSummary: string
}

export interface BotDecision {
  action: GameAction
  reasoning?: string
}

// ─── UI / Component Types ─────────────────────────────────────────────────────

export interface RoomInfo {
  roomId: string
  playerCount: number
  maxPlayers: number
  phase: GamePhase
  hostName: string
}
