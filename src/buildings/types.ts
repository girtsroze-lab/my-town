// Building definitions. Each type has one visual style. Footprint is 1x1 for now.
export type BuildingKind = "house" | "shop" | "office" | "factory" | "farm" | "town_hall";

export interface BuildingType {
  kind: BuildingKind;
  label: string;
  height: number; // visual height in pixels
  top: number;    // roof color
  left: number;   // left wall color
  right: number;  // right wall color
}

export const BUILDING_TYPES: BuildingType[] = [
  { kind: "house", label: "House", height: 18, top: 0xe07a5f, left: 0xb85c44, right: 0xcf6b52 },
  { kind: "shop", label: "Shop", height: 26, top: 0x3d85c6, left: 0x2b6399, right: 0x3577b2 },
  { kind: "office", label: "Office", height: 44, top: 0x8e7cc3, left: 0x6e5fa5, right: 0x7f6eb5 },
  { kind: "factory", label: "Factory", height: 30, top: 0x9aa0a6, left: 0x6f757b, right: 0x81878d },
  { kind: "farm", label: "Farm", height: 10, top: 0xf1c232, left: 0xc9a02a, right: 0xd9b02e },
  { kind: "town_hall", label: "Town hall", height: 40, top: 0xffd966, left: 0xd9b84a, right: 0xe6c556 },
];

export function typeByKind(kind: BuildingKind): BuildingType {
  const t = BUILDING_TYPES.find((b) => b.kind === kind);
  if (!t) throw new Error(`Unknown building kind: ${kind}`);
  return t;
}
