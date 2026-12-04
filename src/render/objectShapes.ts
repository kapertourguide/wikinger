import { hash2 } from "../core/random";
import { MapObject } from "../core/types";
import { ROCK, ROCK_DARK, TREE_CROWN, TREE_CROWN_LIGHT, TREE_TRUNK } from "./terrainStyle";

export interface Shape {
  points: number[];
  color: number;
}

/**
 * Platzhalter-Formen für Bäume und Felsen, als Polygone in Weltkoordinaten.
 * (x, y) ist der Fußpunkt auf dem Boden. Wird später durch Sprites ersetzt.
 */
export function objectShapes(kind: MapObject, x: number, y: number, c: number, r: number, seed: number): Shape[] {
  const v = hash2(c, r, seed + 99);
  // Kleiner Versatz, damit Wälder nicht wie ein Raster aussehen
  const ox = x + (hash2(c, r, seed + 5) - 0.5) * 14;
  const oy = y + (hash2(c, r, seed + 6) - 0.5) * 6;

  if (kind === MapObject.Tree) {
    const s = 0.8 + v * 0.45; // Größe
    const tw = 3 * s;
    return [
      { points: [ox - tw, oy, ox + tw, oy, ox + tw, oy - 8 * s, ox - tw, oy - 8 * s], color: TREE_TRUNK },
      { points: [ox - 13 * s, oy - 6 * s, ox + 13 * s, oy - 6 * s, ox, oy - 30 * s], color: TREE_CROWN },
      { points: [ox - 10 * s, oy - 18 * s, ox + 10 * s, oy - 18 * s, ox, oy - 40 * s], color: TREE_CROWN_LIGHT },
    ];
  }

  if (kind === MapObject.Rock) {
    const s = 0.8 + v * 0.5;
    return [
      {
        points: [ox - 14 * s, oy + 2, ox - 10 * s, oy - 9 * s, ox - 2 * s, oy - 15 * s, ox + 9 * s, oy - 11 * s, ox + 14 * s, oy + 1, ox + 2 * s, oy + 5],
        color: ROCK,
      },
      {
        points: [ox + 2 * s, oy + 5, ox + 14 * s, oy + 1, ox + 9 * s, oy - 11 * s, ox + 3 * s, oy - 6 * s],
        color: ROCK_DARK,
      },
    ];
  }

  return [];
}
