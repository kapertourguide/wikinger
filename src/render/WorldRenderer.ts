import { Container, Graphics, Sprite } from "pixi.js";
import { HEIGHT_STEP, MAX_HEIGHT } from "../core/constants";
import { tileCenter, worldToFlatTile } from "../core/iso";
import { BuildSize, MapObject } from "../core/types";
import type { World } from "../core/world/World";
import { drawCommands } from "./drawCommands";
import { collectAnimals } from "./animals";
import { isStandingObject, objectSprite } from "./objectShapes";
import { animFrame } from "./spriteInfo";
import { RoadRenderer } from "./RoadRenderer";
import { sprites } from "./sprites";
import type { ViewRect } from "./TerrainRenderer";
import {
  borderSegments,
  buildingShape,
  buildSpotShape,
  flagShape,
  groundPoint,
  playerColor,
  settlerDir,
  settlerShape,
  type Drawable,
} from "./worldShapes";

/**
 * Zeichnet die Spielwelt über dem Gelände:
 * - Straßen (blockweise, nur neu, wenn sich dort etwas ändert)
 * - Bauplatz-Markierungen (auf Wunsch)
 * - Gebäude, Flaggen, Waren und Siedler (jedes Bild neu, nach Tiefe sortiert)
 */
/** Wie lange ein Baumstumpf nach dem Fällen sichtbar bleibt. */
const STUMP_MS = 60_000;
/** Dauer des Umfallens am Ende des Fällens. */
const FALL_MS = 900;

export class WorldRenderer {
  /** Gehört unter die Bäume: Straßen und Bauplätze. */
  readonly groundView = new Container();
  /** Gehört über die Bäume: alles, was steht und läuft. */
  readonly entityView = new Container();

  private readonly roads = new RoadRenderer();
  private readonly borders = new Graphics();
  private readonly spots = new Graphics();
  /** Wiederverwendete Zeichenflächen und Sprites für Gebäude, Flaggen und Siedler. */
  private readonly gfxPool: Graphics[] = [];
  /** Letzter Zustand je Holzfäller, um gefällte Bäume zu bemerken. */
  private readonly prevWork = new Map<number, { state: string; target: number | null }>();
  /** Baumstümpfe (nur Darstellung): Feld → Zeitpunkt des Fällens. */
  private readonly stumps = new Map<number, number>();
  private readonly spritePool: Sprite[] = [];
  private spotsTimer = 0;
  private lastSpotsView = "";
  showBuildSpots = false;

  constructor() {
    this.groundView.addChild(this.borders, this.roads.view, this.spots);
  }

  update(world: World, view: ViewRect, alpha: number, deltaMs: number): void {
    if (world.staticDirty) {
      world.staticDirty = false;
      this.roads.update(world);
      this.spotsTimer = Infinity; // Bauplätze neu berechnen
    }

    this.roads.cull(view);

    if (world.territoryDirty) {
      world.territoryDirty = false;
      this.borders.clear();
      for (const [owner, lines] of borderSegments(world)) {
        for (const line of lines) {
          const p = line.pts;
          if (p.length < 4) continue;
          this.borders.moveTo(p[0], p[1]);
          for (let i = 2; i < p.length; i += 2) this.borders.lineTo(p[i], p[i + 1]);
          if (line.closed) this.borders.closePath();
        }
        this.borders.stroke({ width: 2.5, color: playerColor(world, owner), alpha: 0.85, cap: "round", join: "round" });
      }
      this.spotsTimer = Infinity;
    }

    this.updateSpots(world, view, deltaMs);

    // Alles, was steht und läuft, von hinten nach vorne
    const margin = 60;
    const inView = (x: number, y: number) => {
      const p = groundPoint(world.map, x, y);
      return p.x > view.minX - margin && p.x < view.maxX + margin && p.y > view.minY - margin && p.y < view.maxY + margin * 2;
    };
    const items: Drawable[] = [];
    for (const b of world.buildings.values()) if (inView(b.x + 0.5, b.y + 0.5)) items.push(buildingShape(world, b));
    for (const f of world.flags.values()) if (inView(f.x + 0.5, f.y + 0.5)) items.push(flagShape(world, f));
    for (const s of world.settlers.values()) {
      // Siedler im Gebäude sind unsichtbar
      if (s.state === "home" || s.state === "working" || s.state === "building") {
        if (s.job !== "builder") continue;
      }
      if (inView(s.x, s.y)) items.push(settlerShape(world, s, alpha));
    }
    this.trackFelling(world);
    this.collectObjects(world, view, items);
    this.collectLife(world, view, items);
    items.sort((a, b) => a.depth - b.depth);
    this.drawItems(items);
  }

