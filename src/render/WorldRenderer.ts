import { Container, Graphics } from "pixi.js";
import { BuildSize } from "../core/types";
import type { World } from "../core/world/World";
import { drawCommands } from "./drawCommands";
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
  private readonly entities = new Graphics();
  private spotsTimer = 0;
  private lastSpotsView = "";
  showBuildSpots = false;

  constructor() {
    this.groundView.addChild(this.borders, this.roads, this.spots);
    this.entityView.addChild(this.entities);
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
      for (const [owner, segs] of borderSegments(world)) {
        for (let i = 0; i < segs.length; i += 4) this.borders.moveTo(segs[i], segs[i + 1]).lineTo(segs[i + 2], segs[i + 3]);
        this.borders.stroke({ width: 2.5, color: playerColor(world, owner), alpha: 0.85, cap: "round" });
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
    items.sort((a, b) => a.depth - b.depth);
    this.entities.clear();
    for (const it of items) drawCommands(this.entities, it.cmds);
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
