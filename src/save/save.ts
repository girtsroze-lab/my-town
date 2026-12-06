import { Building, GameState, Person, Road } from "../world/state";
import { Zone } from "../buildings/types";
import { getRotSteps, setRotSteps } from "../map/iso";

export interface SaveData {
  v: 3;
  seed: number;
  zones: [string, string][];
  roads: Road[];
  buildings: Building[];
  people: Person[];
  nextId: number;
  nextBid: number;
  log: string[];
  zoom: number;
  scrollX: number;
  scrollY: number;
  rotSteps: number;
}

const KEY = "my-town-save-v3";

export function saveGame(g: GameState, cam: { zoom: number; scrollX: number; scrollY: number }): void {
  const data: SaveData = {
    v: 3,
    seed: g.seed,
    zones: [...g.zones.entries()],
    roads: g.roads,
    buildings: [...g.buildings.values()],
    people: g.people,
    nextId: g.nextId,
    nextBid: g.nextBid,
    log: g.log,
    zoom: cam.zoom,
    scrollX: cam.scrollX,
    scrollY: cam.scrollY,
    rotSteps: getRotSteps(),
  };
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked. The game keeps running.
  }
}

export function loadGame(): { state: GameState; cam: SaveData } | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const d = JSON.parse(raw) as SaveData;
    if (d.v !== 3) return null;
    const state = new GameState(d.seed);
    state.zones = new Map(d.zones as [string, Zone][]);
    state.roads = d.roads;
    state.buildings = new Map(d.buildings.map((b) => [b.key, b]));
    state.people = d.people;
    state.nextId = d.nextId;
    state.nextBid = d.nextBid;
    state.log = d.log;
    setRotSteps(d.rotSteps);
    return { state, cam: d };
  } catch {
    return null;
  }
}
