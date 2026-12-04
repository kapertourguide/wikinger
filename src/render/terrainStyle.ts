import type { GameMap } from "../core/GameMap";
import { hash2 } from "../core/random";
import { Terrain } from "../core/types";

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

export const GRID_COLOR = 0x000000;
export const TREE_TRUNK = 0x5a3d22;
export const TREE_CROWN = 0x2f5a2a;
export const TREE_CROWN_LIGHT = 0x3f7034;
export const ROCK = 0x9a958c;
export const ROCK_DARK = 0x6e6a63;
