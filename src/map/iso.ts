// The town is SIZE x SIZE cells of CELL_M meters. Positions are continuous (in cells).
export const GRID_SIZE = 40;
export const CELL_M = 5;
export const TILE_W = 64;
export const TILE_H = 32;
const C = GRID_SIZE / 2;

// Map rotation in 15 degree steps (0-23). It rotates the town itself, not the screen.
let rotSteps = 0;
export function setRotSteps(n: number): void {
  rotSteps = ((n % 24) + 24) % 24;
}
export function getRotSteps(): number {
  return rotSteps;
}
function angle(): number {
  return (rotSteps * Math.PI) / 12;
}

// Town position (cells) -> screen pixels, with the map rotation applied.
export function worldToScreen(u: number, v: number): { x: number; y: number } {
  const a = angle();
  const du = u - C, dv = v - C;
  const u2 = du * Math.cos(a) - dv * Math.sin(a) + C;
  const v2 = du * Math.sin(a) + dv * Math.cos(a) + C;
  return { x: ((u2 - v2) * TILE_W) / 2, y: ((u2 + v2) * TILE_H) / 2 };
}

// Screen pixels -> town position (cells), undoing the map rotation.
export function screenToWorld(x: number, y: number): { u: number; v: number } {
  const a = angle();
  const p = x / (TILE_W / 2), q = y / (TILE_H / 2);
  const u2 = (p + q) / 2, v2 = (q - p) / 2;
  const du = u2 - C, dv = v2 - C;
  return {
    u: du * Math.cos(a) + dv * Math.sin(a) + C,
    v: -du * Math.sin(a) + dv * Math.cos(a) + C,
  };
}

export function inMap(u: number, v: number): boolean {
  return u >= 0 && v >= 0 && u < GRID_SIZE && v < GRID_SIZE;
}
