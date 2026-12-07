import { Container, Graphics, Sprite, TilingSprite } from "pixi.js";
import { CHUNK_SIZE, HEIGHT_STEP, MAX_HEIGHT } from "../core/constants";
import type { GameMap } from "../core/GameMap";
import { mapWorldBounds, tileCenter, tilePolygon, vertexToWorld } from "../core/iso";
import { MapObject, Terrain } from "../core/types";
import { isStandingObject, objectShapes, objectSprite } from "./objectShapes";
import { sprites } from "./sprites";
import { FRINGE_DEPTH, FRINGE_STEPS, fringeDepth, GRID_COLOR, terrainPriority, terrainTexture, TINT_FLAT, tileColor } from "./terrainStyle";

interface Chunk {
  cx: number;
  cy: number;
  ground: Graphics;
  grid: Graphics;
  /** Bäume, Felsen, Felder: Sprites oder Platzhalter-Grafik, in Zeichenreihenfolge. */
  objects: Container;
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
  /** Bewegtes Wasser unter dem Land: Textur und Wellenlichter treiben langsam, das Land (mit Ufersaum) liegt darüber. */
  private readonly waterLayer = new Container();
  private waterBase: TilingSprite | null = null;
  private waterWaves: TilingSprite | null = null;
  private waterTime = 0;
  private readonly groundLayer = new Container();
  /** Platz für Straßen und Bauplätze: über dem Boden, unter Raster und Bäumen. */
  readonly overlayLayer = new Container();
  private readonly gridLayer = new Container();
  private readonly objectLayer = new Container();
  private chunks: Chunk[] = [];
  private chunkGrid = new Map<string, Chunk>();
  private map: GameMap | null = null;
  /** Verbleibende Steine eines Felsens (für die Abbaustufe), kommt von der Spielwelt. */
  private stonesAt: ((x: number, y: number) => number) | null = null;

  constructor() {
    this.view.addChild(this.waterLayer, this.groundLayer, this.overlayLayer, this.gridLayer, this.objectLayer);
    this.gridLayer.visible = false;
  }

  get gridVisible(): boolean {
    return this.gridLayer.visible;
  }

  set gridVisible(v: boolean) {
    this.gridLayer.visible = v;
  }

  build(map: GameMap, stonesAt?: (x: number, y: number) => number): void {
    this.clear();
    this.map = map;
    this.stonesAt = stonesAt ?? null;
    this.buildWater(map);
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
    for (const child of chunk.objects.removeChildren()) child.destroy();
    // Aufeinanderfolgende Platzhalter teilen sich eine Grafik; ein Sprite dazwischen beginnt eine neue.
    let g: Graphics | null = null;
    for (const [c, r] of this.chunkTiles(map, chunk.cx, chunk.cy)) {
      const obj = map.getObject(c, r);
      if (obj === MapObject.None) continue;
      const p = tileCenter(map, c, r);
      const os = objectSprite(obj, p.x, p.y, c, r, map.seed, obj === MapObject.Rock && this.stonesAt ? this.stonesAt(c, r) : undefined);
      const tex = os ? sprites.texture(os.key) : null;
      // Stehende Objekte mit Sprite zeichnet der WorldRenderer (nach Tiefe mit den Gebäuden); hier nur Felder und Platzhalter
      if (os && tex && isStandingObject(obj)) continue;
      if (os && tex) {
        const spr = new Sprite(tex);
        spr.anchor.set(tex.defaultAnchor?.x ?? 0.5, tex.defaultAnchor?.y ?? 1);
        spr.position.set(os.x, os.y);
        spr.scale.set(os.scale);
        chunk.objects.addChild(spr);
        g = null;
        continue;
      }
      if (!g) {
        g = new Graphics();
        chunk.objects.addChild(g);
      }
      for (const s of objectShapes(obj, p.x, p.y, c, r, map.seed)) g.poly(s.points).fill(s.color);
    }
  }

