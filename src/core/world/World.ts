import { GameMap } from "../GameMap";
import { Random } from "../random";
import { BuildSize, MapObject, Terrain } from "../types";
import {
  BALANCE,
  BUILDINGS,
  DEFAULT_DISTRIBUTION,
  PLAYER_COLORS,
  PLAYER_NAMES,
  TERRITORY,
  JOB_TOOLS,
  MATERIAL_TYPES,
  START_STOCK,
  TOOL_TYPES,
  isTool,
  type MaterialType,
  type ToolType,
  WARE_PRIORITY,
  WARE_TYPES,
  WAREHOUSE_TYPES,
  type BuildingType,
  type Job,
  type StockType,
  type WareType,
} from "./defs";
import { economy } from "./economy";
import { isCornerLocked, levelInstant } from "./leveling";
import {
  type Building,
  type Flag,
  type Player,
  type Segment,
  type Settler,
  type Ware,
  type WorldSave,
  center,
  DEFAULT_SETTINGS,
  emptyStock,
  emptyWares,
} from "./model";
import { grow, honeyChance } from "./outdoor";
import type { Tile } from "./pathfinding";
import { backTiles, buildSpot, canPlaceFlag, canPlaceBuilding, siteSize, previewRoad } from "./placement";
import { chooseTool, findMineTile, mineReserve, resourceLeft } from "./production";
import { RouteNet } from "./routes";
import { updateSettler } from "./settlers";
import { claim, freeLandShare, outpostRadius, mealsForRadius, releaseLand } from "./territory";
import { sendHome } from "./workers";
import { saveWorld, restoreWorld } from "./worldSave";

export type { Building, BuildingSettings, Flag, Player, Pos, Segment, Settler, SettlerState, Ware, WorldSave } from "./model";

