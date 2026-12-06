import Phaser from "phaser";
import { KINDS } from "../buildings/types";
import { GameState } from "../world/state";

export interface HudInfo {
  mode: string;
  brush: string;
  rot: number;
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
    `Mode: ${info.mode}   Zone brush: ${info.brush}   Map rotation: ${info.rot}°`,
    `Population ${s.population}   Unhoused ${s.unhoused}   Employed ${s.workers}   Unemployed ${s.unemployed}   Businesses ${s.businesses}   Mayor ${s.mayor ? "in office" : "vacant"}`,
    info.hoverText,
    "",
    `Build: ${keys}`,
    "Z zoning ( [ ] change zone )   T road   R rotate building   Q/E rotate map 15°   Left click place   Right click remove",
    "",
    ...state.log.map((l) => `• ${l}`),
  ].join("\n");
}
