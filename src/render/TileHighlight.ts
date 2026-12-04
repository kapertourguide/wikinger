import { Container, Graphics } from "pixi.js";
import type { GameMap } from "../core/GameMap";
import { tilePolygon, type Point } from "../core/iso";
import type { Tile } from "../core/world/pathfinding";
import { groundPoint } from "./worldShapes";

/** Umrandung für das Feld unter der Maus, das ausgewählte Feld und die Straßen-Vorschau. */
export class TileHighlight {
  readonly view = new Container();
  private readonly preview = new Graphics();
  private readonly hover = new Graphics();
  private readonly selected = new Graphics();

  constructor() {
    this.view.addChild(this.preview, this.hover, this.selected);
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
