import { makeRng } from "../core/rng";
import { KINDS, Kind, KindDef, Zone, ZONES, kindDef } from "../buildings/types";

export const SIZE = 40; // 40 x 40 cells of 5 m = 200 m x 200 m

export interface Cell {
  zone: Zone | null;
  road: boolean;
}

export interface Building {
  key: string;
  col: number;
  row: number;
  kind: Kind;
  rot: number;     // 0-3, changes the roof ridge direction
  seed: number;    // drives the hand-drawn shape
  name: string;
  workerTarget: number;
}

export interface Person {
  id: number;
  name: string;
  gender: "m" | "f";
  age: number;
  role: "resident" | "owner" | "worker" | "mayor" | "assistant";
  home: string | null;
  work: string | null;
  partnerId: number | null;
}

const MALE = ["Johann", "Hans", "Karl", "Friedrich", "Otto", "Willi", "Emil", "Paul", "Josef", "Heinrich"];
const FEMALE = ["Anna", "Greta", "Marta", "Lotte", "Elsa", "Ida", "Clara", "Helene", "Frieda", "Else"];
const SURNAMES = ["Müller", "Schmidt", "Becker", "Fischer", "Weber", "Hoffmann", "Wagner", "Krüger", "Lehmann", "Vogel"];

export const keyOf = (c: number, r: number): string => `${c},${r}`;
export const parseKey = (k: string): [number, number] => {
  const [c, r] = k.split(",").map(Number);
  return [c, r];
};

export class GameState {
  cells = new Map<string, Cell>();
  buildings = new Map<string, Building>();
  people: Person[] = [];
  nextId = 1;
  log: string[] = [];
  seed: number;
  private rand: () => number;

  constructor(seed: number) {
    this.seed = seed;
    this.rand = makeRng(seed);
  }

  // ----- queries -----
  zoneAt(c: number, r: number): Zone | null {
    return this.cells.get(keyOf(c, r))?.zone ?? null;
  }
  roadAt(c: number, r: number): boolean {
    return this.cells.get(keyOf(c, r))?.road ?? false;
  }
  inMap(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < SIZE && r < SIZE;
  }

  stats() {
    const unhoused = this.people.filter((p) => p.home === null).length;
    const workers = this.people.filter((p) => p.work !== null).length;
    const unemployed = this.people.filter((p) => p.work === null).length;
    const businesses = [...this.buildings.values()].filter((b) => kindDef(b.kind).business).length;
    const mayor = this.people.some((p) => p.role === "mayor");
    return { population: this.people.length, unhoused, workers, unemployed, businesses, mayor };
  }

  // ----- zoning and roads -----
  setZone(c: number, r: number, zone: Zone | null): boolean {
    if (!this.inMap(c, r)) return false;
    const b = this.buildings.get(keyOf(c, r));
    if (b && zone !== null) {
      const need = kindDef(b.kind).zone;
      if (need !== "any" && need !== zone) return false;
    }
    if (b && zone === null && kindDef(b.kind).zone !== "any") return false;
    const cell = this.cell(c, r);
    cell.zone = zone;
    return true;
  }

  setRoad(c: number, r: number, on: boolean): boolean {
    if (!this.inMap(c, r)) return false;
    if (this.buildings.has(keyOf(c, r))) return false;
    this.cell(c, r).road = on;
    return true;
  }

  private cell(c: number, r: number): Cell {
    const k = keyOf(c, r);
    let cell = this.cells.get(k);
    if (!cell) {
      cell = { zone: null, road: false };
      this.cells.set(k, cell);
    }
    return cell;
  }

  // ----- buildings -----
  canPlace(c: number, r: number, kind: Kind): string | null {
    if (!this.inMap(c, r)) return "Outside the map";
    const k = keyOf(c, r);
    if (this.buildings.has(k)) return "Something is already built here";
    if (this.roadAt(c, r)) return "Remove the road first";
    const def = kindDef(kind);
    if (kind === "townhall") {
      if ([...this.buildings.values()].some((b) => b.kind === "townhall")) return "The town hall already exists";
      return null;
    }
    const zone = this.zoneAt(c, r);
    if (zone === null) return "Zone this land first";
    if (def.zone !== zone) return `${def.label} needs ${def.zone} zoning`;
    return null;
  }

  placeBuilding(c: number, r: number, kind: Kind): boolean {
    if (this.canPlace(c, r, kind)) return false;
    const def = kindDef(kind);
    const key = keyOf(c, r);
    const building: Building = {
      key,
      col: c,
      row: r,
      kind,
      rot: 0,
      seed: Math.floor(this.rand() * 1e9),
      name: def.names[Math.floor(this.rand() * def.names.length)],
      workerTarget: 1 + Math.floor(this.rand() * 3),
    };
    this.buildings.set(key, building);
    this.spawnFor(building, def);
    this.note(`${def.label} built (${building.name}).`);
    return true;
  }

  private spawnFor(b: Building, def: KindDef): void {
    if (kind2(def) === "townhall") {
      this.addPerson("m", 46, "mayor", null, b.key);
      this.addPerson("f", 31, "assistant", null, b.key);
      return;
    }
    if (def.kind === "house") {
      this.spawnFamily(b.key, def.beds, false);
      return;
    }
    if (def.kind === "mixed" || def.kind === "farm") {
      // Owner or farmer lives on the spot, with family.
      this.addPerson("m", 30 + Math.floor(this.rand() * 35), "owner", b.key, b.key);
      this.spawnFamily(b.key, def.beds - 1, true);
      return;
    }
    if (def.business) {
      this.addPerson(this.rand() < 0.8 ? "m" : "f", 30 + Math.floor(this.rand() * 35), "owner", b.key, null);
      for (let i = 0; i < b.workerTarget; i++) {
        this.addPerson(this.rand() < 0.5 ? "m" : "f", 16 + Math.floor(this.rand() * 40), "worker", b.key, null);
      }
    }
  }

