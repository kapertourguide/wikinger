import type { GameMap } from "../GameMap";
import { BuildSize, MapObject, Terrain } from "../types";
import {
  BALANCE,
  BUILDINGS,
  JOB_TOOLS,
  START_STOCK,
  WARE_TYPES,
  type BuildingType,
  type Job,
  type StockType,
  type WareType,
} from "./defs";
import { findTilePath, type Tile } from "./pathfinding";

export interface Pos {
  x: number;
  y: number;
}

export interface Flag {
  id: number;
  x: number;
  y: number;
  /** Waren, die hier liegen (Reihenfolge = Ankunft). */
  wares: number[];
  segments: number[];
  building: number | null;
}

/** Ein Straßenabschnitt zwischen zwei Flaggen. Auf jedem arbeitet genau ein Träger. */
export interface Segment {
  id: number;
  a: number;
  b: number;
  /** Felder von Flagge a bis Flagge b, beide Enden eingeschlossen. */
  path: Tile[];
  carrier: number | null;
}

export interface Building {
  id: number;
  type: BuildingType;
  x: number;
  y: number;
  flag: number;
  done: boolean;
  /** Baustelle: angelieferte Baustoffe. */
  delivered: Record<WareType, number>;
  /** Baustelle: bereits verbaute Baustoffe. */
  used: number;
  buildTimer: number;
  stock: Record<StockType, number>;
  /** Fertige Waren, die noch zur Flagge gebracht werden müssen. */
  output: WareType[];
  builder: number | null;
  worker: number | null;
}

export interface Ware {
  id: number;
  type: WareType;
  /** Flagge, an der die Ware liegt (null = wird getragen). */
  flag: number | null;
  /** Träger, der die Ware trägt oder für sich reserviert hat. */
  carrier: number | null;
  dest: number | null;
  /** Nächster Straßenabschnitt auf dem Weg zum Ziel. */
  nextSeg: number | null;
}

export type SettlerState =
  | "to-seg"
  | "idle"
  | "to-mid"
  | "to-pickup"
  | "carrying"
  | "to-site"
  | "building"
  | "returning"
  | "to-work"
  | "home"
  | "to-tree"
  | "chopping"
  | "to-home"
  | "working"
  | "to-flag"
  | "from-flag";

export interface Settler {
  id: number;
  job: Job;
  /** Position in Feldkoordinaten (Feldmitte = x + 0.5). */
  x: number;
  y: number;
  /** Position im vorigen Tick, für weiche Bewegung in der Darstellung. */
  px: number;
  py: number;
  path: Pos[];
  speed: number;
  state: SettlerState;
  timer: number;
  segment: number | null;
  segIndex: number;
  targetIndex: number;
  building: number | null;
  ware: number | null;
  carrying: WareType | null;
  tree: Tile | null;
}

const center = (t: Tile): Pos => ({ x: t.x + 0.5, y: t.y + 0.5 });
const emptyWares = (): Record<WareType, number> => ({ log: 0, board: 0, stone: 0 });
const emptyStock = (): Record<StockType, number> => ({ log: 0, board: 0, stone: 0, axe: 0, saw: 0, hammer: 0 });

/**
 * Die Spielwelt eines Spielers: Flaggen, Straßen, Gebäude, Siedler und Waren.
 * Reine Simulation ohne Grafik. `tick()` rückt die Welt um BALANCE.tickMs weiter.
 */
export class World {
  readonly flags = new Map<number, Flag>();
  readonly segments = new Map<number, Segment>();
  readonly buildings = new Map<number, Building>();
  readonly wares = new Map<number, Ware>();
  readonly settlers = new Map<number, Settler>();

  readonly flagAt: Int32Array;
  readonly roadAt: Int32Array;
  readonly buildingAt: Int32Array;

  /** Wird true, wenn sich Straßen, Flaggen oder Gebäude ändern (für die Darstellung). */
  staticDirty = true;
  /** Felder, deren Objekt sich geändert hat (z. B. gefällter Baum). */
  changedTiles: Tile[] = [];
  readonly produced: Record<WareType, number> = emptyWares();

  hqId = -1;
  time = 0;
  private nextId = 1;
  private economyTimer = 0;
  private reservedTrees = new Set<number>();

  constructor(readonly map: GameMap) {
    const n = map.width * map.height;
    this.flagAt = new Int32Array(n).fill(-1);
    this.roadAt = new Int32Array(n).fill(-1);
    this.buildingAt = new Int32Array(n).fill(-1);
  }

