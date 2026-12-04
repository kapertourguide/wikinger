import { Container, Graphics } from "pixi.js";
import type { GameMap } from "../core/GameMap";
import { tilePolygon, type Point } from "../core/iso";
import type { Tile } from "../core/world/pathfinding";
import { groundPoint } from "./worldShapes";

/** Umrandung für das Feld unter der Maus, das ausgewählte Feld und die Straßen-Vorschau. */
export class TileHighlight {
  readonly view = new Container();
  private readonly preview = new Graphics();
  private readonly area = new Graphics();
  private readonly diagnosis = new Graphics();
  private readonly hover = new Graphics();
  private readonly selected = new Graphics();

  constructor() {
    this.view.addChild(this.area, this.diagnosis, this.preview, this.hover, this.selected);
  }

  setHover(map: GameMap, tile: Point | null): void {
    this.hover.clear();
    if (!tile) return;
    this.hover.poly(tilePolygon(map, tile.x, tile.y), true).stroke({ width: 1.5, color: 0xffffff, alpha: 0.7 });
  }

  setSelected(map: GameMap, tile: Point | null): void {
    this.selected.clear();
    if (!tile) return;
    const poly = tilePolygon(map, tile.x, tile.y);
    this.selected.poly(poly).fill({ color: 0xf0c060, alpha: 0.25 });
    this.selected.poly(poly, true).stroke({ width: 2.5, color: 0xf0c060, alpha: 1 });
  }

  /** Debug: Felder im Umkreis (Arbeitsradius eines Gebäudes) leicht einfärben. */
  setArea(map: GameMap, center: Point | null, radius: number): void {
    this.area.clear();
    if (!center || radius <= 0) return;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const x = center.x + dx;
        const y = center.y + dy;
        if (!map.inBounds(x, y)) continue;
        this.area.poly(tilePolygon(map, x, y)).fill({ color: 0x5a8aff, alpha: 0.16 });
      }
    }
  }

  /**
   * Debug: Flaggenplatz eines Gebäudes (orange umrandet) und Felder, die das Bauen verhindern (rot).
   */
  setDiagnosis(map: GameMap, flagSpot: Point | null, blockers: Point[]): void {
    this.diagnosis.clear();
    const seen = new Set<string>();
    for (const b of blockers) {
      const key = `${b.x},${b.y}`;
      if (seen.has(key) || !map.inBounds(b.x, b.y)) continue;
      seen.add(key);
      const poly = tilePolygon(map, b.x, b.y);
      this.diagnosis.poly(poly).fill({ color: 0xe04030, alpha: 0.35 });
      this.diagnosis.poly(poly, true).stroke({ width: 2, color: 0xe04030, alpha: 0.9 });
    }
    if (flagSpot && map.inBounds(flagSpot.x, flagSpot.y)) {
      this.diagnosis.poly(tilePolygon(map, flagSpot.x, flagSpot.y), true).stroke({ width: 3, color: 0xff9a2a, alpha: 1 });
    }
  }

  /** Vorschau einer geplanten Straße; rot, wenn kein Weg möglich ist. */
  setRoadPreview(map: GameMap, path: Tile[] | null, target: Point | null): void {
    this.preview.clear();
    if (path && path.length > 1) {
      const p0 = groundPoint(map, path[0].x + 0.5, path[0].y + 0.5);
      this.preview.moveTo(p0.x, p0.y);
      for (let i = 1; i < path.length; i++) {
        const p = groundPoint(map, path[i].x + 0.5, path[i].y + 0.5);
        this.preview.lineTo(p.x, p.y);
      }
      this.preview.stroke({ width: 5, color: 0xffffff, alpha: 0.75, cap: "round", join: "round" });
    } else if (target) {
      const poly = tilePolygon(map, target.x, target.y);
      this.preview.poly(poly).fill({ color: 0xd04030, alpha: 0.35 });
    }
  }
}
