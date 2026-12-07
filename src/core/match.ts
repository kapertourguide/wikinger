/**
 * Eine neue Partie: Karte erzeugen, faire Startplätze für alle Reiche suchen und die Langhäuser setzen.
 *
 * Fair heißt: Jedes Reich hat im Umkreis seines Langhauses Bäume, Felsen und Bauplätze,
 * und einen Berg mit Kohle und Eisen in Reichweite. Fehlt einem Startplatz Kohle oder Eisen,
 * wird der nächste Berg damit ausgestattet.
 */
import { generateMap } from "./mapgen";
import { Random } from "./random";
import { BuildSize, MapObject, Resource, Terrain } from "./types";
import type { GameMap } from "./GameMap";
import { World } from "./world/World";
import { TERRITORY, type AiLevel } from "./world/defs";


export interface MatchOptions {
  size: number;
  seed: number;
  /** Anzahl KI-Gegner (0 = freies Spiel ohne Gegner). */
  opponents: number;
  level: AiLevel;
}

export const MAP_SIZES = [128, 160, 192];

/** Wie weit ein Minenplatz höchstens vom Langhaus entfernt sein darf: im Startgebiet, damit die Metall-Kette von Anfang an möglich ist. */
const MINE_REACH = TERRITORY.hqRadius - 2;

interface Candidate {
  x: number;
  y: number;
  score: number;
  /** nächster Minenplatz (Berg) */
  mine: { x: number; y: number; d: number } | null;
  /** bebaubares Land im weiten Umkreis (Platz zum Wachsen) */
  room: number;
}

function countAround(map: GameMap, x: number, y: number, r: number, pred: (i: number) => boolean): number {
  let n = 0;
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++) {
      if (dx * dx + dy * dy > r * r + r) continue;
      const tx = x + dx;
      const ty = y + dy;
      if (tx < 0 || ty < 0 || tx >= map.width || ty >= map.height) continue;
      if (pred(map.index(tx, ty))) n++;
    }
  }
  return n;
}

/** Bewertet mögliche Langhaus-Plätze auf einem groben Raster. */
function findCandidates(world: World, mineReach: number): Candidate[] {
  const map = world.map;
  const mines: { x: number; y: number }[] = [];
  for (let y = 0; y < map.height; y++) for (let x = 0; x < map.width; x++) if (map.buildSize(x, y) === BuildSize.Mine) mines.push({ x, y });

  const out: Candidate[] = [];
  const margin = TERRITORY.hqRadius + 2;
  for (let y = margin; y < map.height - margin; y += 3) {
    for (let x = margin; x < map.width - margin; x += 3) {
      if (!world.canPlaceBuilding("hq", x, y)) continue;
      const R = TERRITORY.hqRadius;
      const trees = countAround(map, x, y, R, (i) => map.objects[i] === MapObject.Tree);
      const rocks = countAround(map, x, y, R, (i) => map.objects[i] === MapObject.Rock);
      const water = countAround(map, x, y, R, (i) => map.terrain[i] === Terrain.Water);
      const land = countAround(map, x, y, R, (i) => map.terrain[i] === Terrain.Meadow || map.terrain[i] === Terrain.Forest);
      if (trees < 12 || rocks < 3 || land < 120) continue;
      let mine: Candidate["mine"] = null;
      for (const m of mines) {
        const d = Math.hypot(m.x - x, m.y - y);
        if (d <= mineReach && (!mine || d < mine.d)) mine = { ...m, d };
      }
      if (!mine) continue;
      // Platz zum Wachsen: bebaubares Land (Wiese, Wald) im weiten Umkreis, grob abgetastet
      let room = 0;
      for (let dy = -24; dy <= 24; dy += 2) {
        for (let dx = -24; dx <= 24; dx += 2) {
          if (dx * dx + dy * dy > 576) continue;
          const tx = x + dx;
          const ty = y + dy;
          if (!map.inBounds(tx, ty)) continue;
          const t = map.getTerrain(tx, ty);
          if (t === Terrain.Meadow || t === Terrain.Forest) room++;
        }
      }
      const score =
        Math.min(trees, 40) + Math.min(rocks, 12) * 2 + Math.min(water, 20) * 0.5 + land * 0.1 - mine.d * 1.5 + room * 0.25;
      out.push({ x, y, score, mine, room });
    }
  }
  return out;
}

