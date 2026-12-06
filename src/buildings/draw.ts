import Phaser from "phaser";
import { TILE_W, TILE_H, gridToScreen, toVec } from "../map/iso";
import { BuildingType } from "./types";

// Draws one building as a small box on its grid cell.
// rot (0-3) moves the roof ridge direction, so a rotation is visible.
export function drawBuilding(
  g: Phaser.GameObjects.Graphics,
  col: number,
  row: number,
  type: BuildingType,
  rot: number
): void {
  const { x, y } = gridToScreen(col, row);
  const h = type.height;
  const hw = TILE_W / 2;
  const hh = TILE_H / 2;

  // Roof corners (raised by h).
  const T = { x: x, y: y - h };
  const R = { x: x + hw, y: y + hh - h };
  const B = { x: x, y: y + TILE_H - h };
  const L = { x: x - hw, y: y + hh - h };
  // Ground corners.
  const bR = { x: x + hw, y: y + hh };
  const bB = { x: x, y: y + TILE_H };
  const bL = { x: x - hw, y: y + hh };

  // Left wall, right wall, roof.
  g.fillStyle(type.left, 1);
  g.fillPoints([L, B, bB, bL].map(toVec), true);
  g.fillStyle(type.right, 1);
  g.fillPoints([R, B, bB, bR].map(toVec), true);
  g.fillStyle(type.top, 1);
  g.fillPoints([T, R, B, L].map(toVec), true);

  // Ridge line on the roof, from one edge to the opposite edge.
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => ({
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
  });
  const TL = mid(T, L);
  const TR = mid(T, R);
  const BR = mid(B, R);
  const BL = mid(B, L);
  const ridge: [{ x: number; y: number }, { x: number; y: number }] =
    rot % 4 === 0 ? [TL, BR] : rot % 4 === 1 ? [TR, BL] : rot % 4 === 2 ? [BR, TL] : [BL, TR];
  g.lineStyle(2, 0xffffff, 0.7);
  g.lineBetween(ridge[0].x, ridge[0].y, ridge[1].x, ridge[1].y);
  g.fillStyle(0xffffff, 0.9);
  g.fillCircle(ridge[0].x, ridge[0].y, 2.5);
}
