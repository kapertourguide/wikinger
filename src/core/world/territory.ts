/** Gebiet: Land beanspruchen und freigeben, Außenposten wachsen und schrumpfen lassen, Sieg feststellen. */
import { Terrain } from "../types";
import { FOOD_TYPES, TERRITORY } from "./defs";
import type { Building, Settler } from "./model";
import type { World } from "./World";

/** Freies Land im Umkreis für ein Reich beanspruchen (schon vergebenes Land bleibt, wie es ist). */
export function claim(world: World, owner: number, cx: number, cy: number, radius: number): number {
  let gained = 0;
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      if (dx * dx + dy * dy > radius * radius + radius) continue; // etwas runder als ein reiner Kreis
      const x = cx + dx;
      const y = cy + dy;
      if (!world.map.inBounds(x, y)) continue;
      const i = world.idx(x, y);
      if (world.territory[i] !== -1) continue;
      world.territory[i] = owner;
      if (world.map.terrain[i] !== Terrain.Water) {
        world.players[owner].land++;
        gained++;
      }
    }
  }
  if (gained) world.territoryDirty = true;
  return gained;
}

/** Prüfsumme der Gebietsgrößen: ändert sie sich, hat sich an einem Gebiet etwas getan. */
export function landSum(world: World): number {
  return world.players.reduce((n, p) => n * 31 + p.land, 7);
}

export function checkWinner(world: World): void {
  if (world.winner !== null) return;
  for (const p of world.players) {
    if (world.landShare(p.id) >= TERRITORY.winShare) {
      world.winner = p.id;
      world.winReason = "share";
      return;
    }
  }
  // Stillstand: Hat sich lange an keinem Gebiet etwas geändert, gewinnt das größte Reich
  const sum = landSum(world);
  if (sum !== world.landSignature) {
    world.landSignature = sum;
    world.landChangedAt = world.time;
  }
  if (
    world.players.length > 1 &&
    world.time >= TERRITORY.stalemateMinTime &&
    world.time - world.landChangedAt >= TERRITORY.stalemateTime &&
    freeLandShare(world) <= TERRITORY.stalemateFreeShare
  ) {
    const best = [...world.players].sort((a, b) => b.land - a.land)[0];
    world.winner = best.id;
    world.winReason = "stalemate";
  }
}

/** Anteil des Landes, das noch niemandem gehört. */
export function freeLandShare(world: World): number {
  const taken = world.players.reduce((n, p) => n + p.land, 0);
  return world.landTotal ? 1 - taken / world.landTotal : 0;
}

/** Radius, den ein Außenposten nach so vielen Mahlzeiten beansprucht. */
export function outpostRadius(meals: number): number {
  if (meals <= 0) return 0;
  return Math.min(TERRITORY.outpostMaxRadius, TERRITORY.outpostStartRadius + Math.floor((meals - 1) / TERRITORY.mealsPerRadius));
}

/** Mahlzeiten, ab denen ein Radius erreicht ist (Umkehrung von `outpostRadius`). */
export function mealsForRadius(r: number): number {
  if (r < TERRITORY.outpostStartRadius) return 0;
  return 1 + (r - TERRITORY.outpostStartRadius) * TERRITORY.mealsPerRadius;
}

export function outpostMeal(world: World, b: Building, s: Settler): void {
  const food = FOOD_TYPES.filter((t) => b.stock[t] > 0).sort((a, c) => b.stock[c] - b.stock[a])[0];
  if (!food) {
    // Nichts zu essen: hungern. Wer Land hat, verliert nach und nach Radius.
    const check = 2000;
    if ((b.claim ?? 0) > 0) {
      b.hunger = (b.hunger ?? 0) + check;
      if (b.hunger >= TERRITORY.shrinkInterval * b.settings.timeFactor) {
        b.hunger = 0;
        shrinkOutpost(world, b, (b.claim ?? 0) - 1);
      }
    }
    s.timer = check; // bald wieder nachsehen
    return;
  }
  b.hunger = 0;
  b.stock[food]--;
  b.meals = (b.meals ?? 0) + 1;
  const r = outpostRadius(b.meals);
  if (r > (b.claim ?? 0)) {
    b.claim = r;
    claim(world, b.owner, b.x, b.y, r);
  }
  s.timer = TERRITORY.mealInterval * b.settings.timeFactor;
}

/** Radius eines Außenpostens verkleinern und Land freigeben (Bebautes und anderweitig Abgedecktes bleibt). */
function shrinkOutpost(world: World, b: Building, radius: number): void {
  const old = b.claim ?? 0;
  const r = Math.max(0, radius);
  b.claim = r;
  // Wieder wachsen kostet so viele Mahlzeiten wie beim ersten Mal
  b.meals = Math.min(b.meals ?? 0, mealsForRadius(r));
  releaseLand(world, b.owner, b.x, b.y, old);
}

/** Liegt ein Feld im Umkreis wie bei `claim`? */
function inClaim(dx: number, dy: number, radius: number): boolean {
  return radius > 0 && dx * dx + dy * dy <= radius * radius + radius;
}

/** Alle Quellen, die Land beanspruchen: Langhaus und versorgte Außenposten, mit Radius. */
function claimSources(world: World, owner?: number): { b: Building; r: number }[] {
  const out: { b: Building; r: number }[] = [];
  for (const b of world.buildings.values()) {
    if (owner !== undefined && b.owner !== owner) continue;
    if (b.type === "hq") out.push({ b, r: TERRITORY.hqRadius });
    else if (b.done && (b.claim ?? 0) > 0) out.push({ b, r: b.claim! });
  }
  return out;
}

/** Gehört dieses Feld wegen Bebauung fest zum Reich (Gebäude, Platz großer Gebäude, Flagge, Straße)? */
function isBuiltBy(world: World, owner: number, i: number): boolean {
  const bid = world.buildingAt[i] >= 0 ? world.buildingAt[i] : world.footprintAt[i];
  if (bid >= 0 && world.buildings.get(bid)?.owner === owner) return true;
  if (world.flagAt[i] >= 0 && world.flags.get(world.flagAt[i])?.owner === owner) return true;
  if (world.roadAt[i] >= 0 && world.segments.get(world.roadAt[i])?.owner === owner) return true;
  return false;
}

/**
 * Land im alten Umkreis prüfen und freigeben, was das Reich nicht mehr hält.
 * Freies Land geht an ein anderes Reich, dessen Langhaus oder Außenposten es abdeckt, sonst an niemanden.
 */
export function releaseLand(world: World, owner: number, cx: number, cy: number, oldRadius: number): void {
  if (oldRadius <= 0) return;
  const own = claimSources(world, owner);
  const others = claimSources(world).filter((s) => s.b.owner !== owner);
  for (let dy = -oldRadius; dy <= oldRadius; dy++) {
    for (let dx = -oldRadius; dx <= oldRadius; dx++) {
      if (!inClaim(dx, dy, oldRadius)) continue;
      const x = cx + dx;
      const y = cy + dy;
      if (!world.map.inBounds(x, y)) continue;
      const i = world.idx(x, y);
      if (world.territory[i] !== owner) continue;
      if (isBuiltBy(world, owner, i)) continue;
      if (own.some((s) => inClaim(x - s.b.x, y - s.b.y, s.r))) continue;
      const water = world.map.terrain[i] === Terrain.Water;
      const taker = others.find((s) => inClaim(x - s.b.x, y - s.b.y, s.r));
      world.territory[i] = taker ? taker.b.owner : -1;
      if (!water) {
        world.players[owner].land--;
        if (taker) world.players[taker.b.owner].land++;
      }
      world.territoryDirty = true;
    }
  }
}