/** Wählt n Startplätze, möglichst weit auseinander und gut bewertet. */
function choosePositions(cands: Candidate[], n: number, rng: Random, size: number): Candidate[] | null {
  if (cands.length < n) return null;
  const good = [...cands].sort((a, b) => b.score - a.score).slice(0, Math.max(n * 12, 40));
  const minDist = TERRITORY.hqRadius * 2 + 6;
  let best: Candidate[] | null = null;
  let bestValue = -Infinity;
  for (let attempt = 0; attempt < 120; attempt++) {
    const chosen = [good[Math.floor(rng.next() * good.length)]];
    while (chosen.length < n) {
      let pick: Candidate | null = null;
      let pickValue = -Infinity;
      for (const c of good) {
        const d = Math.min(...chosen.map((o) => Math.hypot(o.x - c.x, o.y - c.y)));
        if (d < minDist) continue;
        const v = d + c.score * 0.3;
        if (v > pickValue) {
          pick = c;
          pickValue = v;
        }
      }
      if (!pick) break;
      chosen.push(pick);
    }
    if (chosen.length < n) continue;
    let dMin = Infinity;
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) dMin = Math.min(dMin, Math.hypot(chosen[i].x - chosen[j].x, chosen[i].y - chosen[j].y));
    if (n === 1) dMin = size; // allein: nur die Bewertung zählt
    const scores = chosen.map((c) => c.score);
    const rooms = chosen.map((c) => c.room);
    // Fairness: der schlechteste Platz zählt doppelt, große Unterschiede kosten (besonders beim Platz zum Wachsen)
    const value =
      Math.min(dMin, size * 0.45) * 2 +
      Math.min(...scores) * 2 -
      (Math.max(...scores) - Math.min(...scores)) -
      (Math.max(...rooms) - Math.min(...rooms)) * 1.5;
    if (value > bestValue) {
      best = chosen;
      bestValue = value;
    }
  }
  return best;
}

/** Sorgt dafür, dass am nächsten Berg Kohle und Eisen liegen. */
function ensureMetal(world: World, c: Candidate): void {
  const map = world.map;
  // Zählt nur, was eine Mine am nächsten Minenplatz erreicht (Umkreis 2)
  const m0 = c.mine!;
  const near = (res: Resource) =>
    countAround(map, m0.x, m0.y, 3, (i) => map.resources[i] === res && map.terrain[i] === Terrain.Mountain);
  // Bergfelder nach Abstand zum Minenplatz
  const mountain: { x: number; y: number; d: number }[] = [];
  const m = c.mine!;
  for (let dy = -4; dy <= 4; dy++) {
    for (let dx = -4; dx <= 4; dx++) {
      const x = m.x + dx;
      const y = m.y + dy;
      if (!map.inBounds(x, y) || map.getTerrain(x, y) !== Terrain.Mountain) continue;
      mountain.push({ x, y, d: Math.hypot(dx, dy) });
    }
  }
  mountain.sort((a, b) => a.d - b.d);
  const put = (res: Resource, from: number, count: number) => {
    for (const t of mountain.slice(from, from + count)) map.resources[map.index(t.x, t.y)] = res;
  };
  // Bergfelder im Startgebiet bevorzugen
  const inside = (t: { x: number; y: number }) => Math.hypot(t.x - c.x, t.y - c.y) <= TERRITORY.hqRadius - 0.5;
  mountain.sort((a, b) => Number(inside(b)) - Number(inside(a)) || a.d - b.d);
  if (near(Resource.Coal) < 4) put(Resource.Coal, 0, 5);
  if (near(Resource.Iron) < 4) put(Resource.Iron, 5, 5);
}

/** Neue Partie anlegen. Reich 0 ist der Spieler, die übrigen sind KI-Gegner. */
export function createMatch(opts: MatchOptions): World {
  const n = opts.opponents + 1;
  // Bei ungünstigen Karten den Startwert weiterzählen, bis alle Reiche Platz finden
  for (let tryNo = 0; tryNo < 12; tryNo++) {
    const seed = (opts.seed + tryNo * 7919) >>> 0;
    const map = generateMap({ width: opts.size, height: opts.size, seed });
    const world = new World(map);
    const rng = new Random(seed ^ 0x9e3779b9);
    // Erst streng (Minenplatz im Startgebiet), auf schwierigen Karten etwas großzügiger
    let chosen = choosePositions(findCandidates(world, MINE_REACH), n, rng, opts.size);
    if (!chosen && tryNo >= 6) chosen = choosePositions(findCandidates(world, MINE_REACH + 5), n, rng, opts.size);
    if (!chosen) continue;
    // Plätze zufällig verteilen, damit der Spieler nicht immer den besten bekommt
    for (let i = chosen.length - 1; i > 0; i--) {
      const j = Math.floor(rng.next() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j], chosen[i]];
    }
    for (const c of chosen) ensureMetal(world, c);
    chosen.forEach((c, owner) => {
      world.placeHQ(c.x, c.y, owner);
      const p = world.player(owner);
      p.ai = owner > 0;
      if (p.ai) p.aiLevel = opts.level;
    });
    return world;
  }
  throw new Error("Auf dieser Karte ist nicht genug Platz für alle Reiche. Bitte eine größere Karte oder weniger Gegner wählen.");
}
