import Phaser from "phaser";
import { KINDS } from "../buildings/types";
import { GameState } from "../world/state";

export interface HudInfo {
  mode: string;
  brush: string;
  rotDeg: number;
  hoverText: string;
}

export function createHud(scene: Phaser.Scene): Phaser.GameObjects.Text {
  return scene.add
    .text(14, 14, "", { color: "#fbf6e6", fontSize: "13px", lineSpacing: 3, backgroundColor: "#00000066", padding: { x: 8, y: 6 } })
    .setScrollFactor(0)
    .setDepth(10);
}

export function hudText(state: GameState, info: HudInfo): string {
  const s = state.stats();
  const keys = KINDS.map((k, i) => `${i + 1} ${k.label}`).join("  ");
  return [
    `Mode: ${info.mode}   Zone brush: ${info.brush}   Map turn: ${info.rotDeg}°`,
    `Population ${s.population}   Unhoused ${s.unhoused}   Employed ${s.workers}   Unemployed ${s.unemployed}   Businesses ${s.businesses}   Mayor ${s.mayor ? "in office" : "vacant"}`,
    info.hoverText,
    "",
    `Build: ${keys}`,
    "Z zoning ([ ] change zone, drag to paint)   T road (drag to draw)   R turn building 15°   Q/E turn map 15°   Space+drag pan",
    "Left click place   Right click remove   Wheel zoom",
    "",
    ...state.log.map((l) => `• ${l}`),
  ].join("\n");
}
