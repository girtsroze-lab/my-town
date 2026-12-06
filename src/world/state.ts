import { makeRng } from "../core/rng";
import { CELL_M, GRID_SIZE } from "../map/iso";
import { KINDS, Kind, KindDef, Zone, ZONES, kindDef } from "../buildings/types";

export const SIZE = GRID_SIZE;

export interface Building {
  key: string;
  kind: Kind;
  u: number;          // center, in cells
  v: number;
  w: number;          // footprint in cells
  h: number;
  rot: number;        // degrees, multiple of 15
  seed: number;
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

export interface Road {
  pts: [number, number][]; // points in cells
}

const MALE = ["Johann", "Hans", "Karl", "Friedrich", "Otto", "Willi", "Emil", "Paul", "Josef", "Heinrich"];
const FEMALE = ["Anna", "Greta", "Marta", "Lotte", "Elsa", "Ida", "Clara", "Helene", "Frieda", "Else"];
const SURNAMES = ["Müller", "Schmidt", "Becker", "Fischer", "Weber", "Hoffmann", "Wagner", "Krüger", "Lehmann", "Vogel"];

export const cellKey = (c: number, r: number): string => `${c},${r}`;

export class GameState {
  zones = new Map<string, Zone>();
  roads: Road[] = [];
  buildings = new Map<string, Building>();
  people: Person[] = [];
  nextId = 1;
  nextBid = 1;
  log: string[] = [];
  seed: number;
  private rand: () => number;

  constructor(seed: number) {
    this.seed = seed;
    this.rand = makeRng(seed);
  }

  zoneAt(u: number, v: number): Zone | null {
    return this.zones.get(cellKey(Math.floor(u), Math.floor(v))) ?? null;
  }

  setZoneCell(c: number, r: number, zone: Zone | null): void {
    if (zone === null) this.zones.delete(cellKey(c, r));
    else this.zones.set(cellKey(c, r), zone);
  }

  stats() {
    const unhoused = this.people.filter((p) => p.home === null).length;
    const workers = this.people.filter((p) => p.work !== null).length;
    const unemployed = this.people.filter((p) => p.work === null).length;
    const businesses = [...this.buildings.values()].filter((b) => kindDef(b.kind).business).length;
    const mayor = this.people.some((p) => p.role === "mayor");
    return { population: this.people.length, unhoused, workers, unemployed, businesses, mayor };
  }

  // ----- placement rules -----
  nearestRoadDist(u: number, v: number): number {
    let best = Infinity;
    for (const road of this.roads) {
      for (const [a, b] of pairs(road.pts)) {
        best = Math.min(best, distSeg(u, v, a[0], a[1], b[0], b[1]));
      }
    }
    return best;
  }

  canPlace(u: number, v: number, kind: Kind): string | null {
    const def = kindDef(kind);
    if (u < 0 || v < 0 || u >= SIZE || v >= SIZE) return "Outside the map";
    if (kind === "townhall" && [...this.buildings.values()].some((b) => b.kind === "townhall")) {
      return "The town hall already exists";
    }
    if (def.zone !== "any") {
      const z = this.zoneAt(u, v);
      if (z === null) return "Zone this land first";
      if (z !== def.zone) return `${def.label} needs ${def.zone} zoning`;
    }
    const r = Math.max(def.w, def.h) / CELL_M / 2;
    for (const b of this.buildings.values()) {
      const rb = Math.max(b.w, b.h) / 2;
      if (Math.hypot(b.u - u, b.v - v) < (r + rb) * 0.9) return "Too close to another building";
    }
    if (this.nearestRoadDist(u, v) < r + 0.3) return "Too close to a road";
    return null;
  }

  placeBuilding(u: number, v: number, kind: Kind): boolean {
    if (this.canPlace(u, v, kind)) return false;
    const def = kindDef(kind);
    const seed = Math.floor(this.rand() * 1e9);
    const b: Building = {
      key: `b${this.nextBid++}`,
      kind,
      u,
      v,
      w: (def.w / CELL_M) * (0.85 + this.rand() * 0.3),
      h: (def.h / CELL_M) * (0.85 + this.rand() * 0.3),
      rot: 0,
      seed,
      name: def.names[Math.floor(this.rand() * def.names.length)],
      workerTarget: 1 + Math.floor(this.rand() * 3),
    };
    this.buildings.set(b.key, b);
    this.spawnFor(b, def);
    this.note(`${def.label} built (${b.name}).`);
    return true;
  }

  buildingAt(u: number, v: number): Building | null {
    const list = [...this.buildings.values()];
    for (let i = list.length - 1; i >= 0; i--) {
      const b = list[i];
      const a = (-b.rot * Math.PI) / 180;
      const du = u - b.u, dv = v - b.v;
      const lu = du * Math.cos(a) - dv * Math.sin(a);
      const lv = du * Math.sin(a) + dv * Math.cos(a);
      if (Math.abs(lu) <= b.w / 2 + 0.2 && Math.abs(lv) <= b.h / 2 + 0.2) return b;
    }
    return null;
  }

  rotateBuilding(key: string): void {
    const b = this.buildings.get(key);
    if (b) b.rot = (b.rot + 15) % 360;
  }

  // Removes the road nearest to the point, if it is close enough.
  removeRoadNear(u: number, v: number, tol: number): boolean {
    let bestI = -1, bestD = tol;
    this.roads.forEach((road, i) => {
      for (const [a, b] of pairs(road.pts)) {
        const d = distSeg(u, v, a[0], a[1], b[0], b[1]);
        if (d < bestD) { bestD = d; bestI = i; }
      }
    });
    if (bestI < 0) return false;
    this.roads.splice(bestI, 1);
    return true;
  }

