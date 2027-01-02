/**
 * KI-Gegner: ein regelbasierter Planer, der dieselben Befehle nutzt wie der Spieler
 * (Gebäude setzen, Straßen bauen, Flaggen setzen). Er schummelt nicht: gleiche Startwaren,
 * gleiche Regeln, nur das eigene Gebiet.
 *
 * Ablauf je Denkschritt:
 * 1. Aufräumen (erschöpfte Minen abreißen, lange Straßen mit Flaggen teilen)
 * 2. Wenn weniger Baustellen offen sind als erlaubt: das nächste Gebäude wählen
 * 3. Einen guten Platz suchen, bauen und mit dem Straßennetz verbinden
 *
 * Ein Denkschritt verteilt sich auf mehrere Ticks (siehe `Search`), damit das Spiel nicht ruckelt.
 * Die Arbeit je Tick ist abgezählt und nicht nach Uhrzeit begrenzt: So bleibt das Spiel deterministisch.
 *
 * Die Stufen unterscheiden sich in Denktempo, gleichzeitigen Baustellen und Sorgfalt.
 */
import { Random } from "../random";
import { BuildSize, MapObject, Resource, Terrain } from "../types";
import { BUILDINGS, FOOD_TYPES, JOB_TOOLS, TERRITORY, TOOL_TYPES, type AiLevel, type BuildingType } from "../world/defs";
import type { Building, Flag, World } from "../world/World";

interface LevelSettings {
  /** ms zwischen zwei Denkschritten */
  think: number;
  /** gleichzeitig offene Baustellen */
  sites: number;
  /** wie viele Felder pro Platzsuche geprüft werden */
  samples: number;
  /** lange Straßen mit Flaggen teilen */
  splitRoads: boolean;
  /** Nahrung, die für jeden Außenposten übrig sein soll (kleiner = gieriger) */
  foodMargin: number;
}

export const AI_SETTINGS: Record<AiLevel, LevelSettings> = {
  easy: { think: 8000, sites: 1, samples: 25, splitRoads: false, foodMargin: 0.5 },
  normal: { think: 4000, sites: 2, samples: 50, splitRoads: true, foodMargin: 0.2 },
  hard: { think: 2500, sites: 2, samples: 100, splitRoads: true, foodMargin: 0.1 },
};

/** Höchstens so viele Felder prüfen und so viele Bauplätze bewerten, bevor der nächste Tick weitermacht. */
const TILES_PER_TICK = 600;
const SCORES_PER_TICK = 20;
/** Die besten so vielen Plätze werden ausprobiert, einer je Tick. */
const SITE_TRIES = 4;

/** Ungefähre Nahrung pro Minute je Betrieb (aus Probeläufen). */
const FOOD_PER_MIN: Partial<Record<BuildingType, number>> = {
  fisher: 1.8,
  hunter: 1.8,
  bakery: 2,
  slaughterhouse: 1.5,
};

type Lack = "coal" | "iron" | "rock" | "tree" | "shore";
const LACK_NAMES: Record<Lack, string> = { coal: "Kohle", iron: "Eisen", rock: "Steine", tree: "Holz", shore: "Fischgründe" };

/** Laufende Bauplatzsuche. Steht im Spielstand, also nur einfache Daten. */
interface Search {
  /** Gebäude, die noch infrage kommen, mit Begründung; gesucht wird für das erste. null = noch nicht überlegt */
  wishes: [BuildingType, string][] | null;
  /** Felder für wishes[0] in zufälliger Reihenfolge; null = noch nicht gesammelt oder schon fertig bewertet */
  tiles: number[] | null;
  /** nächstes Feld in `tiles` */
  next: number;
  /** wie viele Bauplätze schon bewertet sind */
  checked: number;
  /** bewertete Plätze; sobald `ranked` gilt, nur noch die besten, der beste zuerst */
  sites: { i: number; s: number }[];
  ranked: boolean;
}

