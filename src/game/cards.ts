import type { Card } from './types'

// Fisher-Yates shuffle — returns a new array
export function shuffleDeck<T>(deck: T[]): T[] {
  const arr = [...deck]
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    ;[arr[i], arr[j]] = [arr[j], arr[i]]
  }
  return arr
}

// ─── Chance Deck (16 cards) ───────────────────────────────────────────────────

const CHANCE_CARDS: Card[] = [
  {
    id: 'ch-01', deck: 'chance',
    text: 'Warp to GO. Collect $200.',
    effect: { type: 'advance_to', position: 0, collectGo: true },
  },
  {
    id: 'ch-02', deck: 'chance',
    text: 'Advance to Event Horizon. If you pass GO, collect $200.',
    effect: { type: 'advance_to', position: 39, collectGo: true },
  },
  {
    id: 'ch-03', deck: 'chance',
    text: 'Advance to Celestial Spire. If you pass GO, collect $200.',
    effect: { type: 'advance_to', position: 37, collectGo: true },
  },
  {
    id: 'ch-04', deck: 'chance',
    text: 'Advance to Nebula Heights. If you pass GO, collect $200.',
    effect: { type: 'advance_to', position: 11, collectGo: true },
  },
  {
    id: 'ch-05', deck: 'chance',
    text: 'Advance to the nearest Warp Gate. If unowned, you may buy it. If owned, pay double rent.',
    effect: { type: 'advance_to_nearest', squareType: 'railroad' },
  },
  {
    id: 'ch-06', deck: 'chance',
    text: 'Advance to the nearest Warp Gate. If unowned, you may buy it. If owned, pay double rent.',
    effect: { type: 'advance_to_nearest', squareType: 'railroad' },
  },
  {
    id: 'ch-07', deck: 'chance',
    text: 'Advance to the nearest utility. If unowned, you may buy it. If owned, pay 10× your dice roll.',
    effect: { type: 'advance_to_nearest', squareType: 'utility' },
  },
  {
    id: 'ch-08', deck: 'chance',
    text: 'Stellar Bank pays you a dividend of $50.',
    effect: { type: 'collect', amount: 50 },
  },
  {
    id: 'ch-09', deck: 'chance',
    text: 'Get Out of Jail Free. Keep this card until needed.',
    effect: { type: 'get_out_of_jail_free' },
  },
  {
    id: 'ch-10', deck: 'chance',
    text: 'Gravitational drift — go back 3 spaces.',
    effect: { type: 'move_back', spaces: 3 },
  },
  {
    id: 'ch-11', deck: 'chance',
    text: 'Cosmic violation! Go directly to Jail. Do not pass GO. Do not collect $200.',
    effect: { type: 'go_to_jail' },
  },
  {
    id: 'ch-12', deck: 'chance',
    text: 'Asteroid impact repairs: pay $25 per station, $100 per outpost.',
    effect: { type: 'pay_per_house', houseAmount: 25, hotelAmount: 100 },
  },
  {
    id: 'ch-13', deck: 'chance',
    text: 'Speeding through the asteroid belt. Pay a $15 fine.',
    effect: { type: 'pay', amount: 15 },
  },
  {
    id: 'ch-14', deck: 'chance',
    text: 'Warp to Vega Warp Gate. If you pass GO, collect $200.',
    effect: { type: 'advance_to', position: 5, collectGo: true },
  },
  {
    id: 'ch-15', deck: 'chance',
    text: 'Elected Galactic Chairman. Pay each player $50.',
    effect: { type: 'pay_to_players', amount: 50 },
  },
  {
    id: 'ch-16', deck: 'chance',
    text: 'Your hyperspace bond matures. Collect $150.',
    effect: { type: 'collect', amount: 150 },
  },
]

// ─── Community Chest Deck (16 cards) ─────────────────────────────────────────

const COMMUNITY_CARDS: Card[] = [
  {
    id: 'cc-01', deck: 'community',
    text: 'Signal received from base — advance to GO. Collect $200.',
    effect: { type: 'advance_to', position: 0, collectGo: true },
  },
  {
    id: 'cc-02', deck: 'community',
    text: 'Cosmic bank error in your favor. Collect $200.',
    effect: { type: 'collect', amount: 200 },
  },
  {
    id: 'cc-03', deck: 'community',
    text: 'Cryo-pod medical fees. Pay $50.',
    effect: { type: 'pay', amount: 50 },
  },
  {
    id: 'cc-04', deck: 'community',
    text: 'Profits from asteroid mining stocks. Collect $50.',
    effect: { type: 'collect', amount: 50 },
  },
  {
    id: 'cc-05', deck: 'community',
    text: 'Get Out of Jail Free. Keep this card until needed.',
    effect: { type: 'get_out_of_jail_free' },
  },
  {
    id: 'cc-06', deck: 'community',
    text: 'Quarantine violation. Go directly to Jail. Do not pass GO. Do not collect $200.',
    effect: { type: 'go_to_jail' },
  },
  {
    id: 'cc-07', deck: 'community',
    text: 'Galaxy Gala Night! Collect $50 from every player.',
    effect: { type: 'collect_from_players', amount: 50 },
  },
  {
    id: 'cc-08', deck: 'community',
    text: 'Cosmic relief fund matures. Collect $100.',
    effect: { type: 'collect', amount: 100 },
  },
  {
    id: 'cc-09', deck: 'community',
    text: 'Nebula tax refund. Collect $20.',
    effect: { type: 'collect', amount: 20 },
  },
  {
    id: 'cc-10', deck: 'community',
    text: 'It is your orbit anniversary! Collect $10 from every player.',
    effect: { type: 'collect_from_players', amount: 10 },
  },
  {
    id: 'cc-11', deck: 'community',
    text: 'Life support policy matures. Collect $100.',
    effect: { type: 'collect', amount: 100 },
  },
  {
    id: 'cc-12', deck: 'community',
    text: 'Emergency hull repair fees. Pay $100.',
    effect: { type: 'pay', amount: 100 },
  },
  {
    id: 'cc-13', deck: 'community',
    text: 'Pilot academy tuition. Pay $150.',
    effect: { type: 'pay', amount: 150 },
  },
  {
    id: 'cc-14', deck: 'community',
    text: 'Navigation consultancy fee. Collect $25.',
    effect: { type: 'collect', amount: 25 },
  },
  {
    id: 'cc-15', deck: 'community',
    text: 'Station repairs: pay $40 per docking bay, $115 per hub.',
    effect: { type: 'pay_per_house', houseAmount: 40, hotelAmount: 115 },
  },
  {
    id: 'cc-16', deck: 'community',
    text: 'You inherit a star system. Collect $100.',
    effect: { type: 'collect', amount: 100 },
  },
]

export function createShuffledChanceDeck(): Card[] {
  return shuffleDeck(CHANCE_CARDS)
}

export function createShuffledCommunityDeck(): Card[] {
  return shuffleDeck(COMMUNITY_CARDS)
}

export { CHANCE_CARDS, COMMUNITY_CARDS }