  private drawGround(map: GameMap, cx: number, cy: number, ground: Graphics, grid: Graphics): void {
    ground.clear();
    grid.clear();
    for (const [c, r] of this.chunkTiles(map, cx, cy)) {
      const poly = tilePolygon(map, c, r);
      if (this.waterBase && map.getTerrain(c, r) === Terrain.Water) {
        // Wasser zeichnet die Wasserebene darunter; hier nur das Raster
        grid.poly(poly, true).stroke({ width: 1, color: GRID_COLOR, alpha: 0.18 });
        continue;
      }
      const tt = terrainTexture(map, c, r);
      const tex = tt ? sprites.texture(tt.key) : null;
      if (tt && tex) ground.poly(poly).fill({ texture: tex, color: tt.tint, textureSpace: "global" });
      else ground.poly(poly).fill(tileColor(map, c, r));
      grid.poly(poly, true).stroke({ width: 1, color: GRID_COLOR, alpha: 0.18 });
    }
    for (const [c, r] of this.chunkTiles(map, cx, cy)) this.drawTransitions(map, c, r, ground);
  }

  /** Wasserebene aufbauen: zwei Kachel-Sprites über die ganze Karte, auf die Wasserfelder zugeschnitten. */
  private buildWater(map: GameMap): void {
    const base = sprites.texture("terrain_water");
    if (!base) return;
    const b = mapWorldBounds(map);
    const pad = 64;
    const x = b.minX - pad;
    const y = b.minY - pad;
    const w = b.maxX - b.minX + pad * 2;
    const h = b.maxY - b.minY + pad * 2;
    const g = Math.round(TINT_FLAT * 255);
    this.waterBase = new TilingSprite({ texture: base, width: w, height: h });
    this.waterBase.position.set(x, y);
    this.waterBase.tint = (g << 16) | (g << 8) | g;
    this.waterLayer.addChild(this.waterBase);
    const waves = sprites.texture("terrain_water_waves");
    if (waves) {
      this.waterWaves = new TilingSprite({ texture: waves, width: w, height: h });
      this.waterWaves.position.set(x, y);
      this.waterWaves.alpha = 0.45;
      this.waterLayer.addChild(this.waterWaves);
    }
    // Nur die Wasserfelder zeigen (außerhalb der Karte bleibt der Hintergrund)
    const mask = new Graphics();
    for (let r = 0; r < map.height; r++) {
      for (let c = 0; c < map.width; c++) {
        if (map.getTerrain(c, r) === Terrain.Water) mask.poly(tilePolygon(map, c, r)).fill(0xffffff);
      }
    }
    this.waterLayer.addChild(mask);
    this.waterLayer.mask = mask;
  }

  /** Wasser bewegen (jedes Bild aufrufen). */
  animate(deltaMs: number): void {
    if (!this.waterBase) return;
    this.waterTime += deltaMs;
    const t = this.waterTime / 1000;
    // Grundtextur treibt langsam nach rechts, Wellenlichter schräg dagegen und atmen leicht
    this.waterBase.tilePosition.set(t * 3, Math.sin(t * 0.4) * 2);
    if (this.waterWaves) {
      this.waterWaves.tilePosition.set(-t * 7, t * 1.5);
      this.waterWaves.alpha = 0.38 + 0.12 * Math.sin(t * 0.9);
    }
  }

