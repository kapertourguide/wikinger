/** Arbeit draußen: Ziele suchen, ernten, pflanzen, wachsen lassen. */
import { MapObject, Terrain } from "../types";
import { BALANCE, type OutdoorKind, type WareType } from "./defs";
import { type Pos, type Building, center } from "./model";
import type { Tile } from "./pathfinding";
import type { World } from "./World";

/** Freies Feld zum Pflanzen oder Säen: kein Objekt, keine Straße, nicht direkt an Flaggen oder Gebäuden. */
function isPlantable(world: World, x: number, y: number, fieldsOnly: boolean): boolean {
  const m = world.map;
  if (!m.inBounds(x, y)) return false;
  const t = m.getTerrain(x, y);
  if (fieldsOnly ? t !== Terrain.Meadow : t !== Terrain.Meadow && t !== Terrain.Forest) return false;
  const i = world.idx(x, y);
  if (m.objects[i] !== MapObject.None || world.roadAt[i] >= 0 || world.footprintAt[i] >= 0 || world.reservedTiles.has(i)) return false;
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (world.flagIdAt(x + dx, y + dy) >= 0 || world.buildingIdAt(x + dx, y + dy) >= 0) return false;
    }
  }
  return true;
}

export function findOutdoorTarget(world: World, b: Building, kind: OutdoorKind, R: number): Tile | null {
  const m = world.map;
  const tiles: { t: Tile; d: number }[] = [];
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      const d = dx * dx + dy * dy;
      if (d > R * R || (dx === 0 && dy === 0)) continue;
      const x = b.x + dx;
      const y = b.y + dy;
      if (!m.inBounds(x, y) || world.reservedTiles.has(world.idx(x, y))) continue;
      if (world.territory[world.idx(x, y)] !== b.owner) continue; // nur im eigenen Gebiet arbeiten
      tiles.push({ t: { x, y }, d });
    }
  }
  const nearest = (pred: (x: number, y: number) => boolean): Tile | null => {
    let best: { t: Tile; d: number } | null = null;
    for (const c of tiles) if ((!best || c.d < best.d) && pred(c.t.x, c.t.y)) best = c;
    return best ? best.t : null;
  };
  const random = (pred: (x: number, y: number) => boolean): Tile | null => {
    const ok = tiles.filter((c) => pred(c.t.x, c.t.y));
    return ok.length ? ok[Math.floor(world.rng.next() * ok.length)].t : null;
  };
  const obj = (x: number, y: number) => m.getObject(x, y);

  switch (kind) {
    case "woodcutter":
      return nearest((x, y) => obj(x, y) === MapObject.Tree);
    case "quarry":
      return nearest((x, y) => obj(x, y) === MapObject.Rock);
    case "forester":
      return random((x, y) => isPlantable(world, x, y, false));
    case "farmer": {
      const ripe = world.players[b.owner].wanted.grain ? nearest((x, y) => obj(x, y) === MapObject.FieldRipe) : null;
      if (ripe) return ripe;
      let fields = 0;
      for (const c of tiles) {
        const o = obj(c.t.x, c.t.y);
        if (o === MapObject.Field || o === MapObject.FieldRipe) fields++;
      }
      // Reservierte Felder (gerade in Arbeit) zählen mit
      for (const i of world.reservedTiles) {
        const x = i % m.width;
        const y = Math.floor(i / m.width);
        if ((x - b.x) ** 2 + (y - b.y) ** 2 <= R * R && obj(x, y) === MapObject.None) fields++;
      }
      if (fields >= BALANCE.maxFieldsPerFarm) return null;
      return nearest((x, y) => isPlantable(world, x, y, true));
    }
    case "fisher":
      return random((x, y) => {
        const t = m.getTerrain(x, y);
        if (t === Terrain.Water || t === Terrain.Swamp || world.buildingIdAt(x, y) >= 0) return false;
        const water = (ax: number, ay: number) => m.inBounds(ax, ay) && m.getTerrain(ax, ay) === Terrain.Water;
        return water(x + 1, y) || water(x - 1, y) || water(x, y + 1) || water(x, y - 1);
      });
    case "hunter":
      return random((x, y) => {
        const t = m.getTerrain(x, y);
        return (t === Terrain.Meadow || t === Terrain.Forest) && world.buildingIdAt(x, y) < 0;
      });
    case "beekeeper":
      return random((x, y) => {
        const t = m.getTerrain(x, y);
        const i = world.idx(x, y);
        return (t === Terrain.Meadow || t === Terrain.Forest) && obj(x, y) === MapObject.None && world.buildingAt[i] < 0 && world.footprintAt[i] < 0 && world.roadAt[i] < 0;
      });
  }
}

