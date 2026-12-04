import { MAX_HEIGHT } from "./constants";
import { GameMap } from "./GameMap";
import { fbm } from "./noise";
import { Random } from "./random";
import { MapObject, Resource, Terrain } from "./types";

export interface MapGenOptions {
  width: number;
  height: number;
  seed: number;
}

const WATER_LEVEL = 0.33;
const SAND_LEVEL = 0.37;
const MOUNTAIN_LEVEL = 0.74;

const clamp01 = (v: number) => Math.max(0, Math.min(0.9999, v));

/**
 * Erzeugt eine zufällige Karte aus Rauschfunktionen.
 * Ablauf: Höhenfeld → Gelände pro Feld → Objekte (Bäume, Felsen) → Rohstoffe im Berg.
 */
export function generateMap({ width, height, seed }: MapGenOptions): GameMap {
  const map = new GameMap(width, height, seed);
  const rng = new Random(seed);

  // 1. Höhenfeld auf den Eckpunkten, als Gleitkommawert 0..1
  const vw = width + 1;
  const elev = new Float32Array(vw * (height + 1));
  for (let j = 0; j <= height; j++) {
    for (let i = 0; i <= width; i++) {
      let n = fbm(i / 40, j / 40, seed, 5);
      n = (n - 0.5) * 1.9 + 0.5; // Kontrast: mehr Täler und Berge
      // Ränder leicht absenken, damit die Karte von Wasser eingefasst wirkt
      const dx = Math.min(i, width - i) / width;
      const dy = Math.min(j, height - j) / height;
      const edge = Math.min(dx, dy);
      if (edge < 0.08) n -= (0.08 - edge) * 3;
      n = clamp01(n);
      elev[j * vw + i] = n;
      const h = n <= WATER_LEVEL ? 0 : Math.round(((n - WATER_LEVEL) / (1 - WATER_LEVEL)) * MAX_HEIGHT);
      map.setVertexHeight(i, j, h);
    }
  }

  // 2. Gelände pro Feld
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const avg =
        (elev[r * vw + c] + elev[r * vw + c + 1] + elev[(r + 1) * vw + c] + elev[(r + 1) * vw + c + 1]) / 4;
      const moisture = fbm(c / 28, r / 28, seed + 7777, 4);
      let t: Terrain;
      if (avg < WATER_LEVEL) t = Terrain.Water;
      else if (avg < SAND_LEVEL) t = Terrain.Sand;
      else if (avg > MOUNTAIN_LEVEL) t = Terrain.Mountain;
      else if (moisture > 0.64 && avg < 0.46) t = Terrain.Swamp;
      else if (moisture > 0.54) t = Terrain.Forest;
      else t = Terrain.Meadow;
      map.terrain[map.index(c, r)] = t;
    }
  }

  // Wasserflächen eben machen
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      if (map.getTerrain(c, r) === Terrain.Water) {
        map.setVertexHeight(c, r, 0);
        map.setVertexHeight(c + 1, r, 0);
        map.setVertexHeight(c, r + 1, 0);
        map.setVertexHeight(c + 1, r + 1, 0);
      }
    }
  }

  // 3. Objekte und 4. Rohstoffe
  for (let r = 0; r < height; r++) {
    for (let c = 0; c < width; c++) {
      const idx = map.index(c, r);
      const t = map.getTerrain(c, r);
      const avgH = map.tileHeight(c, r);
      let obj = MapObject.None;
      if (t === Terrain.Forest && rng.chance(0.72)) obj = MapObject.Tree;
      else if (t === Terrain.Meadow) {
        if (rng.chance(0.04)) obj = MapObject.Tree;
        else if (rng.chance(avgH >= 5 ? 0.08 : 0.012)) obj = MapObject.Rock;
      } else if (t === Terrain.Mountain && rng.chance(0.1)) obj = MapObject.Rock;
      else if (t === Terrain.Swamp && rng.chance(0.08)) obj = MapObject.Tree;
      map.objects[idx] = obj;

      if (t === Terrain.Mountain && rng.chance(0.7)) {
        const kind = fbm(c / 10, r / 10, seed + 4242, 2);
        map.resources[idx] =
          kind < 0.4 ? Resource.Coal : kind < 0.55 ? Resource.Granite : kind < 0.7 ? Resource.Iron : Resource.Gold;
      }
    }
  }

  return map;
}
