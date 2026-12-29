/** Siedler bewegen und je nach Beruf handeln lassen. */
import { updateCarrier } from "./carriers";
import { updateLeveler } from "./leveling";
import type { Settler } from "./model";
import { isoLength } from "./pathfinding";
import { updateBuilder, updateWorker } from "./workers";
import type { World } from "./World";

/** Bewegt einen Siedler entlang seiner Wegpunkte. Gibt true zurück, wenn er angekommen ist. */
function move(s: Settler, dt: number): boolean {
  let dist = (s.speed * dt) / 1000;
  while (dist > 0 && s.path.length) {
    const t = s.path[0];
    const dx = t.x - s.x;
    const dy = t.y - s.y;
    // Strecke so lang, wie sie im Bild aussieht: waagerecht über die Ecke ist weiter als senkrecht
    const d = isoLength(dx, dy);
    if (d <= dist) {
      s.x = t.x;
      s.y = t.y;
      s.path.shift();
      dist -= d;
    } else {
      s.x += (dx / d) * dist;
      s.y += (dy / d) * dist;
      dist = 0;
    }
  }
  return s.path.length === 0;
}

export function updateSettler(world: World, s: Settler, dt: number): void {
  s.px = s.x;
  s.py = s.y;
  if (s.path.length && !move(s, dt)) return;
  if (s.job === "carrier") updateCarrier(world, s, dt);
  else if (s.job === "builder") updateBuilder(world, s, dt);
  else if (s.job === "leveler") updateLeveler(world, s, dt);
  else updateWorker(world, s, dt);
}