/**
 * Die Spielwelt aller Reiche: Flaggen, Straßen, Gebäude, Siedler und Waren.
 * Reine Simulation ohne Grafik. `tick()` rückt die Welt um BALANCE.tickMs weiter.
 *
 * Die Klasse hält den Zustand und ändert ihn (bauen, abreißen, Waren und Siedler anlegen). Regeln und Abläufe stehen
 * in den Modulen daneben (placement, territory, economy, settlers …) als Funktionen, die die Welt als ersten Wert bekommen.
 * Was mit @internal markiert ist, dürfen nur diese Module benutzen.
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
  /** Zuletzt gesehene Gebietsgrößen (als Prüfsumme) und wann sie sich zuletzt geändert haben. @internal */
  landSignature = 0;
  /** @internal */
  landChangedAt = 0;
  /** Felder, die zum Land zählen (alles außer Wasser). */
  landTotal: number;

  time = 0;
  /** @internal */
  nextId = 1;
  /** @internal */
  economyTimer = 0;
  /** Ziele draußen, zu denen schon jemand unterwegs ist. @internal */
  reservedTiles = new Set<number>();
  /** Wachsende Setzlinge und Felder: Feldindex → verbleibende Zeit in ms. @internal */
  readonly growth = new Map<number, number>();
  /** Verbleibende Steine pro angebrochenem Felsen. @internal */
  readonly rockStones = new Map<number, number>();
  /** Verbleibende Rohstoff-Einheiten pro angebrochenem Bergfeld. @internal */
  readonly resourceAmount = new Map<number, number>();
  /** @internal */
  readonly rng: Random;
  /** Transport-Rang je Reich und Ware, aus `Player.transportOrder` berechnet. */
  private readonly transportRanks = new Map<number, Record<MaterialType, number>>();
  private readonly routes = new RouteNet(this.flags, this.segments);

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
    return claim(this, owner, cx, cy, radius);
  }

  /** Anteil des Landes, das einem Reich gehört (0 bis 1). */
  landShare(owner: number): number {
    return this.landTotal ? this.players[owner].land / this.landTotal : 0;
  }

  /** Anteil des Landes, das noch niemandem gehört. */
  freeLandShare(): number {
    return freeLandShare(this);
  }

  /** Wie lange sich schon an keinem Gebiet etwas geändert hat (ms). */
  get stalemateFor(): number {
    return this.time - this.landChangedAt;
  }

  /** Debug/Tests: alles noch freie Land einem Reich geben. */
  debugClaimAll(owner = 0): void {
    this.claim(owner, Math.floor(this.map.width / 2), Math.floor(this.map.height / 2), Math.max(this.map.width, this.map.height));
  }

  /** Radius, den ein Außenposten nach so vielen Mahlzeiten beansprucht. */
  static outpostRadius(meals: number): number {
    return outpostRadius(meals);
  }

  /** Mahlzeiten, ab denen ein Radius erreicht ist (Umkehrung von `outpostRadius`). */
  static mealsForRadius(r: number): number {
    return mealsForRadius(r);
  }

  // ---------------------------------------------------------------- Speichern und Laden

  /** Momentaufnahme der Welt. Danach sofort mit JSON.stringify sichern (enthält Verweise auf lebende Objekte). */
  toSave(): WorldSave {
    return saveWorld(this);
  }

  /** Welt aus einem Spielstand wiederherstellen. Reihenfolgen bleiben erhalten, damit das Spiel identisch weiterläuft. */
  static fromSave(s: WorldSave): World {
    return restoreWorld(new World(GameMap.fromSave(s.map)), s);
  }

  // ---------------------------------------------------------------- Neue Welt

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
    levelInstant(this, hq);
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

  /** @internal */
  idx(x: number, y: number): number {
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

  /** Suchradius für Arbeit draußen, inklusive Einstellung. 0 = keine Arbeit draußen. */
  workRadius(b: Building): number {
    const o = BUILDINGS[b.type].outdoor;
    return o ? Math.max(1, o.radius + b.settings.radiusBonus) : 0;
  }

  /** Imker: Chance auf Honig je Gang (0 bis 1), je nachdem wie viel im Umkreis blüht. */
  honeyChance(b: Building): number {
    return honeyChance(this, b, this.workRadius(b));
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
    levelInstant(this, b);
    const leveler = b.leveler !== null ? this.settlers.get(b.leveler) : undefined;
    if (leveler) this.removeSettler(leveler, true);
    b.done = true;
    this.staticDirty = true;
    // Unterwegs befindliche Baustoffe gehen jetzt ins Lager
    for (const w of this.wares.values()) if (w.dest === b.id) w.dest = null;
    const builder = b.builder !== null ? this.settlers.get(b.builder) : undefined;
    b.builder = null;
    if (builder) sendHome(this, builder);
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

  // ---------------------------------------------------------------- Bauregeln (placement.ts)

  /** Größtes, was der Spieler auf diesem Feld bauen könnte (für die Bauplatz-Markierungen). */
  buildSpot(x: number, y: number, owner = 0): BuildSize {
    return buildSpot(this, x, y, owner);
  }

  /** Darf hier eine Flagge stehen? `why` sammelt alle Gründe dagegen, `at` die störenden Felder. */
  canPlaceFlag(x: number, y: number, why?: string[], at?: Tile[], owner = 0, checkLand = true): boolean {
    return canPlaceFlag(this, x, y, why, at, owner, checkLand);
  }

  /** Darf dieses Gebäude hier stehen? `why` und `at` wie bei `canPlaceFlag`. */
  canPlaceBuilding(type: BuildingType, x: number, y: number, why?: string[], at?: Tile[], owner = 0): boolean {
    return canPlaceBuilding(this, type, x, y, why, at, owner);
  }

  /** Größe des Bauplatzes nach Gelände und Umgebung. */
  siteSize(x: number, y: number, why?: string[], need: BuildSize = BuildSize.Large, at?: Tile[], owner = 0): BuildSize {
    return siteSize(this, x, y, why, need, at, owner);
  }

  /** Weg für eine neue Straße von einer Flagge zu einem Feld, oder null. Baut nichts. */
  previewRoad(fromFlagId: number, tx: number, ty: number): Tile[] | null {
    return previewRoad(this, fromFlagId, tx, ty);
  }

  /** Darf der Planierer diese Ecke nicht verändern? */
  isCornerLocked(b: Building, v: Tile): boolean {
    return isCornerLocked(this, b, v);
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

  /** Nächstes Lager (über Straßen) zu einer Flagge, optional nur Lager, die `ok` erfüllen. @internal */
  nearestWarehouse(owner: number, dist: ReadonlyMap<number, number>, ok: (w: Building) => boolean = () => true): Building | null {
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

  /** Transport-Rang einer Ware: Werkzeuge immer zuerst, sonst nach der Reihenfolge des Reichs. @internal */
  transportRank(owner: number, type: WareType): number {
    if (isTool(type)) return -1;
    return this.transportRanks.get(owner)?.[type] ?? WARE_PRIORITY[type];
  }

  /** Rang eines Betriebs bei der Verteilung einer Ware (kleiner = zuerst). @internal */
  distributionRank(b: Building, type: WareType): number {
    const order = this.players[b.owner].distribution[type];
    const i = order ? order.indexOf(b.type) : -1;
    return i < 0 ? 99 : i;
  }

  /** @internal */
  totalCost(type: BuildingType): number {
    return Object.values(BUILDINGS[type].cost).reduce((s, n) => s + (n ?? 0), 0);
  }

  // ---------------------------------------------------------------- Flaggen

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
    this.routes.invalidate();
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
    this.routes.invalidate();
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
      for (const t of backTiles(x, y)) if (this.map.inBounds(t.x, t.y)) this.footprintAt[this.idx(t.x, t.y)] = b.id;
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
    for (const t of backTiles(b.x, b.y)) {
      if (this.map.inBounds(t.x, t.y) && this.footprintAt[this.idx(t.x, t.y)] === b.id) this.footprintAt[this.idx(t.x, t.y)] = -1;
    }
    // Ein abgerissener Außenposten gibt sein Land frei (Bebautes und anderweitig Abgedecktes bleibt)
    if ((b.claim ?? 0) > 0) {
      const r = b.claim!;
      b.claim = 0;
      this.buildings.delete(id);
      releaseLand(this, b.owner, b.x, b.y, r);
    }
    this.buildings.delete(id);
    this.staticDirty = true;
    return true;
  }

  private deliver(b: Building, type: WareType): void {
    if (this.isWarehouse(b) || b.done) b.stock[type]++;
    else b.delivered[type]++;
  }

  // ---------------------------------------------------------------- Wege im Straßennetz (routes.ts)

  /** Kürzeste Folge von Abschnitten zwischen zwei Flaggen, [] wenn gleich, null wenn getrennt. */
  routeFlags(from: number, to: number): { seg: Segment; from: number }[] | null {
    return this.routes.routeFlags(from, to);
  }

  /** Wegstrecke von einer Flagge zu allen erreichbaren Flaggen (zwischengespeichert; nicht verändern). */
  flagDistances(from: number): ReadonlyMap<number, number> {
    return this.routes.distances(from);
  }

  // ---------------------------------------------------------------- Waren

  /** @internal */
  newWare(type: WareType, dest: number | null, owner: number): Ware {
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

  /** Legt eine Ware an einer Flagge ab. Gehört die Flagge zum Zielgebäude, wird sie direkt eingelagert. @internal */
  placeWareAtFlag(w: Ware, flagId: number): void {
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
    w.nextSeg = dest ? this.routes.firstHop(flagId, dest.flag) : null;
  }

  /** Berechnet für alle liegenden Waren den nächsten Abschnitt neu (nach Änderungen am Straßennetz). @internal */
  rerouteWares(): void {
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
      w.nextSeg = this.routes.firstHop(w.flag, dest.flag);
    }
  }

  // ---------------------------------------------------------------- Siedler

  /** @internal */
  newSettler(job: Job, at: Tile, owner: number): Settler {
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

  /** @internal */
  removeSettler(s: Settler, returnTool: boolean): void {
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

  // ---------------------------------------------------------------- Werkzeug und Minen (production.ts)

  /** Welches Werkzeug soll der Werkzeugmacher als Nächstes herstellen? null = keins (Pause). */
  chooseTool(owner: number, force = false): ToolType | null {
    return chooseTool(this, owner, force);
  }

  /** Mine: nächstes Bergfeld im Umkreis (eigenes Gebiet) mit passendem Rohstoff, oder null. */
  findMineTile(b: Building): number | null {
    return findMineTile(this, b);
  }

  /** Rohstoff-Einheiten, die eine Mine im Umkreis noch abbauen kann (auch für einen geplanten Platz). */
  mineReserve(b: Pick<Building, "type" | "x" | "y" | "owner">): number {
    return mineReserve(this, b);
  }

  /** Verbleibende Einheiten eines Rohstoffs auf einem Bergfeld. */
  resourceLeft(x: number, y: number): number {
    return resourceLeft(this, x, y);
  }

  // ---------------------------------------------------------------- Simulation

  tick(): void {
    const dt = BALANCE.tickMs;
    this.time += dt;
    this.economyTimer += dt;
    if (this.economyTimer >= BALANCE.economyIntervalMs) {
      grow(this, this.economyTimer);
      this.economyTimer = 0;
      economy(this);
    }
    for (const s of [...this.settlers.values()]) updateSettler(this, s, dt);
  }
}
