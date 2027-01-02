import type { Point } from "../core/iso";
import { MapObject, OBJECT_NAMES, RESOURCE_NAMES, Resource, TERRAIN_NAMES, Terrain } from "../core/types";
import {
  AI_LEVEL_NAMES,
  BUILDINGS,
  FOOD_TYPES,
  JOB_TOOLS,
  TERRITORY,
  PLAYER_BUILDINGS,
  STOCK_NAMES,
  MATERIAL_TYPES,
  TOOL_TYPES,
  type BuildingType,
  type OutdoorKind,
  type StockType,
} from "../core/world/defs";
import { World, type Building, type Flag, type Segment, type SettlerState } from "../core/world/World";
import type { TileHighlight } from "../render/TileHighlight";
import type { Hud, PanelAction, PanelContent, StockItem } from "../ui/Hud";
import { buildingIcon, wareIcon } from "../ui/icons";

/** Reiter im Baumenü je Gebäude. */
const BUILD_CATEGORY: Partial<Record<BuildingType, string>> = {
  woodcutter: "Baustoffe",
  forester: "Baustoffe",
  quarry: "Baustoffe",
  sawmill: "Baustoffe",
  fisher: "Nahrung",
  hunter: "Nahrung",
  well: "Nahrung",
  farm: "Nahrung",
  mill: "Nahrung",
  bakery: "Nahrung",
  pigfarm: "Nahrung",
  slaughterhouse: "Nahrung",
  coalmine: "Metall",
  ironmine: "Metall",
  granitemine: "Baustoffe",
  goldmine: "Luxus",
  beekeeper: "Luxus",
  brewery: "Luxus",
  goldsmelter: "Luxus",
  mint: "Luxus",
  goldsmith: "Luxus",
  smelter: "Metall",
  toolsmith: "Metall",
  outpost: "Land",
  storehouse: "Land",
};
import { buildingDebug, flagDebug, globalDebug, roadDebug, tileDebug } from "./debugPanels";

/** Straßenbau: `pending` ist das angetippte Ziel, das noch bestätigt werden muss (Touch). */
/** Was ein Arbeiter draußen gerade tut, fürs Infofeld. */
const GATHER_TEXT: Record<OutdoorKind, string> = {
  woodcutter: "fällt einen Baum",
  forester: "pflanzt einen Baum",
  quarry: "haut Steine",
  fisher: "angelt",
  hunter: "jagt",
  farmer: "arbeitet auf dem Feld",
  beekeeper: "sammelt Honig",
};

const WORKER_TEXT: Partial<Record<SettlerState, string>> = {
  "to-work": "Arbeiter unterwegs",
  home: "bereit",
  "to-target": "geht zur Arbeit",
  "to-home": "kommt zurück",
  working: "arbeitet",
  "to-flag": "bringt Ware zur Flagge",
  "from-flag": "bringt Ware zur Flagge",
};

type Mode = { kind: "normal" } | { kind: "road"; from: number; pending: Point | null };

const ROAD_HINT = "Straße bauen: Ziel antippen (Flagge oder freies Feld)";

/**
 * Übersetzt Eingaben (Tippen, Maus) in Spielaktionen und füllt das Infofeld.
 * Modi: normal (Auswählen, Bauen) und Straßenbau (Ziel antippen).
 */
export class GameController {
  private mode: Mode = { kind: "normal" };
  /** Entwickler-Diagnose: zeigt im Infofeld, warum auf einem Feld nichts gebaut werden kann. */
  debug = false;
  private selected: Point | null = null;
  private hover: Point | null = null;

  constructor(
    private world: World,
    private readonly hud: Hud,
    private readonly highlight: TileHighlight,
  ) {}

  setWorld(world: World): void {
    this.world = world;
    this.mode = { kind: "normal" };
    this.selected = null;
    this.hover = null;
    this.hud.setMode(null);
    this.highlight.setSelected(world.map, null);
    this.highlight.setHover(world.map, null);
    this.highlight.setRoadPreview(world.map, null, null);
    this.refresh();
  }

  // ---------------------------------------------------------------- Eingaben