const newSearch = (wishes: Search["wishes"]): Search => ({ wishes, tiles: null, next: 0, checked: 0, sites: [], ranked: false });

interface Memory {
  timer: number;
  /** null = wartet auf den nächsten Denkschritt */
  search: Search | null;
  /** Felder, an denen Bauen oder Verbinden nicht geklappt hat: Feld → Zeitpunkt, ab dem es wieder versucht wird */
  badTiles: Map<number, number>;
  /** Gebäudearten, für die zuletzt kein Platz gefunden wurde: Art → Zeitpunkt */
  noSite: Map<BuildingType, number>;
  /** zuletzt gewählte Begründung (für die Debug-Anzeige) */
  plan: string;
}

/** Zustand der KI im Spielstand: Zufall und Gedächtnis je Reich. */
export interface AiSave {
  rng: number;
  memory: { owner: number; timer: number; badTiles: [number, number][]; noSite: [BuildingType, number][]; plan: string; search?: Search | null }[];
}

export class AiController {
  private readonly memory = new Map<number, Memory>();
  private readonly lackCache = new Map<number, Lack[]>();
  private readonly rng: Random;

  /** Mit `saved` (aus einem Spielstand) denkt die KI genau dort weiter, wo sie war. */
  constructor(private readonly world: World, saved?: AiSave) {
    this.rng = new Random(world.map.seed ^ 0x41a1);
    if (!saved) return;
    this.rng.setState(saved.rng);
    for (const { owner, timer, badTiles, noSite, plan, search } of saved.memory) {
      this.memory.set(owner, { timer, badTiles: new Map(badTiles), noSite: new Map(noSite), plan, search: search ?? null });
    }
  }

  toSave(): AiSave {
    // Abgelaufene Sperren weglassen, sie haben keine Wirkung mehr
    const active = <K>(m: Map<K, number>) => [...m].filter(([, until]) => until > this.world.time);
    return {
      rng: this.rng.getState(),
      memory: [...this.memory].map(([owner, m]) => ({
        owner,
        timer: m.timer,
        badTiles: active(m.badTiles),
        noSite: active(m.noSite),
        plan: m.plan,
        search: structuredClone(m.search),
      })),
    };
  }

  /** Wird von der Spielschleife mit der vergangenen Spielzeit aufgerufen. */
  update(dt: number): void {
    if (this.world.winner !== null) return;
    for (const p of this.world.players) {
      if (!p.ai) continue;
      const level = AI_SETTINGS[p.aiLevel ?? "normal"];
      let m = this.memory.get(p.id);
      if (!m) {
        // Versetzt anfangen, damit nicht alle KIs im selben Tick denken
        m = { timer: 1500 + p.id * 700, badTiles: new Map(), noSite: new Map(), plan: "", search: null };
        this.memory.set(p.id, m);
      }
      m.timer -= dt;
      if (m.search) {
        this.continueSearch(p.id, level, m, m.search);
      } else if (m.timer <= 0) {
        m.timer = level.think;
        this.cleanUp(p.id, this.buildingsOf(p.id), level);
        m.search = newSearch(null);
      }
    }
  }

  /** Was die KI zuletzt vorhatte (Debug). */
  planOf(owner: number): string {
    return this.memory.get(owner)?.plan ?? "";
  }

  // ---------------------------------------------------------------- Denken

  private buildingsOf(owner: number): Building[] {
    return [...this.world.buildings.values()].filter((b) => b.owner === owner);
  }

