import Phaser from "phaser";

// Phase 1 placeholder: empty scene. Isometric map, pan and zoom come next.
export class MapScene extends Phaser.Scene {
  constructor() {
    super("MapScene");
  }

  create(): void {
    this.add.text(20, 20, "My Town: Phase 1 scaffold", { color: "#ffffff", fontSize: "18px" });
  }
}
