import type { Square, Property, Railroad, Utility } from './types'

// ─── 40 Board Squares ─────────────────────────────────────────────────────────

export const SQUARES: Square[] = [
  { index: 0, type: 'go', name: 'GO' },
  { index: 1, type: 'property', name: 'Void Outpost', propertyId: 'void-outpost' },
  { index: 2, type: 'community_chest', name: 'Community Chest' },
  { index: 3, type: 'property', name: 'Dust Nebula', propertyId: 'dust-nebula' },
  { index: 4, type: 'tax', name: 'Stellar Tax' },
  { index: 5, type: 'railroad', name: 'Vega Warp Gate', propertyId: 'vega-warp-gate' },
  { index: 6, type: 'property', name: 'Pulsar Ridge', propertyId: 'pulsar-ridge' },
  { index: 7, type: 'chance', name: 'Chance' },
  { index: 8, type: 'property', name: 'Titan Crossing', propertyId: 'titan-crossing' },
  { index: 9, type: 'property', name: 'Nova Station', propertyId: 'nova-station' },
  { index: 10, type: 'jail', name: 'Jail / Just Visiting' },
  { index: 11, type: 'property', name: 'Nebula Heights', propertyId: 'nebula-heights' },
  { index: 12, type: 'utility', name: 'Quasar Utility', propertyId: 'quasar-utility' },
  { index: 13, type: 'property', name: 'Andromeda Rise', propertyId: 'andromeda-rise' },
  { index: 14, type: 'property', name: 'Orion Drift', propertyId: 'orion-drift' },
  { index: 15, type: 'railroad', name: 'Rigel Warp Gate', propertyId: 'rigel-warp-gate' },
  { index: 16, type: 'property', name: 'Plasma Bay', propertyId: 'plasma-bay' },
  { index: 17, type: 'community_chest', name: 'Community Chest' },
  { index: 18, type: 'property', name: 'Ion Current', propertyId: 'ion-current' },
  { index: 19, type: 'property', name: 'Singularity Point', propertyId: 'singularity-point' },
  { index: 20, type: 'free_parking', name: 'Free Parking' },
  { index: 21, type: 'property', name: 'Crimson Expanse', propertyId: 'crimson-expanse' },
  { index: 22, type: 'chance', name: 'Chance' },
  { index: 23, type: 'property', name: 'Solar Flare', propertyId: 'solar-flare' },
  { index: 24, type: 'property', name: 'Photon Corridor', propertyId: 'photon-corridor' },
  { index: 25, type: 'railroad', name: 'Antares Warp Gate', propertyId: 'antares-warp-gate' },
  { index: 26, type: 'property', name: 'Dark Matter Field', propertyId: 'dark-matter-field' },
  { index: 27, type: 'property', name: 'Supernova Arc', propertyId: 'supernova-arc' },
  { index: 28, type: 'utility', name: 'Tidal Nexus', propertyId: 'tidal-nexus' },
  { index: 29, type: 'property', name: 'Cosmic Drift', propertyId: 'cosmic-drift' },
  { index: 30, type: 'go_to_jail', name: 'Go To Jail' },
  { index: 31, type: 'property', name: 'Stardust Colony', propertyId: 'stardust-colony' },
  { index: 32, type: 'property', name: 'Exoplanet Base', propertyId: 'exoplanet-base' },
  { index: 33, type: 'community_chest', name: 'Community Chest' },
  { index: 34, type: 'property', name: 'Gamma Ray Station', propertyId: 'gamma-ray-station' },
  { index: 35, type: 'railroad', name: 'Proxima Warp Gate', propertyId: 'proxima-warp-gate' },
  { index: 36, type: 'chance', name: 'Chance' },
  { index: 37, type: 'property', name: 'Celestial Spire', propertyId: 'celestial-spire' },
  { index: 38, type: 'tax', name: 'Nebula Tax' },
  { index: 39, type: 'property', name: 'Event Horizon', propertyId: 'event-horizon' },
]

// ─── Properties (28 total) ────────────────────────────────────────────────────
// rents: [base, 1house, 2houses, 3houses, 4houses, hotel]

