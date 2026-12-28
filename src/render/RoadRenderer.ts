import { Container, Graphics } from "pixi.js";
import { CHUNK_SIZE } from "../core/constants";
import type { World } from "../core/world/World";
import { drawCommands } from "./drawCommands";
import type { ViewRect } from "./TerrainRenderer";
import { roadPoints, roadStyles } from "./worldShapes";

/** Breiteste Straße (halbe Breite) und etwas Reserve: So weit ragt eine Straße über ihre Punkte hinaus. */
const PAD = 10;

interface RoadChunk {
  /** Linien der Straßen, die in diesem Block beginnen. */
  paths: number[][];
  /** Eine Grafik je Lage. */
  layers: Graphics[];
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * Zeichnet die Straßen in Blöcken wie das Gelände. PixiJS bereitet eine geänderte Grafik komplett neu auf; bei einem
 * großen Straßennetz in einer einzigen Grafik ruckelt sonst jeder Straßenbau, auch der eines Gegners am anderen Ende.
 * Die Lagen (Rand, Fläche, Mitte) liegen über alle Blöcke hinweg übereinander, damit an Kreuzungen kein Rand
 * über einem anderen Weg liegt.
 */
export class RoadRenderer {
  readonly view = new Container();
  private readonly chunks = new Map<number, RoadChunk>();

  /** Straßennetz abgleichen: Nur Blöcke mit geänderten Linien (Netz oder Geländehöhe) werden neu gezeichnet. */
  update(world: World): void {
    const styles = roadStyles();
    while (this.view.children.length < styles.length) this.view.addChild(new Container());

    const next = new Map<number, number[][]>();
    for (const seg of world.segments.values()) {
      const start = seg.path[0];
      const key = Math.floor(start.y / CHUNK_SIZE) * world.map.width + Math.floor(start.x / CHUNK_SIZE);
      const list = next.get(key);
      if (list) list.push(roadPoints(world, seg));
      else next.set(key, [roadPoints(world, seg)]);
    }

    for (const [key, chunk] of this.chunks) {
      if (next.has(key)) continue;
      for (const g of chunk.layers) g.destroy();
      this.chunks.delete(key);
    }
    for (const [key, paths] of next) {
      let chunk = this.chunks.get(key);
      if (chunk && samePaths(chunk.paths, paths)) continue;
      if (!chunk) {
        chunk = { paths, layers: styles.map(() => new Graphics()), minX: 0, maxX: 0, minY: 0, maxY: 0 };
        chunk.layers.forEach((g, i) => this.view.children[i].addChild(g));
        this.chunks.set(key, chunk);
      }
      this.draw(chunk, paths, styles);
    }
  }

  /** Blendet Blöcke außerhalb des sichtbaren Bereichs aus (sie werden dann auch nicht aufbereitet). */
  cull(view: ViewRect): void {
    for (const c of this.chunks.values()) {
      const visible = c.maxX >= view.minX && c.minX <= view.maxX && c.maxY >= view.minY && c.minY <= view.maxY;
      for (const g of c.layers) g.visible = visible;
    }
  }

  private draw(chunk: RoadChunk, paths: number[][], styles: ReturnType<typeof roadStyles>): void {
    chunk.paths = paths;
    chunk.layers.forEach((g, i) => {
      g.clear();
      drawCommands(g, paths.map((pts) => ({ t: "line", pts, ...styles[i] })));
    });
    chunk.minX = chunk.minY = Infinity;
    chunk.maxX = chunk.maxY = -Infinity;
    for (const pts of paths) {
      for (let i = 0; i < pts.length; i += 2) {
        chunk.minX = Math.min(chunk.minX, pts[i] - PAD);
        chunk.maxX = Math.max(chunk.maxX, pts[i] + PAD);
        chunk.minY = Math.min(chunk.minY, pts[i + 1] - PAD);
        chunk.maxY = Math.max(chunk.maxY, pts[i + 1] + PAD);
      }
    }
  }
}

function samePaths(a: number[][], b: number[][]): boolean {
  return a.length === b.length && a.every((pts, i) => pts.length === b[i].length && pts.every((v, k) => v === b[i][k]));
}