  /**
   * Antippen oder Klicken. Mit `needsConfirm` (Finger/Stift) baut der Straßenbau nicht sofort:
   * Das erste Antippen zeigt die Vorschau, erst ein zweites Antippen desselben Felds oder „Bauen“ baut.
   */
  tap(tile: Point | null, needsConfirm = false): void {
    if (this.mode.kind === "road") {
      if (!tile) return;
      const m = this.mode;
      if (!needsConfirm || (m.pending && m.pending.x === tile.x && m.pending.y === tile.y)) {
        this.finishRoad(m.from, tile);
      } else {
        this.proposeRoad(m.from, tile);
      }
      return;
    }
    this.select(tile);
  }

  /** „Bauen“ in der Hinweisleiste. */
  confirm(): void {
    if (this.mode.kind === "road" && this.mode.pending) this.finishRoad(this.mode.from, this.mode.pending);
  }

  private proposeRoad(from: number, tile: Point): void {
    const fromFlag = this.world.flags.get(from);
    if (!fromFlag) return this.cancelMode();
    if (fromFlag.x === tile.x && fromFlag.y === tile.y) return this.cancelMode();
    const path = this.world.previewRoad(from, tile.x, tile.y);
    this.highlight.setRoadPreview(this.world.map, path, tile);
    this.highlight.setHover(this.world.map, tile);
    if (!path) {
      this.mode = { kind: "road", from, pending: null };
      const hasFlag = this.world.flagIdAt(tile.x, tile.y) >= 0;
      this.hud.toast(!hasFlag && !this.world.canPlaceFlag(tile.x, tile.y) ? "Hier kann keine Flagge stehen" : "Kein Weg möglich (Hindernis oder zu weit)");
      this.hud.setMode(ROAD_HINT);
      return;
    }
    this.mode = { kind: "road", from, pending: tile };
    this.hud.setMode(`Straße mit ${path.length - 1} Feldern: nochmal antippen oder „Bauen“`, true);
  }

  hoverTile(tile: Point | null): void {
    this.hover = tile;
    this.highlight.setHover(this.world.map, tile);
    if (this.mode.kind === "road") this.updateRoadPreview();
    else if (!this.selected) this.refresh();
  }

  key(key: string): void {
    if (key === "escape") {
      if (this.mode.kind === "road") this.cancelMode();
      else this.select(null);
    } else if (key === "r" && this.selected) {
      const f = this.flagForTile(this.selected);
      if (f) this.startRoad(f.id);
    }
  }

  /** Gibt es etwas, das „Zurück“ zuerst abbrechen soll (Straßenbau oder ausgewähltes Feld)? */
  /** Auswahl aufheben (Knopf „X“ im Infofeld). */
  deselect(): void {
    this.select(null);
  }

  get hasSomethingToCancel(): boolean {
    return this.mode.kind === "road" || this.selected !== null;
  }

  cancelMode(): void {
    this.mode = { kind: "normal" };
    this.hud.setMode(null);
    this.highlight.setRoadPreview(this.world.map, null, null);
    this.refresh();
  }

  private select(tile: Point | null): void {
    this.selected = tile;
    this.highlight.setSelected(this.world.map, tile);
    this.refresh();
  }

  // ---------------------------------------------------------------- Straßenbau

  private startRoad(fromFlag: number): void {
    this.mode = { kind: "road", from: fromFlag, pending: null };
    const f = this.world.flags.get(fromFlag)!;
    this.select({ x: f.x, y: f.y });
    this.hud.setMode(ROAD_HINT);
    this.updateRoadPreview();
  }

  private updateRoadPreview(): void {
    if (this.mode.kind === "road" && this.mode.pending) return; // Touch-Vorschau bleibt stehen
    if (this.mode.kind !== "road" || !this.hover) {
      this.highlight.setRoadPreview(this.world.map, null, null);
      return;
    }
    const path = this.world.previewRoad(this.mode.from, this.hover.x, this.hover.y);
    this.highlight.setRoadPreview(this.world.map, path, this.hover);
  }

