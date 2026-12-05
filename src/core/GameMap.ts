import { MAX_HEIGHT, MAX_SLOPE_LARGE, MAX_SLOPE_MEDIUM, MAX_SLOPE_MINE, MAX_SLOPE_SMALL } from "./constants";
import { BuildSize, MapObject, Resource, Terrain } from "./types";

/**
 * Die Spielkarte. Reine Daten, keine Grafik.
 *
 * - Felder (Tiles): width × height, je Gelände, Objekt, Rohstoff.
 * - Höhen liegen auf den Eckpunkten (Vertices): (width + 1) × (height + 1).
 *   Ein Feld (c, r) hat die Ecken oben (c, r), rechts (c+1, r), unten (c+1, r+1), links (c, r+1).
 *   So entstehen weiche Hügel ohne Lücken zwischen den Feldern.
 */
/** Gespeicherte Karte: Feld-Arrays als Base64. */
export interface MapSave {
  width: number;
  height: number;
  seed: number;
  terrain: string;
  objects: string;
  resources: string;
  heights: string;
}

export function bytesToBase64(bytes: Uint8Array): string {
  let bin = "";
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  return btoa(bin);
}

export function base64ToBytes(b64: string, expectedLength: number, what: string): Uint8Array {
  const bin = atob(b64);
  if (bin.length !== expectedLength) throw new Error(`Spielstand beschädigt: ${what} hat ${bin.length} statt ${expectedLength} Einträge`);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export class GameMap {
  readonly terrain: Uint8Array;
  readonly objects: Uint8Array;
  readonly resources: Uint8Array;
  readonly heights: Uint8Array;

  constructor(
    readonly width: number,
    readonly height: number,
    readonly seed: number,
  ) {
    const tiles = width * height;
    this.terrain = new Uint8Array(tiles);
    this.objects = new Uint8Array(tiles);
    this.resources = new Uint8Array(tiles);
    this.heights = new Uint8Array((width + 1) * (height + 1));
  }

  toSave(): MapSave {
    return {
      width: this.width,
      height: this.height,
      seed: this.seed,
      terrain: bytesToBase64(this.terrain),
      objects: bytesToBase64(this.objects),
      resources: bytesToBase64(this.resources),
      heights: bytesToBase64(this.heights),
    };
  }

  static fromSave(s: MapSave): GameMap {
    const m = new GameMap(s.width, s.height, s.seed);
    const tiles = s.width * s.height;
    m.terrain.set(base64ToBytes(s.terrain, tiles, "Gelände"));
    m.objects.set(base64ToBytes(s.objects, tiles, "Objekte"));
    m.resources.set(base64ToBytes(s.resources, tiles, "Rohstoffe"));
    m.heights.set(base64ToBytes(s.heights, (s.width + 1) * (s.height + 1), "Höhen"));
    return m;
  }

  inBounds(c: number, r: number): boolean {
    return c >= 0 && r >= 0 && c < this.width && r < this.height;
  }

  index(c: number, r: number): number {
    return r * this.width + c;
  }

  getTerrain(c: number, r: number): Terrain {
    return this.terrain[this.index(c, r)] as Terrain;
  }

  getObject(c: number, r: number): MapObject {
    return this.objects[this.index(c, r)] as MapObject;
  }

  getResource(c: number, r: number): Resource {
    return this.resources[this.index(c, r)] as Resource;
  }

  /** Höhe eines Eckpunkts (0 bis MAX_HEIGHT). */
  vertexHeight(i: number, j: number): number {
    const ci = Math.max(0, Math.min(this.width, i));
    const cj = Math.max(0, Math.min(this.height, j));
    return this.heights[cj * (this.width + 1) + ci];
  }

  setVertexHeight(i: number, j: number, h: number): void {
    this.heights[j * (this.width + 1) + i] = Math.max(0, Math.min(MAX_HEIGHT, h));
  }

  /** Die vier Eckhöhen eines Felds: oben, rechts, unten, links. */
  tileCorners(c: number, r: number): [number, number, number, number] {
    return [
      this.vertexHeight(c, r),
      this.vertexHeight(c + 1, r),
      this.vertexHeight(c + 1, r + 1),
      this.vertexHeight(c, r + 1),
    ];
  }

  /** Mittlere Höhe eines Felds. */
  tileHeight(c: number, r: number): number {
    const [t, ri, b, l] = this.tileCorners(c, r);
    return (t + ri + b + l) / 4;
  }

  /**
   * Höhe an einem beliebigen Punkt (gebrochene Eckpunkt-Koordinaten), weich interpoliert.
   * Die Mitte von Feld (c, r) liegt bei (c + 0.5, r + 0.5).
   */
  heightAt(x: number, y: number): number {
    const i = Math.floor(x);
    const j = Math.floor(y);
    const tx = x - i;
    const ty = y - j;
    const h00 = this.vertexHeight(i, j);
    const h10 = this.vertexHeight(i + 1, j);
    const h01 = this.vertexHeight(i, j + 1);
    const h11 = this.vertexHeight(i + 1, j + 1);
    return (h00 * (1 - tx) + h10 * tx) * (1 - ty) + (h01 * (1 - tx) + h11 * tx) * ty;
  }

  /** Größter Höhenunterschied innerhalb eines Felds. */
  tileSlope(c: number, r: number): number {
    const h = this.tileCorners(c, r);
    return Math.max(...h) - Math.min(...h);
  }

  /**
   * Was darf hier gebaut werden? Erste Version, wird mit Gebäuden und Gebiet erweitert.
   * Regeln: Wasser/Sumpf nie; Berg = Mine; Objekte blockieren; Neigung bestimmt die Größe
   * (mittlere und große Gebäude werden vor dem Bau planiert).
   */
  buildSize(c: number, r: number): BuildSize {
    if (!this.inBounds(c, r)) return BuildSize.None;
    const t = this.getTerrain(c, r);
    if (t === Terrain.Water || t === Terrain.Swamp) return BuildSize.None;
    if (this.getObject(c, r) !== MapObject.None) return BuildSize.None;
    const slope = this.tileSlope(c, r);
    if (t === Terrain.Mountain) return slope <= MAX_SLOPE_MINE ? BuildSize.Mine : BuildSize.Flag;
    if (slope <= MAX_SLOPE_LARGE) return BuildSize.Large;
    if (slope <= MAX_SLOPE_MEDIUM) return BuildSize.Medium;
    if (slope <= MAX_SLOPE_SMALL) return BuildSize.Small;
    return BuildSize.Flag;
  }
}
