import Phaser from "phaser";
import { GRID_SIZE, TILE_W, TILE_H, gridToScreen, screenToGrid, toVec } from "./iso";
import { BUILDING_TYPES, BuildingKind, typeByKind } from "../buildings/types";
import { drawBuilding } from "../buildings/draw";
import { SaveData, loadGame, saveGame } from "../save/save";
import { createHud } from "../ui/hud";

const MIN_ZOOM = 0.4;
const MAX_ZOOM = 3;
const DRAG_THRESHOLD = 5;
const GROUND = "ground";

interface Building {
  kind: BuildingKind;
  rot: number;
}

export class MapScene extends Phaser.Scene {
  // Ground tiles by "col,row". Buildings by "col,row" (a building needs ground under it).
  private tiles = new Set<string>();
  private buildings = new Map<string, Building>();

  private groundLayer!: Phaser.GameObjects.Graphics;
  private buildingLayer!: Phaser.GameObjects.Graphics;
  private hoverLayer!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;

  private mode: string = GROUND; // "ground" or a BuildingKind
  private hover: { col: number; row: number } | null = null;

  private downX = 0;
  private downY = 0;
  private lastX = 0;
  private lastY = 0;
  private dragging = false;

  constructor() {
    super("MapScene");
  }

  create(): void {
    this.groundLayer = this.add.graphics();
    this.buildingLayer = this.add.graphics();
    this.hoverLayer = this.add.graphics();

    const saved = loadGame();
    if (saved) {
      this.tiles = new Set(saved.tiles);
      this.buildings = new Map(
        saved.buildings.map((b) => [`${b.c},${b.r}`, { kind: b.kind as BuildingKind, rot: b.rot }])
      );
      this.cameras.main.setZoom(saved.zoom);
      this.cameras.main.setScroll(saved.scrollX, saved.scrollY);
    } else {
      const center = gridToScreen(GRID_SIZE / 2, GRID_SIZE / 2);
      this.cameras.main.centerOn(center.x, center.y);
    }

    this.input.mouse?.disableContextMenu();
    this.hud = createHud(this, this.mode);

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => {
      this.downX = p.x;
      this.downY = p.y;
      this.lastX = p.x;
      this.lastY = p.y;
      this.dragging = false;
    });

