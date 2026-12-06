import Phaser from "phaser";
import { GRID_SIZE, worldToScreen } from "../map/iso";
import { KindDef, Zone } from "../buildings/types";
import { Building, Road } from "../world/state";
import { makeRng } from "../core/rng";

type P = { x: number; y: number };
const toVec = (p: P): Phaser.Math.Vector2 => new Phaser.Math.Vector2(p.x, p.y);

// Corners of a building footprint in town coordinates (cells), with a hand-drawn wobble.
export function footprint(b: Pick<Building, "u" | "v" | "w" | "h" | "rot" | "seed">): P[] {
  const rng = makeRng(b.seed);
  const a = (b.rot * Math.PI) / 180;
  const local: P[] = [
    { x: -b.w / 2, y: -b.h / 2 },
    { x: 0, y: -b.h / 2 - 0.08 },
    { x: b.w / 2, y: -b.h / 2 },
    { x: b.w / 2 + 0.06, y: 0 },
    { x: b.w / 2, y: b.h / 2 },
    { x: 0, y: b.h / 2 + 0.06 },
    { x: -b.w / 2, y: b.h / 2 },
    { x: -b.w / 2 - 0.06, y: 0 },
  ];
  return local.map((p) => {
    const lx = p.x + (rng() - 0.5) * 0.12;
    const ly = p.y + (rng() - 0.5) * 0.12;
    return {
      x: b.u + lx * Math.cos(a) - ly * Math.sin(a),
      y: b.v + lx * Math.sin(a) + ly * Math.cos(a),
    };
  });
}

export function drawGround(g: Phaser.GameObjects.Graphics): void {
  const corners = [
    worldToScreen(0, 0),
    worldToScreen(GRID_SIZE, 0),
    worldToScreen(GRID_SIZE, GRID_SIZE),
    worldToScreen(0, GRID_SIZE),
  ];
  g.fillStyle(0x7fb56a, 1);
  g.fillPoints(corners.map(toVec), true);
  // Soft darker and lighter patches so the ground isn't flat.
  const rng = makeRng(99);
  for (let i = 0; i < 70; i++) {
    const cu = rng() * GRID_SIZE, cv = rng() * GRID_SIZE;
    const rad = 1.5 + rng() * 3;
    const pts: P[] = [];
    for (let k = 0; k < 9; k++) {
      const a = (k / 9) * Math.PI * 2;
      const rr = rad * (0.8 + rng() * 0.4);
      pts.push(worldToScreen(cu + Math.cos(a) * rr, cv + Math.sin(a) * rr));
    }
    g.fillStyle(i % 2 ? 0x6aa55c : 0x8cc37a, 0.5);
    g.fillPoints(pts.map(toVec), true);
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

// Zones are soft washes, not squares.
export function drawZones(g: Phaser.GameObjects.Graphics, zones: Map<string, Zone>): void {
  for (const [k, zone] of zones) {
    const [c, r] = k.split(",").map(Number);
    const rng = makeRng(c * 31 + r * 17 + 3);
    const pts: P[] = [];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const rr = 0.8 + rng() * 0.3;
      pts.push(worldToScreen(c + 0.5 + Math.cos(a) * rr, r + 0.5 + Math.sin(a) * rr));
    }
    g.fillStyle(ZONE_COLOR[zone], 0.4);
    g.fillPoints(pts.map(toVec), true);
  }
}

// Roads are smooth curves through their points.
export function drawRoads(g: Phaser.GameObjects.Graphics, roads: Road[]): void {
  for (const road of roads) {
    const smooth = catmull(road.pts);
    const screen = smooth.map(([u, v]) => worldToScreen(u, v));
    strokePath(g, screen, 8, 0x9c8a66, 0.9);
    strokePath(g, screen, 5.5, 0xdccba0, 1);
  }
}

function strokePath(g: Phaser.GameObjects.Graphics, pts: P[], width: number, color: number, alpha: number): void {
  g.lineStyle(width, color, alpha);
  g.beginPath();
  g.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length; i++) g.lineTo(pts[i].x, pts[i].y);
  g.strokePath();
}

function catmull(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const out: [number, number][] = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    for (let s = 0; s < 4; s++) {
      const t = s / 4, t2 = t * t, t3 = t2 * t;
      const f = (a: number, b: number, c: number, d: number) =>
        0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
}

// A building is a hand-drawn block: walls shaded left and right, roof on top, ink outline.
export function drawBuilding(g: Phaser.GameObjects.Graphics, b: Building, def: KindDef): void {
  const base = footprint(b).map((p) => worldToScreen(p.x, p.y));
  const n = base.length;
  const cx = base.reduce((s, p) => s + p.x, 0) / n;
  const cy = base.reduce((s, p) => s + p.y, 0) / n;
  const h = def.height;
  const top = base.map((p) => ({ x: p.x, y: p.y - h }));
  const ink = 0x2a2118;

  // Shadow.
  g.fillStyle(0x000000, 0.2);
  g.fillPoints(base.map((p) => ({ x: p.x + 5, y: p.y + 3 })).map(toVec), true);

  // Walls facing the viewer.
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const mx = (base[i].x + base[j].x) / 2;
    const my = (base[i].y + base[j].y) / 2;
    if (my < cy) continue;
    g.fillStyle(mx < cx ? def.wallDark : def.wall, 1);
    g.fillPoints([top[i], top[j], base[j], base[i]].map(toVec), true);
    g.lineStyle(1.5, ink, 0.9);
    g.lineBetween(base[i].x, base[i].y, base[j].x, base[j].y);
  }

  // Roof.
  g.fillStyle(def.roof, 1);
  g.fillPoints(top.map(toVec), true);
  g.lineStyle(1.5, ink, 0.9);
  g.strokePoints(top.map(toVec), true);

  // Ridge along the long side of the footprint.
  const a = (b.rot * Math.PI) / 180;
  const long = b.w >= b.h;
  const half = (long ? b.w : b.h) * 0.3;
  const dir = long ? [Math.cos(a), Math.sin(a)] : [-Math.sin(a), Math.cos(a)];
  const r1 = worldToScreen(b.u - dir[0] * half, b.v - dir[1] * half);
  const r2 = worldToScreen(b.u + dir[0] * half, b.v + dir[1] * half);
  g.lineStyle(2, 0xffffff, 0.35);
  g.lineBetween(r1.x, r1.y - h, r2.x, r2.y - h);
}

// Footprint preview for the cursor.
export function drawGhost(g: Phaser.GameObjects.Graphics, b: Pick<Building, "u" | "v" | "w" | "h" | "rot" | "seed">, ok: boolean): void {
  const pts = footprint(b).map((p) => worldToScreen(p.x, p.y));
  g.fillStyle(ok ? 0xffffff : 0xff5555, 0.3);
  g.fillPoints(pts.map(toVec), true);
  g.lineStyle(2, ok ? 0xffffff : 0xff5555, 0.9);
  g.strokePoints(pts.map(toVec), true);
}

