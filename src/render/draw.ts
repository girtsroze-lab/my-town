import Phaser from "phaser";
import { GRID_SIZE, TILE_W, TILE_H, gridToScreen, toVec } from "../map/iso";
import { KindDef, Zone } from "../buildings/types";
import { Building, Cell, keyOf } from "../world/state";
import { makeRng } from "../core/rng";

type P = { x: number; y: number };
const INK = 0x2a2118;

// Diamond of a grid cell, with a small hand-drawn wobble from a seed.
function cellPoints(col: number, row: number, wobble: number, rng: () => number): P[] {
  const { x, y } = gridToScreen(col, row);
  const j = () => (rng() - 0.5) * wobble;
  return [
    { x: x + j(), y: y + j() },
    { x: x + TILE_W / 2 + j(), y: y + TILE_H / 2 + j() },
    { x: x + j(), y: y + TILE_H + j() },
    { x: x - TILE_W / 2 + j(), y: y + TILE_H / 2 + j() },
  ];
}

const GRASS = [0x7fb56a, 0x72ad60, 0x8bbd74];
export function drawGround(g: Phaser.GameObjects.Graphics): void {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      const rng = makeRng(c * 1000 + r + 7);
      g.fillStyle(GRASS[Math.floor(rng() * GRASS.length)], 1);
      g.fillPoints(cellPoints(c, r, 2, rng).map(toVec), true);
    }
  }
}

const ZONE_COLOR: Record<Zone, number> = {
  residential: 0xf2d16b,
  mixed: 0xe89a5c,
  commercial: 0x6aa8d8,
  industrial: 0x8d8fa0,
  farming: 0xb6d46a,
  mining: 0x9c7a55,
};

export function drawZones(g: Phaser.GameObjects.Graphics, cells: Map<string, Cell>): void {
  for (const [k, cell] of cells) {
    if (!cell.zone) continue;
    const [c, r] = k.split(",").map(Number);
    const rng = makeRng(c * 31 + r * 17 + 3);
    g.fillStyle(ZONE_COLOR[cell.zone], 0.38);
    g.fillPoints(cellPoints(c, r, 3, rng).map(toVec), true);
  }
}

export function drawRoads(g: Phaser.GameObjects.Graphics, cells: Map<string, Cell>): void {
  const roadCells: [number, number][] = [];
  for (const [k, cell] of cells) if (cell.road) roadCells.push(k.split(",").map(Number) as [number, number]);
  const roadSet = new Set(roadCells.map(([c, r]) => keyOf(c, r)));
  const center = (c: number, r: number): P => {
    const s = gridToScreen(c, r);
    return { x: s.x, y: s.y + TILE_H / 2 };
  };
  // Packed dirt under each road cell.
  for (const [c, r] of roadCells) {
    const rng = makeRng(c * 97 + r * 13 + 1);
    g.fillStyle(0xd8c49a, 1);
    g.fillPoints(cellPoints(c, r, 3, rng).map(toVec), true);
  }
  // Soft connections between neighbouring road cells, so paths look organic.
  for (const [c, r] of roadCells) {
    for (const [dc, dr] of [[1, 0], [0, 1]]) {
      if (roadSet.has(keyOf(c + dc, r + dr))) {
        const a = center(c, r), b = center(c + dc, r + dr);
        g.lineStyle(TILE_H * 0.7, 0xd8c49a, 1);
        g.lineBetween(a.x, a.y, b.x, b.y);
      }
    }
  }
}

// Draws a building as a hand-drawn extruded blob with shading and an ink outline.
export function drawBuilding(g: Phaser.GameObjects.Graphics, b: Building, def: KindDef): void {
  const rng = makeRng(b.seed);
  const base = gridToScreen(b.col, b.row);
  const cx = base.x;
  const cy = base.y + TILE_H / 2;
  // Rotation swaps the long axis, which changes the roof ridge.
  const longX = b.rot % 2 === 0;
  const rx = TILE_W * 0.3 * def.size * (longX ? 1.1 : 0.85);
  const ry = TILE_H * 0.3 * def.size * (longX ? 0.85 : 1.1);
  const n = 9;
  const ground: P[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + (rng() - 0.5) * 0.3;
    const rr = 0.85 + rng() * 0.25;
    ground.push({ x: cx + Math.cos(a) * rx * rr, y: cy + Math.sin(a) * ry * rr });
  }
  const h = def.height;
  const top = ground.map((p) => ({ x: p.x, y: p.y - h }));

  // Shadow on the ground.
  g.fillStyle(0x000000, 0.18);
  g.fillPoints(ground.map((p) => ({ x: p.x + 4, y: p.y + 2 })).map(toVec), true);

  // Front walls only (edges facing the viewer), shaded left and right.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = (ground[i].x + ground[j].x) / 2;
    const my = (ground[i].y + ground[j].y) / 2;
    if (my < cy) continue; // back edge, hidden
    const color = mx < cx ? def.wallDark : def.wall;
    g.fillStyle(color, 1);
    g.fillPoints([top[i], top[j], ground[j], ground[i]].map(toVec), true);
    g.lineStyle(1.5, INK, 0.9);
    g.lineBetween(ground[i].x, ground[i].y, ground[j].x, ground[j].y);
  }

  // Roof.
  g.fillStyle(def.roof, 1);
  g.fillPoints(top.map(toVec), true);
  g.lineStyle(1.5, INK, 0.9);
  g.strokePoints(top.map(toVec), true);

  // Ridge line along the long axis.
  g.lineStyle(2, 0xffffff, 0.35);
  if (longX) g.lineBetween(cx - rx * 0.6, cy - h, cx + rx * 0.6, cy - h);
  else g.lineBetween(cx, cy - h - ry * 0.6, cx, cy - h + ry * 0.6);
}