export const INITIAL_PROPERTIES: Record<string, Property> = {
  // ── Brown ──────────────────────────────────────────────────────────────────
  'void-outpost': {
    id: 'void-outpost', squareIndex: 1, name: 'Void Outpost', colorGroup: 'brown',
    price: 60, rents: [2, 10, 30, 90, 160, 250], houseCost: 50, hotelCost: 50,
    mortgageValue: 30, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'dust-nebula': {
    id: 'dust-nebula', squareIndex: 3, name: 'Dust Nebula', colorGroup: 'brown',
    price: 60, rents: [4, 20, 60, 180, 320, 450], houseCost: 50, hotelCost: 50,
    mortgageValue: 30, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Light Blue ─────────────────────────────────────────────────────────────
  'pulsar-ridge': {
    id: 'pulsar-ridge', squareIndex: 6, name: 'Pulsar Ridge', colorGroup: 'light_blue',
    price: 100, rents: [6, 30, 90, 270, 400, 550], houseCost: 50, hotelCost: 50,
    mortgageValue: 50, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'titan-crossing': {
    id: 'titan-crossing', squareIndex: 8, name: 'Titan Crossing', colorGroup: 'light_blue',
    price: 100, rents: [6, 30, 90, 270, 400, 550], houseCost: 50, hotelCost: 50,
    mortgageValue: 50, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'nova-station': {
    id: 'nova-station', squareIndex: 9, name: 'Nova Station', colorGroup: 'light_blue',
    price: 120, rents: [8, 40, 100, 300, 450, 600], houseCost: 50, hotelCost: 50,
    mortgageValue: 60, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Pink ───────────────────────────────────────────────────────────────────
  'nebula-heights': {
    id: 'nebula-heights', squareIndex: 11, name: 'Nebula Heights', colorGroup: 'pink',
    price: 140, rents: [10, 50, 150, 450, 625, 750], houseCost: 100, hotelCost: 100,
    mortgageValue: 70, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'andromeda-rise': {
    id: 'andromeda-rise', squareIndex: 13, name: 'Andromeda Rise', colorGroup: 'pink',
    price: 140, rents: [10, 50, 150, 450, 625, 750], houseCost: 100, hotelCost: 100,
    mortgageValue: 70, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'orion-drift': {
    id: 'orion-drift', squareIndex: 14, name: 'Orion Drift', colorGroup: 'pink',
    price: 160, rents: [12, 60, 180, 500, 700, 900], houseCost: 100, hotelCost: 100,
    mortgageValue: 80, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Orange ─────────────────────────────────────────────────────────────────
  'plasma-bay': {
    id: 'plasma-bay', squareIndex: 16, name: 'Plasma Bay', colorGroup: 'orange',
    price: 180, rents: [14, 70, 200, 550, 750, 950], houseCost: 100, hotelCost: 100,
    mortgageValue: 90, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'ion-current': {
    id: 'ion-current', squareIndex: 18, name: 'Ion Current', colorGroup: 'orange',
    price: 180, rents: [14, 70, 200, 550, 750, 950], houseCost: 100, hotelCost: 100,
    mortgageValue: 90, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'singularity-point': {
    id: 'singularity-point', squareIndex: 19, name: 'Singularity Point', colorGroup: 'orange',
    price: 200, rents: [16, 80, 220, 600, 800, 1000], houseCost: 100, hotelCost: 100,
    mortgageValue: 100, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Red ────────────────────────────────────────────────────────────────────
  'crimson-expanse': {
    id: 'crimson-expanse', squareIndex: 21, name: 'Crimson Expanse', colorGroup: 'red',
    price: 220, rents: [18, 90, 250, 700, 875, 1050], houseCost: 150, hotelCost: 150,
    mortgageValue: 110, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'solar-flare': {
    id: 'solar-flare', squareIndex: 23, name: 'Solar Flare', colorGroup: 'red',
    price: 220, rents: [18, 90, 250, 700, 875, 1050], houseCost: 150, hotelCost: 150,
    mortgageValue: 110, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'photon-corridor': {
    id: 'photon-corridor', squareIndex: 24, name: 'Photon Corridor', colorGroup: 'red',
    price: 240, rents: [20, 100, 300, 750, 925, 1100], houseCost: 150, hotelCost: 150,
    mortgageValue: 120, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Yellow ─────────────────────────────────────────────────────────────────
  'dark-matter-field': {
    id: 'dark-matter-field', squareIndex: 26, name: 'Dark Matter Field', colorGroup: 'yellow',
    price: 260, rents: [22, 110, 330, 800, 975, 1150], houseCost: 150, hotelCost: 150,
    mortgageValue: 130, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'supernova-arc': {
    id: 'supernova-arc', squareIndex: 27, name: 'Supernova Arc', colorGroup: 'yellow',
    price: 260, rents: [22, 110, 330, 800, 975, 1150], houseCost: 150, hotelCost: 150,
    mortgageValue: 130, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'cosmic-drift': {
    id: 'cosmic-drift', squareIndex: 29, name: 'Cosmic Drift', colorGroup: 'yellow',
    price: 280, rents: [24, 120, 360, 850, 1025, 1200], houseCost: 150, hotelCost: 150,
    mortgageValue: 140, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Green ──────────────────────────────────────────────────────────────────
  'stardust-colony': {
    id: 'stardust-colony', squareIndex: 31, name: 'Stardust Colony', colorGroup: 'green',
    price: 300, rents: [26, 130, 390, 900, 1100, 1275], houseCost: 200, hotelCost: 200,
    mortgageValue: 150, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'exoplanet-base': {
    id: 'exoplanet-base', squareIndex: 32, name: 'Exoplanet Base', colorGroup: 'green',
    price: 300, rents: [26, 130, 390, 900, 1100, 1275], houseCost: 200, hotelCost: 200,
    mortgageValue: 150, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'gamma-ray-station': {
    id: 'gamma-ray-station', squareIndex: 34, name: 'Gamma Ray Station', colorGroup: 'green',
    price: 320, rents: [28, 150, 450, 1000, 1200, 1400], houseCost: 200, hotelCost: 200,
    mortgageValue: 160, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },

  // ── Dark Blue ──────────────────────────────────────────────────────────────
  'celestial-spire': {
    id: 'celestial-spire', squareIndex: 37, name: 'Celestial Spire', colorGroup: 'dark_blue',
    price: 350, rents: [35, 175, 500, 1100, 1300, 1500], houseCost: 200, hotelCost: 200,
    mortgageValue: 175, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
  'event-horizon': {
    id: 'event-horizon', squareIndex: 39, name: 'Event Horizon', colorGroup: 'dark_blue',
    price: 400, rents: [50, 200, 600, 1400, 1700, 2000], houseCost: 200, hotelCost: 200,
    mortgageValue: 200, ownerId: null, houses: 0, hasHotel: false, isMortgaged: false,
  },
}

// ─── Railroads (4 Warp Gates) ──────────────────────────────────────────────────

export const INITIAL_RAILROADS: Record<string, Railroad> = {
  'vega-warp-gate': {
    id: 'vega-warp-gate', squareIndex: 5, name: 'Vega Warp Gate',
    price: 200, mortgageValue: 100, ownerId: null, isMortgaged: false,
  },
  'rigel-warp-gate': {
    id: 'rigel-warp-gate', squareIndex: 15, name: 'Rigel Warp Gate',
    price: 200, mortgageValue: 100, ownerId: null, isMortgaged: false,
  },
  'antares-warp-gate': {
    id: 'antares-warp-gate', squareIndex: 25, name: 'Antares Warp Gate',
    price: 200, mortgageValue: 100, ownerId: null, isMortgaged: false,
  },
  'proxima-warp-gate': {
    id: 'proxima-warp-gate', squareIndex: 35, name: 'Proxima Warp Gate',
    price: 200, mortgageValue: 100, ownerId: null, isMortgaged: false,
  },
}

// ─── Utilities (2) ────────────────────────────────────────────────────────────

export const INITIAL_UTILITIES: Record<string, Utility> = {
  'quasar-utility': {
    id: 'quasar-utility', squareIndex: 12, name: 'Quasar Utility',
    price: 150, mortgageValue: 75, ownerId: null, isMortgaged: false,
  },
  'tidal-nexus': {
    id: 'tidal-nexus', squareIndex: 28, name: 'Tidal Nexus',
    price: 150, mortgageValue: 75, ownerId: null, isMortgaged: false,
  },
}

// ─── Color Group Membership ────────────────────────────────────────────────────

export const COLOR_GROUPS: Record<string, string[]> = {
  brown: ['void-outpost', 'dust-nebula'],
  light_blue: ['pulsar-ridge', 'titan-crossing', 'nova-station'],
  pink: ['nebula-heights', 'andromeda-rise', 'orion-drift'],
  orange: ['plasma-bay', 'ion-current', 'singularity-point'],
  red: ['crimson-expanse', 'solar-flare', 'photon-corridor'],
  yellow: ['dark-matter-field', 'supernova-arc', 'cosmic-drift'],
  green: ['stardust-colony', 'exoplanet-base', 'gamma-ray-station'],
  dark_blue: ['celestial-spire', 'event-horizon'],
}

// Railroad and utility square indexes for advance-to-nearest logic
export const RAILROAD_INDEXES = [5, 15, 25, 35]
export const UTILITY_INDEXES = [12, 28]
