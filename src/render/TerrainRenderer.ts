import { Container, Graphics } from "pixi.js";
import { CHUNK_SIZE, HEIGHT_STEP, MAX_HEIGHT } from "../core/constants";
import type { GameMap } from "../core/GameMap";
import { tileCenter, tilePolygon, vertexToWorld } from "../core/iso";
import { MapObject } from "../core/types";
import { objectShapes } from "./objectShapes";
import { GRID_COLOR, tileColor } from "./terrainStyle";

interface Chunk {
  cx: number;
  cy: number;
  ground: Graphics;
  grid: Graphics;
  objects: Graphics;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface ViewRect {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Zeichnet die Karte in Blöcken (Chunks) von 16 × 16 Feldern.
 * Jeder Chunk ist eine statische Grafik; unsichtbare Chunks werden ausgeblendet.
 * Ebenen: Boden → (Straßen, von außen eingehängt) → Raster → Objekte.
 */
export class TerrainRenderer {
  readonly view = new Container();
  private readonly groundLayer = new Container();
  /** Platz für Straßen und Bauplätze: über dem Boden, unter Raster und Bäumen. */
  readonly overlayLayer = new Container();
  private readonly gridLayer = new Container();
  private readonly objectLayer = new Container();
  private chunks: Chunk[] = [];
  private chunkGrid = new Map<string, Chunk>();
  private map: GameMap | null = null;

  constructor() {
    this.view.addChild(this.groundLayer, this.overlayLayer, this.gridLayer, this.objectLayer);
    this.gridLayer.visible = false;
  }

  get gridVisible(): boolean {
    return this.gridLayer.visible;
  }

  set gridVisible(v: boolean) {
    this.gridLayer.visible = v;
  }

  build(map: GameMap): void {
    this.clear();
    this.map = map;
    const cxCount = Math.ceil(map.width / CHUNK_SIZE);
    const cyCount = Math.ceil(map.height / CHUNK_SIZE);

    // Chunks nach Tiefe sortiert anlegen (cx + cy), damit hintere zuerst gezeichnet werden
    const order: [number, number][] = [];
    for (let cy = 0; cy < cyCount; cy++) for (let cx = 0; cx < cxCount; cx++) order.push([cx, cy]);
    order.sort((a, b) => a[0] + a[1] - (b[0] + b[1]));

    for (const [cx, cy] of order) {
      const chunk = this.buildChunk(map, cx, cy);
      this.chunks.push(chunk);
      this.chunkGrid.set(`${cx},${cy}`, chunk);
    }
  }

  /** Feldfolge eines Chunks in Zeichenreihenfolge (diagonal von hinten nach vorne). */
  private *chunkTiles(map: GameMap, cx: number, cy: number): Generator<[number, number]> {
    const c0 = cx * CHUNK_SIZE;
    const r0 = cy * CHUNK_SIZE;
    const c1 = Math.min(map.width, c0 + CHUNK_SIZE);
    const r1 = Math.min(map.height, r0 + CHUNK_SIZE);
    for (let d = 0; d <= c1 - c0 + (r1 - r0) - 2; d++) {
      for (let c = c0; c < c1; c++) {
        const r = r0 + d - (c - c0);
        if (r >= r0 && r < r1) yield [c, r];
      }
    }
  }

  private drawObjects(map: GameMap, chunk: Chunk): void {
    chunk.objects.clear();
    for (const [c, r] of this.chunkTiles(map, chunk.cx, chunk.cy)) {
      const obj = map.getObject(c, r);
      if (obj === MapObject.None) continue;
      const p = tileCenter(map, c, r);
      for (const s of objectShapes(obj, p.x, p.y, c, r, map.seed)) chunk.objects.poly(s.points).fill(s.color);
    }
  }

  private drawGround(map: GameMap, cx: number, cy: number, ground: Graphics, grid: Graphics): void {
    ground.clear();
    grid.clear();
    for (const [c, r] of this.chunkTiles(map, cx, cy)) {
      const poly = tilePolygon(map, c, r);
      ground.poly(poly).fill(tileColor(map, c, r));
      grid.poly(poly, true).stroke({ width: 1, color: GRID_COLOR, alpha: 0.18 });
    }
  }

  private buildChunk(map: GameMap, cx: number, cy: number): Chunk {
    const ground = new Graphics();
    const grid = new Graphics();
    const objects = new Graphics();
    this.drawGround(map, cx, cy, ground, grid);

    this.groundLayer.addChild(ground);
    this.gridLayer.addChild(grid);
    this.objectLayer.addChild(objects);

    const c0 = cx * CHUNK_SIZE;
    const r0 = cy * CHUNK_SIZE;
    const c1 = Math.min(map.width, c0 + CHUNK_SIZE);
    const r1 = Math.min(map.height, r0 + CHUNK_SIZE);
    // Begrenzungsrechteck des Chunks, mit Rand für Höhe und Bäume
    const top = vertexToWorld(c0, r0, 0);
    const right = vertexToWorld(c1, r0, 0);
    const bottom = vertexToWorld(c1, r1, 0);
    const left = vertexToWorld(c0, r1, 0);
    const chunk: Chunk = {
      cx,
      cy,
      ground,
      grid,
      objects,
      minX: left.x - 20,
      maxX: right.x + 20,
      minY: top.y - MAX_HEIGHT * HEIGHT_STEP - 50,
      maxY: bottom.y + 10,
    };
    this.drawObjects(map, chunk);
    return chunk;
  }

  /** Nach einer Änderung (z. B. gefällter Baum) die Objekte dieses Chunks neu zeichnen. */
  refreshObjectsAt(c: number, r: number): void {
    if (!this.map) return;
    const chunk = this.chunkGrid.get(`${Math.floor(c / CHUNK_SIZE)},${Math.floor(r / CHUNK_SIZE)}`);
    if (chunk) this.drawObjects(this.map, chunk);
  }

  private dirtyGround = new Set<Chunk>();

  /** Eckpunkt hat neue Höhe (Planierer): alle Chunks der vier angrenzenden Felder vormerken. */
  markHeightChanged(vx: number, vy: number): void {
    for (const [c, r] of [
      [vx - 1, vy - 1],
      [vx, vy - 1],
      [vx - 1, vy],
      [vx, vy],
    ]) {
      const chunk = this.chunkGrid.get(`${Math.floor(c / CHUNK_SIZE)},${Math.floor(r / CHUNK_SIZE)}`);
      if (chunk) this.dirtyGround.add(chunk);
    }
  }

  /** Vorgemerkte Chunks neu zeichnen (einmal pro Bild). */
  flushHeightChanges(): void {
    if (!this.map) return;
    for (const ch of this.dirtyGround) {
      this.drawGround(this.map, ch.cx, ch.cy, ch.ground, ch.grid);
      this.drawObjects(this.map, ch);
    }
    this.dirtyGround.clear();
  }

  /** Blendet Chunks außerhalb des sichtbaren Bereichs aus. */
  cull(view: ViewRect): number {
    let count = 0;
    for (const ch of this.chunks) {
      const visible = ch.maxX >= view.minX && ch.minX <= view.maxX && ch.maxY >= view.minY && ch.minY <= view.maxY;
      ch.ground.visible = visible;
      ch.grid.visible = visible;
      ch.objects.visible = visible;
      if (visible) count++;
    }
    return count;
  }

  clear(): void {
    for (const ch of this.chunks) {
      ch.ground.destroy();
      ch.grid.destroy();
      ch.objects.destroy();
    }
    this.chunks = [];
    this.chunkGrid.clear();
    this.dirtyGround.clear();
  }
}