/**
 * Chance auf Honig je Gang: wie viel im Umkreis eines Imkers blüht. Getreidefelder zählen am meisten, dann Bäume, dann
 * freie Wiese. Gebäude, Straßen, Berg, Sand und Wasser bringen nichts.
 */
export function honeyChance(world: World, b: Pick<Building, "x" | "y">, R: number): number {
  const m = world.map;
  let sum = 0;
  let n = 0;
  for (let dy = -R; dy <= R; dy++) {
    for (let dx = -R; dx <= R; dx++) {
      if (dx * dx + dy * dy > R * R || (dx === 0 && dy === 0)) continue;
      n++;
      const x = b.x + dx;
      const y = b.y + dy;
      if (!m.inBounds(x, y)) continue;
      const i = world.idx(x, y);
      if (world.buildingAt[i] >= 0 || world.footprintAt[i] >= 0 || world.roadAt[i] >= 0) continue;
      const o = m.objects[i];
      if (o === MapObject.Field || o === MapObject.FieldRipe) sum += BALANCE.bloomField;
      else if (o === MapObject.Tree) sum += BALANCE.bloomTree;
      else if (o === MapObject.None && m.getTerrain(x, y) === Terrain.Meadow) sum += BALANCE.bloomMeadow;
    }
  }
  return Math.max(BALANCE.honeyMin, Math.min(BALANCE.honeyMax, sum / n));
}

/** Wo der Arbeiter steht: vor Bäumen, Felsen und Feldern, sonst mitten auf dem Feld. */
export function approachPoint(kind: OutdoorKind, t: Tile): Pos {
  if (kind === "woodcutter" || kind === "quarry" || kind === "farmer") return { x: t.x + 0.5, y: t.y + 0.95 };
  return center(t);
}

/** Ergebnis der Arbeit am Ziel. Gibt die gewonnene Ware zurück (oder null). */
export function finishOutdoor(world: World, b: Building, kind: OutdoorKind, t: Tile): WareType | null {
  const i = world.idx(t.x, t.y);
  const objects = world.map.objects;
  const set = (o: MapObject) => {
    objects[i] = o;
    world.changedTiles.push(t);
  };
  switch (kind) {
    case "woodcutter":
      if (objects[i] !== MapObject.Tree) return null;
      set(MapObject.None);
      return "log";
    case "quarry": {
      if (objects[i] !== MapObject.Rock) return null;
      const left = (world.rockStones.get(i) ?? BALANCE.stonesPerRock) - 1;
      if (left <= 0) {
        world.rockStones.delete(i);
        set(MapObject.None);
      } else {
        world.rockStones.set(i, left);
        world.changedTiles.push(t); // Felsen wird kleiner: neu zeichnen
      }
      return "stone";
    }
    case "forester":
      if (objects[i] !== MapObject.None || world.roadAt[i] >= 0 || world.flagAt[i] >= 0 || world.buildingAt[i] >= 0 || world.footprintAt[i] >= 0) return null;
      set(MapObject.Sapling);
      world.growth.set(i, BALANCE.saplingGrowTime);
      return null;
    case "farmer":
      if (objects[i] === MapObject.FieldRipe) {
        set(MapObject.None);
        return "grain";
      }
      if (objects[i] !== MapObject.None || world.roadAt[i] >= 0 || world.flagAt[i] >= 0 || world.buildingAt[i] >= 0 || world.footprintAt[i] >= 0) return null;
      set(MapObject.Field);
      world.growth.set(i, BALANCE.fieldGrowTime);
      return null;
    case "fisher":
      return world.rng.chance(BALANCE.fishChance) ? "fish" : null;
    case "hunter":
      return world.rng.chance(BALANCE.huntChance) ? "meat" : null;
    case "beekeeper":
      return world.rng.chance(world.honeyChance(b)) ? "honey" : null;
  }
}

/** Setzlinge werden zu Bäumen, Felder reifen. */
export function grow(world: World, dt: number): void {
  for (const [i, left] of world.growth) {
    const rest = left - dt;
    if (rest > 0) {
      world.growth.set(i, rest);
      continue;
    }
    world.growth.delete(i);
    const o = world.map.objects[i];
    const tile = { x: i % world.map.width, y: Math.floor(i / world.map.width) };
    if (o === MapObject.Sapling) world.map.objects[i] = MapObject.Tree;
    else if (o === MapObject.Field) world.map.objects[i] = MapObject.FieldRipe;
    else continue;
    world.changedTiles.push(tile);
  }
}