  /** Holzfäller beobachten: Wer gerade fertig gefällt hat, hinterlässt einen Baumstumpf. */
  private trackFelling(world: World): void {
    const m = world.map;
    for (const s of world.settlers.values()) {
      if (s.job !== "woodcutter") continue;
      const prev = this.prevWork.get(s.id);
      if (prev && prev.state === "gathering" && s.state !== "gathering" && prev.target !== null) {
        const x = prev.target % m.width;
        const y = (prev.target - x) / m.width;
        if (m.getObject(x, y) === MapObject.None) this.stumps.set(prev.target, world.time);
      }
      this.prevWork.set(s.id, { state: s.state, target: s.target ? s.target.y * m.width + s.target.x : null });
    }
    if (this.prevWork.size > world.settlers.size * 2 + 50) {
      for (const id of [...this.prevWork.keys()]) if (!world.settlers.has(id)) this.prevWork.delete(id);
    }
    for (const [i, t] of this.stumps) {
      const x = i % m.width;
      const y = (i - x) / m.width;
      if (world.time - t > STUMP_MS || world.time < t || m.getObject(x, y) !== MapObject.None) this.stumps.delete(i);
    }
  }

  /**
   * Leben auf der Karte (nur Darstellung): Baumstümpfe nach dem Fällen und Wild, auf das ein Jäger gerade zielt.
   */
  private collectLife(world: World, view: ViewRect, items: Drawable[]): void {
    const m = world.map;
    const visible = (x: number, y: number) => x > view.minX - 80 && x < view.maxX + 80 && y > view.minY - 20 && y - 120 < view.maxY;
    if (sprites.texture("stump")) {
      for (const [i, t] of this.stumps) {
        const c = i % m.width;
        const r = (i - c) / m.width;
        const p = tileCenter(m, c, r);
        if (!visible(p.x, p.y)) continue;
        const age = world.time - t;
        const alpha = Math.min(1, (STUMP_MS - age) / 10_000);
        items.push({ depth: c + r + 1, cmds: [], sprites: [{ key: "stump", x: p.x, y: p.y, alpha }] });
      }
    }
    for (const s of world.settlers.values()) {
      if (s.job !== "hunter" || s.state !== "gathering" || !s.target) continue;
      const b = s.building !== null ? world.buildings.get(s.building) : undefined;
      const f = b ? world.flags.get(b.flag) : undefined;
      if (!f) continue;
      // Hirsch etwas hinter dem Ziel, vom Jäger abgewandt
      let dx = s.target.x - f.x;
      let dy = s.target.y - f.y;
      const len = Math.hypot(dx, dy) || 1;
      dx /= len;
      dy /= len;
      const gx = Math.min(m.width - 1, Math.max(0, s.target.x + 0.5 + dx * 1.6));
      const gy = Math.min(m.height - 1, Math.max(0, s.target.y + 0.5 + dy * 1.6));
      const p = tileCenter(m, Math.floor(gx), Math.floor(gy));
      const px = p.x + (gx % 1 - 0.5 - (gy % 1 - 0.5)) * 32;
      const py = p.y + (gx % 1 - 0.5 + (gy % 1 - 0.5)) * 16;
      if (!visible(px, py)) continue;
      const frame = animFrame("deer", `graze_${settlerDir(dx, dy)}`, world.time + s.id * 97, 160);
      if (frame) items.push({ depth: gx + gy + 0.02, cmds: [], sprites: [{ key: frame, x: px, y: py }] });
    }
  }