  /** Ein Stück weiterdenken: überlegen, Plätze bewerten oder einen Platz ausprobieren. */
  private continueSearch(owner: number, level: LevelSettings, m: Memory, search: Search): void {
    if (!search.wishes) {
      const wishes = this.nextWishes(owner, level, m);
      m.search = wishes && newSearch(wishes);
      return;
    }
    const wish = search.wishes[0];
    if (!wish) {
      m.plan = "nichts zu tun";
      m.search = null;
      return;
    }
    const [type, why] = wish;
    if (!search.ranked) {
      this.rankSites(owner, type, level, m, search);
      return;
    }
    const site = search.sites.shift();
    if (!site) {
      m.noSite.set(type, this.world.time + 45_000);
      m.search = newSearch(search.wishes.slice(1));
    } else if (this.tryBuild(owner, type, site.i, m)) {
      m.plan = `baut ${BUILDINGS[type].name}: ${why}`;
      m.search = null;
    }
  }

  /** Was jetzt gebaut werden könnte, oder null, wenn genug Baustellen offen sind. */
  private nextWishes(owner: number, level: LevelSettings, m: Memory): [BuildingType, string][] | null {
    const w = this.world;
    const mine = this.buildingsOf(owner);
    const sites = mine.filter((b) => !b.done).length;
    // Fehlen Baustoffe, darf trotz voller Baustellen ein Holzfäller oder Steinbruch dazukommen
    const stock = w.totalStock(owner);
    const starving = (stock.board === 0 || stock.stone === 0) && sites < level.sites + 1;
    if (sites >= level.sites && !starving) {
      m.plan = `wartet auf ${sites} Baustelle(n)`;
      return null;
    }
    let wishes = this.wishes(owner, mine, level);
    if (sites >= level.sites) wishes = wishes.filter(([t]) => t === "woodcutter" || t === "quarry" || t === "sawmill");
    return wishes.filter(([t]) => (m.noSite.get(t) ?? 0) <= w.time);
  }