  private finishRoad(from: number, tile: Point): void {
    const fromFlag = this.world.flags.get(from);
    if (!fromFlag) return this.cancelMode();
    if (fromFlag.x === tile.x && fromFlag.y === tile.y) return this.cancelMode();

    const hadFlag = this.world.flagIdAt(tile.x, tile.y) >= 0;
    if (!hadFlag && !this.world.canPlaceFlag(tile.x, tile.y)) {
      this.hud.toast("Hier kann keine Flagge stehen");
      return;
    }
    const seg = this.world.buildRoad(from, tile.x, tile.y);
    if (!seg) {
      this.hud.toast("Kein Weg möglich (Hindernis oder zu weit)");
      return;
    }
    const target = seg.a === from ? seg.b : seg.a;
    if (hadFlag) {
      // An bestehender Flagge angeschlossen: fertig
      this.cancelMode();
      this.select(tile);
    } else {
      // Neue Flagge: direkt von dort weiterbauen, wie im Original
      this.startRoad(target);
    }
  }

  // ---------------------------------------------------------------- Infofeld

  /** Infofeld neu füllen; wird regelmäßig aufgerufen, damit Fortschritt und Waren aktuell bleiben. */
  refresh(): void {
    const tile = this.selected ?? this.hover;
    if (!tile) {
      this.hud.showPanel({
        id: "none",
        title: this.debug ? "Debug: Überblick" : "Feld",
        rows: [],
        hint: "Tippe oder klicke auf ein Feld",
        debug: this.debug ? globalDebug(this.world, (fn) => this.act(fn)) : undefined,
      });
    } else {
      this.hud.showPanel({ ...this.panelFor(tile, this.selected !== null), closable: this.selected !== null });
    }
    this.showWorkArea();
    this.showDiagnosisOnMap();
    this.showStock();
  }

  /** Debug: Arbeitsradius des ausgewählten Gebäudes auf der Karte zeigen. */
  private showWorkArea(): void {
    const t = this.selected;
    const bid = this.debug && t ? this.world.buildingIdAt(t.x, t.y) : -1;
    const b = bid >= 0 ? this.world.buildings.get(bid)! : null;
    const r = b ? this.world.workRadius(b) : 0;
    this.highlight.setArea(this.world.map, b && r ? { x: b.x, y: b.y } : null, r);
  }

  /** Lageranzeige unten links: Summe über alle Lager. */
  private showStock(): void {
    const stores = this.world.warehouses().length;
    const land = `Gebiet ${Math.round(this.world.landShare(0) * 100)} %`;
    this.hud.showStock(stores > 1 ? `Lager (${stores})` : "Langhaus", this.stockGroups(this.world.totalStock()), land);
  }

  /** Bestand als Textzeilen (Infofeld von Langhaus und Lagerhaus). */
  private stockRows(stock: Record<StockType, number>): [string, string][] {
    const wares = MATERIAL_TYPES.filter((t) => t === "board" || t === "stone" || stock[t] > 0);
    const tools = TOOL_TYPES.filter((t) => stock[t] > 0);
    const rows: [string, string][] = wares.map((t) => [STOCK_NAMES[t], String(stock[t])]);
    if (tools.length) rows.push(["Werkzeug", tools.map((t) => `${stock[t]} ${STOCK_NAMES[t]}`).join(", ")]);
    return rows;
  }

  private stockGroups(stock: Record<StockType, number>): { heading?: string; items: StockItem[] }[] {
    // Bretter und Steine immer zeigen, sonst nur, was da ist
    const item = (t: StockType): StockItem => ({ icon: wareIcon(t), name: STOCK_NAMES[t], count: stock[t] });
    const wares = MATERIAL_TYPES.filter((t) => t === "board" || t === "stone" || stock[t] > 0).map(item);
    const tools = TOOL_TYPES.filter((t) => stock[t] > 0).map(item);
    return [{ items: wares }, { heading: "Werkzeug", items: tools }];
  }

  private flagForTile(t: Point): Flag | null {
    const w = this.world;
    const fid = w.flagIdAt(t.x, t.y);
    if (fid >= 0) return w.flags.get(fid)!;
    const bid = w.buildingIdAt(t.x, t.y);
    if (bid >= 0) return w.flags.get(w.buildings.get(bid)!.flag)!;
    return null;
  }

