import Phaser from "phaser";
import { MapScene } from "./map/MapScene";

new Phaser.Game({
  type: Phaser.AUTO,
  width: window.innerWidth,
  height: window.innerHeight,
  backgroundColor: "#1d2b1f",
  scene: [MapScene],
});
