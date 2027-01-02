/** Werkzeugwahl des Werkzeugmachers und Rohstoffe der Minen. */
import { Resource } from "../types";
import { BALANCE, BUILDINGS, JOB_TOOLS, TOOL_TARGET, TOOL_TYPES, isTool, type ToolType } from "./defs";
import type { Building } from "./model";
import type { World } from "./World";

/**
 * Welches Werkzeug soll der Werkzeugmacher als Nächstes herstellen?
 * 1. eines, auf das ein Gebäude (oder eine Baustelle) gerade wartet und das nirgends vorrätig ist
 * 2. sonst das seltenste unter dem Lagerziel (TOOL_TARGET)
 * 3. sonst keins (null = Pause), außer `force`: dann das seltenste
 */
export function chooseTool(world: World, owner: number, force = false): ToolType | null {
  const have = Object.fromEntries(TOOL_TYPES.map((t) => [t, 0])) as Record<ToolType, number>;
  const stock = world.totalStock(owner);
  for (const t of TOOL_TYPES) have[t] = stock[t];
  for (const w of world.wares.values()) if (w.owner === owner && isTool(w.type)) have[w.type]++;
  for (const b of world.buildings.values()) {
    if (b.owner === owner && b.making && isTool(b.making)) have[b.making]++;
    if (b.owner === owner) for (const t of b.output) if (isTool(t)) have[t]++;
  }
  // Wer wartet auf welches Werkzeug?
  const waiting = Object.fromEntries(TOOL_TYPES.map((t) => [t, 0])) as Record<ToolType, number>;
  for (const b of world.buildings.values()) {
    if (b.owner !== owner || b.type === "hq") continue;
    if (!b.done) {
      if (!b.leveled && b.leveler === null) waiting.shovel++;
      else if (b.leveled && b.builder === null) waiting.hammer++;
      continue;
    }
    const job = BUILDINGS[b.type].job;
    const tool = job ? JOB_TOOLS[job] : undefined;
    if (tool && b.worker === null) waiting[tool]++;
  }
  let best: ToolType | null = null;
  let bestGap = 0;
  for (const t of TOOL_TYPES) {
    const gap = waiting[t] - have[t];
    if (gap > bestGap) {
      best = t;
      bestGap = gap;
    }
  }
  if (best) return best;
  const rarest = TOOL_TYPES.reduce((a, t) => (have[t] < have[a] ? t : a), TOOL_TYPES[0]);
  if (have[rarest] < TOOL_TARGET || force) return rarest;
  return null;
}

/** Mine: nächstes Bergfeld im Umkreis (eigenes Gebiet) mit passendem Rohstoff, oder null. */
export function findMineTile(world: World, b: Building): number | null {
  const mine = BUILDINGS[b.type].mine;
  if (!mine) return null;
  const R = mine.radius;
  let best: number | null = null;
  let bestD = Infinity;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const x = b.x + dx;
      const y = b.y + dy;
      if (!world.map.inBounds(x, y)) continue;
      const i = world.idx(x, y);
      if (world.territory[i] !== b.owner || world.map.resources[i] !== mine.resource) continue;
      const d = dx * dx + dy * dy;
      if (d <= R * R + R && d < bestD) {
        best = i;
        bestD = d;
      }
    }
  }
  return best;
}

/** Rohstoff-Einheiten, die eine Mine im Umkreis noch abbauen kann (auch für einen geplanten Platz). */
export function mineReserve(world: World, b: Pick<Building, "type" | "x" | "y" | "owner">): number {
  const mine = BUILDINGS[b.type].mine;
  if (!mine) return 0;
  let sum = 0;
  const R = mine.radius;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const x = b.x + dx;
      const y = b.y + dy;
      if (!world.map.inBounds(x, y) || dx * dx + dy * dy > R * R + R) continue;
      const i = world.idx(x, y);
      if (world.territory[i] === b.owner && world.map.resources[i] === mine.resource) sum += resourceLeft(world, x, y);
    }
  }
  return sum;
}

/** Verbleibende Einheiten eines Rohstoffs auf einem Bergfeld. */
export function resourceLeft(world: World, x: number, y: number): number {
  const i = world.idx(x, y);
  if (world.map.resources[i] === Resource.None) return 0;
  return world.resourceAmount.get(i) ?? BALANCE.resourcePerTile;
}

export function mineOne(world: World, i: number): void {
  const left = (world.resourceAmount.get(i) ?? BALANCE.resourcePerTile) - 1;
  if (left <= 0) {
    world.resourceAmount.delete(i);
    world.map.resources[i] = Resource.None;
  } else world.resourceAmount.set(i, left);
}