  private panelFor(t: Point, withActions: boolean): PanelContent {
    const w = this.world;
    const bid = w.buildingIdAt(t.x, t.y);
    const act = (fn: () => unknown) => this.act(fn);
    let content: PanelContent;
    if (bid >= 0) {
      const b = w.buildings.get(bid)!;
      content = this.buildingPanel(b);
      if (this.debug) content.debug = buildingDebug(w, b, act);
    } else if (w.flagIdAt(t.x, t.y) >= 0) {
      const f = w.flags.get(w.flagIdAt(t.x, t.y))!;
      content = this.flagPanel(f);
      if (this.debug) content.debug = flagDebug(w, f);
    } else if (w.segmentIdAt(t.x, t.y) >= 0) {
      const seg = w.segments.get(w.segmentIdAt(t.x, t.y))!;
      content = this.roadPanel(seg, t);
      if (this.debug) {
        const d = roadDebug(w, seg);
        d.rows.push(...this.diagnoseRows(t).slice(1, 2));
        content.debug = d;
      }
    } else {
      content = this.terrainPanel(t);
      if (this.debug) content.debug = { rows: [...this.diagnoseRows(t), ...tileDebug(w, t)], actions: [] };
    }
    // Fremdes Reich: nur ansehen
    const owner = this.ownerOfObjectAt(t);
    if (owner !== null && owner !== 0) {
      const p = w.players[owner];
      content.title = `${content.title} · ${p.name}`;
      content.rows.unshift(["Reich", p.ai ? `${p.name} (KI, ${AI_LEVEL_NAMES[p.aiLevel ?? "normal"]})` : p.name]);
      content.actions = [];
    }
    if (!withActions) {
      content.actions = [];
      if (content.debug) content.debug.actions = [];
    }
    return content;
  }

  /** Besitzer des Gebäudes, der Flagge oder der Straße auf dem Feld (null = nichts davon). */
  private ownerOfObjectAt(t: Point): number | null {
    const w = this.world;
    const bid = w.buildingIdAt(t.x, t.y);
    if (bid >= 0) return w.buildings.get(bid)!.owner;
    const fid = w.flagIdAt(t.x, t.y);
    if (fid >= 0) return w.flags.get(fid)!.owner;
    const sid = w.segmentIdAt(t.x, t.y);
    if (sid >= 0) return w.segments.get(sid)!.owner;
    return null;
  }

  private act(fn: () => unknown): () => void {
    return () => {
      fn();
      this.refresh();
    };
  }