  /** Gewünschte Gebäude in Reihenfolge der Dringlichkeit. */
  private wishes(owner: number, mine: Building[], level: LevelSettings): [BuildingType, string][] {
    const w = this.world;
    const count = (t: BuildingType) => mine.filter((b) => b.type === t).length;
    const stock = w.totalStock(owner);
    const food = FOOD_TYPES.reduce((n, t) => n + stock[t], 0);
    const outposts = count("outpost");
    // Nahrung pro Minute: nur Betriebe, die fertig sind und einen Arbeiter haben
    const foodPower = mine.reduce((n, b) => n + (b.done && b.worker !== null ? (FOOD_PER_MIN[b.type] ?? 0) : 0), 0);
    const perMinute = 60_000 / TERRITORY.mealInterval;
    const spare = foodPower - outposts * perMinute;
    const hungry = spare < perMinute * (1 + level.foodMargin) && food < 6 + outposts;
    // Außenposten „in Arbeit“: Baustelle oder noch nie versorgt. Davon nur wenige gleichzeitig.
    const pending = mine.filter((b) => b.type === "outpost" && (!b.done || (b.meals ?? 0) === 0)).length;
    const outpostOk = pending < level.sites;

    /** Gibt es für den Beruf ein Werkzeug (im Lager), oder braucht er keins? */
    const toolOk = (t: BuildingType) => {
      const job = BUILDINGS[t].job;
      const tool = job ? JOB_TOOLS[job] : undefined;
      return !tool || stock[tool] > 0;
    };
    /** Steht schon ein Gebäude dieser Art ohne Arbeiter herum? Dann hilft ein weiteres nicht. */
    const idle = (t: BuildingType) => mine.some((b) => b.type === t && (!b.done || b.worker === null));

    const out: [BuildingType, string][] = [];
    const want = (t: BuildingType, n: number, why: string) => {
      if (count(t) >= n || out.some(([o]) => o === t)) return;
      if (count(t) > 0 && idle(t)) return;
      if (!toolOk(t)) return;
      out.push([t, why]);
    };

    // Werkzeug fehlt für ein Gebäude, eine Baustelle oder ein gewünschtes Gebäude: Metall-Kette
    const toolMissing =
      TOOL_TYPES.some((t) => stock[t] === 0) ||
      mine.some((b) => {
        if (b.type === "hq" || !b.done || b.worker !== null) return false;
        const job = BUILDINGS[b.type].job;
        const tool = job ? JOB_TOOLS[job] : undefined;
        return !!tool && stock[tool] === 0;
      });

    // 1. Grundversorgung mit Baustoffen
    want("woodcutter", 1, "Holz");
    want("quarry", 1, "Steine");
    want("sawmill", 1, "Bretter");
    want("woodcutter", 2, "mehr Holz");
    want("forester", 1, "Wald nachpflanzen");
    if (count("woodcutter") < 1 || count("sawmill") < 1) return out;

    // 2. Nahrung zuerst, dann Land
    want("fisher", 1, "Nahrung");
    want("hunter", 1, "Nahrung");
    if (toolMissing || outposts >= 3) {
      want("coalmine", 1, "Werkzeug: Kohle");
      want("ironmine", 1, "Werkzeug: Eisen");
      want("smelter", 1, "Werkzeug: Eisen schmelzen");
      want("toolsmith", 1, "Werkzeug herstellen");
    }
    if (toolMissing && outposts >= 10) {
      want("coalmine", 2, "mehr Kohle für Werkzeug");
      want("ironmine", 2, "mehr Eisen für Werkzeug");
      want("smelter", 2, "mehr Eisen für Werkzeug");
    }

    // 3. Baustoffe mitwachsen lassen
    const size = outposts + 1;
    if (stock.board < 10) {
      want("woodcutter", 2 + Math.floor(size / 3), "Bretter werden knapp");
      want("forester", Math.max(1 + Math.floor(size / 4), count("woodcutter")), "Wald nachpflanzen");
      want("sawmill", 1 + Math.floor(size / 6), "Bretter werden knapp");
    }
    // Kaum noch Bretter: nur noch Holz-Betriebe, sonst verhungern alle Baustellen
    if (stock.board < 6) return out.filter(([t]) => t === "woodcutter" || t === "forester" || t === "sawmill");
    if (stock.stone < 8) want("quarry", 1 + Math.floor(size / 4), "Steine werden knapp");
    // Reichen die Steinbrüche nicht: Steine aus dem Berg (kostet Nahrung, daher erst mit etwas Gebiet)
    if (stock.stone < 8 && outposts >= 3) want("granitemine", 1, "Steine aus dem Berg");

    // Fehlt ein Rohstoff im eigenen Gebiet (Kohle, Eisen, Felsen, Bäume, Ufer), Land dorthin erschließen
    const lacking = this.lacking(owner, mine, stock);
    this.lackCache.set(owner, lacking);
    if (lacking.length && outpostOk && (food >= 2 || spare > 0) && !out.some(([t]) => t === "outpost")) {
      out.unshift(["outpost", `Land für ${lacking.map((r) => LACK_NAMES[r]).join(", ")}`]);
    }

    // 4. Land gewinnen, solange die Nahrung reicht; sonst mehr Nahrung
    if (!hungry && outpostOk && !out.some(([t]) => t === "outpost")) out.push(["outpost", `Land gewinnen (Nahrung ${foodPower.toFixed(1)}/min, ${outposts} Posten)`]);
    else {
      // Obergrenzen: viele Jäger oder Fischer am selben Ort jagen sich die Beute weg
      want("fisher", Math.min(count("fisher") + 1, 2 + Math.floor(size / 2)), "mehr Nahrung");
      want("hunter", Math.min(count("hunter") + 1, 2 + Math.floor(size / 3)), "mehr Nahrung");
    }
    // Brot und Fleisch als stetige Quellen, sobald das Reich etwas größer ist
    if (outposts >= 2) {
      want("well", 1, "Brot: Wasser");
      want("farm", 2, "Brot: Getreide");
      want("mill", 1, "Brot: Mehl");
      want("bakery", 1, "Brot");
    }
    if (outposts >= 6) {
      want("farm", 4, "Getreide");
      want("pigfarm", 1, "Fleisch: Schweine");
      want("slaughterhouse", 1, "Fleisch");
      want("well", 2, "Wasser");
    }
    if (outposts >= 10 && hungry) {
      want("farm", 6, "Getreide");
      want("bakery", 2, "mehr Brot");
      want("mill", 2, "mehr Mehl");
    }
    // Lagerhaus, wenn das Reich weit vom Langhaus reicht
    const hq = w.hqOf(owner);
    const far = mine.filter((b) => Math.hypot(b.x - hq.x, b.y - hq.y) > 22).length;
    if (far >= 4) want("storehouse", 1 + Math.floor(far / 12), "kürzere Wege");
    return out;
  }

