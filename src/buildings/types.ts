export type Zone = "residential" | "mixed" | "commercial" | "industrial" | "farming" | "mining";
export const ZONES: Zone[] = ["residential", "mixed", "commercial", "industrial", "farming", "mining"];

export type Kind =
  | "house"
  | "mixed"
  | "shop"
  | "workshop"
  | "farm"
  | "woodcutter"
  | "sawmill"
  | "mine"
  | "townhall";

export interface KindDef {
  kind: Kind;
  label: string;
  zone: Zone | "any";
  beds: number;      // people who live here (owner and family for mixed and farm)
  business: boolean; // owner plus 1-3 workers
  names: string[];
  w: number;         // footprint width in meters (varies a little per building)
  h: number;         // footprint depth in meters
  height: number;    // wall height in px
  wall: number;
  wallDark: number;
  roof: number;
}

export const KINDS: KindDef[] = [
  { kind: "house", label: "House", zone: "residential", beds: 3, business: false, names: ["House"], w: 7, h: 6, height: 14, wall: 0xf1e3c4, wallDark: 0xd3c19c, roof: 0xa8553e },
  { kind: "mixed", label: "Shop & flat", zone: "mixed", beds: 3, business: true, names: ["Bakery", "Tailor", "Shoemaker"], w: 13, h: 9, height: 26, wall: 0xe9d2a6, wallDark: 0xc7ae7e, roof: 0x7a4a33 },
  { kind: "shop", label: "Shop", zone: "commercial", beds: 0, business: true, names: ["Pharmacy", "General store", "Bakery"], w: 12, h: 10, height: 22, wall: 0xdfe6e0, wallDark: 0xb5c0b8, roof: 0x3f6a86 },
  { kind: "workshop", label: "Workshop", zone: "industrial", beds: 0, business: true, names: ["Carpenter", "Blacksmith", "Cooperage"], w: 18, h: 12, height: 18, wall: 0xc9c2b8, wallDark: 0xa39c92, roof: 0x5b5f66 },
  { kind: "farm", label: "Farm", zone: "farming", beds: 3, business: false, names: ["Farm"], w: 30, h: 22, height: 12, wall: 0xf4ecd8, wallDark: 0xd8cdb0, roof: 0x9b6a3a },
  { kind: "woodcutter", label: "Wood cutter", zone: "mining", beds: 0, business: true, names: ["Wood cutting"], w: 10, h: 8, height: 10, wall: 0xb08a5c, wallDark: 0x8a6a43, roof: 0x5d4a33 },
  { kind: "sawmill", label: "Sawmill", zone: "mining", beds: 0, business: true, names: ["Sawmill"], w: 24, h: 14, height: 16, wall: 0xc2a06f, wallDark: 0x96794d, roof: 0x4d3d2a },
  { kind: "mine", label: "Iron mine", zone: "mining", beds: 0, business: true, names: ["Iron mine"], w: 20, h: 16, height: 14, wall: 0x7d7770, wallDark: 0x5b5651, roof: 0x3d3a37 },
  { kind: "townhall", label: "Town hall", zone: "any", beds: 0, business: false, names: ["Municipality"], w: 28, h: 18, height: 36, wall: 0xf7f0dc, wallDark: 0xd9cfb1, roof: 0x8c3b2e },
];

export function kindDef(kind: Kind): KindDef {
  const d = KINDS.find((k) => k.kind === kind);
  if (!d) throw new Error(`Unknown kind ${kind}`);
  return d;
}