  private buildingPanel(b: Building): PanelContent {
    const w = this.world;
    const def = BUILDINGS[b.type];
    const rows: [string, string][] = [];
    const actions: PanelAction[] = [{ label: "Straße bauen", onClick: this.act(() => this.startRoad(b.flag)) }];

    if (b.type === "hq") {
      const counts = new Map<string, number>();
      for (const s of w.settlers.values()) if (s.owner === b.owner) counts.set(s.job, (counts.get(s.job) ?? 0) + 1);
      rows.push(["Träger", String(counts.get("carrier") ?? 0)]);
      rows.push(["Arbeiter", String([...counts].reduce((n, [job, c]) => (job === "carrier" || job === "builder" ? n : n + c), 0))]);
      rows.push(["Bauarbeiter", String(counts.get("builder") ?? 0)]);
      rows.push(["Bretter hergestellt", String(w.player(b.owner).produced.board)]);
      rows.push(...this.stockRows(b.stock));
      return { id: `b${b.id}`, title: def.name, icon: buildingIcon(b.type), rows, actions };
    }

    if (w.isWarehouse(b)) {
      rows.push(["Aufgabe", def.info]);
      rows.push(...this.stockRows(b.stock));
      actions.push({ label: "Abreißen (Bestand geht verloren)", danger: true, onClick: this.act(() => this.demolishBuilding(b.id)) });
      return { id: `b${b.id}`, title: def.name, icon: buildingIcon(b.type), rows, actions };
    }

    const connected = w.isConnected(b);
    if (!b.done) {
      const leveler = b.leveler !== null ? w.settlers.get(b.leveler) : undefined;
      let siteState: string;
      if (!connected) siteState = "Keine Straße zu einem Lager";
      else if (!b.leveled && leveler) siteState = leveler.state === "to-level" ? "Planierer unterwegs" : "wird planiert";
      else if (!b.leveled) siteState = w.totalStock().shovel > 0 ? "wartet auf Planierer" : "wartet auf Planierer (keine Schaufel im Lager)";
      else siteState = `Baustelle ${Math.round(w.buildProgress(b) * 100)} %`;
      rows.push(["Zustand", siteState]);
      for (const [type, n] of Object.entries(def.cost)) {
        rows.push([STOCK_NAMES[type as StockType], `${b.delivered[type as keyof typeof b.delivered]} / ${n}`]);
      }
      const builder = b.builder !== null ? w.settlers.get(b.builder) : undefined;
      rows.push([
        "Bauarbeiter",
        builder
          ? builder.state === "to-site"
            ? "unterwegs"
            : b.leveled
              ? "baut"
              : "wartet aufs Planieren"
          : !b.leveled
            ? "kommt nach dem Planieren"
            : w.totalStock().hammer > 0
              ? "wird geschickt"
              : "kein Hammer im Lager",
      ]);
    } else {
      const job = def.job!;
      const worker = b.worker !== null ? w.settlers.get(b.worker) : undefined;
      const tool = JOB_TOOLS[job];
      let state: string;
      if (worker && def.eatsFood) {
        const hungry = !FOOD_TYPES.some((t) => b.stock[t] > 0);
        const left = Math.max(0, Math.ceil((TERRITORY.shrinkInterval * b.settings.timeFactor - (b.hunger ?? 0)) / 1000));
        state =
          worker.state === "to-work"
            ? "Wächter unterwegs"
            : !hungry
              ? "bewacht das Land"
              : (b.claim ?? 0) > 0
                ? `hungrig: Gebiet schrumpft in ${left} s`
                : "hungrig: wartet auf Nahrung";
      }
      else if (worker && b.settings.stopped) state = "angehalten";
      else if (worker && b.paused) state = def.recipe?.out === "tool" ? "pausiert: von jedem Werkzeug genug" : "pausiert: Lager voll";
      else if (worker && def.mine && b.exhausted) state = `erschöpft: ${RESOURCE_NAMES[def.mine.resource]} im Umkreis abgebaut`;
      else if (worker && def.mine && worker.state === "home" && !FOOD_TYPES.some((t) => b.stock[t] > 0)) state = "wartet auf Nahrung";
      else if (worker && b.making) state = `stellt ${STOCK_NAMES[b.making]} her`;
      else if (worker && worker.state === "gathering" && def.outdoor) state = GATHER_TEXT[def.outdoor.kind];
      else if (worker) state = WORKER_TEXT[worker.state] ?? "in Betrieb";
      else if (!connected) state = "Keine Straße zu einem Lager";
      else if (tool && w.totalStock()[tool] <= 0) state = `${STOCK_NAMES[tool]} fehlen im Lager`;
      else state = "Arbeiter wird geschickt";
      rows.push(["Zustand", state]);
      rows.push(["Aufgabe", def.info]);
      if (def.eatsFood) {
        const food = FOOD_TYPES.reduce((n, t) => n + b.stock[t], 0);
        const meals = b.meals ?? 0;
        rows.push(["Nahrung", `${food} / ${TERRITORY.foodCapacity} (Fisch, Fleisch oder Brot)`]);
        rows.push(["Mahlzeiten", String(meals)]);
        const r = World.outpostRadius(meals);
        const nextAt = meals === 0 ? 1 : r >= TERRITORY.outpostMaxRadius ? null : meals + TERRITORY.mealsPerRadius - ((meals - 1) % TERRITORY.mealsPerRadius);
        rows.push(["Gebiet", r ? `Radius ${r}${nextAt ? ` (größer nach ${nextAt - meals} Mahlzeit${nextAt - meals === 1 ? "" : "en"})` : " (höchstens)"}` : "noch keins (wartet auf Nahrung)"]);
      }
      if (def.mine) {
        const food = FOOD_TYPES.reduce((n, t) => n + b.stock[t], 0);
        rows.push(["Nahrung", `${food} / ${def.food ?? 0} (Fisch, Fleisch oder Brot)`]);
        rows.push([`${RESOURCE_NAMES[def.mine.resource]} im Berg`, `noch ${w.mineReserve(b)}`]);
      }
      if (b.type === "beekeeper") rows.push(["Blüten im Umkreis", `${Math.round(w.honeyChance(b) * 100)} % Ertrag`]);
      for (const [type, n] of Object.entries(def.inputs)) {
        rows.push([STOCK_NAMES[type as StockType], `${b.stock[type as StockType]} / ${n}`]);
      }
      if (b.output.length) rows.push(["Fertig zum Abholen", String(b.output.length)]);
      actions.push({
        label: b.settings.stopped ? "Produktion fortsetzen" : "Produktion anhalten",
        onClick: this.act(() => (b.settings.stopped = !b.settings.stopped)),
      });
    }
    actions.push({ label: "Abreißen", danger: true, onClick: this.act(() => this.demolishBuilding(b.id)) });
    return {
      id: `b${b.id}`,
      title: b.done ? def.name : `${def.name} (Baustelle)`,
      icon: buildingIcon(b.type),
      progress: !b.done && b.leveled && connected ? w.buildProgress(b) : undefined,
      rows,
      actions,
    };
  }