  /**
   * Weiche Übergänge: Grenzt das Feld an eine Bodenart mit höherem Vorrang, franst diese mit gewellter Kante
   * ins Feld aus (zwei Lagen: außen halb durchsichtig, innen deckend). Am Wasser zusätzlich eine helle Schaumlinie.
   */
  private drawTransitions(map: GameMap, c: number, r: number, g: Graphics): void {
    const a = terrainTexture(map, c, r);
    if (!a) return;
    const pa = terrainPriority(a.key);
    const poly = tilePolygon(map, c, r);
    const mx = (poly[0] + poly[2] + poly[4] + poly[6]) / 4;
    const my = (poly[1] + poly[3] + poly[5] + poly[7]) / 4;
    const verts: [number, number][] = [[c, r], [c + 1, r], [c + 1, r + 1], [c, r + 1]];
    const nbs: [number, number][] = [[c, r - 1], [c + 1, r], [c, r + 1], [c - 1, r]];
    // Welche Kanten bekommen welchen Rand?
    const edgeKey: (string | null)[] = nbs.map(([nx, ny]) => {
      if (!map.inBounds(nx, ny)) return null;
      const b = terrainTexture(map, nx, ny);
      return b && b.key !== a.key && terrainPriority(b.key) > pa ? b.key : null;
    });
    for (let e = 0; e < 4; e++) {
      const key = edgeKey[e];
      if (!key) continue;
      const tex = sprites.texture(key);
      const b = terrainTexture(map, nbs[e][0], nbs[e][1]);
      if (!tex || !b) continue;
      const x0 = poly[e * 2];
      const y0 = poly[e * 2 + 1];
      const x1 = poly[((e + 1) % 4) * 2];
      const y1 = poly[((e + 1) % 4) * 2 + 1];
      // Am Ende auslaufen lassen, außer die Nachbarkante hat denselben Rand (dann schließen beide an der Ecke an)
      const taperStart = edgeKey[(e + 3) % 4] !== key;
      const taperEnd = edgeKey[(e + 1) % 4] !== key;
      // Einbuchtung (Nachbarkante mit demselben Boden): Rand reicht tiefer, an der gemeinsamen Ecke am tiefsten
      const notch = !taperStart || !taperEnd;
      const ga = a.tint & 255;
      const gb = b.tint & 255;
      const gm = Math.round((ga + gb) / 2);
      const tint = (gm << 16) | (gm << 8) | gm;
      const layer = (scale: number): number[] => {
        const edge: number[] = [];
        const inner: number[] = [];
        for (let i = 0; i <= FRINGE_STEPS; i++) {
          const sPos = i / FRINGE_STEPS;
          // Weich auslaufen (smoothstep über 40 % der Kante), damit an Ecken keine Spitzen entstehen
          const ease = (x: number) => {
            const k = Math.max(0, Math.min(1, x / 0.4));
            return k * k * (3 - 2 * k);
          };
          let w = 1;
          if (taperStart) w = Math.min(w, ease(sPos));
          if (taperEnd) w = Math.min(w, ease(1 - sPos));
          const ex = x0 + (x1 - x0) * sPos;
          const ey = y0 + (y1 - y0) * sPos;
          // Nähe zur gemeinsamen Ecke einer Einbuchtung: dort tief und gleichmäßig, damit Spitzen rund werden
          const corner = notch ? Math.max(!taperStart ? (1 - sPos) ** 1.5 : 0, !taperEnd ? sPos ** 1.5 : 0) : 0;
          const rnd = fringeDepth(verts[e], verts[(e + 1) % 4], sPos, map.seed);
          const shape = rnd * (1 - 0.7 * corner) + 0.7 * corner;
          const d = Math.min(0.95, FRINGE_DEPTH * (1 + 1.2 * corner) * scale * Math.max(0, w) * shape);
          edge.push(ex, ey);
          inner.push(ex + (mx - ex) * d, ey + (my - ey) * d);
        }
        const pts = [...edge];
        for (let i = inner.length - 2; i >= 0; i -= 2) pts.push(inner[i], inner[i + 1]);
        return pts;
      };
      const water = a.key === "terrain_water";
      const outer = layer(1);
      // Über Wasser zarter (wirkt wie seichtes Wasser), sonst halb deckend
      g.poly(outer).fill({ texture: tex, color: tint, alpha: water ? 0.3 : 0.5, textureSpace: "global" });
      g.poly(layer(0.6)).fill({ texture: tex, color: tint, textureSpace: "global" });
      if (water) {
        // Weicher heller Schimmer an der Wasserlinie (keine harte Kontur)
        const inner = layer(0.6);
        const half = inner.length / 2;
        g.moveTo(inner[half], inner[half + 1]);
        for (let i = half + 2; i < inner.length; i += 2) g.lineTo(inner[i], inner[i + 1]);
        g.stroke({ width: 3, color: 0xdfeaf0, alpha: 0.12, cap: "round", join: "round" });
      }
    }
  }

  private buildChunk(map: GameMap, cx: number, cy: number): Chunk {
    const ground = new Graphics();
    const grid = new Graphics();
    const objects = new Container();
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
    this.waterLayer.mask = null;
    for (const child of this.waterLayer.removeChildren()) child.destroy();
    this.waterBase = null;
    this.waterWaves = null;
    for (const ch of this.chunks) {
      ch.ground.destroy();
      ch.grid.destroy();
      ch.objects.destroy({ children: true });
    }
    this.chunks = [];
    this.chunkGrid.clear();
    this.dirtyGround.clear();
  }
}
