import Phaser from "phaser";
import { GRID_SIZE, TILE_W, TILE_H, gridToScreen, screenToGrid, toVec } from "./iso";
import { KINDS, Kind, ZONES, Zone, kindDef } from "../buildings/types";
import { drawBuilding, drawGround, drawRoads, drawZones } from "../render/draw";
import { GameState, keyOf } from "../world/state";
import { loadGame, saveGame } from "../save/save";
import { createHud, hudText } from "../ui/hud";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const DRAG_THRESHOLD = 5;
const ROT_STEP = Math.PI / 12; // 15 degrees
const TICK_MS = 3000;

type Mode = { type: "build"; kind: Kind } | { type: "zone" } | { type: "road" };

export class MapScene extends Phaser.Scene {
  private state!: GameState;
  private mode: Mode = { type: "build", kind: "house" };
  private zoneIndex = 0;
  private mapRot = 0;
  private hover: { col: number; row: number } | null = null;

  private groundLayer!: Phaser.GameObjects.Graphics;
  private zoneLayer!: Phaser.GameObjects.Graphics;
  private roadLayer!: Phaser.GameObjects.Graphics;
  private buildingLayer!: Phaser.GameObjects.Graphics;
  private hoverLayer!: Phaser.GameObjects.Graphics;
  private hud!: Phaser.GameObjects.Text;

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
    this.zoneLayer = this.add.graphics();
    this.roadLayer = this.add.graphics();
    this.buildingLayer = this.add.graphics();
    this.hoverLayer = this.add.graphics();

    const saved = loadGame();
    if (saved) {
      this.state = saved.state;
      this.cameras.main.setZoom(saved.cam.zoom);
      this.cameras.main.setScroll(saved.cam.scrollX, saved.cam.scrollY);
      this.mapRot = saved.cam.mapRot;
    } else {
      this.state = GameState.newTown(Math.floor(Math.random() * 1e9));
      const center = gridToScreen(GRID_SIZE / 2, GRID_SIZE / 2);
      this.cameras.main.centerOn(center.x, center.y + TILE_H / 2);
    }
    this.cameras.main.setRotation(this.mapRot);

    this.input.mouse?.disableContextMenu();
    this.hud = createHud(this);