  /** Rohstoffe, die im eigenen Gebiet fehlen, aber gebraucht werden. */
  private lacking(owner: number, mine: Building[], stock: Record<string, number>): Lack[] {
    const w = this.world;
    const map = w.map;
    const has = { coal: false, iron: false, rock: false, tree: 0, shore: false };
    for (let i = 0; i < w.territory.length; i++) {
      if (w.territory[i] !== owner) continue;
      if (map.resources[i] === Resource.Coal) has.coal = true;
      else if (map.resources[i] === Resource.Iron) has.iron = true;
      if (map.objects[i] === MapObject.Rock) has.rock = true;
      else if (map.objects[i] === MapObject.Tree) has.tree++;
      if (!has.shore && map.terrain[i] !== Terrain.Water && isShore(map, i % map.width, Math.floor(i / map.width))) has.shore = true;
    }
    const n = (t: BuildingType) => mine.filter((b) => b.type === t).length;
    const out: Lack[] = [];
    if (!has.coal && n("coalmine") === 0) out.push("coal");
    if (!has.iron && n("ironmine") === 0) out.push("iron");
    if (!has.rock && stock.stone < 10) out.push("rock");
    if (has.tree < 8) out.push("tree");
    if (!has.shore && n("fisher") === 0) out.push("shore");
    return out;
  }

  // ---------------------------------------------------------------- Aufräumen

  private cleanUp(owner: number, mine: Building[], level: LevelSettings): void {
    const w = this.world;
    const { shovel: shovels, stone } = w.totalStock(owner);
    for (const b of mine) {
      // Granitmine nur laufen lassen, wenn Steine knapp sind: Sie isst sonst den Außenposten die Nahrung weg
      if (b.type === "granitemine") b.settings.stopped = stone >= (b.settings.stopped ? 10 : 20);
      // Erschöpfte Minen abreißen (die Bretter sind verbaut, der Platz wird frei)
      if (b.done && BUILDINGS[b.type].mine && b.exhausted) w.removeBuilding(b.id);
      // Baustelle wartet aufs Planieren, aber es gibt keine Schaufel: aufgeben und auf ebenem Grund neu bauen
      else if (!b.done && !b.leveled && b.leveler === null && shovels === 0) w.removeBuilding(b.id);
    }
    if (!level.splitRoads) return;
    // Lange Straßen teilen: ein zweiter Träger verdoppelt den Durchsatz
    for (const seg of [...w.segments.values()]) {
      if (seg.owner !== owner || seg.path.length < 7) continue;
      const order = [Math.floor(seg.path.length / 2), Math.floor(seg.path.length / 2) - 1, Math.floor(seg.path.length / 2) + 1];
      for (const k of order) {
        const t = seg.path[k];
        if (k <= 1 || k >= seg.path.length - 2) continue;
        if (w.canPlaceFlag(t.x, t.y, undefined, undefined, owner)) {
          w.placeFlag(t.x, t.y, owner);
          break;
        }
      }
    }
  }

  // ---------------------------------------------------------------- Bauen

