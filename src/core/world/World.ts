import { MAX_SLOPE_LARGE, MAX_SLOPE_MEDIUM, MAX_SLOPE_SMALL } from "../constants";
import type { GameMap } from "../GameMap";
import { BuildSize, MapObject, OBJECT_NAMES, TERRAIN_NAMES, Terrain } from "../types";
import { Random } from "../random";
import {
  BALANCE,
  BUILDINGS,
  JOB_TOOLS,
  OUTDOOR_OUTPUT,
  START_STOCK,
  STOCK_TARGET,
  TOOL_TYPES,
  WARE_PRIORITY,
  WARE_TYPES,
  type BuildingType,
  type Job,
  type OutdoorKind,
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

/** Einstellungen pro Gebäude. „Angehalten“ ist eine normale Spielfunktion, der Rest dient dem Debuggen. */
export interface BuildingSettings {
  /** Produktion vom Spieler angehalten. */
  stopped: boolean;
  /** Faktor auf Arbeits- und Pausenzeiten (0,5 = doppelt so schnell). */
  timeFactor: number;
  /** Zusätzliche Felder Suchradius für Arbeit draußen (kann negativ sein). */
  radiusBonus: number;
  /** Lagerziel nicht beachten: produziert immer weiter. */
  ignoreStockTarget: boolean;
}

export const DEFAULT_SETTINGS: BuildingSettings = { stopped: false, timeFactor: 1, radiusBonus: 0, ignoreStockTarget: false };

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
  /** Pausiert, weil niemand die Ware braucht und das Lager voll ist. */
  paused: boolean;
  settings: BuildingSettings;
  /** Baustelle eingeebnet (kleine Gebäude und ebene Felder: von Anfang an). */
  leveled: boolean;
  /** Zielhöhe des Planierers, sobald er begonnen hat. */
  levelTarget: number | null;
  leveler: number | null;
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
  | "to-level"
  | "leveling"
  | "returning"
  | "to-work"
  | "home"
  | "to-target"
  | "gathering"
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
  /** Ziel draußen (Baum, Felsen, Feld, Angelplatz …), für andere reserviert. */
  target: Tile | null;
}

/**
 * Richtung eines Nachbarfelds so, wie man sie auf dem Bildschirm sieht.
 * (dx, dy) in Feldern; +x läuft im Bild nach rechts unten, +y nach links unten.
 */
export function screenDirection(dx: number, dy: number): string {
  const key = `${Math.sign(dx)},${Math.sign(dy)}`;
  const names: Record<string, string> = {
    "1,0": "rechts unten",
    "-1,0": "links oben",
    "0,1": "links unten",
    "0,-1": "rechts oben",
    "1,1": "direkt unten",
    "-1,-1": "direkt oben",
    "1,-1": "direkt rechts",
    "-1,1": "direkt links",
  };
  return names[key] ?? "hier";
}

const center = (t: Tile): Pos => ({ x: t.x + 0.5, y: t.y + 0.5 });
const emptyWares = (): Record<WareType, number> =>
  Object.fromEntries(WARE_TYPES.map((t) => [t, 0])) as Record<WareType, number>;
