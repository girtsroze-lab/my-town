import { Building, GameState, Person, Cell } from "../world/state";

export interface SaveData {
  v: 2;
  seed: number;
  cells: [string, Cell][];
  buildings: Building[];
  people: Person[];
  nextId: number;
  log: string[];
  zoom: number;
  scrollX: number;
  scrollY: number;
  mapRot: number;
}

const KEY = "my-town-save-v2";

export function saveGame(g: GameState, cam: { zoom: number; scrollX: number; scrollY: number }, mapRot: number): void {
  const data: SaveData = {
    v: 2,
    seed: g.seed,
    cells: [...g.cells.entries()],
    buildings: [...g.buildings.values()],
    people: g.people,
    nextId: g.nextId,
    log: g.log,
    zoom: cam.zoom,
    scrollX: cam.scrollX,
    scrollY: cam.scrollY,
    mapRot,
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
    if (d.v !== 2) return null;
    const state = new GameState(d.seed);
    state.cells = new Map(d.cells);
    state.buildings = new Map(d.buildings.map((b) => [b.key, b]));
    state.people = d.people;
    state.nextId = d.nextId;
    state.log = d.log;
    return { state, cam: d };
  } catch {
    return null;
  }
}