  /**
   * Bäume, Felsen und Setzlinge im sichtbaren Ausschnitt als Sprites einreihen, damit sie richtig vor oder hinter
   * Gebäuden und Siedlern liegen. Ohne Sprite zeichnet sie das Gelände als Platzhalter.
   */
  private collectObjects(world: World, view: ViewRect, items: Drawable[]): void {
    const m = world.map;
    const below = MAX_HEIGHT * HEIGHT_STEP + 140; // Erhöhte Felder und hohe Bäume ragen von unten ins Bild
    const pts = [
      worldToFlatTile(view.minX, view.minY - 20),
      worldToFlatTile(view.maxX, view.minY - 20),
      worldToFlatTile(view.minX, view.maxY + below),
      worldToFlatTile(view.maxX, view.maxY + below),
    ];
    const c0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.x))) - 1);
    const c1 = Math.min(m.width - 1, Math.ceil(Math.max(...pts.map((p) => p.x))) + 1);
    const r0 = Math.max(0, Math.floor(Math.min(...pts.map((p) => p.y))) - 1);
    const r1 = Math.min(m.height - 1, Math.ceil(Math.max(...pts.map((p) => p.y))) + 1);
    // Bäume, an denen gerade das Fällen endet (letzte 0,9 s)
    const felling = new Map<number, { k: number; side: number }>();
    for (const s of world.settlers.values()) {
      if (s.job !== "woodcutter" || s.state !== "gathering" || !s.target || s.timer > FALL_MS) continue;
      const side = s.x - s.y < s.target.x - s.target.y ? 1 : -1; // vom Holzfäller weg (im Bild links/rechts)
      felling.set(s.target.y * m.width + s.target.x, { k: 1 - Math.max(0, s.timer) / FALL_MS, side });
    }
    collectAnimals(world, c0, c1, r0, r1, items);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const obj = m.getObject(c, r);
        if (!isStandingObject(obj)) continue;
        const p = tileCenter(m, c, r);
        if (p.x < view.minX - 70 || p.x > view.maxX + 70 || p.y < view.minY - 20 || p.y - 140 > view.maxY) continue;
        const os = objectSprite(obj, p.x, p.y, c, r, m.seed, obj === MapObject.Rock ? world.stonesLeft(c, r) : undefined);
        if (!os) continue;
        // Baum, der gerade gefällt wird: kippt am Ende vom Holzfäller weg (beschleunigt)
        const fall = obj === MapObject.Tree ? felling.get(r * m.width + c) : undefined;
        const rotation = fall ? fall.side * 1.45 * fall.k * fall.k : 0;
        items.push({ depth: c + r + 1, cmds: [], sprites: [{ key: os.key, x: os.x, y: os.y, scale: os.scale, rotation }] });
      }
    }
  }

  /**
   * Zeichnet in Tiefenreihenfolge. Aufeinanderfolgende Platzhalter teilen sich eine Grafik;
   * ein Sprite dazwischen beginnt eine neue, damit die Reihenfolge stimmt.
   */
  private drawItems(items: Drawable[]): void {
    this.entityView.removeChildren();
    let gi = 0;
    let si = 0;
    let g: Graphics | null = null;
    for (const it of items) {
      if (it.sprites) {
        for (const part of it.sprites) {
          const tex = sprites.texture(part.key);
          if (!tex) continue;
          let spr = this.spritePool[si++];
          if (!spr) {
            spr = new Sprite();
            this.spritePool.push(spr);
          }
          spr.texture = tex;
          spr.anchor.set(tex.defaultAnchor?.x ?? 0.5, tex.defaultAnchor?.y ?? 1);
          spr.position.set(part.x, part.y);
          spr.tint = part.tint ?? 0xffffff;
          spr.scale.set(part.scale ?? 1);
          spr.rotation = part.rotation ?? 0;
          spr.alpha = part.alpha ?? 1;
          this.entityView.addChild(spr);
          g = null;
        }
      }
      if (it.cmds.length > 0) {
        if (!g) {
          g = this.gfxPool[gi++];
          if (!g) {
            g = new Graphics();
            this.gfxPool.push(g);
          }
          g.clear();
          this.entityView.addChild(g);
        }
        drawCommands(g, it.cmds);
      }
    }
  }

  private updateSpots(world: World, view: ViewRect, deltaMs: number): void {
    this.spots.visible = this.showBuildSpots;
    if (!this.showBuildSpots) return;
    this.spotsTimer += deltaMs;
    const key = `${Math.round(view.minX / 64)},${Math.round(view.minY / 64)},${Math.round(view.maxX / 64)}`;
    if (this.spotsTimer < 400 && key === this.lastSpotsView) return;
    this.spotsTimer = 0;
    this.lastSpotsView = key;
    this.spots.clear();
    // Nur die sichtbaren Felder prüfen
    const m = world.map;
    for (let y = 0; y < m.height; y++) {
      for (let x = 0; x < m.width; x++) {
        const p = groundPoint(m, x + 0.5, y + 0.5);
        if (p.x < view.minX - 40 || p.x > view.maxX + 40 || p.y < view.minY - 20 || p.y > view.maxY + 40) continue;
        const size = world.buildSpot(x, y);
        if (size !== BuildSize.None) drawCommands(this.spots, buildSpotShape(world, x, y, size));
      }
    }
  }
}
