import { hash2 } from "../core/random";
import { MapObject } from "../core/types";
import { ROCK, ROCK_DARK, TREE_CROWN, TREE_CROWN_LIGHT, TREE_TRUNK } from "./terrainStyle";

const FIELD_SOIL = 0x7a5a32;
const FIELD_SPROUT = 0x7fae4a;
const FIELD_RIPE = 0xc9a740;
const FIELD_STALK = 0xe6c75a;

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

  if (kind === MapObject.Sapling) {
    const s = 0.45 + v * 0.1;
    return [
      { points: [ox - 1.5, oy, ox + 1.5, oy, ox + 1.5, oy - 5, ox - 1.5, oy - 5], color: TREE_TRUNK },
      { points: [ox - 8 * s, oy - 4, ox + 8 * s, oy - 4, ox, oy - 24 * s], color: TREE_CROWN_LIGHT },
    ];
  }

  if (kind === MapObject.Field || kind === MapObject.FieldRipe) {
    // Flaches Feld auf der Raute, mit Reihen
    const ripe = kind === MapObject.FieldRipe;
    const shapes: Shape[] = [{ points: [x - 26, y, x, y - 13, x + 26, y, x, y + 13], color: ripe ? FIELD_RIPE : FIELD_SOIL }];
    // Reihen parallel zur linken oberen Kante, von hinten nach vorne
    const h = ripe ? 6 : 2.5;
    for (const f of [0.2, 0.4, 0.6, 0.8]) {
      const sx = x - 26 + 26 * f + 4;
      const sy = y + 13 * f - 2;
      const ex = x + 26 * f - 4;
      const ey = y - 13 + 13 * f + 2;
      shapes.push({ points: [sx, sy, ex, ey, ex, ey - h, sx, sy - h], color: ripe ? FIELD_STALK : FIELD_SPROUT });
    }
    return shapes;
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
