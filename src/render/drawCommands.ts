import type { Graphics } from "pixi.js";
import { sprites } from "./sprites";
import type { DrawCmd } from "./worldShapes";

/** Überträgt die Platzhalter-Zeichenbefehle auf eine PixiJS-Grafik. */
export function drawCommands(g: Graphics, cmds: DrawCmd[]): void {
  for (const c of cmds) {
    switch (c.t) {
      case "poly":
        g.poly(c.pts).fill({ color: c.fill, alpha: c.alpha ?? 1 });
        break;
      case "line":
        g.moveTo(c.pts[0], c.pts[1]);
        for (let i = 2; i < c.pts.length; i += 2) g.lineTo(c.pts[i], c.pts[i + 1]);
        {
          const tex = c.texture ? sprites.texture(c.texture) : null;
          if (tex) g.stroke({ width: c.width, color: c.color, alpha: c.alpha ?? 1, cap: "round", join: "round", texture: tex, textureSpace: "global" });
          else g.stroke({ width: c.width, color: c.color, alpha: c.alpha ?? 1, cap: "round", join: "round" });
        }
        break;
      case "circle":
        g.circle(c.x, c.y, c.r).fill({ color: c.fill, alpha: c.alpha ?? 1 });
        break;
      case "ellipse":
        g.ellipse(c.x, c.y, c.rx, c.ry).fill({ color: c.fill, alpha: c.alpha ?? 1 });
        break;
    }
  }
}