    drawGround(this.groundLayer);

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
      if (this.dragging) this.panBy(p.x - this.lastX, p.y - this.lastY);
      this.lastX = p.x;
      this.lastY = p.y;
    });

    this.input.on("pointerup", (p: Phaser.Input.Pointer) => {
      if (this.dragging) {
        this.persist();
        return;
      }
      const cell = this.cellAt(p);
      if (!cell) return;
      if (p.rightButtonReleased()) this.removeAt(cell.col, cell.row);
      else this.applyAt(cell.col, cell.row);
    });

    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), MIN_ZOOM, MAX_ZOOM));
      this.persist();
    });

    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => this.onKey(e));

    this.time.addEvent({ delay: TICK_MS, loop: true, callback: () => this.onTick() });

    this.redrawAll();
    this.persist();
  }

  // ----- input -----
  private onKey(e: KeyboardEvent): void {
    const k = e.key.toLowerCase();
    if (/^[1-9]$/.test(e.key)) {
      const def = KINDS[Number(e.key) - 1];
      if (def) this.mode = { type: "build", kind: def.kind };
    } else if (k === "z") {
      this.mode = { type: "zone" };
    } else if (k === "t") {
      this.mode = { type: "road" };
    } else if (k === "[" || k === "]") {
      this.zoneIndex = (this.zoneIndex + (k === "]" ? 1 : ZONES.length - 1)) % ZONES.length;
    } else if (k === "r") {
      if (this.hover) {
        this.state.rotate(keyOf(this.hover.col, this.hover.row));
        this.afterEdit();
      }
    } else if (k === "q") {
      this.setMapRot(this.mapRot - ROT_STEP);
    } else if (k === "e") {
      this.setMapRot(this.mapRot + ROT_STEP);
    } else {
      return;
    }
    this.refreshHud();
  }

  private setMapRot(rad: number): void {
    this.mapRot = Phaser.Math.Angle.Wrap(rad);
    this.cameras.main.setRotation(this.mapRot);
    this.persist();
    this.refreshHud();
  }

  // Pan in map-rotated space, so dragging follows the mouse at any angle.
  private panBy(dxScreen: number, dyScreen: number): void {
    const cam = this.cameras.main;
    const cos = Math.cos(-this.mapRot), sin = Math.sin(-this.mapRot);
    const dx = dxScreen * cos - dyScreen * sin;
    const dy = dxScreen * sin + dyScreen * cos;
    cam.scrollX -= dx / cam.zoom;
    cam.scrollY -= dy / cam.zoom;
  }

  private cellAt(p: Phaser.Input.Pointer): { col: number; row: number } | null {
    const world = this.cameras.main.getWorldPoint(p.x, p.y);
    return screenToGrid(world.x, world.y);
  }

  private updateHover(p: Phaser.Input.Pointer): void {
    const cell = this.cellAt(p);
    const same = (cell === null && this.hover === null) ||
      (cell !== null && this.hover !== null && cell.col === this.hover.col && cell.row === this.hover.row);
    if (same) return;
    this.hover = cell;
    this.drawHover();
    this.refreshHud();
  }

  // ----- edits -----
  private applyAt(c: number, r: number): void {
    if (this.mode.type === "build") {
      const err = this.state.canPlace(c, r, this.mode.kind);
      if (err) {
        this.state.note(err);
      } else {
        this.state.placeBuilding(c, r, this.mode.kind);
      }
    } else if (this.mode.type === "zone") {
      const zone: Zone = ZONES[this.zoneIndex];
      if (!this.state.setZone(c, r, zone)) this.state.note("Cannot zone here while a building is there.");
    } else {
      this.state.setRoad(c, r, !this.state.roadAt(c, r));
    }
    this.afterEdit();
  }

  private removeAt(c: number, r: number): void {
    const key = keyOf(c, r);
    if (this.state.buildings.has(key)) {
      this.state.removeBuilding(key);
    } else if (this.state.roadAt(c, r)) {
      this.state.setRoad(c, r, false);
    } else {
      this.state.setZone(c, r, null);
    }
    this.afterEdit();
  }

  private afterEdit(): void {
    this.state.tick();
    this.redrawAll();
    this.refreshHud();
    this.persist();
  }

  private onTick(): void {
    if (this.state.tick()) {
      this.redrawAll();
      this.persist();
    }
    this.refreshHud();
  }

  // ----- drawing -----
  private redrawAll(): void {
    this.zoneLayer.clear();
    this.roadLayer.clear();
    this.buildingLayer.clear();
    drawZones(this.zoneLayer, this.state.cells);
    drawRoads(this.roadLayer, this.state.cells);
    const list = [...this.state.buildings.values()].sort((a, b) => a.col + a.row - (b.col + b.row));
    for (const b of list) drawBuilding(this.buildingLayer, b, kindDef(b.kind));
    this.drawHover();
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

  private hoverDescription(): string {
    if (!this.hover) return "Hover: outside the map";
    const { col, row } = this.hover;
    const k = keyOf(col, row);
    const b = this.state.buildings.get(k);
    const zone = this.state.zoneAt(col, row) ?? "unzoned";
    const road = this.state.roadAt(col, row) ? ", road" : "";
    if (b) return `Hover: ${b.name} (${kindDef(b.kind).label}), zone ${zone}${road}`;
    return `Hover: ${zone} land${road}`;
  }

  private refreshHud(): void {
    const modeLabel =
      this.mode.type === "build" ? `Build ${kindDef(this.mode.kind).label}` : this.mode.type === "zone" ? "Zoning" : "Road";
    this.hud.setText(
      hudText(this.state, {
        mode: modeLabel,
        brush: ZONES[this.zoneIndex],
        rot: Math.round((this.mapRot * 180) / Math.PI),
        hoverText: this.hoverDescription(),
      })
    );
  }

  // ----- saving -----
  private persist(): void {
    saveGame(this.state, this.cameras.main, this.mapRot);
  }
}

