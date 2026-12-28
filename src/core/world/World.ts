import { MAX_SLOPE_LARGE, MAX_SLOPE_MEDIUM, MAX_SLOPE_SMALL } from "../constants";
import { base64ToBytes, bytesToBase64, GameMap, type MapSave } from "../GameMap";
import { BuildSize, MapObject, OBJECT_NAMES, Resource, TERRAIN_NAMES, Terrain } from "../types";
import { Random } from "../random";
import {
  BALANCE,
  BUILDINGS,
  DEFAULT_DISTRIBUTION,
  FOOD_TYPES,
  PLAYER_COLORS,
  PLAYER_NAMES,
  TERRITORY,
  JOB_TOOLS,
  OUTDOOR_OUTPUT,
  MATERIAL_TYPES,
  START_STOCK,
  stockTarget,
  TOOL_TARGET,
  TOOL_TYPES,
  isTool,
  type AiLevel,
  type MaterialType,
  type ToolType,
  WARE_PRIORITY,
  WARE_TYPES,
  WAREHOUSE_TYPES,
  type BuildingType,
  type Job,
  type OutdoorKind,
  type StockType,
  type WareType,
} from "./defs";
import { FlagHeap } from "./FlagHeap";
import { findTilePath, isoLength, type Tile } from "./pathfinding";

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
  owner: number;
}

/** Ein Straßenabschnitt zwischen zwei Flaggen. Auf jedem arbeitet genau ein Träger. */
export interface Segment {
  id: number;
  a: number;
  b: number;
  /** Felder von Flagge a bis Flagge b, beide Enden eingeschlossen. */
  path: Tile[];
  carrier: number | null;
  owner: number;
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
  owner: number;
  /** Außenposten: bisher gegessene Mahlzeiten (für das Wachstum) und beanspruchter Radius. */
  meals?: number;
  claim?: number;
  /** Außenposten: wie lange schon ohne Nahrung (ms); bei TERRITORY.shrinkInterval schrumpft der Radius. */
  hunger?: number;
  /** Werkzeugmacher: Werkzeug, das gerade entsteht. */
  making?: WareType;
  /** Mine: kein Rohstoff mehr im Umkreis. */
  exhausted?: boolean;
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
  owner: number;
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
  /** Lager, in das der Siedler gerade heimkehrt (bekommt dort sein Werkzeug zurück). */
  home?: number | null;
  owner: number;
}

/** Ein Reich: der Spieler oder ein KI-Gegner. Alles im Reich gehört ihm (`owner` = id). */
export interface Player {
  id: number;
  name: string;
  color: number;
  ai: boolean;
  /** Nur KI-Reiche: Schwierigkeit. */
  aiLevel?: AiLevel;
  hqId: number;
  /** Transport-Reihenfolge der Waren: vorne = wird zuerst getragen. */
  transportOrder: WareType[];
  /** Verteilung knapper Waren: Betriebe vorne werden zuerst beliefert. */
  distribution: Partial<Record<WareType, BuildingType[]>>;
  produced: Record<WareType, number>;
  /** Wird eine Ware gerade gebraucht (von einem Betrieb oder fürs Lagerziel)? */
  wanted: Record<WareType, boolean>;
  /** Anzahl eigener Landfelder (ohne Wasser). */
  land: number;
}

/** Alles, was eine Welt zum Weiterspielen braucht. Belegungs-Arrays werden beim Laden neu aufgebaut. */
export interface WorldSave {
  map: MapSave;
  time: number;
  nextId: number;
  economyTimer: number;
  rng: number;
  /** Nur Spielstand-Version 1 (ein Spieler): */
  hqId?: number;
  produced?: Record<WareType, number>;
  wanted?: Record<WareType, boolean>;
  flags: Flag[];
  segments: Segment[];
  buildings: Building[];
  wares: Ware[];
  settlers: Settler[];
  growth: [number, number][];
  rockStones: [number, number][];
  /** Ab Metall-Kette: angebrochene Rohstoff-Felder. */
  resourceAmount?: [number, number][];
  /** Spielstand-Version 1 hatte die Einstellungen direkt in der Welt (nur ein Spieler). */
  transportOrder?: WareType[];
  distribution?: Partial<Record<WareType, BuildingType[]>>;
  /** Ab Version 2: Reiche, Gebiet (Base64, Besitzer + 1) und Sieger. */
  players?: Player[];
  territory?: string;
  winner?: number | null;
  winReason?: "share" | "stalemate" | null;
  landChangedAt?: number;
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
  /** Gebiet: Besitzer je Feld (−1 = niemand). */
  readonly territory: Int8Array;
  /** Wird true, wenn sich Grenzen ändern (für die Darstellung). */
  territoryDirty = true;
  /** Alle Reiche; Index = Besitzer-Nummer. Reich 0 ist der Spieler. */
  readonly players: Player[] = [];
  /** Reich, das gewonnen hat (null = Spiel läuft). */
  winner: number | null = null;
  /** Warum das Spiel endete: 50 % erreicht oder Stillstand. */
  winReason: "share" | "stalemate" | null = null;
  /** Zuletzt gesehene Gebietsgrößen (als Prüfsumme) und wann sie sich zuletzt geändert haben. */
  private landSignature = 0;
  private landChangedAt = 0;
  /** Felder, die zum Land zählen (alles außer Wasser). */
  landTotal: number;

  time = 0;
  private nextId = 1;
  private economyTimer = 0;
  /** Ziele draußen, zu denen schon jemand unterwegs ist. */
  private reservedTiles = new Set<number>();
  /** Wachsende Setzlinge und Felder: Feldindex → verbleibende Zeit in ms. */
  private readonly growth = new Map<number, number>();
  /** Verbleibende Steine pro angebrochenem Felsen. */
  private readonly rockStones = new Map<number, number>();
  /** Verbleibende Rohstoff-Einheiten pro angebrochenem Bergfeld. */
  private readonly resourceAmount = new Map<number, number>();
  private readonly rng: Random;
  /** Transport-Rang je Reich und Ware, aus `Player.transportOrder` berechnet. */
  private readonly transportRanks = new Map<number, Record<MaterialType, number>>();
  /** Zähler für Änderungen am Straßennetz; Wege-Zwischenspeicher gilt nur für denselben Stand. */
  private routeVersion = 0;
  private readonly routeCache = new Map<number, { v: number; dist: Map<number, number>; parent: Map<number, Segment> }>();

  constructor(readonly map: GameMap) {
    const n = map.width * map.height;
    this.flagAt = new Int32Array(n).fill(-1);
    this.roadAt = new Int32Array(n).fill(-1);
    this.buildingAt = new Int32Array(n).fill(-1);
    this.footprintAt = new Int32Array(n).fill(-1);
    this.territory = new Int8Array(n).fill(-1);
    this.rng = new Random(map.seed ^ 0x5bd1e995);
    this.landTotal = 0;
    for (let i = 0; i < n; i++) if (map.terrain[i] !== Terrain.Water) this.landTotal++;
  }

  // ---------------------------------------------------------------- Reiche

  /** Neues Reich anlegen (Farbe und Name nach Nummer). */
  addPlayer(ai = false): Player {
    const id = this.players.length;
    const p: Player = {
      id,
      name: PLAYER_NAMES[id] ?? `Reich ${id + 1}`,
      color: PLAYER_COLORS[id % PLAYER_COLORS.length],
      ai,
      hqId: -1,
      transportOrder: [...MATERIAL_TYPES].sort((a, b) => WARE_PRIORITY[a] - WARE_PRIORITY[b]),
      distribution: structuredClone(DEFAULT_DISTRIBUTION),
      produced: emptyWares(),
      wanted: Object.fromEntries(WARE_TYPES.map((t) => [t, true])) as Record<WareType, boolean>,
      land: 0,
    };
    this.players.push(p);
    this.setTransportOrder(p.transportOrder, id);
    return p;
  }

  player(id: number): Player {
    return this.players[id];
  }

  /** Langhaus eines Reichs. */
  hqOf(owner: number): Building {
    return this.buildings.get(this.players[owner].hqId)!;
  }