  // A road can't run through a building.
  addRoad(pts: [number, number][]): boolean {
    const clean = pts.filter(([u, v]) => u >= 0 && v >= 0 && u < SIZE && v < SIZE && !this.buildingAt(u, v));
    if (clean.length < 2) return false;
    this.roads.push({ pts: clean });
    return true;
  }

  // ----- people -----
  private spawnFor(b: Building, def: KindDef): void {
    if (def.kind === "townhall") {
      this.addPerson("m", 46, "mayor", b.key, null);
      this.addPerson("f", 31, "assistant", b.key, null);
      return;
    }
    if (def.kind === "house") {
      this.spawnFamily(b.key, def.beds, false);
      return;
    }
    if (def.kind === "mixed" || def.kind === "farm") {
      this.addPerson("m", 30 + Math.floor(this.rand() * 35), "owner", b.key, b.key);
      this.spawnFamily(b.key, def.beds - 1, true, b.key);
      return;
    }
    if (def.business) {
      this.addPerson(this.rand() < 0.8 ? "m" : "f", 30 + Math.floor(this.rand() * 35), "owner", b.key, null);
      for (let i = 0; i < b.workerTarget; i++) {
        this.addPerson(this.rand() < 0.5 ? "m" : "f", 16 + Math.floor(this.rand() * 40), "worker", b.key, null);
      }
    }
  }

  private spawnFamily(home: string, beds: number, workHere: boolean, work: string | null = null): void {
    let n = 0;
    while (n < beds) {
      const single = this.rand() < 0.45 || beds - n === 1;
      const a = this.addPerson(this.rand() < 0.5 ? "m" : "f", 18 + Math.floor(this.rand() * 50), "resident", workHere ? work : null, home);
      n++;
      if (!single && n < beds) {
        const b = this.addPerson(a.gender === "m" ? "f" : "m", 18 + Math.floor(this.rand() * 50), "resident", workHere ? work : null, home);
        a.partnerId = b.id;
        b.partnerId = a.id;
        n++;
      }
    }
  }

  private addPerson(gender: "m" | "f", age: number, role: Person["role"], work: string | null, home: string | null): Person {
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
    this.buildings.delete(key);
    for (const p of this.people) if (p.home === key) p.home = null;
    this.people = this.people.filter((p) => {
      if (p.work !== key) return true;
      if (p.role === "owner" || p.role === "mayor" || p.role === "assistant") return false;
      p.work = null;
      p.role = "resident";
      return true;
    });
    this.note(`${kindDef(b.kind).label} removed.`);
    return true;
  }

  // Gives homeless people free beds. Returns true if anything moved.
  tick(): boolean {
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
    }
    if (moved > 0) this.note(`${moved} ${moved === 1 ? "person" : "people"} found a home.`);
    return moved > 0;
  }

  note(msg: string): void {
    this.log.unshift(msg);
    if (this.log.length > 6) this.log.length = 6;
  }

  // ----- new town -----
  static newTown(seed: number): GameState {
    const g = new GameState(seed);
    const rnd = g.rand;
    const cx = SIZE / 2, cy = SIZE / 2;

    // Zoning by distance from the center (cells).
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const d = Math.abs(c - cx) + Math.abs(r - cy);
        let z: Zone;
        if (d < 8) z = rnd() < 0.35 ? "mixed" : "commercial";
        else if (d < 11) z = "residential";
        else if (c < 9 || c > 30) z = "farming";
        else if (r > 31) z = "mining";
        else if (r < 9) z = "industrial";
        else z = "residential";
        g.setZoneCell(c, r, z);
      }
    }

    g.placeBuilding(cx, cy, "townhall");

    // Curved roads leaving the town hall.
    for (let i = 0; i < 4; i++) {
      let heading = (i / 4) * Math.PI * 2 + rnd() * 0.5;
      let u = cx + Math.cos(heading) * 4, v = cy + Math.sin(heading) * 4;
      const pts: [number, number][] = [[u, v]];
      for (let s = 0; s < 70; s++) {
        heading += (rnd() - 0.5) * 0.22;
        u += Math.cos(heading) * 0.5;
        v += Math.sin(heading) * 0.5;
        if (u < 0 || v < 0 || u >= SIZE || v >= SIZE) break;
        pts.push([u, v]);
      }
      if (pts.length > 2) g.roads.push({ pts });
    }

    // Seed buildings near the center.
    const plan: Kind[] = ["shop", "mixed", "house", "house", "house", "workshop", "farm", "woodcutter"];
    for (const kind of plan) {
      for (let tries = 0; tries < 2000; tries++) {
        const u = cx + (rnd() - 0.5) * 34;
        const v = cy + (rnd() - 0.5) * 34;
        if (g.canPlace(u, v, kind) === null) {
          g.placeBuilding(u, v, kind);
          break;
        }
      }
    }
    g.tick();
    g.log = ["A new town is founded."];
    return g;
  }
}

function pairs<T>(arr: T[]): [T, T][] {
  const out: [T, T][] = [];
  for (let i = 0; i + 1 < arr.length; i++) out.push([arr[i], arr[i + 1]]);
  return out;
}

function distSeg(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax, dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export { KINDS, ZONES };
export type { KindDef };