  private demolishBuilding(id: number): void {
    this.world.removeBuilding(id);
    this.select(null);
  }

  private flagPanel(f: Flag): PanelContent {
    const isHQ = f.building === this.world.hqId;
    const actions: PanelAction[] = [{ label: "Straße bauen", onClick: this.act(() => this.startRoad(f.id)) }];
    if (!isHQ) {
      actions.push({
        label: f.building !== null ? "Abreißen (mit Gebäude)" : "Abreißen",
        danger: true,
        onClick: this.act(() => {
          this.world.removeFlag(f.id);
          this.select(null);
        }),
      });
    }
    return {
      id: `f${f.id}`,
      title: isHQ ? "Flagge am Langhaus" : "Flagge",
      rows: [
        ["Waren", `${f.wares.length} / 8`],
        ["Straßen", String(f.segments.length)],
      ],
      actions,
    };
  }

  private roadPanel(seg: Segment, t: Point): PanelContent {
    const w = this.world;
    const c = seg.carrier !== null ? w.settlers.get(seg.carrier) : undefined;
    const carrier = c ? (c.state === "to-seg" ? "unterwegs" : c.carrying ? "trägt" : "wartet") : "fehlt (keine Verbindung)";
    return {
      id: `s${seg.id}:${t.x},${t.y}`,
      title: "Straße",
      rows: [
        ["Länge", `${seg.path.length - 1} Felder`],
        ["Träger", carrier],
      ],
      actions: [
        {
          label: "Flagge setzen",
          enabled: w.canPlaceFlag(t.x, t.y),
          onClick: this.act(() => w.placeFlag(t.x, t.y)),
        },
        {
          label: "Straße abreißen",
          danger: true,
          onClick: this.act(() => {
            w.removeSegment(seg.id);
            this.select(null);
          }),
        },
      ],
    };
  }

  /**
   * Diagnose: Eckhöhen und für Flagge und jede Gebäudegröße, ob es geht und warum nicht.
   * Bei Mittel und Groß stehen nur die Gründe, die zu denen von Klein noch dazukommen.
   */
  private diagnoseRows(t: Point): [string, string][] {
    const w = this.world;
    const [ht, hr, hb, hl] = w.map.tileCorners(t.x, t.y);
    const flagWhy: string[] = [];
    const flagOk = w.canPlaceFlag(t.x, t.y, flagWhy);
    const sizes: [string, "woodcutter" | "sawmill" | "farm"][] = [
      ["Klein", "woodcutter"],
      ["Mittel", "sawmill"],
      ["Groß", "farm"],
    ];
    const rows: [string, string][] = [
      ["Ecken o/r/u/l", `${ht} / ${hr} / ${hb} / ${hl}`],
      ["Flagge", flagOk ? "✓ möglich" : `✗ ${flagWhy.join("; ")}`],
    ];
    const seen = new Set<string>();
    let prevLabel = "";
    for (const [label, type] of sizes) {
      const why: string[] = [];
      if (w.canPlaceBuilding(type, t.x, t.y, why)) {
        rows.push([label, "✓ möglich"]);
      } else {
        const extra = why.filter((r) => !seen.has(r));
        const prefix = seen.size ? `wie ${prevLabel}${extra.length ? ", außerdem: " : ""}` : "";
        rows.push([label, `✗ ${prefix}${extra.join("; ")}`]);
      }
      why.forEach((r) => seen.add(r));
      prevLabel = label;
    }
    return rows;
  }