    this.input.on("pointermove", (p: Phaser.Input.Pointer) => {
      this.updateHover(p);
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
      if (this.dragging) {
        this.persist();
        return;
      }
      const cell = this.cellAt(p);
      if (!cell) return;
      if (p.rightButtonReleased()) {
        this.removeAt(cell.col, cell.row);
      } else {
        this.placeAt(cell.col, cell.row);
      }
    });

    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), MIN_ZOOM, MAX_ZOOM));
      this.persist();
    });

    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === "g") {
        this.setMode(GROUND);
      } else if (/^[1-9]$/.test(e.key)) {
        const t = BUILDING_TYPES[Number(e.key) - 1];
        if (t) this.setMode(t.kind);
      } else if (e.key.toLowerCase() === "r") {
        this.rotateHover();
      }
    });

    this.redrawAll();
  }

  private setMode(mode: string): void {
    this.mode = mode;
    this.hud.setText(this.hudText());
  }

  private hudText(): string {
    const modeLabel = this.mode === GROUND ? "Ground" : typeByKind(this.mode as BuildingKind).label;
    const keys = BUILDING_TYPES.map((b, i) => `${i + 1}: ${b.label}`).join("   ");
    return `Mode: ${modeLabel}\n${keys}\nG: ground   Left click: place   Right click: remove   R: rotate   Drag: pan   Wheel: zoom`;
  }

  // Converts a pointer position to a grid cell, accounting for camera pan and zoom.
  private cellAt(p: Phaser.Input.Pointer): { col: number; row: number } | null {
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    return screenToGrid(world.x, world.y);
  }

  private updateHover(p: Phaser.Input.Pointer): void {
    const cell = this.cellAt(p);
    const changed =
      (cell === null) !== (this.hover === null) ||
      (cell && this.hover && (cell.col !== this.hover.col || cell.row !== this.hover.row));
    if (!changed) return;
    this.hover = cell;
    this.drawHover();
  }

  private placeAt(col: number, row: number): void {
    const key = `${col},${row}`;
    if (this.mode === GROUND) {
      if (this.tiles.has(key)) return;
      this.tiles.add(key);
    } else {
      if (!this.tiles.has(key) || this.buildings.has(key)) return;
      this.buildings.set(key, { kind: this.mode as BuildingKind, rot: 0 });
    }
    this.redrawAll();
    this.persist();
  }

  private removeAt(col: number, row: number): void {
    const key = `${col},${row}`;
    if (this.buildings.has(key)) {
      this.buildings.delete(key);
    } else if (this.tiles.has(key)) {
      this.tiles.delete(key);
    } else {
      return;
    }
    this.redrawAll();
    this.persist();
  }

  private rotateHover(): void {
    if (!this.hover) return;
    const b = this.buildings.get(`${this.hover.col},${this.hover.row}`);
    if (!b) return;
    b.rot = (b.rot + 1) % 4;
    this.redrawAll();
    this.persist();
  }

  private persist(): void {
    const cam = this.cameras.main;
    const data: SaveData = {
      v: 1,
      tiles: [...this.tiles],
      buildings: [...this.buildings.entries()].map(([key, b]) => {
        const [c, r] = key.split(",").map(Number);
        return { c, r, kind: b.kind, rot: b.rot };
      }),
      zoom: cam.zoom,
      scrollX: cam.scrollX,
      scrollY: cam.scrollY,
    };
    saveGame(data);
  }

  private redrawAll(): void {
    this.groundLayer.clear();
    this.buildingLayer.clear();

    for (let row = 0; row < GRID_SIZE; row++) {
      for (let col = 0; col < GRID_SIZE; col++) {
        if (this.tiles.has(`${col},${row}`)) this.drawGround(col, row);
      }
    }
    // Draw buildings after all ground so they are never hidden by a neighbor's tile.
    // Back-to-front order: smaller col+row first.
    const sorted = [...this.buildings.entries()].sort((a, b) => {
      const [ac, ar] = a[0].split(",").map(Number);
      const [bc, br] = b[0].split(",").map(Number);
      return ac + ar - (bc + br);
    });
    for (const [key, b] of sorted) {
      const [c, r] = key.split(",").map(Number);
      drawBuilding(this.buildingLayer, c, r, typeByKind(b.kind), b.rot);
    }
    this.drawHover();
  }

  private drawGround(col: number, row: number): void {
    const { x, y } = gridToScreen(col, row);
    const pts = [
      { x, y },
      { x: x + TILE_W / 2, y: y + TILE_H / 2 },
      { x, y: y + TILE_H },
      { x: x - TILE_W / 2, y: y + TILE_H / 2 },
    ];
    this.groundLayer.fillStyle(0x6fbf5a, 1);
    this.groundLayer.lineStyle(1, 0x4f8f3a, 0.6);
    this.groundLayer.fillPoints(pts.map(toVec), true);
    this.groundLayer.strokePoints(pts.map(toVec), true);
  }

  private drawHover(): void {
    this.hoverLayer.clear();
    if (!this.hover) return;
    const { x, y } = gridToScreen(this.hover.col, this.hover.row);
    const pts = [
      { x, y },
      { x: x + TILE_W / 2, y: y + TILE_H / 2 },
      { x, y: y + TILE_H },
      { x: x - TILE_W / 2, y: y + TILE_H / 2 },
    ];
    this.hoverLayer.lineStyle(2, 0xffffff, 0.9);
    this.hoverLayer.strokePoints(pts.map(toVec), true);
  }
}
