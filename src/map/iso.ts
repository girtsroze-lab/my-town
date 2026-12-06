import Phaser from "phaser";

// Isometric grid math. Tiles are diamonds TILE_W wide and TILE_H tall.
export const GRID_SIZE = 40;
export const TILE_W = 64;
export const TILE_H = 32;

export function gridToScreen(col: number, row: number): { x: number; y: number } {
  return {
    x: ((col - row) * TILE_W) / 2,
    y: ((col + row) * TILE_H) / 2,
  };
}

// Returns the grid cell under a screen point, or null if outside the map.
export function screenToGrid(x: number, y: number): { col: number; row: number } | null {
  const a = x / (TILE_W / 2);
  const b = y / (TILE_H / 2);
  const col = Math.floor((a + b) / 2);
  const row = Math.floor((b - a) / 2);
  if (col < 0 || row < 0 || col >= GRID_SIZE || row >= GRID_SIZE) return null;
  return { col, row };
}

// Converts a plain point to a Phaser vector for drawing calls.
export function toVec(p: { x: number; y: number }): Phaser.Math.Vector2 {
  return new Phaser.Math.Vector2(p.x, p.y);
}