  /** Neue Welt mit Langhaus möglichst nahe der Kartenmitte. */
  static create(map: GameMap): World {
    const world = new World(map);
    const cx = Math.floor(map.width / 2);
    const cy = Math.floor(map.height / 2);
    for (let radius = 0; radius < Math.max(map.width, map.height); radius++) {
      for (let dy = -radius; dy <= radius; dy++) {
        for (let dx = -radius; dx <= radius; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== radius) continue;
          if (world.canPlaceBuilding("hq", cx + dx, cy + dy)) {
            world.placeHQ(cx + dx, cy + dy);
            return world;
          }
        }
      }
    }
    throw new Error("Kein Platz für das Langhaus gefunden");
  }

  placeHQ(x: number, y: number): Building {
    const hq = this.placeBuilding("hq", x, y, true);
    if (!hq) throw new Error("Langhaus kann hier nicht stehen");
    hq.stock = { ...START_STOCK };
    this.hqId = hq.id;
    // Startgebiet freiräumen, damit Platz für die ersten Straßen und Gebäude ist
    for (let dy = -3; dy <= 3; dy++) {
      for (let dx = -3; dx <= 3; dx++) {
        const tx = x + dx;
        const ty = y + dy;
        if (!this.map.inBounds(tx, ty) || dx * dx + dy * dy > 10) continue;
        if (this.map.getObject(tx, ty) !== MapObject.None) {
          this.map.objects[this.idx(tx, ty)] = MapObject.None;
          this.changedTiles.push({ x: tx, y: ty });
        }
      }
    }
    return hq;
  }

  get hq(): Building {
    return this.buildings.get(this.hqId)!;
  }

  // ---------------------------------------------------------------- Abfragen

  private idx(x: number, y: number): number {
    return y * this.map.width + x;
  }

  flagIdAt(x: number, y: number): number {
    return this.map.inBounds(x, y) ? this.flagAt[this.idx(x, y)] : -1;
  }

  buildingIdAt(x: number, y: number): number {
    return this.map.inBounds(x, y) ? this.buildingAt[this.idx(x, y)] : -1;
  }

  segmentIdAt(x: number, y: number): number {
    return this.map.inBounds(x, y) ? this.roadAt[this.idx(x, y)] : -1;
  }

  /** Bauanteil einer Baustelle, 0 bis 1. */
  buildProgress(b: Building): number {
    if (b.done) return 1;
    const total = this.totalCost(b.type);
    if (total === 0) return 0;
    const partial = b.buildTimer > 0 ? 1 - b.buildTimer / BALANCE.buildTimePerMaterial : 0;
    return Math.min(1, (b.used + partial) / total);
  }

  /** Größtes, was der Spieler auf diesem Feld bauen könnte (für die Bauplatz-Markierungen). */
  buildSpot(x: number, y: number): BuildSize {
    if (this.canPlaceBuilding("hq", x, y)) return BuildSize.Large;
    if (this.canPlaceBuilding("sawmill", x, y)) return BuildSize.Medium;
    if (this.canPlaceBuilding("woodcutter", x, y)) return BuildSize.Small;
    if (this.canPlaceFlag(x, y) && this.roadAt[this.idx(x, y)] < 0) return BuildSize.Flag;
    return BuildSize.None;
  }

  isConnected(b: Building): boolean {
    return this.routeFlags(this.hq.flag, b.flag) !== null;
  }

  private totalCost(type: BuildingType): number {
    return Object.values(BUILDINGS[type].cost).reduce((s, n) => s + (n ?? 0), 0);
  }

  // ---------------------------------------------------------------- Flaggen

  canPlaceFlag(x: number, y: number): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) return false;
    const t = m.getTerrain(x, y);
    if (t === Terrain.Water || t === Terrain.Swamp) return false;
    if (m.getObject(x, y) !== MapObject.None) return false;
    const i = this.idx(x, y);
    if (this.buildingAt[i] >= 0 || this.flagAt[i] >= 0) return false;
    // Flaggen brauchen Abstand: kein Nachbarfeld (auch diagonal) darf eine Flagge haben
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) if ((dx || dy) && this.flagIdAt(x + dx, y + dy) >= 0) return false;
    // Auf einer Straße muss die Flagge mindestens zwei Felder von den Enden entfernt sein
    const segId = this.roadAt[i];
    if (segId >= 0) {
      const seg = this.segments.get(segId)!;
      const k = seg.path.findIndex((p) => p.x === x && p.y === y);
      if (k < 2 || k > seg.path.length - 3) return false;
    }
    return true;
  }

  placeFlag(x: number, y: number): Flag | null {
    if (!this.canPlaceFlag(x, y)) return null;
    const flag: Flag = { id: this.nextId++, x, y, wares: [], segments: [], building: null };
    this.flags.set(flag.id, flag);
    const i = this.idx(x, y);
    this.flagAt[i] = flag.id;
    const segId = this.roadAt[i];
    if (segId >= 0) this.splitSegment(this.segments.get(segId)!, flag);
    this.staticDirty = true;
    return flag;
  }

  removeFlag(id: number): boolean {
    const flag = this.flags.get(id);
    if (!flag) return false;
    if (flag.building === this.hqId) return false;
    if (flag.building !== null) this.removeBuilding(flag.building);
    for (const segId of [...flag.segments]) this.removeSegment(segId);
    for (const wid of flag.wares) this.deleteWare(wid);
    this.flagAt[this.idx(flag.x, flag.y)] = -1;
    this.flags.delete(id);
    this.staticDirty = true;
    return true;
  }

  // ---------------------------------------------------------------- Straßen

  private roadPassable = (x: number, y: number): boolean => {
    const t = this.map.getTerrain(x, y);
    if (t === Terrain.Water || t === Terrain.Swamp) return false;
    if (this.map.getObject(x, y) !== MapObject.None) return false;
    const i = this.idx(x, y);
    return this.buildingAt[i] < 0 && this.roadAt[i] < 0 && this.flagAt[i] < 0;
  };

  private roadStepCost = (fx: number, fy: number, tx: number, ty: number): number =>
    1 + Math.abs(this.map.tileHeight(fx, fy) - this.map.tileHeight(tx, ty)) * 0.6;

  /** Weg für eine neue Straße von einer Flagge zu einem Feld, oder null. Baut nichts. */
  previewRoad(fromFlagId: number, tx: number, ty: number): Tile[] | null {
    const from = this.flags.get(fromFlagId);
    if (!from || !this.map.inBounds(tx, ty)) return null;
    if (from.x === tx && from.y === ty) return null;
    const target = this.flagIdAt(tx, ty);
    if (target < 0 && !this.canPlaceFlag(tx, ty)) return null;
    const path = findTilePath(
      { x: from.x, y: from.y },
      { x: tx, y: ty },
      this.map.width,
      this.map.height,
      this.roadPassable,
      this.roadStepCost,
      BALANCE.maxRoadLength,
    );
    if (!path || path.length < 2) return null;
    // Eine neue Flagge am Ziel darf nicht direkt neben einer Flagge auf dem eigenen Weg liegen
    return path;
  }

  /** Baut eine Straße; setzt am Ziel bei Bedarf eine Flagge. */
  buildRoad(fromFlagId: number, tx: number, ty: number): Segment | null {
    const path = this.previewRoad(fromFlagId, tx, ty);
    if (!path) return null;
    let target = this.flagIdAt(tx, ty);
    if (target < 0) {
      const f = this.placeFlag(tx, ty);
      if (!f) return null;
      target = f.id;
    }
    return this.createSegment(fromFlagId, target, path);
  }

  private createSegment(a: number, b: number, path: Tile[]): Segment {
    const seg: Segment = { id: this.nextId++, a, b, path, carrier: null };
    this.segments.set(seg.id, seg);
    for (let i = 1; i < path.length - 1; i++) this.roadAt[this.idx(path[i].x, path[i].y)] = seg.id;
    this.flags.get(a)!.segments.push(seg.id);
    this.flags.get(b)!.segments.push(seg.id);
    this.staticDirty = true;
    this.rerouteWares();
    return seg;
  }

  private detachSegment(seg: Segment): void {
    for (let i = 1; i < seg.path.length - 1; i++) {
      const j = this.idx(seg.path[i].x, seg.path[i].y);
      if (this.roadAt[j] === seg.id) this.roadAt[j] = -1;
    }
    for (const fid of [seg.a, seg.b]) {
      const f = this.flags.get(fid);
      if (f) f.segments = f.segments.filter((s) => s !== seg.id);
    }
    this.segments.delete(seg.id);
    this.staticDirty = true;
  }

  /** Eine neue Flagge auf einer Straße teilt sie in zwei Abschnitte: ein zusätzlicher Träger kommt dazu. */
  private splitSegment(seg: Segment, flag: Flag): void {
    const k = seg.path.findIndex((p) => p.x === flag.x && p.y === flag.y);
    this.detachSegment(seg);
    const first = this.createSegment(seg.a, flag.id, seg.path.slice(0, k + 1));
    const second = this.createSegment(flag.id, seg.b, seg.path.slice(k));

    const c = seg.carrier !== null ? this.settlers.get(seg.carrier) : undefined;
    if (!c) return;
    if (c.state === "to-seg") {
      this.removeSettler(c, false);
      return;
    }
    const onFirst = c.segIndex <= k;
    const target = onFirst ? first : second;
    c.segment = target.id;
    c.segIndex = onFirst ? c.segIndex : c.segIndex - k;
    target.carrier = c.id;
    if (c.ware !== null) {
      const w = this.wares.get(c.ware);
      if (w && w.flag === null) this.placeWareAtFlag(w, flag.id);
      else if (w) w.carrier = null;
    }
    c.ware = null;
    c.carrying = null;
    c.path = [];
    c.state = "idle";
    c.timer = 0;
    this.rerouteWares();
  }

  removeSegment(id: number): void {
    const seg = this.segments.get(id);
    if (!seg) return;
    this.detachSegment(seg);
    if (seg.carrier !== null) {
      const c = this.settlers.get(seg.carrier);
      if (c) {
        if (c.ware !== null) {
          const w = this.wares.get(c.ware);
          if (w && w.flag === null) this.deleteWare(w.id);
          else if (w) w.carrier = null;
        }
        this.removeSettler(c, false);
      }
    }
    for (const w of this.wares.values()) if (w.nextSeg === id) w.nextSeg = null;
    this.rerouteWares();
  }

  // ---------------------------------------------------------------- Gebäude

  canPlaceBuilding(type: BuildingType, x: number, y: number): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) return false;
    const size = m.buildSize(x, y);
    if (size === BuildSize.Mine || size < BUILDINGS[type].size) return false;
    const i = this.idx(x, y);
    if (this.flagAt[i] >= 0 || this.roadAt[i] >= 0 || this.buildingAt[i] >= 0) return false;
    // Jedes Gebäude hat seine Flagge vorne rechts (ein Feld weiter in x-Richtung)
    const fx = x + 1;
    const fy = y;
    if (!m.inBounds(fx, fy)) return false;
    const existing = this.flagIdAt(fx, fy);
    if (existing >= 0) return this.flags.get(existing)!.building === null;
    return this.canPlaceFlag(fx, fy);
  }

  placeBuilding(type: BuildingType, x: number, y: number, done = false): Building | null {
    if (!this.canPlaceBuilding(type, x, y)) return null;
    let flagId = this.flagIdAt(x + 1, y);
    if (flagId < 0) {
      const f = this.placeFlag(x + 1, y);
      if (!f) return null;
      flagId = f.id;
    }
    const b: Building = {
      id: this.nextId++,
      type,
      x,
      y,
      flag: flagId,
      done,
      delivered: emptyWares(),
      used: 0,
      buildTimer: 0,
      stock: emptyStock(),
      output: [],
      builder: null,
      worker: null,
    };
    this.buildings.set(b.id, b);
    this.buildingAt[this.idx(x, y)] = b.id;
    this.flags.get(flagId)!.building = b.id;
    this.staticDirty = true;
    return b;
  }

  removeBuilding(id: number): boolean {
    const b = this.buildings.get(id);
    if (!b || id === this.hqId) return false;
    for (const sid of [b.builder, b.worker]) {
      const s = sid !== null ? this.settlers.get(sid) : undefined;
      if (s) this.removeSettler(s, true);
    }
    for (const w of this.wares.values()) {
      if (w.dest === id) {
        w.dest = null;
        w.nextSeg = null;
      }
    }
    const flag = this.flags.get(b.flag);
    if (flag) flag.building = null;
    this.buildingAt[this.idx(b.x, b.y)] = -1;
    this.buildings.delete(id);
    this.staticDirty = true;
    return true;
  }

  private deliver(b: Building, type: WareType): void {
    if (b.type === "hq" || b.done) b.stock[type]++;
    else b.delivered[type]++;
  }

  // ---------------------------------------------------------------- Wege im Straßennetz

  /** Kürzeste Folge von Abschnitten zwischen zwei Flaggen (Dijkstra), [] wenn gleich, null wenn getrennt. */
  routeFlags(from: number, to: number): { seg: Segment; from: number }[] | null {
    if (from === to) return [];
    const dist = new Map<number, number>([[from, 0]]);
    const prev = new Map<number, { seg: Segment; from: number }>();
    const open = new Set<number>([from]);
    const done = new Set<number>();
    while (open.size) {
      let cur = -1;
      let best = Infinity;
      for (const f of open) {
        const d = dist.get(f)!;
        if (d < best) {
          best = d;
          cur = f;
        }
      }
      open.delete(cur);
      if (cur === to) break;
      done.add(cur);
      const flag = this.flags.get(cur);
      if (!flag) continue;
      for (const sid of flag.segments) {
        const seg = this.segments.get(sid)!;
        const other = seg.a === cur ? seg.b : seg.a;
        if (done.has(other)) continue;
        const nd = best + seg.path.length - 1;
        if (nd < (dist.get(other) ?? Infinity)) {
          dist.set(other, nd);
          prev.set(other, { seg, from: cur });
          open.add(other);
        }
      }
    }
    if (!prev.has(to)) return null;
    const steps: { seg: Segment; from: number }[] = [];
    let f = to;
    while (f !== from) {
      const p = prev.get(f)!;
      steps.push(p);
      f = p.from;
    }
    return steps.reverse();
  }

  private firstHop(from: number, to: number): number | null {
    const r = this.routeFlags(from, to);
    return r && r.length ? r[0].seg.id : null;
  }

  /** Feldmitten entlang der Straßen von Flagge zu Flagge (ohne das Startfeld). */
  private routeWaypoints(steps: { seg: Segment; from: number }[]): Pos[] {
    const out: Pos[] = [];
    for (const { seg, from } of steps) {
      const tiles = seg.a === from ? seg.path : [...seg.path].reverse();
      for (let i = 1; i < tiles.length; i++) out.push(center(tiles[i]));
    }
    return out;
  }

  private segmentWaypoints(seg: Segment, fromIndex: number, toIndex: number): Pos[] {
    const out: Pos[] = [];
    const step = toIndex >= fromIndex ? 1 : -1;
    for (let i = fromIndex + step; step > 0 ? i <= toIndex : i >= toIndex; i += step) out.push(center(seg.path[i]));
    return out;
  }

  // ---------------------------------------------------------------- Waren

  private newWare(type: WareType, dest: number | null): Ware {
    const w: Ware = { id: this.nextId++, type, flag: null, carrier: null, dest, nextSeg: null };
    this.wares.set(w.id, w);
    return w;
  }

  private deleteWare(id: number): void {
    const w = this.wares.get(id);
    if (!w) return;
    if (w.flag !== null) {
      const f = this.flags.get(w.flag);
      if (f) f.wares = f.wares.filter((x) => x !== id);
    }
    if (w.carrier !== null) {
      const c = this.settlers.get(w.carrier);
      if (c && c.ware === id) {
        c.ware = null;
        c.carrying = null;
        if (c.job === "carrier") {
          c.state = "idle";
          c.path = [];
        }
      }
    }
    this.wares.delete(id);
  }

  /** Legt eine Ware an einer Flagge ab. Gehört die Flagge zum Zielgebäude, wird sie direkt eingelagert. */
  private placeWareAtFlag(w: Ware, flagId: number): void {
    w.carrier = null;
    const dest = w.dest !== null ? this.buildings.get(w.dest) : undefined;
    if (dest && dest.flag === flagId) {
      this.deliver(dest, w.type);
      w.flag = null;
      this.wares.delete(w.id);
      return;
    }
    w.flag = flagId;
    this.flags.get(flagId)!.wares.push(w.id);
    w.nextSeg = dest ? this.firstHop(flagId, dest.flag) : null;
  }

  /** Berechnet für alle liegenden Waren den nächsten Abschnitt neu (nach Änderungen am Straßennetz). */
  private rerouteWares(): void {
    for (const w of [...this.wares.values()]) {
      if (w.flag === null) continue;
      const dest = w.dest !== null ? this.buildings.get(w.dest) : undefined;
      if (!dest) {
        w.dest = null;
        w.nextSeg = null;
        continue;
      }
      if (dest.flag === w.flag && w.carrier === null) {
        const f = this.flags.get(w.flag)!;
        f.wares = f.wares.filter((x) => x !== w.id);
        this.deliver(dest, w.type);
        this.wares.delete(w.id);
        continue;
      }
      w.nextSeg = this.firstHop(w.flag, dest.flag);
    }
  }

  // ---------------------------------------------------------------- Simulation

  tick(): void {
    const dt = BALANCE.tickMs;
    this.time += dt;
    this.economyTimer += dt;
    if (this.economyTimer >= BALANCE.economyIntervalMs) {
      this.economyTimer = 0;
      this.economy();
    }
    for (const s of [...this.settlers.values()]) this.updateSettler(s, dt);
  }

  /** Verteilt Arbeit: Träger und Arbeiter anstellen, Waren zu Bedarf zuordnen. */
  private economy(): void {
    const hq = this.hq;

    for (const seg of this.segments.values()) if (seg.carrier === null) this.spawnCarrier(seg);

    for (const b of this.buildings.values()) {
      if (b.type === "hq") continue;
      if (!b.done && b.builder === null) this.spawnWorker(b, "builder");
      const job = BUILDINGS[b.type].job;
      if (b.done && job && b.worker === null) this.spawnWorker(b, job);
    }

    // Bedarf decken: erst freie Waren unterwegs, dann aus dem Lager
    const incoming = new Map<number, Record<WareType, number>>();
    for (const w of this.wares.values()) {
      if (w.dest === null) continue;
      const rec = incoming.get(w.dest) ?? emptyWares();
      rec[w.type]++;
      incoming.set(w.dest, rec);
    }
    const hqFlag = this.flags.get(hq.flag)!;
    for (const b of this.buildings.values()) {
      if (b.type === "hq") continue;
      const def = BUILDINGS[b.type];
      const inc = incoming.get(b.id) ?? emptyWares();
      for (const type of WARE_TYPES) {
        let want = b.done
          ? (def.inputs[type] ?? 0) - b.stock[type] - inc[type]
          : (def.cost[type] ?? 0) - b.delivered[type] - inc[type];
        while (want > 0) {
          const free = this.findFreeWare(type, b);
          if (free) {
            free.dest = b.id;
            this.rerouteWares();
            want--;
            continue;
          }
          if (hq.stock[type] > 0 && hqFlag.wares.length < BALANCE.flagCapacity && this.isConnected(b)) {
            hq.stock[type]--;
            this.placeWareAtFlag(this.newWare(type, b.id), hq.flag);
            want--;
            continue;
          }
          break;
        }
      }
    }

    // Was niemand braucht, geht ins Lager
    for (const w of this.wares.values()) {
      if (w.dest === null && w.flag !== null && this.routeFlags(w.flag, hq.flag) !== null) w.dest = hq.id;
    }
    this.rerouteWares();
  }

  private findFreeWare(type: WareType, b: Building): Ware | null {
    let best: Ware | null = null;
    let bestLen = Infinity;
    for (const w of this.wares.values()) {
      if (w.type !== type || w.flag === null) continue;
      if (w.dest !== null && w.dest !== this.hqId) continue;
      const r = this.routeFlags(w.flag, b.flag);
      if (!r) continue;
      const len = r.reduce((s, st) => s + st.seg.path.length, 0);
      if (len < bestLen) {
        bestLen = len;
        best = w;
      }
    }
    return best;
  }

  private newSettler(job: Job, at: Tile): Settler {
    const c = center(at);
    const s: Settler = {
      id: this.nextId++,
      job,
      x: c.x,
      y: c.y,
      px: c.x,
      py: c.y,
      path: [],
      speed: job === "carrier" ? BALANCE.carrierSpeed : BALANCE.workerSpeed,
      state: "idle",
      timer: 0,
      segment: null,
      segIndex: 0,
      targetIndex: 0,
      building: null,
      ware: null,
      carrying: null,
      tree: null,
    };
    this.settlers.set(s.id, s);
    return s;
  }

  private removeSettler(s: Settler, returnTool: boolean): void {
    const tool = JOB_TOOLS[s.job];
    if (returnTool && tool) this.hq.stock[tool]++;
    if (s.tree) this.reservedTrees.delete(this.idx(s.tree.x, s.tree.y));
    if (s.segment !== null) {
      const seg = this.segments.get(s.segment);
      if (seg && seg.carrier === s.id) seg.carrier = null;
    }
    if (s.building !== null) {
      const b = this.buildings.get(s.building);
      if (b && b.builder === s.id) b.builder = null;
      if (b && b.worker === s.id) b.worker = null;
    }
    this.settlers.delete(s.id);
  }

  private spawnCarrier(seg: Segment): void {
    const hq = this.hq;
    const ra = this.routeFlags(hq.flag, seg.a);
    const rb = this.routeFlags(hq.flag, seg.b);
    const lenOf = (r: { seg: Segment }[] | null) => (r ? r.reduce((s, st) => s + st.seg.path.length, 0) : Infinity);
    if (!ra && !rb) return;
    const viaA = lenOf(ra) <= lenOf(rb);
    const route = (viaA ? ra : rb)!;
    const mid = Math.floor((seg.path.length - 1) / 2);
    const s = this.newSettler("carrier", { x: hq.x, y: hq.y });
    const hqFlag = this.flags.get(hq.flag)!;
    s.path = [
      center(hqFlag),
      ...this.routeWaypoints(route),
      ...this.segmentWaypoints(seg, viaA ? 0 : seg.path.length - 1, mid),
    ];
    s.state = "to-seg";
    s.segment = seg.id;
    s.segIndex = mid;
    seg.carrier = s.id;
  }

  private spawnWorker(b: Building, job: Job): void {
    const hq = this.hq;
    const tool = JOB_TOOLS[job];
    if (tool && hq.stock[tool] <= 0) return;
    const route = this.routeFlags(hq.flag, b.flag);
    if (!route) return;
    if (tool) hq.stock[tool]--;
    const s = this.newSettler(job, { x: hq.x, y: hq.y });
    s.path = [center(this.flags.get(hq.flag)!), ...this.routeWaypoints(route), center(b)];
    s.state = job === "builder" ? "to-site" : "to-work";
    s.building = b.id;
    if (job === "builder") b.builder = s.id;
    else b.worker = s.id;
  }

  /** Bewegt einen Siedler entlang seiner Wegpunkte. Gibt true zurück, wenn er angekommen ist. */
  private move(s: Settler, dt: number): boolean {
    let dist = (s.speed * dt) / 1000;
    while (dist > 0 && s.path.length) {
      const t = s.path[0];
      const dx = t.x - s.x;
      const dy = t.y - s.y;
      const d = Math.hypot(dx, dy);
      if (d <= dist) {
        s.x = t.x;
        s.y = t.y;
        s.path.shift();
        dist -= d;
      } else {
        s.x += (dx / d) * dist;
        s.y += (dy / d) * dist;
        dist = 0;
      }
    }
    return s.path.length === 0;
  }

  private updateSettler(s: Settler, dt: number): void {
    s.px = s.x;
    s.py = s.y;
    if (s.path.length && !this.move(s, dt)) return;
    if (s.job === "carrier") this.updateCarrier(s, dt);
    else if (s.job === "builder") this.updateBuilder(s, dt);
    else this.updateWorker(s, dt);
  }

  private updateCarrier(s: Settler, dt: number): void {
    const seg = s.segment !== null ? this.segments.get(s.segment) : undefined;
    if (!seg) {
      this.removeSettler(s, false);
      return;
    }
    const last = seg.path.length - 1;
    const mid = Math.floor(last / 2);

    switch (s.state) {
      case "to-seg":
      case "to-mid":
        s.segIndex = s.state === "to-mid" ? mid : s.segIndex;
        s.state = "idle";
        s.timer = 0;
        return;

      case "idle": {
        let pick: Ware | null = null;
        let pickEnd = 0;
        for (const [fid, endIdx] of [
          [seg.a, 0],
          [seg.b, last],
        ] as const) {
          for (const wid of this.flags.get(fid)!.wares) {
            const w = this.wares.get(wid)!;
            if (w.carrier === null && w.nextSeg === seg.id && (!pick || w.id < pick.id)) {
              pick = w;
              pickEnd = endIdx;
            }
          }
        }
        if (pick) {
          pick.carrier = s.id;
          s.ware = pick.id;
          s.targetIndex = pickEnd;
          s.path = this.segmentWaypoints(seg, s.segIndex, pickEnd);
          s.state = "to-pickup";
          return;
        }
        s.timer += dt;
        if (s.timer > BALANCE.carrierIdleReturn && s.segIndex !== mid) {
          s.path = this.segmentWaypoints(seg, s.segIndex, mid);
          s.state = "to-mid";
        }
        return;
      }

      case "to-pickup": {
        s.segIndex = s.targetIndex;
        const flagId = s.targetIndex === 0 ? seg.a : seg.b;
        const w = s.ware !== null ? this.wares.get(s.ware) : undefined;
        if (!w || w.flag !== flagId || w.nextSeg !== seg.id || w.carrier !== s.id) {
          if (w && w.carrier === s.id) w.carrier = null;
          s.ware = null;
          s.state = "idle";
          s.timer = 0;
          return;
        }
        const f = this.flags.get(flagId)!;
        f.wares = f.wares.filter((x) => x !== w.id);
        w.flag = null;
        s.carrying = w.type;
        s.targetIndex = s.segIndex === 0 ? last : 0;
        s.path = this.segmentWaypoints(seg, s.segIndex, s.targetIndex);
        s.state = "carrying";
        return;
      }

      case "carrying": {
        s.segIndex = s.targetIndex;
        const flagId = s.targetIndex === 0 ? seg.a : seg.b;
        const w = s.ware !== null ? this.wares.get(s.ware) : undefined;
        if (w) {
          const f = this.flags.get(flagId)!;
          const dest = w.dest !== null ? this.buildings.get(w.dest) : undefined;
          const intoBuilding = dest !== undefined && dest.flag === flagId;
          if (!intoBuilding && f.wares.length >= BALANCE.flagCapacity) return; // Flagge voll: warten
          this.placeWareAtFlag(w, flagId);
        }
        s.ware = null;
        s.carrying = null;
        s.state = "idle";
        s.timer = 0;
        return;
      }

      default:
        s.state = "idle";
    }
  }

  private sendHome(s: Settler): void {
    const b = s.building !== null ? this.buildings.get(s.building) : undefined;
    const route = b ? this.routeFlags(b.flag, this.hq.flag) : null;
    if (b && route) {
      s.path = [center(this.flags.get(b.flag)!), ...this.routeWaypoints(route), center(this.hq)];
      s.state = "returning";
      s.building = null;
    } else {
      this.removeSettler(s, true);
    }
  }

  private updateBuilder(s: Settler, dt: number): void {
    if (s.state === "returning") {
      this.removeSettler(s, true);
      return;
    }
    const b = s.building !== null ? this.buildings.get(s.building) : undefined;
    if (!b) {
      this.removeSettler(s, true);
      return;
    }
    if (s.state === "to-site") {
      s.state = "building";
      return;
    }
    // Bauen: jedes angelieferte Material wird in BALANCE.buildTimePerMaterial verbaut
    const total = this.totalCost(b.type);
    if (b.buildTimer > 0) {
      b.buildTimer -= dt;
      if (b.buildTimer <= 0) {
        b.buildTimer = 0;
        b.used++;
      }
    } else {
      const delivered = WARE_TYPES.reduce((sum, t) => sum + b.delivered[t], 0);
      if (delivered > b.used) b.buildTimer = BALANCE.buildTimePerMaterial;
    }
    if (b.used >= total && b.buildTimer === 0) {
      b.done = true;
      b.builder = null;
      this.staticDirty = true;
      this.sendHome(s);
    }
  }

  private updateWorker(s: Settler, dt: number): void {
    if (s.state === "returning") {
      this.removeSettler(s, true);
      return;
    }
    const b = s.building !== null ? this.buildings.get(s.building) : undefined;
    if (!b) {
      this.removeSettler(s, true);
      return;
    }
    const home = center(b);

    switch (s.state) {
      case "to-work":
        s.state = "home";
        s.timer = 1000;
        return;

      case "home": {
        if (b.output.length) {
          const f = this.flags.get(b.flag)!;
          if (f.wares.length < BALANCE.flagCapacity) {
            s.carrying = b.output[0];
            s.path = [center(f)];
            s.state = "to-flag";
          }
          return;
        }
        s.timer -= dt;
        if (s.timer > 0) return;
        if (s.job === "woodcutter") {
          const tree = this.findTree(b);
          if (!tree) {
            s.timer = 5000;
            return;
          }
          this.reservedTrees.add(this.idx(tree.x, tree.y));
          s.tree = tree;
          // Neben den Baum stellen, nicht hinein
          s.path = [{ x: tree.x + 0.5, y: tree.y + 0.95 }];
          s.state = "to-tree";
        } else if (s.job === "sawyer") {
          if (b.stock.log > 0) {
            b.stock.log--;
            s.state = "working";
            s.timer = BALANCE.sawTime;
          } else s.timer = 500;
        }
        return;
      }

      case "to-tree":
        s.state = "chopping";
        s.timer = BALANCE.chopTime;
        return;

      case "chopping": {
        s.timer -= dt;
        if (s.timer > 0) return;
        const t = s.tree!;
        const i = this.idx(t.x, t.y);
        if (this.map.objects[i] === MapObject.Tree) {
          this.map.objects[i] = MapObject.None;
          this.changedTiles.push(t);
          s.carrying = "log";
          this.produced.log++;
        }
        this.reservedTrees.delete(i);
        s.tree = null;
        s.path = [home];
        s.state = "to-home";
        return;
      }

      case "to-home":
        if (s.carrying) b.output.push(s.carrying);
        s.carrying = null;
        s.state = "home";
        s.timer = BALANCE.woodcutterRest;
        return;

      case "working":
        s.timer -= dt;
        if (s.timer > 0) return;
        b.output.push("board");
        this.produced.board++;
        s.state = "home";
        s.timer = 300;
        return;

      case "to-flag": {
        const f = this.flags.get(b.flag)!;
        if (f.wares.length >= BALANCE.flagCapacity) return; // warten, bis Platz ist
        const type = b.output.shift();
        if (type) this.placeWareAtFlag(this.newWare(type, null), f.id);
        s.carrying = null;
        s.path = [home];
        s.state = "from-flag";
        return;
      }

      case "from-flag":
        s.state = "home";
        s.timer = 300;
        return;

      default:
        s.state = "home";
    }
  }

  private findTree(b: Building): Tile | null {
    const R = BALANCE.woodcutterRadius;
    let best: Tile | null = null;
    let bestD = Infinity;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = b.x + dx;
        const y = b.y + dy;
        if (!this.map.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (this.map.objects[i] !== MapObject.Tree || this.reservedTrees.has(i)) continue;
        const d = dx * dx + dy * dy;
        if (d <= R * R && d < bestD) {
          bestD = d;
          best = { x, y };
        }
      }
    }
    return best;
  }
}