const emptyStock = (): Record<StockType, number> =>
  Object.fromEntries([...WARE_TYPES, ...TOOL_TYPES].map((t) => [t, 0])) as Record<StockType, number>;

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
  /** Felder, die ein großes Gebäude zusätzlich belegt (die drei Felder dahinter). */
  readonly footprintAt: Int32Array;

  /** Wird true, wenn sich Straßen, Flaggen oder Gebäude ändern (für die Darstellung). */
  staticDirty = true;
  /** Felder, deren Objekt sich geändert hat (z. B. gefällter Baum). */
  changedTiles: Tile[] = [];
  /** Eckpunkte, deren Höhe sich geändert hat (Planierer). Die Darstellung baut das Gelände dort neu. */
  changedHeights: Tile[] = [];
  readonly produced: Record<WareType, number> = emptyWares();

  hqId = -1;
  time = 0;
  private nextId = 1;
  private economyTimer = 0;
  /** Ziele draußen, zu denen schon jemand unterwegs ist. */
  private reservedTiles = new Set<number>();
  /** Wachsende Setzlinge und Felder: Feldindex → verbleibende Zeit in ms. */
  private readonly growth = new Map<number, number>();
  /** Verbleibende Steine pro angebrochenem Felsen. */
  private readonly rockStones = new Map<number, number>();
  private readonly rng: Random;
  /** Wird eine Ware gerade gebraucht (von einem Betrieb oder fürs Lagerziel)? Jede Wirtschaftsrunde neu berechnet. */
  private wanted: Record<WareType, boolean> = Object.fromEntries(WARE_TYPES.map((t) => [t, true])) as Record<WareType, boolean>;

  constructor(readonly map: GameMap) {
    const n = map.width * map.height;
    this.flagAt = new Int32Array(n).fill(-1);
    this.roadAt = new Int32Array(n).fill(-1);
    this.buildingAt = new Int32Array(n).fill(-1);
    this.footprintAt = new Int32Array(n).fill(-1);
    this.rng = new Random(map.seed ^ 0x5bd1e995);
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
    this.levelInstant(hq);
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

  /** Suchradius für Arbeit draußen, inklusive Einstellung. 0 = keine Arbeit draußen. */
  workRadius(b: Building): number {
    const o = BUILDINGS[b.type].outdoor;
    return o ? Math.max(1, o.radius + b.settings.radiusBonus) : 0;
  }

  /** Wird diese Ware gerade gebraucht (von einem Betrieb oder fürs Lagerziel)? */
  isWanted(type: WareType): boolean {
    return this.wanted[type];
  }

  /** Waren, die gerade zu diesem Gebäude unterwegs sind. */
  incomingWares(b: Building): Record<WareType, number> {
    const rec = emptyWares();
    for (const w of this.wares.values()) if (w.dest === b.id) rec[w.type]++;
    return rec;
  }

  /** Debug: verbleibende Wachstumszeit eines Setzlings oder Felds in ms (null = wächst nicht). */
  growthLeft(x: number, y: number): number | null {
    return this.growth.get(this.idx(x, y)) ?? null;
  }

  /** Debug: verbleibende Steine eines Felsens. */
  stonesLeft(x: number, y: number): number {
    return this.rockStones.get(this.idx(x, y)) ?? BALANCE.stonesPerRock;
  }

  /** Debug: ist dieses Feld als Arbeitsziel reserviert? */
  isReserved(x: number, y: number): boolean {
    return this.reservedTiles.has(this.idx(x, y));
  }

  // ---------------------------------------------------------------- Debug-Befehle

  /** Debug: Baustelle sofort fertigstellen (Baustoffe gelten als geliefert). */
  debugFinish(b: Building): void {
    if (b.done) return;
    const def = BUILDINGS[b.type];
    for (const [t, n] of Object.entries(def.cost) as [WareType, number][]) b.delivered[t] = n;
    b.used = this.totalCost(b.type);
    b.buildTimer = 0;
    this.levelInstant(b);
    const leveler = b.leveler !== null ? this.settlers.get(b.leveler) : undefined;
    if (leveler) this.removeSettler(leveler, true);
    b.done = true;
    this.staticDirty = true;
    // Unterwegs befindliche Baustoffe gehen jetzt ins Lager
    for (const w of this.wares.values()) if (w.dest === b.id) w.dest = null;
    const builder = b.builder !== null ? this.settlers.get(b.builder) : undefined;
    b.builder = null;
    if (builder) this.sendHome(builder);
  }

  /** Debug: Waren direkt ins Lager eines Gebäudes legen (bei Baustellen als geliefert). */
  debugAddStock(b: Building, type: StockType, n: number): void {
    if (!b.done && b.type !== "hq" && (WARE_TYPES as string[]).includes(type)) b.delivered[type as WareType] += n;
    else b.stock[type] = Math.max(0, b.stock[type] + n);
  }

  /** Debug: Langhaus mit Baustoffen und Werkzeug auffüllen. */
  debugFillHQ(): void {
    const hq = this.hq;
    hq.stock.board += 30;
    hq.stock.stone += 30;
    for (const t of TOOL_TYPES) hq.stock[t] += 5;
  }

  isConnected(b: Building): boolean {
    return this.routeFlags(this.hq.flag, b.flag) !== null;
  }

  private totalCost(type: BuildingType): number {
    return Object.values(BUILDINGS[type].cost).reduce((s, n) => s + (n ?? 0), 0);
  }

  // ---------------------------------------------------------------- Flaggen

  /**
   * Darf hier eine Flagge stehen? Mit `why` werden alle Gründe dagegen gesammelt (für die Diagnose),
   * ohne `why` bricht die Prüfung beim ersten Grund ab (schnell, für das Spiel).
   */
  canPlaceFlag(x: number, y: number, why?: string[], at?: Tile[]): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) {
      why?.push("außerhalb der Karte");
      return false;
    }
    let ok = true;
    /** Grund merken; `tile` ist das Feld, das stört (für die Debug-Anzeige auf der Karte). */
    const fail = (reason: string, tile?: Tile) => {
      ok = false;
      why?.push(reason);
      if (tile) at?.push(tile);
      return !why; // true = sofort abbrechen
    };
    const here = { x, y };
    const t = m.getTerrain(x, y);
    if ((t === Terrain.Water || t === Terrain.Swamp) && fail(`Gelände: ${TERRAIN_NAMES[t]}`, here)) return false;
    const obj = m.getObject(x, y);
    if (obj !== MapObject.None && fail(`${OBJECT_NAMES[obj]} im Weg`, here)) return false;
    const i = this.idx(x, y);
    if (this.buildingAt[i] >= 0 && fail("hier steht ein Gebäude", here)) return false;
    if (this.footprintAt[i] >= 0 && fail("Platz eines großen Gebäudes", here)) return false;
    if (this.flagAt[i] >= 0 && fail("hier steht schon eine Flagge", here)) return false;
    // Flaggen brauchen Abstand: kein Nachbarfeld (auch Ecke an Ecke) darf eine Flagge haben
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx || dy) && this.flagIdAt(x + dx, y + dy) >= 0) {
          const touch = dx && dy ? ", Ecke an Ecke" : "";
          if (fail(`Flagge zu nah (${x + dx}/${y + dy}, ${screenDirection(dx, dy)}${touch})`, { x: x + dx, y: y + dy })) return false;
        }
      }
    }
    // Auf einer Straße muss die Flagge mindestens zwei Felder von den Enden entfernt sein
    const segId = this.roadAt[i];
    if (segId >= 0) {
      const seg = this.segments.get(segId)!;
      const k = seg.path.findIndex((p) => p.x === x && p.y === y);
      if ((k < 2 || k > seg.path.length - 3) && fail(`zu nah am Straßenende (Feld ${k} von ${seg.path.length - 1})`, here)) return false;
    }
    return ok;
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
    return this.buildingAt[i] < 0 && this.footprintAt[i] < 0 && this.roadAt[i] < 0 && this.flagAt[i] < 0;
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

  /** Darf dieses Gebäude hier stehen? `why` sammelt alle Gründe dagegen, wie bei `canPlaceFlag`. */
  canPlaceBuilding(type: BuildingType, x: number, y: number, why?: string[], at?: Tile[]): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) {
      why?.push("außerhalb der Karte");
      return false;
    }
    let ok = true;
    const fail = (reason: string, tile?: Tile) => {
      ok = false;
      why?.push(reason);
      if (tile) at?.push(tile);
      return !why;
    };
    const here = { x, y };
    const need = BUILDINGS[type].size;
    const sizeWhy: string[] | undefined = why ? [] : undefined;
    const size = this.siteSize(x, y, sizeWhy, need, at);
    if (size === BuildSize.Mine || size < need) {
      if (!why) return false;
      ok = false;
      why.push(...sizeWhy!);
    }
    const i = this.idx(x, y);
    if (this.footprintAt[i] >= 0 && fail("Platz eines großen Gebäudes", here)) return false;
    if (this.flagAt[i] >= 0 && fail("hier steht eine Flagge", here)) return false;
    if (this.roadAt[i] >= 0 && fail("hier verläuft eine Straße", here)) return false;
    if (this.buildingAt[i] >= 0 && fail("hier steht schon ein Gebäude", here)) return false;
    // Jedes Gebäude hat seine Flagge vorne rechts (ein Feld weiter in x-Richtung, im Bild rechts unten)
    const fx = x + 1;
    const fy = y;
    if (!m.inBounds(fx, fy)) {
      fail("kein Platz für die Flagge (Kartenrand)");
      return false;
    }
    const existing = this.flagIdAt(fx, fy);
    if (existing >= 0) {
      if (this.flags.get(existing)!.building !== null && fail(`die Flagge rechts unten (${fx}/${fy}) gehört schon zu einem Gebäude`, { x: fx, y: fy })) return false;
    } else {
      const flagWhy: string[] | undefined = why ? [] : undefined;
      if (!this.canPlaceFlag(fx, fy, flagWhy, at)) {
        if (!why) return false;
        ok = false;
        for (const r of flagWhy!) why.push(`Flaggenplatz ${fx}/${fy} (rechts unten): ${r}`);
      }
    }
    return ok;
  }

  /** Die drei Felder hinter einem Gebäude (im Bild: oben links, oben, oben rechts). */
  private backTiles(x: number, y: number): Tile[] {
    return [
      { x: x - 1, y },
      { x, y: y - 1 },
      { x: x - 1, y: y - 1 },
    ];
  }

  /** Warum ein Nachbarfeld einen Bauplatz verkleinert, oder null, wenn es frei ist. */
  private blockedReason(x: number, y: number): string | null {
    const m = this.map;
    if (!m.inBounds(x, y)) return "Kartenrand";
    const t = m.getTerrain(x, y);
    if (t === Terrain.Water || t === Terrain.Swamp) return TERRAIN_NAMES[t];
    const obj = m.getObject(x, y);
    if (obj !== MapObject.None) return OBJECT_NAMES[obj];
    const i = this.idx(x, y);
    if (this.buildingAt[i] >= 0) return "Gebäude";
    if (this.footprintAt[i] >= 0) return "Platz eines großen Gebäudes";
    return null;
  }

  /**
   * Größe des Bauplatzes nach Gelände UND Umgebung:
   * - groß: Neigung bis 2, alle Nachbarfelder frei (außer der eigenen Flagge vorne rechts),
   *   kein Nachbarfeld steiler als 3, auf den drei Feldern dahinter keine Straße oder Flagge
   * - mittel: Neigung bis 3, die drei Felder dahinter frei
   * - klein: Neigung bis 4
   * Mit `why` werden die Gründe gesammelt, warum es nicht für `need` reicht.
   */
  siteSize(x: number, y: number, why?: string[], need: BuildSize = BuildSize.Large, at?: Tile[]): BuildSize {
    const m = this.map;
    const base = m.buildSize(x, y);
    if (base === BuildSize.Mine || base < BuildSize.Small) {
      if (base < need || base === BuildSize.Mine) {
        why?.push(this.sizeProblem(x, y, need));
        at?.push({ x, y });
      }
      return base;
    }
    if (base < need) {
      why?.push(this.sizeProblem(x, y, need));
      at?.push({ x, y });
    }
    let size = base;

    if (size === BuildSize.Large) {
      const problems: string[] = [];
      const tiles: Tile[] = [];
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if ((dx === 0 && dy === 0) || (dx === 1 && dy === 0)) continue;
          const nx = x + dx;
          const ny = y + dy;
          const r = this.blockedReason(nx, ny);
          if (r) problems.push(`${r} (${nx}/${ny}, ${screenDirection(dx, dy)})`);
          else if (m.tileSlope(nx, ny) > MAX_SLOPE_MEDIUM) problems.push(`zu steil (${nx}/${ny}, ${screenDirection(dx, dy)}, Neigung ${m.tileSlope(nx, ny)})`);
          else continue;
          tiles.push({ x: nx, y: ny });
        }
      }
      for (const t of this.backTiles(x, y)) {
        if (!m.inBounds(t.x, t.y)) continue;
        const i = this.idx(t.x, t.y);
        const where = `(${t.x}/${t.y}, ${screenDirection(t.x - x, t.y - y)})`;
        if (this.roadAt[i] >= 0) problems.push(`Straße ${where}`);
        else if (this.flagAt[i] >= 0) problems.push(`Flagge ${where}`);
        else continue;
        tiles.push(t);
      }
      if (problems.length) {
        size = BuildSize.Medium;
        if (need === BuildSize.Large) {
          why?.push(...problems.map((p) => `Umgebung nicht frei: ${p}`));
          at?.push(...tiles);
        }
      }
    }

    if (size === BuildSize.Medium) {
      const problems: string[] = [];
      const tiles: Tile[] = [];
      for (const t of this.backTiles(x, y)) {
        const r = this.blockedReason(t.x, t.y);
        if (!r) continue;
        problems.push(`${r} (${t.x}/${t.y}, ${screenDirection(t.x - x, t.y - y)})`);
        tiles.push(t);
      }
      if (problems.length) {
        size = BuildSize.Small;
        if (need >= BuildSize.Medium) {
          why?.push(...problems.map((p) => `dahinter nicht frei: ${p}`));
          at?.push(...tiles);
        }
      }
    }
    return size;
  }

  /** Warum das Gelände für diese Größe nicht reicht (Spiegel der Regeln in `GameMap.buildSize`). */
  private sizeProblem(x: number, y: number, need: BuildSize): string {
    const m = this.map;
    const t = m.getTerrain(x, y);
    if (t === Terrain.Water || t === Terrain.Swamp) return `Gelände: ${TERRAIN_NAMES[t]}`;
    const obj = m.getObject(x, y);
    if (obj !== MapObject.None) return `${OBJECT_NAMES[obj]} im Weg`;
    if (t === Terrain.Mountain) return "Berg: hier gehen nur Minen und Flaggen";
    const slope = m.tileSlope(x, y);
    const max = need === BuildSize.Large ? MAX_SLOPE_LARGE : need === BuildSize.Medium ? MAX_SLOPE_MEDIUM : MAX_SLOPE_SMALL;
    return `zu steil: Neigung ${slope}, erlaubt höchstens ${max}`;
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
      paused: false,
      settings: { ...DEFAULT_SETTINGS },
      leveled: done || BUILDINGS[type].size === BuildSize.Small || this.map.tileSlope(x, y) === 0,
      levelTarget: null,
      leveler: null,
      builder: null,
      worker: null,
    };
    this.buildings.set(b.id, b);
    this.buildingAt[this.idx(x, y)] = b.id;
    if (BUILDINGS[type].size === BuildSize.Large) {
      for (const t of this.backTiles(x, y)) if (this.map.inBounds(t.x, t.y)) this.footprintAt[this.idx(t.x, t.y)] = b.id;
    }
    this.flags.get(flagId)!.building = b.id;
    this.staticDirty = true;
    return b;
  }

  removeBuilding(id: number): boolean {
    const b = this.buildings.get(id);
    if (!b || id === this.hqId) return false;
    for (const sid of [b.leveler, b.builder, b.worker]) {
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
    for (const t of this.backTiles(b.x, b.y)) {
      if (this.map.inBounds(t.x, t.y) && this.footprintAt[this.idx(t.x, t.y)] === b.id) this.footprintAt[this.idx(t.x, t.y)] = -1;
    }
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
      this.grow(this.economyTimer);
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
      if (!b.done && !b.leveled && b.leveler === null) this.spawnWorker(b, "leveler");
      // Der Bauarbeiter verlässt das Lager erst, wenn der Planierer fertig ist
      if (!b.done && b.leveled && b.builder === null) this.spawnWorker(b, "builder");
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
      // Entfernungen im Straßennetz ab der Gebäudeflagge, nur einmal pro Gebäude berechnet
      let dist: Map<number, number> | null = null;
      for (const type of WARE_TYPES) {
        let want = b.done
          ? (def.inputs[type] ?? 0) - b.stock[type] - inc[type]
          : (def.cost[type] ?? 0) - b.delivered[type] - inc[type];
        if (want <= 0) continue;
        dist ??= this.flagDistances(b.flag);
        if (!dist.has(hq.flag)) break; // nicht angeschlossen
        while (want > 0) {
          const free = this.findFreeWare(type, dist);
          if (free) {
            free.dest = b.id;
            want--;
            continue;
          }
          if (hq.stock[type] > 0 && hqFlag.wares.length < BALANCE.flagCapacity) {
            hq.stock[type]--;
            this.placeWareAtFlag(this.newWare(type, b.id), hq.flag);
            want--;
            continue;
          }
          break;
        }
      }
    }

    // Lagerziel: Ware gebraucht, wenn ein Betrieb noch Bedarf hat oder das Lager unter dem Ziel liegt
    const openDemand = emptyWares();
    const toStore = emptyWares();
    for (const b of this.buildings.values()) {
      if (b.type === "hq") continue;
      const def = BUILDINGS[b.type];
      const inc = incoming.get(b.id) ?? emptyWares();
      for (const type of WARE_TYPES) {
        const need = b.done ? (def.inputs[type] ?? 0) - b.stock[type] - inc[type] : (def.cost[type] ?? 0) - b.delivered[type] - inc[type];
        if (need > 0) openDemand[type] += need;
      }
    }
    for (const w of this.wares.values()) if (w.dest === null || w.dest === hq.id) toStore[w.type]++;
    for (const type of WARE_TYPES) {
      this.wanted[type] = openDemand[type] > 0 || hq.stock[type] + toStore[type] < STOCK_TARGET[type];
    }

    // Was niemand braucht, geht ins Lager
    const toHq = this.flagDistances(hq.flag);
    for (const w of this.wares.values()) {
      if (w.dest === null && w.flag !== null && toHq.has(w.flag)) w.dest = hq.id;
    }
    this.rerouteWares();
  }

  /** Entfernung (in Feldern entlang der Straßen) von einer Flagge zu allen erreichbaren Flaggen. */
  flagDistances(from: number): Map<number, number> {
    const dist = new Map<number, number>([[from, 0]]);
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
          open.add(other);
        }
      }
    }
    return dist;
  }

  /** Nächstgelegene freie Ware dieser Art (liegt an einer Flagge, will nur ins Lager oder noch nirgends hin). */
  private findFreeWare(type: WareType, dist: Map<number, number>): Ware | null {
    let best: Ware | null = null;
    let bestLen = Infinity;
    for (const w of this.wares.values()) {
      if (w.type !== type || w.flag === null) continue;
      if (w.dest !== null && w.dest !== this.hqId) continue;
      const len = dist.get(w.flag);
      if (len !== undefined && len < bestLen) {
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
      target: null,
    };
    this.settlers.set(s.id, s);
    return s;
  }

  private removeSettler(s: Settler, returnTool: boolean): void {
    const tool = JOB_TOOLS[s.job];
    if (returnTool && tool) this.hq.stock[tool]++;
    if (s.target) this.reservedTiles.delete(this.idx(s.target.x, s.target.y));
    if (s.segment !== null) {
      const seg = this.segments.get(s.segment);
      if (seg && seg.carrier === s.id) seg.carrier = null;
    }
    if (s.building !== null) {
      const b = this.buildings.get(s.building);
      if (b && b.builder === s.id) b.builder = null;
      if (b && b.leveler === s.id) b.leveler = null;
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
    s.state = job === "builder" ? "to-site" : job === "leveler" ? "to-level" : "to-work";
    s.building = b.id;
    if (job === "builder") b.builder = s.id;
    else if (job === "leveler") b.leveler = s.id;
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
    else if (s.job === "leveler") this.updateLeveler(s, dt);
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
        // Ware wählen: zuerst an der Flagge, an der der Träger gerade steht, dann nach Vorrang und Alter
        const atEnd = s.segIndex === 0 ? seg.a : s.segIndex === last ? seg.b : null;
        let pick: Ware | null = null;
        let pickEnd = 0;
        let pickScore = Infinity;
        for (const [fid, endIdx] of [
          [seg.a, 0],
          [seg.b, last],
        ] as const) {
          for (const wid of this.flags.get(fid)!.wares) {
            const w = this.wares.get(wid)!;
            if (w.carrier !== null || w.nextSeg !== seg.id) continue;
            // Reihenfolge: hier liegend vor anderer Seite, für Betriebe vor fürs Lager, dann Vorrang und Alter
            const toStorage = w.dest === null || w.dest === this.hqId;
            const score =
              (fid === atEnd ? 0 : 2000) + (toStorage ? 1000 : 0) + WARE_PRIORITY[w.type] * 100 + Math.min(99, (w.id % 1e6) / 1e4);
            if (score < pickScore) {
              pick = w;
              pickEnd = endIdx;
              pickScore = score;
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
          if (!intoBuilding && f.wares.length >= BALANCE.flagCapacity) {
            // Flagge voll: gegen eine Ware tauschen, die in die Gegenrichtung will (verhindert Verklemmen)
            let back: Ware | undefined;
            for (const id of f.wares) {
              const x = this.wares.get(id)!;
              if (x.nextSeg === seg.id && x.carrier === null && (!back || WARE_PRIORITY[x.type] < WARE_PRIORITY[back.type])) back = x;
            }
            if (!back) return; // warten, bis Platz ist
            f.wares = f.wares.filter((id) => id !== back!.id);
            back.flag = null;
            back.carrier = s.id;
            this.placeWareAtFlag(w, flagId);
            s.ware = back.id;
            s.carrying = back.type;
            s.targetIndex = s.segIndex === 0 ? last : 0;
            s.path = this.segmentWaypoints(seg, s.segIndex, s.targetIndex);
            return;
          }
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
    // Erst bauen, wenn der Planierer fertig ist
    if (!b.leveled) return;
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
    const def = BUILDINGS[b.type];
    const home = center(b);

    switch (s.state) {
      case "to-work":
        s.state = "home";
        s.timer = 1000;
        return;

      case "home": {
        // Erst Fertiges zur Flagge bringen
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

        // Vom Spieler angehalten
        if (b.settings.stopped) {
          b.paused = false;
          s.timer = 1000;
          return;
        }
        // Lager voll und niemand braucht die Ware: Pause
        const out = def.recipe?.out ?? OUTDOOR_OUTPUT[def.outdoor?.kind ?? "forester"];
        b.paused = out !== null && !this.wanted[out] && !b.settings.ignoreStockTarget;
        if (b.paused) {
          s.timer = 2000;
          return;
        }

        if (def.recipe) {
          // Werkstatt: arbeiten, sobald alle Zutaten da sind
          const needs = Object.entries(def.recipe.in) as [WareType, number][];
          if (needs.every(([t, n]) => b.stock[t] >= n)) {
            for (const [t, n] of needs) b.stock[t] -= n;
            s.state = "working";
            s.timer = def.recipe.time * b.settings.timeFactor;
          } else s.timer = 500;
        } else if (def.outdoor) {
          // Draußen: Ziel suchen, reservieren, hingehen
          const target = this.findOutdoorTarget(b, def.outdoor.kind, this.workRadius(b));
          if (!target) {
            s.timer = 4000;
            return;
          }
          this.reservedTiles.add(this.idx(target.x, target.y));
          s.target = target;
          s.path = [this.approachPoint(def.outdoor.kind, target)];
          s.state = "to-target";
        }
        return;
      }

      case "to-target":
        s.state = "gathering";
        s.timer = (def.outdoor?.time ?? 1000) * b.settings.timeFactor;
        return;

      case "gathering": {
        s.timer -= dt;
        if (s.timer > 0) return;
        const t = s.target!;
        const ware = this.finishOutdoor(def.outdoor!.kind, t);
        this.reservedTiles.delete(this.idx(t.x, t.y));
        s.target = null;
        if (ware) {
          s.carrying = ware;
          this.produced[ware]++;
        }
        s.path = [home];
        s.state = "to-home";
        return;
      }

      case "to-home":
        if (s.carrying) b.output.push(s.carrying);
        s.carrying = null;
        s.state = "home";
        s.timer = (def.outdoor?.rest ?? 300) * b.settings.timeFactor;
        return;

      case "working": {
        s.timer -= dt;
        if (s.timer > 0) return;
        const out = def.recipe!.out;
        b.output.push(out);
        this.produced[out]++;
        s.state = "home";
        s.timer = 300;
        return;
      }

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

  // ---------------------------------------------------------------- Planierer

  /** Die vier Ecken eines Gebäudefelds als Eckpunkt-Koordinaten (oben, rechts, unten, links). */
  private buildingCorners(b: Building): Tile[] {
    return [
      { x: b.x, y: b.y },
      { x: b.x + 1, y: b.y },
      { x: b.x + 1, y: b.y + 1 },
      { x: b.x, y: b.y + 1 },
    ];
  }

  /**
   * Eine Ecke darf nicht verändert werden, wenn sie Wasser oder ein anderes Gebäude berührt.
   * (Gebäude können wegen der Flaggenabstände derzeit keine Ecke teilen; die Regel schützt für später.)
   */
  isCornerLocked(b: Building, v: Tile): boolean {
    for (const [dx, dy] of [
      [-1, -1],
      [0, -1],
      [-1, 0],
      [0, 0],
    ]) {
      const x = v.x + dx;
      const y = v.y + dy;
      if (!this.map.inBounds(x, y)) continue;
      const other = this.buildingAt[this.idx(x, y)];
      if (other >= 0 && other !== b.id) return true;
      if (this.map.getTerrain(x, y) === Terrain.Water) return true;
    }
    return false;
  }

  /** Zielhöhe: die Höhe einer festen Ecke, sonst der gerundete Mittelwert. */
  private levelTargetFor(b: Building): number {
    const corners = this.buildingCorners(b);
    const locked = corners.find((v) => this.isCornerLocked(b, v));
    if (locked) return this.map.vertexHeight(locked.x, locked.y);
    return Math.round(corners.reduce((sum, v) => sum + this.map.vertexHeight(v.x, v.y), 0) / 4);
  }

  /** Nächste Ecke, die noch nicht auf Zielhöhe ist (null = fertig). */
  private nextLevelCorner(b: Building): Tile | null {
    const target = (b.levelTarget ??= this.levelTargetFor(b));
    for (const v of this.buildingCorners(b)) {
      if (!this.isCornerLocked(b, v) && this.map.vertexHeight(v.x, v.y) !== target) return v;
    }
    return null;
  }

  /** Eine Ecke um eine Stufe Richtung Zielhöhe verändern. */
  private levelStep(b: Building, v: Tile): void {
    const h = this.map.vertexHeight(v.x, v.y);
    const target = b.levelTarget ?? h;
    if (h === target) return;
    this.map.setVertexHeight(v.x, v.y, h + Math.sign(target - h));
    this.changedHeights.push(v);
    this.staticDirty = true;
  }

  /** Sofort einebnen (Langhaus beim Start, Debug „fertigbauen“). */
  private levelInstant(b: Building): void {
    let v: Tile | null;
    let guard = 0;
    while ((v = this.nextLevelCorner(b)) && guard++ < 100) this.levelStep(b, v);
    b.leveled = true;
  }

  /** Wo der Planierer beim Bearbeiten einer Ecke steht: etwas innerhalb des Felds. */
  private cornerSpot(b: Building, v: Tile): Pos {
    return { x: (b.x + 0.5) * 0.4 + v.x * 0.6, y: (b.y + 0.5) * 0.4 + v.y * 0.6 };
  }

  private updateLeveler(s: Settler, dt: number): void {
    if (s.state === "returning") {
      this.removeSettler(s, true);
      return;
    }
    const b = s.building !== null ? this.buildings.get(s.building) : undefined;
    if (!b || b.leveled) {
      if (b) b.leveler = null;
      if (b) this.sendHome(s);
      else this.removeSettler(s, true);
      return;
    }
    if (s.state === "to-level") {
      s.state = "leveling";
      s.timer = BALANCE.levelStepTime;
      const v = this.nextLevelCorner(b);
      if (v) s.path = [this.cornerSpot(b, v)];
      return;
    }
    // Planieren: an der nächsten Ecke eine Stufe abtragen oder aufschütten
    s.timer -= dt;
    if (s.timer > 0) return;
    const v = this.nextLevelCorner(b);
    if (v) this.levelStep(b, v);
    const next = this.nextLevelCorner(b);
    if (next) {
      s.timer = BALANCE.levelStepTime;
      s.path = [this.cornerSpot(b, next)];
      return;
    }
    b.leveled = true;
    b.leveler = null;
    this.sendHome(s);
  }

  // ---------------------------------------------------------------- Arbeit draußen

  /** Freies Feld zum Pflanzen oder Säen: kein Objekt, keine Straße, nicht direkt an Flaggen oder Gebäuden. */
  private isPlantable(x: number, y: number, fieldsOnly: boolean): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) return false;
    const t = m.getTerrain(x, y);
    if (fieldsOnly ? t !== Terrain.Meadow : t !== Terrain.Meadow && t !== Terrain.Forest) return false;
    const i = this.idx(x, y);
    if (m.objects[i] !== MapObject.None || this.roadAt[i] >= 0 || this.footprintAt[i] >= 0 || this.reservedTiles.has(i)) return false;
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (this.flagIdAt(x + dx, y + dy) >= 0 || this.buildingIdAt(x + dx, y + dy) >= 0) return false;
      }
    }
    return true;
  }

  private findOutdoorTarget(b: Building, kind: OutdoorKind, R: number): Tile | null {
    const m = this.map;
    const tiles: { t: Tile; d: number }[] = [];
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = dx * dx + dy * dy;
        if (d > R * R || (dx === 0 && dy === 0)) continue;
        const x = b.x + dx;
        const y = b.y + dy;
        if (!m.inBounds(x, y) || this.reservedTiles.has(this.idx(x, y))) continue;
        tiles.push({ t: { x, y }, d });
      }
    }
    const nearest = (pred: (x: number, y: number) => boolean): Tile | null => {
      let best: { t: Tile; d: number } | null = null;
      for (const c of tiles) if ((!best || c.d < best.d) && pred(c.t.x, c.t.y)) best = c;
      return best ? best.t : null;
    };
    const random = (pred: (x: number, y: number) => boolean): Tile | null => {
      const ok = tiles.filter((c) => pred(c.t.x, c.t.y));
      return ok.length ? ok[Math.floor(this.rng.next() * ok.length)].t : null;
    };
    const obj = (x: number, y: number) => m.getObject(x, y);

    switch (kind) {
      case "woodcutter":
        return nearest((x, y) => obj(x, y) === MapObject.Tree);
      case "quarry":
        return nearest((x, y) => obj(x, y) === MapObject.Rock);
      case "forester":
        return random((x, y) => this.isPlantable(x, y, false));
      case "farmer": {
        const ripe = this.wanted.grain ? nearest((x, y) => obj(x, y) === MapObject.FieldRipe) : null;
        if (ripe) return ripe;
        let fields = 0;
        for (const c of tiles) {
          const o = obj(c.t.x, c.t.y);
          if (o === MapObject.Field || o === MapObject.FieldRipe) fields++;
        }
        // Reservierte Felder (gerade in Arbeit) zählen mit
        for (const i of this.reservedTiles) {
          const x = i % m.width;
          const y = Math.floor(i / m.width);
          if ((x - b.x) ** 2 + (y - b.y) ** 2 <= R * R && obj(x, y) === MapObject.None) fields++;
        }
        if (fields >= BALANCE.maxFieldsPerFarm) return null;
        return nearest((x, y) => this.isPlantable(x, y, true));
      }
      case "fisher":
        return random((x, y) => {
          const t = m.getTerrain(x, y);
          if (t === Terrain.Water || t === Terrain.Swamp || this.buildingIdAt(x, y) >= 0) return false;
          const water = (ax: number, ay: number) => m.inBounds(ax, ay) && m.getTerrain(ax, ay) === Terrain.Water;
          return water(x + 1, y) || water(x - 1, y) || water(x, y + 1) || water(x, y - 1);
        });
      case "hunter":
        return random((x, y) => {
          const t = m.getTerrain(x, y);
          return (t === Terrain.Meadow || t === Terrain.Forest) && this.buildingIdAt(x, y) < 0;
        });
    }
  }

  /** Wo der Arbeiter steht: vor Bäumen, Felsen und Feldern, sonst mitten auf dem Feld. */
  private approachPoint(kind: OutdoorKind, t: Tile): Pos {
    if (kind === "woodcutter" || kind === "quarry" || kind === "farmer") return { x: t.x + 0.5, y: t.y + 0.95 };
    return center(t);
  }

  /** Ergebnis der Arbeit am Ziel. Gibt die gewonnene Ware zurück (oder null). */
  private finishOutdoor(kind: OutdoorKind, t: Tile): WareType | null {
    const i = this.idx(t.x, t.y);
    const objects = this.map.objects;
    const set = (o: MapObject) => {
      objects[i] = o;
      this.changedTiles.push(t);
    };
    switch (kind) {
      case "woodcutter":
        if (objects[i] !== MapObject.Tree) return null;
        set(MapObject.None);
        return "log";
      case "quarry": {
        if (objects[i] !== MapObject.Rock) return null;
        const left = (this.rockStones.get(i) ?? BALANCE.stonesPerRock) - 1;
        if (left <= 0) {
          this.rockStones.delete(i);
          set(MapObject.None);
        } else this.rockStones.set(i, left);
        return "stone";
      }
      case "forester":
        if (objects[i] !== MapObject.None || this.roadAt[i] >= 0 || this.flagAt[i] >= 0 || this.buildingAt[i] >= 0 || this.footprintAt[i] >= 0) return null;
        set(MapObject.Sapling);
        this.growth.set(i, BALANCE.saplingGrowTime);
        return null;
      case "farmer":
        if (objects[i] === MapObject.FieldRipe) {
          set(MapObject.None);
          return "grain";
        }
        if (objects[i] !== MapObject.None || this.roadAt[i] >= 0 || this.flagAt[i] >= 0 || this.buildingAt[i] >= 0 || this.footprintAt[i] >= 0) return null;
        set(MapObject.Field);
        this.growth.set(i, BALANCE.fieldGrowTime);
        return null;
      case "fisher":
        return this.rng.chance(BALANCE.fishChance) ? "fish" : null;
      case "hunter":
        return this.rng.chance(BALANCE.huntChance) ? "meat" : null;
    }
  }

  /** Setzlinge werden zu Bäumen, Felder reifen. */
  private grow(dt: number): void {
    for (const [i, left] of this.growth) {
      const rest = left - dt;
      if (rest > 0) {
        this.growth.set(i, rest);
        continue;
      }
      this.growth.delete(i);
      const o = this.map.objects[i];
      const tile = { x: i % this.map.width, y: Math.floor(i / this.map.width) };
      if (o === MapObject.Sapling) this.map.objects[i] = MapObject.Tree;
      else if (o === MapObject.Field) this.map.objects[i] = MapObject.FieldRipe;
      else continue;
      this.changedTiles.push(tile);
    }
  }
}