  /** Debug: Flaggenplatz und störende Felder des ausgewählten freien Felds auf der Karte zeigen. */
  private showDiagnosisOnMap(): void {
    const w = this.world;
    const t = this.selected;
    const free = t && w.buildingIdAt(t.x, t.y) < 0 && w.flagIdAt(t.x, t.y) < 0 && w.segmentIdAt(t.x, t.y) < 0;
    if (!this.debug || !t || !free) {
      this.highlight.setDiagnosis(w.map, null, []);
      return;
    }
    const blockers: Point[] = [];
    w.canPlaceFlag(t.x, t.y, [], blockers);
    for (const type of ["woodcutter", "sawmill", "farm"] as const) w.canPlaceBuilding(type, t.x, t.y, [], blockers);
    const spot = w.map.inBounds(t.x + 1, t.y) ? { x: t.x + 1, y: t.y } : null;
    this.highlight.setDiagnosis(w.map, spot, blockers);
  }

  private terrainPanel(t: Point): PanelContent {
    const w = this.world;
    const m = w.map;
    const terrain = m.getTerrain(t.x, t.y);
    // Für Spieler nur das Nötige; Position, Höhe und Neigung zeigt der Debugmodus
    const rows: [string, string][] = [];
    if (this.debug) {
      rows.push(["Position", `${t.x} / ${t.y}`], ["Höhe", m.tileHeight(t.x, t.y).toFixed(1)], ["Neigung", String(m.tileSlope(t.x, t.y))]);
    }
    rows.push(["Gelände", TERRAIN_NAMES[terrain]]);
    const obj = m.getObject(t.x, t.y);
    if (this.debug || obj !== MapObject.None) rows.push(["Objekt", OBJECT_NAMES[obj]]);
    rows.push([
      "Gebiet",
      (() => {
        const o = w.ownerAt(t.x, t.y);
        return o < 0 ? "niemandes Land" : o === 0 ? "deins" : w.players[o].name;
      })(),
    ]);
    if (terrain === Terrain.Mountain) {
      const res = m.getResource(t.x, t.y);
      rows.push(["Rohstoff", res === Resource.None ? RESOURCE_NAMES[res] : `${RESOURCE_NAMES[res]} (noch ${w.resourceLeft(t.x, t.y)})`]);
      // Was eine Mine hier im Umkreis abbauen könnte
      const around = new Map<Resource, number>();
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          const x = t.x + dx;
          const y = t.y + dy;
          if (!m.inBounds(x, y) || dx * dx + dy * dy > 6) continue;
          const r = m.getResource(x, y);
          if (r !== Resource.None) around.set(r, (around.get(r) ?? 0) + w.resourceLeft(x, y));
        }
      }
      rows.push(["Im Umkreis", around.size ? [...around].map(([r, n]) => `${RESOURCE_NAMES[r]} ${n}`).join(", ") : "nichts"]);
    }

    const actions: PanelAction[] = [];
    for (const type of PLAYER_BUILDINGS) {
      if (!w.canPlaceBuilding(type, t.x, t.y)) continue;
      const def = BUILDINGS[type];
      // Minen nur anbieten, wo ihr Rohstoff in Reichweite liegt
      if (def.mine && w.mineReserve({ type, x: t.x, y: t.y, owner: 0 }) === 0) continue;
      const cost = Object.entries(def.cost)
        .map(([k, n]) => `${n} ${STOCK_NAMES[k as StockType]}`)
        .join(", ");
      actions.push({
        label: `${def.name} (${cost})`,
        category: BUILD_CATEGORY[type],
        icon: buildingIcon(type),
        name: def.name,
        cost: Object.entries(def.cost).map(([k, n]) => [k, n ?? 0, STOCK_NAMES[k as StockType]] as [string, number, string]),
        onClick: this.act(() => {
          const b = w.placeBuilding(type, t.x, t.y);
          if (b && !w.isConnected(b)) {
            // Gleich die Straße von der neuen Flagge aus starten
            this.startRoad(b.flag);
            this.hud.toast("Straße zum Wegenetz bauen");
          }
        }),
      });
    }
    if (w.canPlaceFlag(t.x, t.y)) actions.push({ label: "Flagge", symbol: "i-flag", title: "Flagge setzen", onClick: this.act(() => w.placeFlag(t.x, t.y)) });
    if (!actions.length && !this.debug) rows.push(["Bauen", "hier nicht möglich"]);
    return { id: `t${t.x},${t.y}`, title: "Feld", rows, actions };
  }
}
