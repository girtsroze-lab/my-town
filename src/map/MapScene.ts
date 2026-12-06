import Phaser from "phaser";
import { GRID_SIZE, TILE_W, TILE_H, gridToScreen, screenToGrid } from "./iso";

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;
const DRAG_THRESHOLD = 5;

export class MapScene extends Phaser.Scene {
  private tiles = new Set<string>();
  private layer!: Phaser.GameObjects.Graphics;
  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragging = false;

  constructor() {
    super("MapScene");
  }

  create(): void {
    this.layer = this.add.graphics();

    // Start with the map centered on screen.
    const center = gridToScreen(GRID_SIZE / 2, GRID_SIZE / 2);
    this.cameras.main.centerOn(center.x, center.y);

    this.input.mouse?.disableContextMenu();

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      this.downX = p.x;
      this.downY = p.y;
      this.lastX = p.x;
      this.lastY = p.y;
      this.dragging = false;
    });

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      if (!p.isDown) return;
      if (!this.dragging && Phaser.Math.Distance.Between(this.downX, this.downY, p.x, p.y) > DRAG_THRESHOLD) {
        this.dragging = true;
      }
      if (this.dragging) {
        const cam = this.cameras.main;
        cam.scrollX -= (p.x - this.lastX) / cam.zoom;
        cam.scrollY -= (p.y - this.lastY) / cam.zoom;
        this.lastX = p.x;
        this.lastY = p.y;
      }
    });

    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.dragging) return;
      const cell = this.cellAt(p);
      if (!cell) return;
      const key = `${cell.col},${cell.row}`;
      if (p.rightButtonReleased()) {
        this.tiles.delete(key);
      } else {
        this.tiles.add(key);
      }
      this.redraw();
    });

    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      const next = Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), MIN_ZOOM, MAX_ZOOM);
      cam.setZoom(next);
    });

    this.add
      .text(16, 16, "Drag: pan   Wheel: zoom   Left click: place tile   Right click: remove", {
        color: "#ffffff",
        fontSize: "14px",
      })
      .setScrollFactor(0);

    this.redraw();
  }

  // Converts a pointer position to a grid cell, accounting for camera pan and zoom.
  private cellAt(p: Phaser.Input.Pointer): { col: number; row: number } | null {
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    return screenToGrid(world.x, world.y);
  }

  private redraw(): void {
    this.layer.clear();
    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        const filled = this.tiles.has(`${col},${row}`);
        this.drawTile(col, row, filled);
      }
    }
  }

  private drawTile(col: number, row: number, filled: boolean): void {
    const { x, y } = gridToScreen(col, row);
    const points = [
      new Phaser.Math.Vector2(x, y),
      new Phaser.Math.Vector2(x + TILE_W / 2, y + TILE_H / 2),
      new Phaser.Math.Vector2(x, y + TILE_H),
      new Phaser.Math.Vector2(x - TILE_W / 2, y + TILE_H / 2),
    ];
    this.layer.fillStyle(filled ? 0x6fbf5a : 0x2f4a33, 1);
    this.layer.lineStyle(1, 0x1d2b1f, 0.6);
    this.layer.fillPoints(points, true);
    this.layer.strokePoints(points, true);
  }
}
