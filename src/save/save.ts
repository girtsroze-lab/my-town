// Saves the town to browser storage and loads it back exactly.
export interface SavedBuilding {
  c: number;
  r: number;
  kind: string;
  rot: number;
}

export interface SaveData {
  v: 1;
  tiles: string[];
  buildings: SavedBuilding[];
  zoom: number;
  scrollX: number;
  scrollY: number;
}

const KEY = "my-town-save-v1";

export function saveGame(data: SaveData): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch {
    // Storage full or blocked: keep playing, nothing else to do.
  }
}

export function loadGame(): SaveData | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as SaveData;
    return data.v === 1 ? data : null;
  } catch {
    return null;
  }
}
