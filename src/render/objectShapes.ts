import { hash2 } from "../core/random";
import { MapObject } from "../core/types";
import { BALANCE } from "../core/world/defs";
import { spriteInfo } from "./spriteInfo";
import { ROCK, ROCK_DARK, TREE_CROWN, TREE_CROWN_LIGHT, TREE_TRUNK } from "./terrainStyle";

const FIELD_SOIL = 0x7a5a32;
const FIELD_SPROUT = 0x7fae4a;
const FIELD_RIPE = 0xc9a740;
const FIELD_STALK = 0xe6c75a;

export interface Shape {
  points: number[];
  color: number;
}

/** Sprite-Varianten je Kartenobjekt (Namen wie in sprites/models bzw. der Grafik-Liste). */
const OBJECT_SPRITES: Partial<Record<MapObject, string[]>> = {
  [MapObject.Tree]: ["tree_1", "tree_2", "tree_3"],
  [MapObject.Rock]: ["rock_1", "rock_2", "rock_3"],
  [MapObject.Sapling]: ["sapling"],
  [MapObject.Field]: ["field"],
  [MapObject.FieldRipe]: ["field_ripe"],
};

/** Stehende Objekte werden mit Gebäuden und Siedlern nach Tiefe sortiert gezeichnet (WorldRenderer), flache im Gelände. */
export function isStandingObject(kind: MapObject): boolean {
  return kind === MapObject.Tree || kind === MapObject.Rock || kind === MapObject.Sapling;
}

/** Verfügbare Varianten je Objekt, einmal je geladenem Sprite-Satz berechnet (objectSprite läuft für viele Felder je Bild). */
let variantCache: { info: unknown; keys: Map<MapObject, string[]> } | null = null;
function variants(kind: MapObject): string[] {
  if (!variantCache || variantCache.info !== spriteInfo) variantCache = { info: spriteInfo, keys: new Map() };
  let keys = variantCache.keys.get(kind);
  if (!keys) {
    keys = (OBJECT_SPRITES[kind] ?? []).filter((k) => spriteInfo.has(k) || spriteInfo.animation(k, "stage"));
    variantCache.keys.set(kind, keys);
  }
  return keys;
}

export interface ObjectSprite {
  key: string;
  x: number;
  y: number;
  scale: number;
}

/**
 * Sprite für ein Kartenobjekt, wenn es eins gibt (sonst null → Platzhalter).
 * Variante, Größe und kleiner Versatz kommen aus dem Feld, damit Wälder nicht wie ein Raster aussehen.
 */
export function objectSprite(
  kind: MapObject,
  x: number,
  y: number,
  c: number,
  r: number,
  seed: number,
  stones: number = BALANCE.stonesPerRock,
): ObjectSprite | null {
  // Eine Variante gibt es als einzelnes Bild oder als Abbaustufen (Animation "stage")
  const keys = variants(kind);
  if (keys.length === 0) return null;
  const v = hash2(c, r, seed + 99);
  const base = keys[Math.floor(hash2(c, r, seed + 31) * keys.length) % keys.length];
  let key = base;
  const stages = spriteInfo.animation(base, "stage");
  if (stages) {
    // Stufe nach verbleibenden Steinen: voll = erstes Bild, fast abgebaut = letztes
    const used = BALANCE.stonesPerRock - Math.max(1, Math.min(BALANCE.stonesPerRock, stones));
    key = stages[Math.min(stages.length - 1, Math.floor((used * stages.length) / BALANCE.stonesPerRock))];
  }
  const flat = kind === MapObject.Field || kind === MapObject.FieldRipe;
  if (flat) return { key, x, y, scale: 1 };
  return {
    key,
    x: x + (hash2(c, r, seed + 5) - 0.5) * 14,
    y: y + (hash2(c, r, seed + 6) - 0.5) * 6,
    scale: 0.85 + v * 0.3, // nicht spiegeln: das Licht kommt immer von links oben
  };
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
