import type { Container } from "pixi.js";
import type { Point } from "../core/iso";
import type { ViewRect } from "./TerrainRenderer";

export const MIN_ZOOM = 0.3;
export const MAX_ZOOM = 3;

/**
 * Kamera: welcher Weltpunkt in der Bildschirmmitte liegt und wie stark gezoomt ist.
 * Bildschirm = Welt × zoom + Verschiebung.
 */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  screenW = 1;
  screenH = 1;
  private bounds: ViewRect | null = null;

  setBounds(b: ViewRect): void {
    this.bounds = b;
    this.clamp();
  }

  resize(w: number, h: number): void {
    this.screenW = w;
    this.screenH = h;
  }

  screenToWorld(sx: number, sy: number): Point {
    return {
      x: (sx - this.screenW / 2) / this.zoom + this.x,
      y: (sy - this.screenH / 2) / this.zoom + this.y,
    };
  }

  /** Verschieben um eine Strecke in Bildschirmpixeln (wie beim Ziehen mit dem Finger). */
  panBy(dxScreen: number, dyScreen: number): void {
    this.x -= dxScreen / this.zoom;
    this.y -= dyScreen / this.zoom;
    this.clamp();
  }

  /** Zoomen so, dass der Weltpunkt unter (sx, sy) an seiner Stelle bleibt. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const before = this.screenToWorld(sx, sy);
    this.zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, this.zoom * factor));
    const after = this.screenToWorld(sx, sy);
    this.x += before.x - after.x;
    this.y += before.y - after.y;
    this.clamp();
  }

  centerOn(x: number, y: number): void {
    this.x = x;
    this.y = y;
    this.clamp();
  }

  viewRect(): ViewRect {
    const hw = this.screenW / 2 / this.zoom;
    const hh = this.screenH / 2 / this.zoom;
    return { minX: this.x - hw, maxX: this.x + hw, minY: this.y - hh, maxY: this.y + hh };
  }

  apply(target: Container): void {
    target.scale.set(this.zoom);
    target.position.set(this.screenW / 2 - this.x * this.zoom, this.screenH / 2 - this.y * this.zoom);
  }

  private clamp(): void {
    if (!this.bounds) return;
    this.x = Math.max(this.bounds.minX, Math.min(this.bounds.maxX, this.x));
    this.y = Math.max(this.bounds.minY, Math.min(this.bounds.maxY, this.y));
  }
}
