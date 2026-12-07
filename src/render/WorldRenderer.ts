import { Container, Graphics, Sprite } from "pixi.js";
import { HEIGHT_STEP, MAX_HEIGHT } from "../core/constants";
import { tileCenter, worldToFlatTile } from "../core/iso";
import { BuildSize, MapObject } from "../core/types";
import type { World } from "../core/world/World";
import { drawCommands } from "./drawCommands";
import { isStandingObject, objectSprite } from "./objectShapes";
import { sprites } from "./sprites";
import type { ViewRect } from "./TerrainRenderer";
import {
  borderSegments,
  buildingShape,
  buildSpotShape,
  flagShape,
  groundPoint,
  playerColor,
  roadShapes,
  settlerShape,
  type Drawable,
} from "./worldShapes";

/**
 * Zeichnet die Spielwelt über dem Gelände:
 * - Straßen (nur neu, wenn sich das Netz ändert)
 * - Bauplatz-Markierungen (auf Wunsch)
 * - Gebäude, Flaggen, Waren und Siedler (jedes Bild neu, nach Tiefe sortiert)
 */
export class WorldRenderer {
  /** Gehört unter die Bäume: Straßen und Bauplätze. */
  readonly groundView = new Container();
  /** Gehört über die Bäume: alles, was steht und läuft. */
  readonly entityView = new Container();

  private readonly roads = new Graphics();
  private readonly borders = new Graphics();
  private readonly spots = new Graphics();
  /** Wiederverwendete Zeichenflächen und Sprites für Gebäude, Flaggen und Siedler. */
  private readonly gfxPool: Graphics[] = [];
  private readonly spritePool: Sprite[] = [];
  private spotsTimer = 0;
  private lastSpotsView = "";
  showBuildSpots = false;

  constructor() {
    this.groundView.addChild(this.borders, this.roads, this.spots);
  }

  update(world: World, view: ViewRect, alpha: number, deltaMs: number): void {
    if (world.staticDirty) {
      world.staticDirty = false;
      this.roads.clear();
      drawCommands(this.roads, roadShapes(world));
      this.spotsTimer = Infinity; // Bauplätze neu berechnen
    }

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
    this.collectObjects(world, view, items);
    items.sort((a, b) => a.depth - b.depth);
    this.drawItems(items);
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
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const obj = m.getObject(c, r);
        if (!isStandingObject(obj)) continue;
        const p = tileCenter(m, c, r);
        if (p.x < view.minX - 70 || p.x > view.maxX + 70 || p.y < view.minY - 20 || p.y - 140 > view.maxY) continue;
        const os = objectSprite(obj, p.x, p.y, c, r, m.seed, obj === MapObject.Rock ? world.stonesLeft(c, r) : undefined);
        if (!os) continue;
        items.push({ depth: c + r + 1, cmds: [], sprites: [{ key: os.key, x: os.x, y: os.y, scale: os.scale }] });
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
