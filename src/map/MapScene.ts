import Phaser from "phaser";
import { worldToScreen, screenToWorld, inMap, setRotSteps, getRotSteps, GRID_SIZE } from "./iso";
import { KINDS, Kind, ZONES, Zone, kindDef } from "../buildings/types";
import { drawBuilding, drawGhost, drawGround, drawRoads, drawZones } from "../render/draw";
import { GameState, cellKey } from "../world/state";
import { loadGame, saveGame } from "../save/save";
import { createHud, hudText } from "../ui/hud";

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 2.5;
const DRAG_THRESHOLD = 5;
const TICK_MS = 3000;
const ROAD_STEP = 0.35; // cells between road points while drawing

type Mode = { type: "build"; kind: Kind } | { type: "zone" } | { type: "road" };

export class MapScene extends Phaser.Scene {
  private state!: GameState;
  private mode: Mode = { type: "build", kind: "house" };
  private zoneIndex = 0;
  private hover: { u: number; v: number } | null = null;
  private drawingRoad: [number, number][] | null = null;
  private spaceDown = false;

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
  private painting = false;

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
    } else {
      this.state = GameState.newTown(Math.floor(Math.random() * 1e9));
      const c = worldToScreen(GRID_SIZE / 2, GRID_SIZE / 2);
      this.cameras.main.centerOn(c.x, c.y);
    }

    this.input.mouse?.disableContextMenu();
    this.hud = createHud(this);
    drawGround(this.groundLayer);

    this.input.on("pointerdown", (p: Phaser.Input.Pointer) => this.onDown(p));
    this.input.on("pointermove", (p: Phaser.Input.Pointer) => this.onMove(p));
    this.input.on("pointerup", (p: Phaser.Input.Pointer) => this.onUp(p));
    this.input.on("wheel", (_p: Phaser.Input.Pointer, _o: unknown, _dx: number, dy: number) => {
      const cam = this.cameras.main;
      cam.setZoom(Phaser.Math.Clamp(cam.zoom * (dy > 0 ? 0.9 : 1.1), MIN_ZOOM, MAX_ZOOM));
      this.persist();
    });
    this.input.keyboard?.on("keydown", (e: KeyboardEvent) => this.onKey(e, true));
    this.input.keyboard?.on("keyup", (e: KeyboardEvent) => this.onKey(e, false));

    this.time.addEvent({ delay: TICK_MS, loop: true, callback: () => this.onTick() });

    this.redrawAll();
    this.refreshHud();
    this.persist();
  }

  // ----- input -----
  private pointerUv(p: Phaser.Input.Pointer): { u: number; v: number } {
    const w = this.cameras.main.getWorldPoint(p.x, p.y);
    return screenToWorld(w.x, w.y);
  }

  private onDown(p: Phaser.Input.Pointer): void {
    this.downX = p.x;
    this.downY = p.y;
    this.lastX = p.x;
    this.lastY = p.y;
    this.dragging = false;
    const uv = this.pointerUv(p);
    if (this.spaceDown) return;
    if (this.mode.type === "zone") {
      this.painting = true;
      this.paintAt(uv.u, uv.v, p.rightButtonDown());
    } else if (this.mode.type === "road" && p.leftButtonDown()) {
      this.drawingRoad = [[uv.u, uv.v]];
    }
  }

  private onMove(p: Phaser.Input.Pointer): void {
    const uv = this.pointerUv(p);
    this.hover = inMap(uv.u, uv.v) ? uv : null;
    this.drawHover();
    if (!p.isDown) return;
    const moved = Phaser.Math.Distance.Between(this.downX, this.downY, p.x, p.y) > DRAG_THRESHOLD;
    if (this.spaceDown || (this.mode.type === "build" && moved)) {
      this.dragging = true;
      const cam = this.cameras.main;
      cam.scrollX -= (p.x - this.lastX) / cam.zoom;
      cam.scrollY -= (p.y - this.lastY) / cam.zoom;
    } else if (this.painting && this.mode.type === "zone") {
      this.paintAt(uv.u, uv.v, p.rightButtonDown());
    } else if (this.drawingRoad) {
      const last = this.drawingRoad[this.drawingRoad.length - 1];
      if (Math.hypot(uv.u - last[0], uv.v - last[1]) >= ROAD_STEP) this.drawingRoad.push([uv.u, uv.v]);
      this.redrawRoadsPreview();
    }
    this.lastX = p.x;
    this.lastY = p.y;
    this.refreshHud();
  }

  private onUp(p: Phaser.Input.Pointer): void {
    const uv = this.pointerUv(p);
    if (this.painting) {
      this.painting = false;
      this.persist();
      return;
    }
    if (this.drawingRoad) {
      const pts = this.drawingRoad;
      this.drawingRoad = null;
      if (!this.state.addRoad(pts)) this.state.note("A road can't run through a building.");
      this.afterEdit();
      return;
    }
    if (this.dragging) {
      this.dragging = false;
      this.persist();
      return;
    }
    if (this.spaceDown || !inMap(uv.u, uv.v)) return;
    if (p.rightButtonReleased()) this.removeAt(uv.u, uv.v);
    else if (this.mode.type === "build") this.placeAt(uv.u, uv.v);
    this.afterEdit();
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (e.code === "Space") {
      this.spaceDown = down;
      e.preventDefault();
      return;
    }
    if (!down) return;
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
        const b = this.state.buildingAt(this.hover.u, this.hover.v);
        if (b) this.state.rotateBuilding(b.key);
        this.afterEdit();
      }
    } else if (k === "q" || k === "e") {
      setRotSteps(getRotSteps() + (k === "e" ? 1 : -1));
      this.redrawAll();
      this.persist();
    } else {
      return;
    }
    this.refreshHud();
  }

  // ----- edits -----
  private placeAt(u: number, v: number): void {
    if (this.mode.type !== "build") return;
    const err = this.state.canPlace(u, v, this.mode.kind);
    if (err) this.state.note(err);
    else this.state.placeBuilding(u, v, this.mode.kind);
  }

  private paintAt(u: number, v: number, clear: boolean): void {
    if (!inMap(u, v)) return;
    const c = Math.floor(u), r = Math.floor(v);
    if (clear) {
      if (this.state.buildingAt(u, v)) return;
      this.state.setZoneCell(c, r, null);
    } else {
      const zone: Zone = ZONES[this.zoneIndex];
      if (this.state.zones.get(cellKey(c, r)) === zone) return;
      this.state.setZoneCell(c, r, zone);
    }
    this.redrawAll();
  }

  private removeAt(u: number, v: number): void {
    const b = this.state.buildingAt(u, v);
    if (b) {
      this.state.removeBuilding(b.key);
    } else if (!this.state.removeRoadNear(u, v, 0.6)) {
      this.state.setZoneCell(Math.floor(u), Math.floor(v), null);
    }
  }

  private afterEdit(): void {
    this.state.tick();
    this.redrawAll();
    this.refreshHud();
    this.persist();
  }

  private onTick(): void {
    if (this.state.tick()) this.redrawAll();
    this.refreshHud();
    this.persist();
  }

  // ----- drawing -----
  private redrawAll(): void {
    this.zoneLayer.clear();
    this.roadLayer.clear();
    this.buildingLayer.clear();
    drawZones(this.zoneLayer, this.state.zones);
    drawRoads(this.roadLayer, this.state.roads);
    // Back to front, so nearer buildings overlap farther ones.
    const list = [...this.state.buildings.values()].sort((a, b) => a.u + a.v - (b.u + b.v));
    for (const b of list) drawBuilding(this.buildingLayer, b, kindDef(b.kind));
    this.drawHover();
  }

  private redrawRoadsPreview(): void {
    this.roadLayer.clear();
    drawRoads(this.roadLayer, this.state.roads);
    if (this.drawingRoad && this.drawingRoad.length > 1) drawRoads(this.roadLayer, [{ pts: this.drawingRoad }]);
  }

  private drawHover(): void {
    this.hoverLayer.clear();
    if (!this.hover) return;
    if (this.mode.type === "build") {
      const def = kindDef(this.mode.kind);
      const ghost = {
        u: this.hover.u,
        v: this.hover.v,
        w: def.w / 5,
        h: def.h / 5,
        rot: 0,
        seed: 42,
      };
      const ok = this.state.canPlace(this.hover.u, this.hover.v, this.mode.kind) === null;
      drawGhost(this.hoverLayer, ghost, ok);
    } else {
      const p = worldToScreen(this.hover.u, this.hover.v);
      this.hoverLayer.lineStyle(2, 0xffffff, 0.9);
      this.hoverLayer.strokeCircle(p.x, p.y, 6);
    }
  }

  private hoverDescription(): string {
    if (!this.hover) return "Hover: outside the map";
    const { u, v } = this.hover;
    const zone = this.state.zoneAt(u, v) ?? "unzoned";
    const b = this.state.buildingAt(u, v);
    if (b) return `Hover: ${b.name} (${kindDef(b.kind).label}), zone ${zone}`;
    return `Hover: ${zone} land`;
  }

  private refreshHud(): void {
    const modeLabel =
      this.mode.type === "build" ? `Build ${kindDef(this.mode.kind).label}` : this.mode.type === "zone" ? "Zoning" : "Road";
    this.hud.setText(
      hudText(this.state, {
        mode: modeLabel,
        brush: ZONES[this.zoneIndex],
        rotDeg: ((getRotSteps() * 15) % 360 + 360) % 360,
        hoverText: this.hoverDescription(),
      })
    );
  }

  private persist(): void {
    saveGame(this.state, this.cameras.main);
  }
}
