// Single source of truth for the board's properties.
// Same names/prices as the Figma "Properties" page. Your game can import this too.

export type Property = { name: string; price: number; rent: number };
export type ColorGroup = { id: string; name: string; color: string; properties: Property[] };

// Classic Monopoly rent is roughly price/10 - 2 at base level; we approximate it here.
const p = (name: string, price: number): Property => ({
  name,
  price,
  rent: Math.max(2, Math.round(price / 10 - 2)),
});

export const GROUPS: ColorGroup[] = [
  { id: "asteroid", name: "Asteroid Belt", color: "#B07A52", properties: [p("Void Outpost", 60), p("Dust Colony", 60)] },
  { id: "ice", name: "Ice Moons", color: "#7FD6FF", properties: [p("Europa Station", 100), p("Titan Dock", 100), p("Enceladus Rift", 120)] },
  { id: "nebula", name: "Nebula Row", color: "#FF4FD8", properties: [p("Orion Gardens", 140), p("Crab Lounge", 140), p("Helix Plaza", 160)] },
  { id: "solar", name: "Solar Flares", color: "#FF8A3D", properties: [p("Corona Market", 180), p("Sunspot Arcade", 180), p("Flare District", 200)] },
  { id: "red", name: "Red Giants", color: "#FF4B5C", properties: [p("Betelgeuse Ave", 220), p("Antares Strip", 220), p("Aldebaran Heights", 240)] },
  { id: "gold", name: "Gold Stars", color: "#FFC56B", properties: [p("Polaris Tower", 260), p("Sirius Boulevard", 260), p("Vega Gardens", 280)] },
  { id: "gas", name: "Gas Giants", color: "#3DDC97", properties: [p("Jovian Ring", 300), p("Saturn Terrace", 300), p("Neptune Deep", 320)] },
  { id: "deep", name: "Deep Space", color: "#6C63FF", properties: [p("Event Horizon", 350), p("Singularity", 400)] },
];

// Non-color properties: "railroads" become Warp Gates, "utilities" become reactors.
export const SPECIALS = [
  { name: "Alpha Warp Gate", price: 200, kind: "Warp Gate" },
  { name: "Beta Warp Gate", price: 200, kind: "Warp Gate" },
  { name: "Gamma Warp Gate", price: 200, kind: "Warp Gate" },
  { name: "Omega Warp Gate", price: 200, kind: "Warp Gate" },
  { name: "Plasma Core", price: 150, kind: "Reactor" },
  { name: "Dark Matter Reactor", price: 150, kind: "Reactor" },
];

// Flattened list with the group color attached — handy for grids and marquees.
export const ALL_PROPERTIES = GROUPS.flatMap((g) =>
  g.properties.map((prop) => ({ ...prop, group: g.name, groupId: g.id, color: g.color }))
);