  /** Langhaus des Spielers (Reich 0). */
  get hq(): Building {
    return this.hqOf(0);
  }

  get hqId(): number {
    return this.players[0]?.hqId ?? -1;
  }

  /** Hergestelltes des Spielers (Reich 0). */
  get produced(): Record<WareType, number> {
    return this.players[0].produced;
  }

  get transportOrder(): WareType[] {
    return this.players[0].transportOrder;
  }

  get distribution(): Partial<Record<WareType, BuildingType[]>> {
    return this.players[0].distribution;
  }

  set distribution(d: Partial<Record<WareType, BuildingType[]>>) {
    this.players[0].distribution = d;
  }

  // ---------------------------------------------------------------- Gebiet

  ownerAt(x: number, y: number): number {
    return this.map.inBounds(x, y) ? this.territory[this.idx(x, y)] : -1;
  }

  /** Freies Land im Umkreis für ein Reich beanspruchen (schon vergebenes Land bleibt, wie es ist). */
  claim(owner: number, cx: number, cy: number, radius: number): number {
    let gained = 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius + radius) continue; // etwas runder als ein reiner Kreis
        const x = cx + dx;
        const y = cy + dy;
        if (!this.map.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (this.territory[i] !== -1) continue;
        this.territory[i] = owner;
        if (this.map.terrain[i] !== Terrain.Water) {
          this.players[owner].land++;
          gained++;
        }
      }
    }
    if (gained) this.territoryDirty = true;
    return gained;
  }

  /** Anteil des Landes, das einem Reich gehört (0 bis 1). */
  landShare(owner: number): number {
    return this.landTotal ? this.players[owner].land / this.landTotal : 0;
  }

  /** Prüfsumme der Gebietsgrößen: ändert sie sich, hat sich an einem Gebiet etwas getan. */
  private landSum(): number {
    return this.players.reduce((n, p) => n * 31 + p.land, 7);
  }

  private checkWinner(): void {
    if (this.winner !== null) return;
    for (const p of this.players) {
      if (this.landShare(p.id) >= TERRITORY.winShare) {
        this.winner = p.id;
        this.winReason = "share";
        return;
      }
    }
    // Stillstand: Hat sich lange an keinem Gebiet etwas geändert, gewinnt das größte Reich
    const sum = this.landSum();
    if (sum !== this.landSignature) {
      this.landSignature = sum;
      this.landChangedAt = this.time;
    }
    if (
      this.players.length > 1 &&
      this.time >= TERRITORY.stalemateMinTime &&
      this.time - this.landChangedAt >= TERRITORY.stalemateTime &&
      this.freeLandShare() <= TERRITORY.stalemateFreeShare
    ) {
      const best = [...this.players].sort((a, b) => b.land - a.land)[0];
      this.winner = best.id;
      this.winReason = "stalemate";
    }
  }

  /** Anteil des Landes, das noch niemandem gehört. */
  freeLandShare(): number {
    const taken = this.players.reduce((n, p) => n + p.land, 0);
    return this.landTotal ? 1 - taken / this.landTotal : 0;
  }

  /** Wie lange sich schon an keinem Gebiet etwas geändert hat (ms). */
  get stalemateFor(): number {
    return this.time - this.landChangedAt;
  }

  /** Debug/Tests: alles noch freie Land einem Reich geben. */
  debugClaimAll(owner = 0): void {
    this.claim(owner, Math.floor(this.map.width / 2), Math.floor(this.map.height / 2), Math.max(this.map.width, this.map.height));
  }

  // ---------------------------------------------------------------- Speichern und Laden

  /** Momentaufnahme der Welt. Danach sofort mit JSON.stringify sichern (enthält Verweise auf lebende Objekte). */
  toSave(): WorldSave {
    return {
      map: this.map.toSave(),
      time: this.time,
      nextId: this.nextId,
      economyTimer: this.economyTimer,
      rng: this.rng.getState(),
      players: this.players,
      territory: bytesToBase64(Uint8Array.from(this.territory, (v) => v + 1)),
      winner: this.winner,
      winReason: this.winReason,
      landChangedAt: this.landChangedAt,
      flags: [...this.flags.values()],
      segments: [...this.segments.values()],
      buildings: [...this.buildings.values()],
      wares: [...this.wares.values()],
      settlers: [...this.settlers.values()],
      growth: [...this.growth],
      rockStones: [...this.rockStones],
      resourceAmount: [...this.resourceAmount],
    };
  }

  /** Welt aus einem Spielstand wiederherstellen. Reihenfolgen bleiben erhalten, damit das Spiel identisch weiterläuft. */
  static fromSave(s: WorldSave): World {
    const world = new World(GameMap.fromSave(s.map));
    world.time = s.time;
    world.nextId = s.nextId;
    world.economyTimer = s.economyTimer;
    world.rng.setState(s.rng);
    world.winner = s.winner ?? null;
    world.winReason = s.winReason ?? (world.winner !== null ? "share" : null);
    world.landChangedAt = s.landChangedAt ?? s.time;
    if (s.players) {
      for (const p of s.players) {
        world.players.push({ ...p, distribution: { ...DEFAULT_DISTRIBUTION, ...p.distribution } });
        world.setTransportOrder(p.transportOrder, p.id);
      }
    } else {
      // Spielstand-Version 1: ein Spieler, Einstellungen lagen direkt in der Welt
      const p = world.addPlayer();
      p.hqId = s.hqId ?? -1;
      if (s.produced) Object.assign(p.produced, s.produced);
      if (s.wanted) Object.assign(p.wanted, s.wanted);
      if (s.transportOrder) world.setTransportOrder(s.transportOrder, 0);
      if (s.distribution) p.distribution = { ...DEFAULT_DISTRIBUTION, ...s.distribution };
    }
    const idx = (x: number, y: number) => y * world.map.width + x;

    for (const f of s.flags) {
      world.flags.set(f.id, f);
      world.flagAt[idx(f.x, f.y)] = f.id;
    }
    for (const seg of s.segments) {
      world.segments.set(seg.id, seg);
      for (let i = 1; i < seg.path.length - 1; i++) world.roadAt[idx(seg.path[i].x, seg.path[i].y)] = seg.id;
    }
    for (const b of s.buildings) {
      // Ältere Spielstände ohne neuere Felder bekommen Standardwerte
      b.settings = { ...DEFAULT_SETTINGS, ...b.settings };
      world.buildings.set(b.id, b);
      world.buildingAt[idx(b.x, b.y)] = b.id;
      if (BUILDINGS[b.type].size === BuildSize.Large) {
        for (const t of world.backTiles(b.x, b.y)) if (world.map.inBounds(t.x, t.y)) world.footprintAt[idx(t.x, t.y)] = b.id;
      }
    }
    for (const w of s.wares) world.wares.set(w.id, w);
    for (const st of s.settlers) {
      world.settlers.set(st.id, st);
      if (st.target) world.reservedTiles.add(idx(st.target.x, st.target.y));
    }
    for (const [i, ms] of s.growth) world.growth.set(i, ms);
    for (const [i, n] of s.rockStones) world.rockStones.set(i, n);
    for (const [i, n] of s.resourceAmount ?? []) world.resourceAmount.set(i, n);
    // Ältere Spielstände kennen neuere Warenarten noch nicht: fehlende Einträge auffüllen
    const fill = (rec: Record<string, number>) => {
      for (const t of WARE_TYPES) rec[t] ??= 0;
    };
    for (const b of s.buildings) {
      fill(b.stock);
      fill(b.delivered);
    }
    for (const p of world.players) {
      fill(p.produced);
      for (const t of WARE_TYPES) p.wanted[t] ??= true;
    }
    // Spielstand-Version 1: alles gehört Reich 0
    for (const e of [...s.flags, ...s.segments, ...s.buildings, ...s.wares, ...s.settlers]) e.owner ??= 0;
    if (s.territory) {
      const t = base64ToBytes(s.territory, world.territory.length, "Gebiet");
      for (let i = 0; i < t.length; i++) world.territory[i] = t[i] - 1;
    } else {
      // Version 1 kannte kein Gebiet: Langhaus-Radius und etwas Land um alles Gebaute
      const hq = world.buildings.get(world.players[0].hqId);
      if (hq) world.claim(0, hq.x, hq.y, TERRITORY.hqRadius);
      for (const b of s.buildings) world.claim(0, b.x, b.y, TERRITORY.outpostStartRadius);
      for (const f of s.flags) world.claim(0, f.x, f.y, 2);
    }
    // Landfläche je Reich aus dem Gebiet neu zählen (sicherer als gespeicherte Zahlen)
    for (const p of world.players) p.land = 0;
    for (let i = 0; i < world.territory.length; i++) {
      const o = world.territory[i];
      if (o >= 0 && world.map.terrain[i] !== Terrain.Water) world.players[o].land++;
    }
    // Sonst sähe der erste Vergleich nach dem Laden wie eine Änderung aus, und der Stillstand zählte wieder von vorn
    world.landSignature = world.landSum();
    for (const p of world.players) {
      if (!world.buildings.has(p.hqId)) throw new Error(`Spielstand beschädigt: Langhaus von ${p.name} fehlt`);
    }
    world.staticDirty = true;
    return world;
  }

  /** Neue Welt mit dem Spieler und seinem Langhaus möglichst nahe der Kartenmitte. */
  static create(map: GameMap): World {
    const world = new World(map);
    world.addPlayer();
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

  /** Langhaus eines Reichs setzen und Startgebiet beanspruchen (legt das Reich an, falls nötig). */
  placeHQ(x: number, y: number, owner = 0): Building {
    while (this.players.length <= owner) this.addPlayer(this.players.length > 0);
    if (!this.canPlaceBuilding("hq", x, y, undefined, undefined, owner)) throw new Error("Langhaus kann hier nicht stehen");
    this.claim(owner, x, y, TERRITORY.hqRadius);
    const hq = this.placeBuilding("hq", x, y, true, owner)!;
    hq.stock = { ...START_STOCK };
    this.players[owner].hqId = hq.id;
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
  buildSpot(x: number, y: number, owner = 0): BuildSize {
    if (this.map.getTerrain(x, y) === Terrain.Mountain && this.canPlaceBuilding("coalmine", x, y, undefined, undefined, owner)) return BuildSize.Mine;
    if (this.canPlaceBuilding("farm", x, y, undefined, undefined, owner)) return BuildSize.Large;
    if (this.canPlaceBuilding("sawmill", x, y, undefined, undefined, owner)) return BuildSize.Medium;
    if (this.canPlaceBuilding("woodcutter", x, y, undefined, undefined, owner)) return BuildSize.Small;
    if (this.canPlaceFlag(x, y, undefined, undefined, owner) && this.roadAt[this.idx(x, y)] < 0) return BuildSize.Flag;
    return BuildSize.None;
  }

  /** Suchradius für Arbeit draußen, inklusive Einstellung. 0 = keine Arbeit draußen. */
  workRadius(b: Building): number {
    const o = BUILDINGS[b.type].outdoor;
    return o ? Math.max(1, o.radius + b.settings.radiusBonus) : 0;
  }

  /** Wird diese Ware gerade gebraucht (von einem Betrieb oder fürs Lagerziel)? */
  isWanted(type: WareType, owner = 0): boolean {
    return this.players[owner].wanted[type];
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
  debugFillHQ(owner = 0): void {
    const hq = this.hqOf(owner);
    hq.stock.board += 30;
    hq.stock.stone += 30;
    for (const t of TOOL_TYPES) hq.stock[t] += 5;
  }

  /** Mit irgendeinem Lager über Straßen verbunden? */
  isConnected(b: Building): boolean {
    const dist = this.flagDistances(b.flag);
    return this.warehouses(b.owner).some((w) => dist.has(w.flag));
  }

  // ---------------------------------------------------------------- Lager und Prioritäten

  isWarehouse(b: Building | undefined): boolean {
    return !!b && b.done && WAREHOUSE_TYPES.includes(b.type);
  }

  /** Alle fertigen Lager (Langhaus und Lagerhäuser) eines Reichs. */
  warehouses(owner = 0): Building[] {
    return [...this.buildings.values()].filter((b) => b.owner === owner && this.isWarehouse(b));
  }

  /** Gesamtbestand aller Lager eines Reichs. */
  totalStock(owner = 0): Record<StockType, number> {
    const sum = emptyStock();
    for (const w of this.warehouses(owner)) for (const k of Object.keys(sum) as StockType[]) sum[k] += w.stock[k];
    return sum;
  }

  /** Nächstes Lager (über Straßen) zu einer Flagge, optional nur Lager, die `ok` erfüllen. */
  private nearestWarehouse(owner: number, dist: ReadonlyMap<number, number>, ok: (w: Building) => boolean = () => true): Building | null {
    let best: Building | null = null;
    let bestD = Infinity;
    for (const w of this.warehouses(owner)) {
      const d = dist.get(w.flag);
      if (d !== undefined && d < bestD && ok(w)) {
        best = w;
        bestD = d;
      }
    }
    return best;
  }

  /** Neue Transport-Reihenfolge setzen (fehlende Waren werden hinten angehängt). */
  setTransportOrder(order: WareType[], owner = 0): void {
    const clean = order.filter((t, i) => (MATERIAL_TYPES as WareType[]).includes(t) && order.indexOf(t) === i) as MaterialType[];
    for (const t of MATERIAL_TYPES) if (!clean.includes(t)) clean.push(t);
    this.players[owner].transportOrder = clean;
    const rank = {} as Record<MaterialType, number>;
    clean.forEach((t, i) => (rank[t] = i));
    this.transportRanks.set(owner, rank);
  }

  /** Transport-Rang einer Ware: Werkzeuge immer zuerst, sonst nach der Reihenfolge des Reichs. */
  private transportRank(owner: number, type: WareType): number {
    if (isTool(type)) return -1;
    return this.transportRanks.get(owner)?.[type] ?? WARE_PRIORITY[type];
  }

  /** Rang eines Betriebs bei der Verteilung einer Ware (kleiner = zuerst). */
  private distributionRank(b: Building, type: WareType): number {
    const order = this.players[b.owner].distribution[type];
    const i = order ? order.indexOf(b.type) : -1;
    return i < 0 ? 99 : i;
  }

  private totalCost(type: BuildingType): number {
    return Object.values(BUILDINGS[type].cost).reduce((s, n) => s + (n ?? 0), 0);
  }

  // ---------------------------------------------------------------- Flaggen

  /**
   * Darf hier eine Flagge stehen? Mit `why` werden alle Gründe dagegen gesammelt (für die Diagnose),
   * ohne `why` bricht die Prüfung beim ersten Grund ab (schnell, für das Spiel).
   */
  canPlaceFlag(x: number, y: number, why?: string[], at?: Tile[], owner = 0, checkLand = true): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) {
      why?.push("außerhalb der Karte");
      return false;
    }
    const land = this.territory[this.idx(x, y)];
    if (checkLand ? land !== owner : land !== owner && land !== -1) {
      why?.push(land === -1 ? "außerhalb des eigenen Gebiets" : `Gebiet von ${this.players[land].name}`);
      at?.push({ x, y });
      if (!why) return false;
    }
    let ok = checkLand ? this.territory[this.idx(x, y)] === owner : this.territory[this.idx(x, y)] <= -1 || this.territory[this.idx(x, y)] === owner;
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

  placeFlag(x: number, y: number, owner = 0, checkLand = true): Flag | null {
    if (!this.canPlaceFlag(x, y, undefined, undefined, owner, checkLand)) return null;
    const flag: Flag = { id: this.nextId++, x, y, wares: [], segments: [], building: null, owner };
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
    if (flag.building !== null && this.buildings.get(flag.building)?.type === "hq") return false;
    if (flag.building !== null) this.removeBuilding(flag.building);
    for (const segId of [...flag.segments]) this.removeSegment(segId);
    for (const wid of flag.wares) this.deleteWare(wid);
    this.flagAt[this.idx(flag.x, flag.y)] = -1;
    this.flags.delete(id);
    this.staticDirty = true;
    return true;
  }

  // ---------------------------------------------------------------- Straßen

  private roadPassable(owner: number, x: number, y: number): boolean {
    if (this.territory[this.idx(x, y)] !== owner) return false;
    const t = this.map.getTerrain(x, y);
    if (t === Terrain.Water || t === Terrain.Swamp) return false;
    if (this.map.getObject(x, y) !== MapObject.None) return false;
    const i = this.idx(x, y);
    return this.buildingAt[i] < 0 && this.footprintAt[i] < 0 && this.roadAt[i] < 0 && this.flagAt[i] < 0;
  }

  private roadStepCost = (fx: number, fy: number, tx: number, ty: number): number =>
    1 + Math.abs(this.map.tileHeight(fx, fy) - this.map.tileHeight(tx, ty)) * 0.6;

  /** Weg für eine neue Straße von einer Flagge zu einem Feld, oder null. Baut nichts. */
  previewRoad(fromFlagId: number, tx: number, ty: number): Tile[] | null {
    const from = this.flags.get(fromFlagId);
    if (!from || !this.map.inBounds(tx, ty)) return null;
    if (from.x === tx && from.y === ty) return null;
    const target = this.flagIdAt(tx, ty);
    if (target >= 0 && this.flags.get(target)!.owner !== from.owner) return null;
    if (target < 0 && !this.canPlaceFlag(tx, ty, undefined, undefined, from.owner)) return null;
    const path = findTilePath(
      { x: from.x, y: from.y },
      { x: tx, y: ty },
      this.map.width,
      this.map.height,
      (x, y) => this.roadPassable(from.owner, x, y),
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
      const f = this.placeFlag(tx, ty, this.flags.get(fromFlagId)!.owner);
      if (!f) return null;
      target = f.id;
    }
    const seg = this.createSegment(fromFlagId, target, path);
    this.rerouteWares();
    return seg;
  }

  /** Legt den Abschnitt nur an. Wer ihn aufruft, muss danach einmal `rerouteWares` aufrufen (teuer). */
  private createSegment(a: number, b: number, path: Tile[]): Segment {
    const seg: Segment = { id: this.nextId++, a, b, path, carrier: null, owner: this.flags.get(a)!.owner };
    this.segments.set(seg.id, seg);
    this.routeVersion++;
    for (let i = 1; i < path.length - 1; i++) this.roadAt[this.idx(path[i].x, path[i].y)] = seg.id;
    this.flags.get(a)!.segments.push(seg.id);
    this.flags.get(b)!.segments.push(seg.id);
    this.staticDirty = true;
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
    this.routeVersion++;
    this.staticDirty = true;
  }

  /** Eine neue Flagge auf einer Straße teilt sie in zwei Abschnitte: ein zusätzlicher Träger kommt dazu. */
  private splitSegment(seg: Segment, flag: Flag): void {
    this.splitAt(seg, flag);
    this.rerouteWares();
  }

  private splitAt(seg: Segment, flag: Flag): void {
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
  canPlaceBuilding(type: BuildingType, x: number, y: number, why?: string[], at?: Tile[], owner = 0): boolean {
    const m = this.map;
    if (!m.inBounds(x, y)) {
      why?.push("außerhalb der Karte");
      return false;
    }
    // Das Langhaus kommt auf freies Land (es beansprucht sein Gebiet selbst), alles andere nur ins eigene Gebiet
    const checkLand = type !== "hq";
    const land = this.territory[this.idx(x, y)];
    let ok = checkLand ? land === owner : land === -1 || land === owner;
    if (!ok) {
      why?.push(land === -1 ? "außerhalb des eigenen Gebiets" : `Gebiet von ${this.players[land].name}`);
      at?.push({ x, y });
      if (!why) return false;
    }
    const fail = (reason: string, tile?: Tile) => {
      ok = false;
      why?.push(reason);
      if (tile) at?.push(tile);
      return !why;
    };
    const here = { x, y };
    const need = BUILDINGS[type].size;
    const sizeWhy: string[] | undefined = why ? [] : undefined;
    const size = this.siteSize(x, y, sizeWhy, need, at, owner);
    // Minen nur auf Minenplätzen (Berg), alles andere nie dort
    const fits = need === BuildSize.Mine ? size === BuildSize.Mine : size !== BuildSize.Mine && size >= need;
    if (!fits) {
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
      const ef = this.flags.get(existing)!;
      if (ef.owner !== owner && fail(`die Flagge rechts unten (${fx}/${fy}) gehört einem anderen Reich`, { x: fx, y: fy })) return false;
      if (ef.building !== null && fail(`die Flagge rechts unten (${fx}/${fy}) gehört schon zu einem Gebäude`, { x: fx, y: fy })) return false;
    } else {
      const flagWhy: string[] | undefined = why ? [] : undefined;
      if (!this.canPlaceFlag(fx, fy, flagWhy, at, owner, checkLand)) {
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
  siteSize(x: number, y: number, why?: string[], need: BuildSize = BuildSize.Large, at?: Tile[], owner = 0): BuildSize {
    const m = this.map;
    const base = m.buildSize(x, y);
    if (need === BuildSize.Mine) {
      if (base !== BuildSize.Mine) {
        why?.push(this.sizeProblem(x, y, need));
        at?.push({ x, y });
      }
      return base;
    }
    if (base === BuildSize.Mine || base < BuildSize.Small) {
      why?.push(this.sizeProblem(x, y, need));
      at?.push({ x, y });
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
        const land = this.territory[i];
        if (land !== -1 && land !== owner) problems.push(`fremdes Gebiet ${where}`);
        else if (this.roadAt[i] >= 0) problems.push(`Straße ${where}`);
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
    if (need === BuildSize.Mine) {
      if (t !== Terrain.Mountain) return "Minen nur auf Bergen";
      return `zu steil für eine Mine: Neigung ${m.tileSlope(x, y)}, erlaubt höchstens 2`;
    }
    if (t === Terrain.Mountain) return "Berg: hier gehen nur Minen und Flaggen";
    const slope = m.tileSlope(x, y);
    const max = need === BuildSize.Large ? MAX_SLOPE_LARGE : need === BuildSize.Medium ? MAX_SLOPE_MEDIUM : MAX_SLOPE_SMALL;
    return `zu steil: Neigung ${slope}, erlaubt höchstens ${max}`;
  }

  placeBuilding(type: BuildingType, x: number, y: number, done = false, owner = 0): Building | null {
    if (!this.canPlaceBuilding(type, x, y, undefined, undefined, owner)) return null;
    let flagId = this.flagIdAt(x + 1, y);
    if (flagId < 0) {
      const f = this.placeFlag(x + 1, y, owner, type !== "hq");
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
      leveled: done || BUILDINGS[type].size === BuildSize.Small || BUILDINGS[type].size === BuildSize.Mine || this.map.tileSlope(x, y) === 0,
      levelTarget: null,
      leveler: null,
      builder: null,
      worker: null,
      owner,
      ...(BUILDINGS[type].eatsFood ? { meals: 0, claim: 0 } : {}),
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
    if (!b || b.type === "hq") return false;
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
    // Ein abgerissener Außenposten gibt sein Land frei (Bebautes und anderweitig Abgedecktes bleibt)
    if ((b.claim ?? 0) > 0) {
      const r = b.claim!;
      b.claim = 0;
      this.buildings.delete(id);
      this.releaseLand(b.owner, b.x, b.y, r);
    }
    this.buildings.delete(id);
    this.staticDirty = true;
    return true;
  }

  private deliver(b: Building, type: WareType): void {
    if (this.isWarehouse(b) || b.done) b.stock[type]++;
    else b.delivered[type]++;
  }

  // ---------------------------------------------------------------- Wege im Straßennetz

  /** Kürzeste Folge von Abschnitten zwischen zwei Flaggen (Dijkstra), [] wenn gleich, null wenn getrennt. */
  routeFlags(from: number, to: number): { seg: Segment; from: number }[] | null {
    if (from === to) return [];
    const t = this.routeTree(to);
    if (!t.dist.has(from)) return null;
    const steps: { seg: Segment; from: number }[] = [];
    let cur = from;
    while (cur !== to) {
      const seg = t.parent.get(cur)!;
      steps.push({ seg, from: cur });
      cur = seg.a === cur ? seg.b : seg.a;
    }
    return steps;
  }

  /**
   * Kürzeste Wege im Flaggen-Netz zu einer Flagge (Dijkstra vom Ziel aus). Ergebnis wird zwischengespeichert,
   * bis sich das Netz ändert: `parent` ist je Flagge der erste Abschnitt Richtung Ziel.
   */
  private routeTree(root: number): { dist: Map<number, number>; parent: Map<number, Segment> } {
    const cached = this.routeCache.get(root);
    if (cached && cached.v === this.routeVersion) return cached;
    const dist = new Map<number, number>([[root, 0]]);
    const parent = new Map<number, Segment>();
    // Bei gleicher Entfernung gilt, was zuerst entdeckt wurde: So sind die Wege eindeutig
    const order = new Map<number, number>([[root, 0]]);
    const open = new FlagHeap();
    open.push(root, 0, 0);
    const done = new Set<number>();
    while (open.size) {
      const { flag: cur, dist: best } = open.pop();
      if (done.has(cur)) continue; // inzwischen auf kürzerem Weg erreicht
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
          parent.set(other, seg);
          let rank = order.get(other);
          if (rank === undefined) order.set(other, (rank = order.size));
          open.push(other, nd, rank);
        }
      }
    }
    if (this.routeCache.size > 4000) this.routeCache.clear();
    const t = { v: this.routeVersion, dist, parent };
    this.routeCache.set(root, t);
    return t;
  }

  private firstHop(from: number, to: number): number | null {
    if (from === to) return null;
    return this.routeTree(to).parent.get(from)?.id ?? null;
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

  private newWare(type: WareType, dest: number | null, owner: number): Ware {
    const w: Ware = { id: this.nextId++, type, flag: null, carrier: null, dest, nextSeg: null, owner };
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
    for (const seg of this.segments.values()) if (seg.carrier === null) this.spawnCarrier(seg);

    for (const b of this.buildings.values()) {
      if (b.type === "hq") continue;
      if (!b.done && !b.leveled && b.leveler === null) this.spawnWorker(b, "leveler");
      // Der Bauarbeiter verlässt das Lager erst, wenn der Planierer fertig ist
      if (!b.done && b.leveled && b.builder === null) this.spawnWorker(b, "builder");
      const job = BUILDINGS[b.type].job;
      if (b.done && job && b.worker === null) this.spawnWorker(b, job);
    }

    // Was ist schon unterwegs?
    const incoming = new Map<number, Record<WareType, number>>();
    for (const w of this.wares.values()) {
      if (w.dest === null) continue;
      const rec = incoming.get(w.dest) ?? emptyWares();
      rec[w.type]++;
      incoming.set(w.dest, rec);
    }
    const distCache = new Map<number, ReadonlyMap<number, number>>();
    const distFrom = (flag: number) => {
      let d = distCache.get(flag);
      if (!d) distCache.set(flag, (d = this.flagDistances(flag)));
      return d;
    };

    // Jedes Reich wirtschaftet für sich (Straßennetze verschiedener Reiche sind nie verbunden)
    for (const player of this.players) this.economyFor(player, incoming, distFrom);

    this.rerouteWares();
    this.checkWinner();
  }

  private economyFor(
    player: Player,
    incoming: Map<number, Record<WareType, number>>,
    distFrom: (flag: number) => ReadonlyMap<number, number>,
  ): void {
    const owner = player.id;
    const warehouses = this.warehouses(owner);
    const storeIds = new Set(warehouses.map((w) => w.id));
    const isStore = (id: number | null) => id === null || storeIds.has(id);
    const need = (b: Building, type: WareType): number => {
      const def = BUILDINGS[b.type];
      const inc = incoming.get(b.id)?.[type] ?? 0;
      return b.done ? (def.inputs[type] ?? 0) - b.stock[type] - inc : (def.cost[type] ?? 0) - b.delivered[type] - inc;
    };
    const consumers = [...this.buildings.values()].filter((b) => b.owner === owner && !this.isWarehouse(b) && b.type !== "hq");

    /** Eine Ware dieser Art für b besorgen: erst freie Ware unterwegs, dann nächstes Lager mit Bestand. */
    const supply = (b: Building, types: WareType[], dist: ReadonlyMap<number, number>): WareType | null => {
      let free: Ware | null = null;
      let freeD = Infinity;
      for (const type of types) {
        const w = this.findFreeWare(type, dist, isStore, owner);
        if (w && (dist.get(w.flag!) ?? Infinity) < freeD) {
          free = w;
          freeD = dist.get(w.flag!) ?? Infinity;
        }
      }
      if (free) {
        free.dest = b.id;
        return free.type;
      }
      const store = this.nearestWarehouse(
        owner,
        dist,
        (w) => types.some((t) => w.stock[t] > 0) && this.flags.get(w.flag)!.wares.length < BALANCE.flagCapacity,
      );
      if (!store) return null;
      // Bei mehreren möglichen Waren (Nahrung): die nehmen, von der am meisten da ist
      const type = types.filter((t) => store.stock[t] > 0).sort((a, c) => store.stock[c] - store.stock[a])[0];
      store.stock[type]--;
      this.placeWareAtFlag(this.newWare(type, b.id, owner), store.flag);
      return type;
    };

    // Bedarf decken, je Warenart in Verteilungs-Reihenfolge: Baustellen zuerst, dann nach Rang, dann nach Alter
    const openDemand = emptyWares();
    for (const type of WARE_TYPES) {
      const wanting = consumers
        .filter((b) => need(b, type) > 0)
        .sort((a, b) => Number(a.done) - Number(b.done) || this.distributionRank(a, type) - this.distributionRank(b, type) || a.id - b.id);
      for (const b of wanting) {
        let want = need(b, type);
        const dist = distFrom(b.flag);
        while (want > 0 && supply(b, [type], dist)) want--;
        if (want > 0) openDemand[type] += want;
      }
    }

    // Außenposten und Minen: Nahrung beliebiger Art bis zum Vorrat. Minen zuerst, sonst fehlt am Ende Werkzeug.
    const eaters = consumers.filter((b) => b.done && BUILDINGS[b.type].food).sort((a, c) => (BUILDINGS[a.type].mine ? 0 : 1) - (BUILDINGS[c.type].mine ? 0 : 1));
    for (const b of eaters) {
      const buffer = BUILDINGS[b.type].food;
      if (!b.done || !buffer) continue;
      const inc = incoming.get(b.id);
      let want = buffer - FOOD_TYPES.reduce((n, t) => n + b.stock[t] + (inc?.[t] ?? 0), 0);
      const dist = distFrom(b.flag);
      while (want > 0 && supply(b, FOOD_TYPES, dist)) want--;
      if (want > 0) for (const t of FOOD_TYPES) openDemand[t] += want;
    }

    // Lagerziel über alle Lager: Ware gebraucht, wenn ein Betrieb noch Bedarf hat oder die Lager unter dem Ziel liegen
    const toStore = emptyWares();
    for (const w of this.wares.values()) if (w.owner === owner && isStore(w.dest)) toStore[w.type]++;
    const total = this.totalStock(owner);
    for (const type of WARE_TYPES) {
      player.wanted[type] = openDemand[type] > 0 || total[type] + toStore[type] < stockTarget(type);
    }

    // Was niemand braucht, geht ins nächstgelegene Lager
    const storeDist = warehouses.map((w) => ({ w, d: distFrom(w.flag) }));
    for (const ware of this.wares.values()) {
      if (ware.owner !== owner || ware.dest !== null || ware.flag === null) continue;
      let best: Building | null = null;
      let bestD = Infinity;
      for (const { w, d } of storeDist) {
        const x = d.get(ware.flag);
        if (x !== undefined && x < bestD) {
          bestD = x;
          best = w;
        }
      }
      if (best) ware.dest = best.id;
    }
  }

  /** Entfernung (in Feldern entlang der Straßen) von einer Flagge zu allen erreichbaren Flaggen. */
  /** Wegstrecke von einer Flagge zu allen erreichbaren Flaggen (zwischengespeichert; nicht verändern). */
  flagDistances(from: number): ReadonlyMap<number, number> {
    return this.routeTree(from).dist;
  }

  /** Nächstgelegene freie Ware dieser Art (liegt an einer Flagge, will nur ins Lager oder noch nirgends hin). */
  private findFreeWare(type: WareType, dist: ReadonlyMap<number, number>, isStore: (id: number | null) => boolean, owner: number): Ware | null {
    let best: Ware | null = null;
    let bestLen = Infinity;
    for (const w of this.wares.values()) {
      if (w.type !== type || w.flag === null || w.owner !== owner) continue;
      if (!isStore(w.dest)) continue;
      const len = dist.get(w.flag);
      if (len !== undefined && len < bestLen) {
        bestLen = len;
        best = w;
      }
    }
    return best;
  }

  private newSettler(job: Job, at: Tile, owner: number): Settler {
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
      owner,
    };
    this.settlers.set(s.id, s);
    return s;
  }

  private removeSettler(s: Settler, returnTool: boolean): void {
    const tool = JOB_TOOLS[s.job];
    if (returnTool && tool) {
      const home = s.home != null ? this.buildings.get(s.home) : undefined;
      (this.isWarehouse(home) ? home! : this.hqOf(s.owner)).stock[tool]++;
    }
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

  /** Träger kommen aus dem Lager, das einem Ende des Abschnitts am nächsten liegt. */
  private spawnCarrier(seg: Segment): void {
    const da = this.flagDistances(seg.a);
    const db = this.flagDistances(seg.b);
    const wa = this.nearestWarehouse(seg.owner, da);
    const wb = this.nearestWarehouse(seg.owner, db);
    if (!wa && !wb) return;
    const viaA = !!wa && (!wb || da.get(wa.flag)! <= db.get(wb.flag)!);
    const store = (viaA ? wa : wb)!;
    const route = this.routeFlags(store.flag, viaA ? seg.a : seg.b)!;
    const mid = Math.floor((seg.path.length - 1) / 2);
    const s = this.newSettler("carrier", { x: store.x, y: store.y }, seg.owner);
    s.path = [
      center(this.flags.get(store.flag)!),
      ...this.routeWaypoints(route),
      ...this.segmentWaypoints(seg, viaA ? 0 : seg.path.length - 1, mid),
    ];
    s.state = "to-seg";
    s.segment = seg.id;
    s.segIndex = mid;
    seg.carrier = s.id;
  }

  /** Arbeiter kommen aus dem nächstgelegenen Lager, das das nötige Werkzeug hat. */
  private spawnWorker(b: Building, job: Job): void {
    const tool = JOB_TOOLS[job];
    const store = this.nearestWarehouse(b.owner, this.flagDistances(b.flag), (w) => !tool || w.stock[tool] > 0);
    if (!store) return;
    const route = this.routeFlags(store.flag, b.flag);
    if (!route) return;
    if (tool) store.stock[tool]--;
    const s = this.newSettler(job, { x: store.x, y: store.y }, b.owner);
    s.home = store.id; // Werkzeug geht beim Abriss hierher zurück
    s.path = [center(this.flags.get(store.flag)!), ...this.routeWaypoints(route), center(b)];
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
      // Strecke so lang, wie sie im Bild aussieht: waagerecht über die Ecke ist weiter als senkrecht
      const d = isoLength(dx, dy);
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
            const toStorage = w.dest === null || this.isWarehouse(this.buildings.get(w.dest));
            const score =
              (fid === atEnd ? 0 : 2000) + (toStorage ? 1000 : 0) + this.transportRank(seg.owner, w.type) * 100 + Math.min(99, (w.id % 1e6) / 1e4);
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
              if (x.nextSeg === seg.id && x.carrier === null && (!back || this.transportRank(seg.owner, x.type) < this.transportRank(seg.owner, back.type))) back = x;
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

  /** Zurück ins nächstgelegene Lager (dort wird das Werkzeug wieder eingelagert). */
  private sendHome(s: Settler): void {
    const b = s.building !== null ? this.buildings.get(s.building) : undefined;
    const store = b ? this.nearestWarehouse(b.owner, this.flagDistances(b.flag)) : null;
    const route = b && store ? this.routeFlags(b.flag, store.flag) : null;
    if (b && store && route) {
      s.path = [center(this.flags.get(b.flag)!), ...this.routeWaypoints(route), center(store)];
      s.state = "returning";
      s.building = null;
      s.home = store.id;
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

        // Außenposten: der Wächter isst regelmäßig, und mit jeder Mahlzeit wächst das Gebiet
        if (def.eatsFood) {
          this.outpostMeal(b, s);
          return;
        }

        // Vom Spieler angehalten
        if (b.settings.stopped) {
          b.paused = false;
          s.timer = 1000;
          return;
        }
        // Lager voll und niemand braucht die Ware: Pause (der Werkzeugmacher wählt selbst, was gebraucht wird)
        const ignore = b.settings.ignoreStockTarget;
        let out: WareType | null;
        if (def.recipe?.out === "tool") {
          out = this.chooseTool(b.owner, ignore);
          b.paused = out === null;
        } else {
          out = def.recipe ? def.recipe.out : OUTDOOR_OUTPUT[def.outdoor?.kind ?? "forester"];
          b.paused = out !== null && !this.players[b.owner].wanted[out] && !ignore;
        }
        if (b.paused) {
          s.timer = 2000;
          return;
        }

        if (def.recipe) {
          // Werkstatt (und Mine): arbeiten, sobald alle Zutaten, Nahrung und Rohstoff da sind
          const needs = Object.entries(def.recipe.in) as [WareType, number][];
          const food = def.mine ? FOOD_TYPES.filter((t) => b.stock[t] > 0).sort((a, c) => b.stock[c] - b.stock[a])[0] : undefined;
          const vein = def.mine ? this.findMineTile(b) : null;
          b.exhausted = !!def.mine && vein === null;
          if (needs.every(([t, n]) => b.stock[t] >= n) && (!def.mine || (food && vein !== null))) {
            for (const [t, n] of needs) b.stock[t] -= n;
            if (food) b.stock[food]--;
            if (vein !== null) this.mineOne(vein);
            b.making = out ?? undefined;
            s.state = "working";
            s.timer = def.recipe.time * b.settings.timeFactor;
          } else s.timer = b.exhausted ? 5000 : 500;
        } else if (def.outdoor) {
          // Draußen: Ziel suchen, reservieren, hingehen
          const target = this.findOutdoorTarget(b, def.outdoor.kind, this.workRadius(b));
          if (!target) {
            s.timer = 4000;
            return;
          }
          this.reservedTiles.add(this.idx(target.x, target.y));
          s.target = target;
          // Erst aus der Tür zur Flagge, dann zu Fuß um Gebäude, Bäume, Felsen und Wasser herum zum Ziel
          const flag = this.flags.get(b.flag)!;
          const out = center(flag);
          s.path = [out, ...this.walkPath(out, this.approachPoint(def.outdoor.kind, target))];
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
          this.players[b.owner].produced[ware]++;
        }
        // Zurück über die Flagge ins Haus
        const back = center(this.flags.get(b.flag)!);
        s.path = [...this.walkPath({ x: s.x, y: s.y }, back), home];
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
        const out = def.recipe!.out === "tool" ? b.making! : def.recipe!.out;
        b.making = undefined;
        b.output.push(out);
        this.players[b.owner].produced[out]++;
        s.state = "home";
        s.timer = 300;
        return;
      }

      case "to-flag": {
        const f = this.flags.get(b.flag)!;
        if (f.wares.length >= BALANCE.flagCapacity) return; // warten, bis Platz ist
        const type = b.output.shift();
        if (type) this.placeWareAtFlag(this.newWare(type, null, b.owner), f.id);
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

  // ---------------------------------------------------------------- Werkzeug und Minen

  /**
   * Welches Werkzeug soll der Werkzeugmacher als Nächstes herstellen?
   * 1. eines, auf das ein Gebäude (oder eine Baustelle) gerade wartet und das nirgends vorrätig ist
   * 2. sonst das seltenste unter dem Lagerziel (TOOL_TARGET)
   * 3. sonst keins (null = Pause), außer `force`: dann das seltenste
   */
  chooseTool(owner: number, force = false): ToolType | null {
    const have = Object.fromEntries(TOOL_TYPES.map((t) => [t, 0])) as Record<ToolType, number>;
    const stock = this.totalStock(owner);
    for (const t of TOOL_TYPES) have[t] = stock[t];
    for (const w of this.wares.values()) if (w.owner === owner && isTool(w.type)) have[w.type]++;
    for (const b of this.buildings.values()) {
      if (b.owner === owner && b.making && isTool(b.making)) have[b.making]++;
      if (b.owner === owner) for (const t of b.output) if (isTool(t)) have[t]++;
    }
    // Wer wartet auf welches Werkzeug?
    const waiting = Object.fromEntries(TOOL_TYPES.map((t) => [t, 0])) as Record<ToolType, number>;
    for (const b of this.buildings.values()) {
      if (b.owner !== owner || b.type === "hq") continue;
      if (!b.done) {
        if (!b.leveled && b.leveler === null) waiting.shovel++;
        else if (b.leveled && b.builder === null) waiting.hammer++;
        continue;
      }
      const job = BUILDINGS[b.type].job;
      const tool = job ? JOB_TOOLS[job] : undefined;
      if (tool && b.worker === null) waiting[tool]++;
    }
    let best: ToolType | null = null;
    let bestGap = 0;
    for (const t of TOOL_TYPES) {
      const gap = waiting[t] - have[t];
      if (gap > bestGap) {
        best = t;
        bestGap = gap;
      }
    }
    if (best) return best;
    const rarest = TOOL_TYPES.reduce((a, t) => (have[t] < have[a] ? t : a), TOOL_TYPES[0]);
    if (have[rarest] < TOOL_TARGET || force) return rarest;
    return null;
  }

  /** Mine: nächstes Bergfeld im Umkreis (eigenes Gebiet) mit passendem Rohstoff, oder null. */
  findMineTile(b: Building): number | null {
    const mine = BUILDINGS[b.type].mine;
    if (!mine) return null;
    const R = mine.radius;
    let best: number | null = null;
    let bestD = Infinity;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = b.x + dx;
        const y = b.y + dy;
        if (!this.map.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (this.territory[i] !== b.owner || this.map.resources[i] !== mine.resource) continue;
        const d = dx * dx + dy * dy;
        if (d <= R * R + R && d < bestD) {
          best = i;
          bestD = d;
        }
      }
    }
    return best;
  }

  /** Rohstoff-Einheiten, die eine Mine im Umkreis noch abbauen kann. */
  mineReserve(b: Building): number {
    const mine = BUILDINGS[b.type].mine;
    if (!mine) return 0;
    let sum = 0;
    const R = mine.radius;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const x = b.x + dx;
        const y = b.y + dy;
        if (!this.map.inBounds(x, y) || dx * dx + dy * dy > R * R + R) continue;
        const i = this.idx(x, y);
        if (this.territory[i] === b.owner && this.map.resources[i] === mine.resource) sum += this.resourceLeft(x, y);
      }
    }
    return sum;
  }

  /** Verbleibende Einheiten eines Rohstoffs auf einem Bergfeld. */
  resourceLeft(x: number, y: number): number {
    const i = this.idx(x, y);
    if (this.map.resources[i] === Resource.None) return 0;
    return this.resourceAmount.get(i) ?? BALANCE.resourcePerTile;
  }

  private mineOne(i: number): void {
    const left = (this.resourceAmount.get(i) ?? BALANCE.resourcePerTile) - 1;
    if (left <= 0) {
      this.resourceAmount.delete(i);
      this.map.resources[i] = Resource.None;
    } else this.resourceAmount.set(i, left);
  }

  // ---------------------------------------------------------------- Außenposten

  /** Radius, den ein Außenposten nach so vielen Mahlzeiten beansprucht. */
  static outpostRadius(meals: number): number {
    if (meals <= 0) return 0;
    return Math.min(TERRITORY.outpostMaxRadius, TERRITORY.outpostStartRadius + Math.floor((meals - 1) / TERRITORY.mealsPerRadius));
  }

  /** Mahlzeiten, ab denen ein Radius erreicht ist (Umkehrung von `outpostRadius`). */
  static mealsForRadius(r: number): number {
    if (r < TERRITORY.outpostStartRadius) return 0;
    return 1 + (r - TERRITORY.outpostStartRadius) * TERRITORY.mealsPerRadius;
  }

  private outpostMeal(b: Building, s: Settler): void {
    const food = FOOD_TYPES.filter((t) => b.stock[t] > 0).sort((a, c) => b.stock[c] - b.stock[a])[0];
    if (!food) {
      // Nichts zu essen: hungern. Wer Land hat, verliert nach und nach Radius.
      const check = 2000;
      if ((b.claim ?? 0) > 0) {
        b.hunger = (b.hunger ?? 0) + check;
        if (b.hunger >= TERRITORY.shrinkInterval * b.settings.timeFactor) {
          b.hunger = 0;
          this.shrinkOutpost(b, (b.claim ?? 0) - 1);
        }
      }
      s.timer = check; // bald wieder nachsehen
      return;
    }
    b.hunger = 0;
    b.stock[food]--;
    b.meals = (b.meals ?? 0) + 1;
    const r = World.outpostRadius(b.meals);
    if (r > (b.claim ?? 0)) {
      b.claim = r;
      this.claim(b.owner, b.x, b.y, r);
    }
    s.timer = TERRITORY.mealInterval * b.settings.timeFactor;
  }

  /** Radius eines Außenpostens verkleinern und Land freigeben (Bebautes und anderweitig Abgedecktes bleibt). */
  private shrinkOutpost(b: Building, radius: number): void {
    const old = b.claim ?? 0;
    const r = Math.max(0, radius);
    b.claim = r;
    // Wieder wachsen kostet so viele Mahlzeiten wie beim ersten Mal
    b.meals = Math.min(b.meals ?? 0, World.mealsForRadius(r));
    this.releaseLand(b.owner, b.x, b.y, old);
  }

  /** Liegt ein Feld im Umkreis wie bei `claim`? */
  private static inClaim(dx: number, dy: number, radius: number): boolean {
    return radius > 0 && dx * dx + dy * dy <= radius * radius + radius;
  }

  /** Alle Quellen, die Land beanspruchen: Langhaus und versorgte Außenposten, mit Radius. */
  private claimSources(owner?: number): { b: Building; r: number }[] {
    const out: { b: Building; r: number }[] = [];
    for (const b of this.buildings.values()) {
      if (owner !== undefined && b.owner !== owner) continue;
      if (b.type === "hq") out.push({ b, r: TERRITORY.hqRadius });
      else if (b.done && (b.claim ?? 0) > 0) out.push({ b, r: b.claim! });
    }
    return out;
  }

  /** Gehört dieses Feld wegen Bebauung fest zum Reich (Gebäude, Platz großer Gebäude, Flagge, Straße)? */
  private isBuiltBy(owner: number, i: number): boolean {
    const bid = this.buildingAt[i] >= 0 ? this.buildingAt[i] : this.footprintAt[i];
    if (bid >= 0 && this.buildings.get(bid)?.owner === owner) return true;
    if (this.flagAt[i] >= 0 && this.flags.get(this.flagAt[i])?.owner === owner) return true;
    if (this.roadAt[i] >= 0 && this.segments.get(this.roadAt[i])?.owner === owner) return true;
    return false;
  }

  /**
   * Land im alten Umkreis prüfen und freigeben, was das Reich nicht mehr hält.
   * Freies Land geht an ein anderes Reich, dessen Langhaus oder Außenposten es abdeckt, sonst an niemanden.
   */
  private releaseLand(owner: number, cx: number, cy: number, oldRadius: number): void {
    if (oldRadius <= 0) return;
    const own = this.claimSources(owner);
    const others = this.claimSources().filter((s) => s.b.owner !== owner);
    for (let dy = -oldRadius; dy <= oldRadius; dy++) {
      for (let dx = -oldRadius; dx <= oldRadius; dx++) {
        if (!World.inClaim(dx, dy, oldRadius)) continue;
        const x = cx + dx;
        const y = cy + dy;
        if (!this.map.inBounds(x, y)) continue;
        const i = this.idx(x, y);
        if (this.territory[i] !== owner) continue;
        if (this.isBuiltBy(owner, i)) continue;
        if (own.some((s) => World.inClaim(x - s.b.x, y - s.b.y, s.r))) continue;
        const water = this.map.terrain[i] === Terrain.Water;
        const taker = others.find((s) => World.inClaim(x - s.b.x, y - s.b.y, s.r));
        this.territory[i] = taker ? taker.b.owner : -1;
        if (!water) {
          this.players[owner].land--;
          if (taker) this.players[taker.b.owner].land++;
        }
        this.territoryDirty = true;
      }
    }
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
        if (this.territory[this.idx(x, y)] !== b.owner) continue; // nur im eigenen Gebiet arbeiten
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
        const ripe = this.players[b.owner].wanted.grain ? nearest((x, y) => obj(x, y) === MapObject.FieldRipe) : null;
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
  /** Kann ein Siedler zu Fuß über dieses Feld gehen? Nicht durch Gebäude (samt Platz großer Gebäude), Bäume, Felsen oder Wasser. */
  private walkable(x: number, y: number): boolean {
    if (!this.map.inBounds(x, y)) return false;
    if (this.map.getTerrain(x, y) === Terrain.Water) return false;
    const i = this.idx(x, y);
    if (this.buildingAt[i] >= 0 || this.footprintAt[i] >= 0) return false;
    const o = this.map.objects[i];
    return o !== MapObject.Tree && o !== MapObject.Rock;
  }

  /**
   * Weg zu Fuß abseits der Straßen, um Hindernisse herum. Wegpunkte sind Feldmitten (nur freie Felder) und Feldecken:
   * Bäume und Felsen stehen in der Feldmitte, auf den Kanten dazwischen ist Platz – so geht es auch durch den Wald.
   * Kanten und Ecken an Gebäuden sind gesperrt, Kanten zwischen zwei Wasserfeldern auch. Start- und Zielfeld dürfen belegt
   * sein (der Baum, den der Holzfäller fällt). Gibt die Wegpunkte bis einschließlich to zurück; ohne Weg geht es direkt.
   */
  private walkPath(from: Pos, to: Pos): Pos[] {
    const W = this.map.width;
    const H = this.map.height;
    const sx = Math.floor(from.x);
    const sy = Math.floor(from.y);
    const gx = Math.floor(to.x);
    const gy = Math.floor(to.y);
    if (sx === gx && sy === gy) return [to];
    const nCenters = W * H;
    const VW = W + 1;
    // Knoten: Feldmitte id = y·W + x; Ecke id = nCenters + j·(W+1) + i
    const pos = (id: number): Pos =>
      id < nCenters ? { x: (id % W) + 0.5, y: Math.floor(id / W) + 0.5 } : { x: (id - nCenters) % VW, y: Math.floor((id - nCenters) / VW) };
    const built = (x: number, y: number) => {
      if (!this.map.inBounds(x, y)) return false;
      const i = this.idx(x, y);
      return this.buildingAt[i] >= 0 || this.footprintAt[i] >= 0;
    };
    const water = (x: number, y: number) => !this.map.inBounds(x, y) || this.map.getTerrain(x, y) === Terrain.Water;
    const centerOk = (x: number, y: number) => (x === sx && y === sy) || (x === gx && y === gy) || this.walkable(x, y);
    const cornerOk = (i: number, j: number) =>
      i >= 0 && j >= 0 && i <= W && j <= H && !built(i - 1, j - 1) && !built(i, j - 1) && !built(i - 1, j) && !built(i, j) &&
      !(water(i - 1, j - 1) && water(i, j - 1) && water(i - 1, j) && water(i, j));
    // Kante zwischen zwei Ecken: die beiden angrenzenden Felder dürfen keine Gebäude sein und nicht beide Wasser
    const edgeOk = (ax: number, ay: number, bx: number, by: number) => {
      const [t1x, t1y, t2x, t2y] = ax === bx ? [ax - 1, Math.min(ay, by), ax, Math.min(ay, by)] : [Math.min(ax, bx), ay - 1, Math.min(ax, bx), ay];
      return !built(t1x, t1y) && !built(t2x, t2y) && !(water(t1x, t1y) && water(t2x, t2y));
    };
    const neighbours = (id: number): number[] => {
      const out: number[] = [];
      if (id < nCenters) {
        const x = id % W;
        const y = Math.floor(id / W);
        for (const [i, j] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) if (cornerOk(i, j)) out.push(nCenters + j * VW + i);
        for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
          if (this.map.inBounds(nx, ny) && centerOk(nx, ny)) out.push(ny * W + nx);
        }
      } else {
        const i = (id - nCenters) % VW;
        const j = Math.floor((id - nCenters) / VW);
        for (const [ni, nj] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
          if (cornerOk(ni, nj) && edgeOk(i, j, ni, nj)) out.push(nCenters + nj * VW + ni);
        }
        for (const [tx, ty] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
          if (this.map.inBounds(tx, ty) && centerOk(tx, ty)) out.push(ty * W + tx);
        }
      }
      return out;
    };
    // A* mit Bild-Länge (waagerecht über die Ecke ist weiter)
    const startId = sy * W + sx;
    const goalId = gy * W + gx;
    const goalPos = pos(goalId);
    const h = (id: number) => {
      const p = pos(id);
      return isoLength(goalPos.x - p.x, goalPos.y - p.y);
    };
    const g = new Map<number, number>([[startId, 0]]);
    const came = new Map<number, number>();
    const heap: [number, number][] = [[h(startId), startId]];
    const push = (item: [number, number]) => {
      heap.push(item);
      let k = heap.length - 1;
      while (k > 0) {
        const p = (k - 1) >> 1;
        if (heap[p][0] <= heap[k][0]) break;
        [heap[p], heap[k]] = [heap[k], heap[p]];
        k = p;
      }
    };
    const pop = (): [number, number] => {
      const top = heap[0];
      const last = heap.pop()!;
      if (heap.length) {
        heap[0] = last;
        let k = 0;
        for (;;) {
          const l = 2 * k + 1;
          const r = l + 1;
          let m = k;
          if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
          if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
          if (m === k) break;
          [heap[m], heap[k]] = [heap[k], heap[m]];
          k = m;
        }
      }
      return top;
    };
    let found = false;
    let expanded = 0;
    while (heap.length && expanded < 8000) {
      const [f, id] = pop();
      const gid = g.get(id)!;
      if (f > gid + h(id) + 1e-9) continue; // veralteter Eintrag
      if (id === goalId) {
        found = true;
        break;
      }
      expanded++;
      const p = pos(id);
      for (const n of neighbours(id)) {
        const q = pos(n);
        const ng = gid + isoLength(q.x - p.x, q.y - p.y);
        if (ng < (g.get(n) ?? Infinity)) {
          g.set(n, ng);
          came.set(n, id);
          push([ng + h(n), n]);
        }
      }
    }
    if (!found) return [to];
    const ids: number[] = [];
    for (let id = goalId; id !== startId; id = came.get(id)!) ids.push(id);
    ids.reverse();
    // Zielmitte durch den genauen Arbeitsplatz ersetzen
    return [...ids.slice(0, -1).map(pos), to];
  }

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
        } else {
          this.rockStones.set(i, left);
          this.changedTiles.push(t); // Felsen wird kleiner: neu zeichnen
        }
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