  // Family or single residents. Couples are paired when there is room.
  private spawnFamily(home: string, beds: number, workHere: boolean): void {
    let n = 0;
    while (n < beds) {
      const single = this.rand() < 0.45 || beds - n === 1;
      const a = this.addPerson(this.rand() < 0.5 ? "m" : "f", 18 + Math.floor(this.rand() * 50), "resident", home, workHere ? home : null);
      n++;
      if (!single && n < beds) {
        const b = this.addPerson(a.gender === "m" ? "f" : "m", 18 + Math.floor(this.rand() * 50), "resident", home, workHere ? home : null);
        a.partnerId = b.id;
        b.partnerId = a.id;
        n++;
      }
    }
  }

  private addPerson(
    gender: "m" | "f",
    age: number,
    role: Person["role"],
    work: string | null,
    home: string | null
  ): Person {
    const first = gender === "m" ? MALE : FEMALE;
    const p: Person = {
      id: this.nextId++,
      name: `${first[Math.floor(this.rand() * first.length)]} ${SURNAMES[Math.floor(this.rand() * SURNAMES.length)]}`,
      gender,
      age,
      role,
      home,
      work,
      partnerId: null,
    };
    this.people.push(p);
    return p;
  }

  removeBuilding(key: string): boolean {
    const b = this.buildings.get(key);
    if (!b) return false;
    const def = kindDef(b.kind);
    this.buildings.delete(key);
    // People who lived here lose their home.
    for (const p of this.people) if (p.home === key) p.home = null;
    // Workers lose their job. Owners and town hall staff leave the town.
    this.people = this.people.filter((p) => {
      if (p.work !== key) return true;
      if (p.role === "owner" || p.role === "mayor" || p.role === "assistant") return false;
      p.work = null;
      p.role = "resident";
      return true;
    });
    this.note(`${def.label} removed.`);
    return true;
  }

  rotate(key: string): void {
    const b = this.buildings.get(key);
    if (b) b.rot = (b.rot + 1) % 4;
  }

  // ----- simulation -----
  // Called on a timer. Gives homeless people free beds.
  tick(): boolean {
    let changed = false;
    const homes = [...this.buildings.values()].filter((b) => kindDef(b.kind).beds > 0);
    const occupancy = new Map<string, number>();
    for (const p of this.people) if (p.home) occupancy.set(p.home, (occupancy.get(p.home) ?? 0) + 1);
    let moved = 0;
    for (const p of this.people) {
      if (p.home !== null) continue;
      const free = homes.find((h) => (occupancy.get(h.key) ?? 0) < kindDef(h.kind).beds);
      if (!free) break;
      p.home = free.key;
      occupancy.set(free.key, (occupancy.get(free.key) ?? 0) + 1);
      moved++;
      changed = true;
    }
    if (moved > 0) this.note(`${moved} ${moved === 1 ? "person" : "people"} found a home.`);
    return changed;
  }

  note(msg: string): void {
    this.log.unshift(msg);
    if (this.log.length > 6) this.log.length = 6;
  }

  // ----- starting town -----
  static newTown(seed: number): GameState {
    const g = new GameState(seed);
    const rnd = g.rand;
    const cx = Math.floor(SIZE / 2);
    const cy = Math.floor(SIZE / 2);

    // Zoning by distance from the center.
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const d = Math.abs(c - cx) + Math.abs(r - cy);
        let z: Zone;
        if (d < 5) z = rnd() < 0.5 ? "mixed" : "commercial";
        else if (d < 11) z = "residential";
        else if (c < 9 || c > 30) z = "farming";
        else if (r > 31) z = "mining";
        else if (r < 9) z = "industrial";
        else z = "residential";
        g.setZone(c, r, z);
      }
    }

    g.placeBuilding(cx, cy, "townhall");

    // Organic roads: a few wandering paths from the center.
    for (let w = 0; w < 4; w++) {
      let c = cx, r = cy;
      for (let s = 0; s < 22; s++) {
        g.setRoad(c, r, true);
        const d = Math.floor(rnd() * 4);
        const dc = [1, -1, 0, 0][d], dr = [0, 0, 1, -1][d];
        if (g.inMap(c + dc, r + dr)) { c += dc; r += dr; }
      }
    }

    // Seed buildings near the center so the town starts with people and jobs.
    const plan: Kind[] = ["house", "house", "house", "mixed", "shop", "workshop", "farm", "woodcutter"];
    for (const kind of plan) {
      for (let tries = 0; tries < 400; tries++) {
        const c = cx + Math.floor(rnd() * 24) - 12;
        const r = cy + Math.floor(rnd() * 24) - 12;
        if (!g.inMap(c, r)) continue;
        if (g.canPlace(c, r, kind) === null) {
          g.placeBuilding(c, r, kind);
          break;
        }
      }
    }
    g.tick();
    g.log = ["A new town is founded."];
    return g;
  }
}

function kind2(def: KindDef): Kind {
  return def.kind;
}

export { KINDS, ZONES };
