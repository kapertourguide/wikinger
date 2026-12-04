import { HALF_H, HALF_W, HEIGHT_STEP, MAX_HEIGHT } from "./constants";
import type { GameMap } from "./GameMap";

export interface Point {
  x: number;
  y: number;
}

/**
 * Eckpunkt (i, j) mit Höhe h → Weltkoordinaten in Pixeln.
 * x = (i − j) × 32, y = (i + j) × 16 − h × 8
 */
export function vertexToWorld(i: number, j: number, h: number): Point {
  return {
    x: (i - j) * HALF_W,
    y: (i + j) * HALF_H - h * HEIGHT_STEP,
  };
}

/** Die vier Ecken eines Felds in Weltkoordinaten, als flaches Array [x0,y0, …] (oben, rechts, unten, links). */
export function tilePolygon(map: GameMap, c: number, r: number): number[] {
  const [ht, hr, hb, hl] = map.tileCorners(c, r);
  const t = vertexToWorld(c, r, ht);
  const ri = vertexToWorld(c + 1, r, hr);
  const b = vertexToWorld(c + 1, r + 1, hb);
  const l = vertexToWorld(c, r + 1, hl);
  return [t.x, t.y, ri.x, ri.y, b.x, b.y, l.x, l.y];
}

/** Mittelpunkt eines Felds in Weltkoordinaten (inklusive Höhe). */
export function tileCenter(map: GameMap, c: number, r: number): Point {
  const p = vertexToWorld(c + 0.5, r + 0.5, map.tileHeight(c, r));
  return p;
}

/** Umkehrung ohne Höhe: Weltpunkt → (gebrochene) Feldkoordinaten auf Höhe 0. */
export function worldToFlatTile(x: number, y: number): Point {
  return {
    x: (x / HALF_W + y / HALF_H) / 2,
    y: (y / HALF_H - x / HALF_W) / 2,
  };
}

export function pointInPolygon(px: number, py: number, poly: number[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
    const xi = poly[i], yi = poly[i + 1];
    const xj = poly[j], yj = poly[j + 1];
    if (yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/**
 * Welches Feld liegt unter dem Weltpunkt? Berücksichtigt die Höhen:
 * Erhöhte Felder werden nach oben verschoben, deshalb suchen wir entlang der
 * Bildschirmspalte nach vorne und nehmen das vorderste Feld, das den Punkt enthält.
 */
export function pickTile(map: GameMap, x: number, y: number): Point | null {
  const flat = worldToFlatTile(x, y);
  const maxLift = Math.ceil((MAX_HEIGHT * HEIGHT_STEP) / (2 * HALF_H)) + 1;
  const diff = flat.x - flat.y;
  let best: Point | null = null;
  let bestDepth = -Infinity;
  const c0 = Math.floor(flat.x) - 1;
  const r0 = Math.floor(flat.y) - 1;
  for (let c = c0; c <= c0 + maxLift + 2; c++) {
    for (let r = r0; r <= r0 + maxLift + 2; r++) {
      if (Math.abs(c - r - diff) > 1.5) continue;
      if (!map.inBounds(c, r)) continue;
      const depth = c + r;
      if (depth <= bestDepth) continue;
      if (pointInPolygon(x, y, tilePolygon(map, c, r))) {
        best = { x: c, y: r };
        bestDepth = depth;
      }
    }
  }
  return best;
}

/** Rechteck, das die ganze Karte in Weltkoordinaten umschließt. */
export function mapWorldBounds(map: GameMap) {
  return {
    minX: -map.height * HALF_W,
    maxX: map.width * HALF_W,
    minY: -MAX_HEIGHT * HEIGHT_STEP,
    maxY: (map.width + map.height) * HALF_H,
  };
}
