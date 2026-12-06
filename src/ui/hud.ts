import Phaser from "phaser";
import { BUILDING_TYPES } from "../buildings/types";

export function createHud(scene: Phaser.Scene, mode: string): Phaser.GameObjects.Text {
  const keys = BUILDING_TYPES.map((b, i) => `${i + 1}: ${b.label}`).join("   ");
  const text = scene.add
    .text(
      16,
      16,
      `Mode: ${mode}\n${keys}\nG: ground   Left click: place   Right click: remove   R: rotate   Drag: pan   Wheel: zoom`,
      { color: "#ffffff", fontSize: "14px", lineSpacing: 4 }
    )
    .setScrollFactor(0)
    .setDepth(10);
  return text;
}
