import type { GameMap } from "../core/GameMap";
import { hash2 } from "../core/random";
import { Terrain } from "../core/types";
import { spriteInfo } from "./spriteInfo";

/**
 * Farben und Schattierung der Platzhalter-Grafik.
 * Bewusst ohne PixiJS, damit die Logik testbar bleibt.
 * Sobald die Blender-Sprites da sind, ersetzen sie diese Farben.
 */
const BASE: Record<Terrain, number> = {
  [Terrain.Water]: 0x2f6a94,
  [Terrain.Sand]: 0xd4c08a,
  [Terrain.Meadow]: 0x7a9a45,
  [Terrain.Forest]: 0x5b7f38,
  [Terrain.Swamp]: 0x5f6a45,
  [Terrain.Mountain]: 0x8c8374,
};

const SNOW = 0xe4e6ea;

function scale(color: number, f: number): number {
  const r = Math.max(0, Math.min(255, Math.round(((color >> 16) & 255) * f)));
  const g = Math.max(0, Math.min(255, Math.round(((color >> 8) & 255) * f)));
  const b = Math.max(0, Math.min(255, Math.round((color & 255) * f)));
  return (r << 16) | (g << 8) | b;
}

function mix(a: number, b: number, t: number): number {
  const ch = (s: number) => Math.round(((a >> s) & 255) * (1 - t) + ((b >> s) & 255) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
}

/**
 * Farbe eines Felds. Licht kommt von links oben (wie im Blender-Setup):
 * Flächen, die nach links oben geneigt sind, werden heller, die anderen dunkler.
 */
export function tileColor(map: GameMap, c: number, r: number): number {
  const t = map.getTerrain(c, r);
  let color = BASE[t];
  const [ht, hr, hb, hl] = map.tileCorners(c, r);

  if (t === Terrain.Mountain) {
    const avg = (ht + hr + hb + hl) / 4;
    if (avg >= 9.25) color = mix(color, SNOW, Math.min(1, (avg - 9) / 1));
  }

  // Leichte Unruhe, damit die Fläche nicht wie ein Schachbrett wirkt
  const noise = 0.94 + hash2(c, r, map.seed) * 0.1;

  if (t === Terrain.Water) return scale(color, 0.97 + hash2(c, r, map.seed + 1) * 0.06);

  const light = 1 + (hr + hb - ht - hl) * 0.07;
  return scale(color, noise * Math.max(0.55, Math.min(1.4, light)));
}

const TEXTURE: Record<Terrain, string> = {
  [Terrain.Water]: "terrain_water",
  [Terrain.Sand]: "terrain_sand",
  [Terrain.Meadow]: "terrain_meadow",
  [Terrain.Forest]: "terrain_forest",
  [Terrain.Swamp]: "terrain_swamp",
  [Terrain.Mountain]: "terrain_mountain",
};

/** Tönung eines ebenen Felds; die Texturen sind um diesen Faktor heller gerendert (TINT_FLAT in sprites/terrain.py). */
export const TINT_FLAT = 0.78;

/**
 * Bodentextur und Tönung (Grauwert) eines Felds, oder null, wenn es keine Textur gibt (dann tileColor).
 * Gleiches Licht wie tileColor: nach links oben geneigte Flächen heller.
 */
export function terrainTexture(map: GameMap, c: number, r: number): { key: string; tint: number } | null {
  const t = map.getTerrain(c, r);
  const [ht, hr, hb, hl] = map.tileCorners(c, r);
  let key = TEXTURE[t];
  if (t === Terrain.Mountain && (ht + hr + hb + hl) / 4 >= 9.5) key = "terrain_snow";
  if (!spriteInfo.has(key)) return null;
  let f: number;
  if (t === Terrain.Water) {
    f = 0.97 + hash2(c, r, map.seed + 1) * 0.06;
  } else {
    // Nur leichte Unruhe je Feld: die Textur bringt genug Abwechslung, sonst wirkt die Karte wie ein Schachbrett
    const noise = 0.985 + hash2(c, r, map.seed) * 0.03;
    const light = 1 + (hr + hb - ht - hl) * 0.07;
    f = noise * Math.max(0.55, Math.min(1.4, light));
  }
  const g = Math.round(Math.max(0, Math.min(1, f * TINT_FLAT)) * 255);
  return { key, tint: (g << 16) | (g << 8) | g };
}

/**
 * Vorrang bei Übergängen: An einer Kante franst die Bodenart mit dem höheren Rang ins Nachbarfeld aus
 * (Sand über Wasser, Gras über Sand und Fels, Schnee über Fels).
 */
const PRIORITY: Record<string, number> = {
  terrain_water: 0,
  terrain_sand: 1,
  terrain_mountain: 2,
  terrain_swamp: 3,
  terrain_meadow: 4,
  terrain_forest: 5,
  terrain_snow: 6,
};

export function terrainPriority(key: string): number {
  return PRIORITY[key] ?? 0;
}

/** Wie tief der Rand ins Nachbarfeld reicht (Anteil bis zur Feldmitte) und wie fein er unterteilt ist. */
export const FRINGE_DEPTH = 0.42;
export const FRINGE_STEPS = 10;

/**
 * Tiefe des Rands an Stelle s (0..1) einer Kante zwischen den Eckpunkten va und vb.
 * Hängt nur von der Kante ab (nicht davon, von welcher Seite man sie zeichnet), damit es immer gleich aussieht.
 */
export function fringeDepth(va: [number, number], vb: [number, number], s: number, seed: number): number {
  const swap = va[0] > vb[0] || (va[0] === vb[0] && va[1] > vb[1]);
  const [p, q] = swap ? [vb, va] : [va, vb];
  const u = swap ? 1 - s : s;
  const k = u * 4;
  const i = Math.floor(k);
  const f = k - i;
  const rnd = (n: number) => hash2(p[0] * 31 + q[0] * 17 + n * 7, p[1] * 29 + q[1] * 13 + n * 5, seed + 4242);
  const sm = f * f * (3 - 2 * f);
  return 0.3 + 0.7 * (rnd(i) * (1 - sm) + rnd(i + 1) * sm);
}

export const GRID_COLOR = 0x000000;
export const TREE_TRUNK = 0x5a3d22;
export const TREE_CROWN = 0x2f5a2a;
export const TREE_CROWN_LIGHT = 0x3f7034;
export const ROCK = 0x9a958c;
export const ROCK_DARK = 0x6e6a63;