  /** Eigene Felder, die für das Gebäude infrage kommen (Minen nur auf Berg), in zufälliger Reihenfolge. */
  private candidates(owner: number, type: BuildingType): number[] {
    const w = this.world;
    const map = w.map;
    const own: number[] = [];
    const W = map.width;
    for (let i = 0; i < w.territory.length; i++) {
      if (w.territory[i] !== owner) continue;
      if (BUILDINGS[type].size === BuildSize.Mine ? map.terrain[i] !== Terrain.Mountain : map.terrain[i] === Terrain.Mountain) continue;
      // Außenposten nur nahe der Grenze: dort gibt es freies Land
      if (type === "outpost") {
        const x = i % W;
        const y = (i - x) / W;
        let border = false;
        for (let d = 2; d <= 4 && !border; d += 2) {
          for (const [dx, dy] of [[d, 0], [-d, 0], [0, d], [0, -d]]) {
            const tx = x + dx;
            const ty = y + dy;
            if (map.inBounds(tx, ty) && w.territory[ty * W + tx] === -1) border = true;
          }
        }
        if (!border) continue;
      }
      own.push(i);
    }
    for (let k = own.length - 1; k > 0; k--) {
      const j = Math.floor(this.rng.next() * (k + 1));
      [own[k], own[j]] = [own[j], own[k]];
    }
    return own;
  }

  /** Stichprobe der Felder bewerten, je Tick ein Teil davon. Setzt am Ende `ranked`. */
  private rankSites(owner: number, type: BuildingType, level: LevelSettings, m: Memory, search: Search): void {
    const w = this.world;
    const map = w.map;
    const tiles = (search.tiles ??= this.candidates(owner, type));
    const network = this.networkFlags(owner);
    const lastTile = Math.min(tiles.length, search.next + TILES_PER_TICK);
    const lastCheck = Math.min(level.samples, search.checked + SCORES_PER_TICK);
    // Teure Bewertung nur für Felder, auf denen das Gebäude stehen kann
    const noShovel = w.totalStock(owner).shovel === 0;
    const needsLeveling = BUILDINGS[type].size === BuildSize.Medium || BUILDINGS[type].size === BuildSize.Large;
    while (search.next < lastTile && search.checked < lastCheck) {
      const i = tiles[search.next++];
      const bad = m.badTiles.get(i);
      if (bad !== undefined && bad > w.time) continue;
      const x = i % map.width;
      const y = Math.floor(i / map.width);
      if (!w.canPlaceBuilding(type, x, y, undefined, undefined, owner)) continue;
      // Ohne Schaufel nur Plätze, die nicht planiert werden müssen
      if (noShovel && needsLeveling && map.tileSlope(x, y) !== 0) continue;
      search.checked++;
      const s = this.score(owner, type, x, y, network);
      if (s > -Infinity) search.sites.push({ i, s });
    }
    if (search.next < tiles.length && search.checked < level.samples) return;
    search.sites = search.sites.sort((a, b) => b.s - a.s).slice(0, SITE_TRIES);
    search.tiles = null;
    search.ranked = true;
  }

  /** Gebäude auf dieses Feld setzen und ans Straßennetz anschließen. Klappt das nicht, bleibt alles wie vorher. */
  private tryBuild(owner: number, type: BuildingType, tile: number, m: Memory): boolean {
    const w = this.world;
    const x = tile % w.map.width;
    const y = Math.floor(tile / w.map.width);
    const b = w.placeBuilding(type, x, y, false, owner);
    if (!b) return false; // der Platz wurde inzwischen verbaut
    if (this.connect(owner, w.flags.get(b.flag)!, this.networkFlags(owner))) return true;
    // Nicht anschließbar: wieder abreißen und den Platz eine Weile meiden
    const flagId = b.flag;
    w.removeBuilding(b.id);
    const f = w.flags.get(flagId);
    if (f && f.segments.length === 0 && f.building === null) w.removeFlag(flagId);
    m.badTiles.set(tile, w.time + 120_000);
    return false;
  }

