/** Datenmodell der Spielwelt: was es gibt und was davon gespeichert wird. Keine Logik. */
import type { MapSave } from "../GameMap";
import { TOOL_TYPES, type AiLevel, WARE_TYPES, type BuildingType, type Job, type StockType, type WareType } from "./defs";
import type { Tile } from "./pathfinding";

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

/** Mitte eines Felds. */
export const center = (t: Tile): Pos => ({ x: t.x + 0.5, y: t.y + 0.5 });
export const emptyWares = (): Record<WareType, number> =>
  Object.fromEntries(WARE_TYPES.map((t) => [t, 0])) as Record<WareType, number>;
export const emptyStock = (): Record<StockType, number> =>
  Object.fromEntries([...WARE_TYPES, ...TOOL_TYPES].map((t) => [t, 0])) as Record<StockType, number>;