  /** Flaggen, die über Straßen mit dem Langhaus verbunden sind. */
  private networkFlags(owner: number): Flag[] {
    const w = this.world;
    const hq = w.hqOf(owner);
    const dist = w.flagDistances(hq.flag);
    return [...dist.keys()].map((id) => w.flags.get(id)!).filter(Boolean);
  }

  /** Verbindet eine neue Flagge mit dem Netz: direkt zu einer Flagge oder über eine neue Flagge auf einer Straße. */
  private connect(owner: number, f: Flag, network: Flag[]): boolean {
    const w = this.world;
    if (f.segments.length > 0) return true;
    const byDist = [...network].sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y));
    // Kurze Wege zu bestehenden Flaggen
    for (const n of byDist.slice(0, 6)) {
      if (Math.hypot(n.x - f.x, n.y - f.y) > 16) break;
      if (w.buildRoad(n.id, f.x, f.y)) return true;
    }
    // Neue Flagge auf einer nahen Straße des Netzes
    const netSegs = new Set<number>();
    for (const n of network) for (const s of n.segments) netSegs.add(s);
    const spots: { x: number; y: number; d: number }[] = [];
    for (const sid of netSegs) {
      const seg = w.segments.get(sid);
      if (!seg) continue;
      for (let k = 1; k < seg.path.length - 1; k++) {
        const t = seg.path[k];
        const d = Math.hypot(t.x - f.x, t.y - f.y);
        if (d <= 8) spots.push({ ...t, d });
      }
    }
    spots.sort((a, b) => a.d - b.d);
    for (const t of spots.slice(0, 8)) {
      if (!w.canPlaceFlag(t.x, t.y, undefined, undefined, owner)) continue;
      const nf = w.placeFlag(t.x, t.y, owner)!;
      if (w.buildRoad(nf.id, f.x, f.y)) return true;
      // Die Flagge bleibt: sie teilt die Straße und schadet nicht
    }
    // Zur Not auch weiter entfernte Flaggen
    for (const n of byDist.slice(6, 12)) if (w.buildRoad(n.id, f.x, f.y)) return true;
    return false;
  }

  /** Wie gut ist dieser Platz für das Gebäude? −Infinity = gar nicht. */
  private score(owner: number, type: BuildingType, x: number, y: number, network: Flag[]): number {
    const w = this.world;
    const map = w.map;
    let near = Infinity;
    for (const f of network) near = Math.min(near, Math.hypot(f.x - x - 1, f.y - y));
    const roadCost = near * 1.5;
    const around = (r: number, pred: (i: number, tx: number, ty: number) => boolean) => {
      let n = 0;
      for (let dy = -r; dy <= r; dy++) {
        for (let dx = -r; dx <= r; dx++) {
          if (dx * dx + dy * dy > r * r) continue;
          const tx = x + dx;
          const ty = y + dy;
          if (!map.inBounds(tx, ty)) continue;
          if (pred(map.index(tx, ty), tx, ty)) n++;
        }
      }
      return n;
    };
    const ownTile = (i: number) => w.territory[i] === owner;
    const hq = w.hqOf(owner);
    const fromHq = Math.hypot(hq.x - x, hq.y - y);
    switch (type) {
      case "woodcutter": {
        const trees = around(6, (i) => ownTile(i) && map.objects[i] === MapObject.Tree);
        return trees < 5 ? -Infinity : trees * 2 - roadCost;
      }
      case "forester": {
        const cutters = [...w.buildings.values()].filter((b) => b.owner === owner && b.type === "woodcutter");
        const d = Math.min(...cutters.map((b) => Math.hypot(b.x - x, b.y - y)), 99);
        const free = around(5, (i) => ownTile(i) && map.terrain[i] === Terrain.Meadow && map.objects[i] === MapObject.None);
        return d > 6 || free < 8 ? -Infinity : free - d * 2 - roadCost;
      }
      case "quarry": {
        const rocks = around(6, (i) => ownTile(i) && map.objects[i] === MapObject.Rock);
        return rocks < 2 ? -Infinity : rocks * 4 - roadCost;
      }
      case "fisher": {
        const water = around(6, (i) => map.terrain[i] === Terrain.Water);
        const shore = around(6, (i, tx, ty) => ownTile(i) && map.terrain[i] !== Terrain.Water && isShore(map, tx, ty));
        return shore < 3 || water < 6 ? -Infinity : shore * 2 + Math.min(water, 30) * 0.3 - roadCost;
      }
      case "hunter": {
        const wild = around(7, (i) => ownTile(i) && (map.terrain[i] === Terrain.Forest || map.terrain[i] === Terrain.Meadow));
        return wild < 30 ? -Infinity : wild * 0.3 - roadCost;
      }
      case "farm": {
        const free = around(3, (i) => ownTile(i) && map.terrain[i] === Terrain.Meadow && map.objects[i] === MapObject.None && w.buildingAt[i] < 0 && w.roadAt[i] < 0 && w.flagAt[i] < 0);
        return free < 8 ? -Infinity : free * 2 - roadCost - fromHq * 0.2;
      }
      case "coalmine":
      case "ironmine":
      case "granitemine": {
        const res = BUILDINGS[type].mine!.resource;
        const veins = around(2, (i) => ownTile(i) && map.resources[i] === res);
        return veins < 1 ? -Infinity : veins * 5 - roadCost;
      }
      case "outpost": {
        // Viel freies Land in Reichweite, am Rand des eigenen Gebiets; fehlende Rohstoffe zählen viel
        const R = TERRITORY.outpostMaxRadius;
        // Abstand zu eigenen Posten und Langhaus: sonst beanspruchen mehrere Posten dasselbe Land
        for (const b of w.buildings.values()) {
          if (b.owner !== owner || (b.type !== "outpost" && b.type !== "hq")) continue;
          if (Math.hypot(b.x - x, b.y - y) < R - 1) return -Infinity;
        }
        const free = around(R, (i) => w.territory[i] === -1 && map.terrain[i] !== Terrain.Water);
        if (free < 45) return -Infinity;
        const enemy = around(R, (i) => w.territory[i] >= 0 && w.territory[i] !== owner);
        const lack = this.lackCache.get(owner) ?? [];
        let bonus = 0;
        if (lack.length) {
          const freeAnd = (pred: (i: number) => boolean) => around(R, (i) => w.territory[i] === -1 && pred(i));
          if (lack.includes("coal")) bonus += Math.min(freeAnd((i) => map.resources[i] === Resource.Coal), 6) * 15;
          if (lack.includes("iron")) bonus += Math.min(freeAnd((i) => map.resources[i] === Resource.Iron), 6) * 15;
          if (lack.includes("rock")) bonus += Math.min(freeAnd((i) => map.objects[i] === MapObject.Rock), 6) * 10;
          if (lack.includes("tree")) bonus += Math.min(freeAnd((i) => map.objects[i] === MapObject.Tree), 20) * 3;
          if (lack.includes("shore")) bonus += Math.min(freeAnd((i) => map.terrain[i] === Terrain.Water), 20) * 3;
        }
        return free + bonus - enemy * 0.5 - roadCost * 2;
      }
      case "storehouse": {
        return fromHq < 16 ? -Infinity : fromHq - roadCost * 2;
      }
      default:
        // Werkstätten: nahe am Netz und nicht zu weit vom Langhaus
        return -roadCost * 2 - fromHq * 0.5;
    }
  }
}

function isShore(map: World["map"], x: number, y: number): boolean {
  const water = (ax: number, ay: number) => map.inBounds(ax, ay) && map.getTerrain(ax, ay) === Terrain.Water;
  return water(x + 1, y) || water(x - 1, y) || water(x, y + 1) || water(x, y - 1);
}
