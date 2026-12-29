/** Bauregeln: Wo dürfen Flaggen, Straßen und Gebäude stehen? Diese Funktionen verändern die Welt nicht. */
import { MAX_SLOPE_LARGE, MAX_SLOPE_MEDIUM, MAX_SLOPE_SMALL } from "../constants";
import { BuildSize, MapObject, OBJECT_NAMES, TERRAIN_NAMES, Terrain } from "../types";
import { BALANCE, BUILDINGS, type BuildingType } from "./defs";
import { findTilePath, type Tile } from "./pathfinding";
import type { World } from "./World";

/**
 * Richtung eines Nachbarfelds so, wie man sie auf dem Bildschirm sieht.
 * (dx, dy) in Feldern; +x läuft im Bild nach rechts unten, +y nach links unten.
 */
export function screenDirection(dx: number, dy: number): string {
  const key = `${Math.sign(dx)},${Math.sign(dy)}`;
  const names: Record<string, string> = {
    "1,0": "rechts unten",
    "-1,0": "links oben",
    "0,1": "links unten",
    "0,-1": "rechts oben",
    "1,1": "direkt unten",
    "-1,-1": "direkt oben",
    "1,-1": "direkt rechts",
    "-1,1": "direkt links",
  };
  return names[key] ?? "hier";
}

/** Größtes, was der Spieler auf diesem Feld bauen könnte (für die Bauplatz-Markierungen). */
export function buildSpot(world: World, x: number, y: number, owner = 0): BuildSize {
  if (world.map.getTerrain(x, y) === Terrain.Mountain && canPlaceBuilding(world, "coalmine", x, y, undefined, undefined, owner)) return BuildSize.Mine;
  if (canPlaceBuilding(world, "farm", x, y, undefined, undefined, owner)) return BuildSize.Large;
  if (canPlaceBuilding(world, "sawmill", x, y, undefined, undefined, owner)) return BuildSize.Medium;
  if (canPlaceBuilding(world, "woodcutter", x, y, undefined, undefined, owner)) return BuildSize.Small;
  if (canPlaceFlag(world, x, y, undefined, undefined, owner) && world.roadAt[world.idx(x, y)] < 0) return BuildSize.Flag;
  return BuildSize.None;
}

/**
 * Darf hier eine Flagge stehen? Mit `why` werden alle Gründe dagegen gesammelt (für die Diagnose),
 * ohne `why` bricht die Prüfung beim ersten Grund ab (schnell, für das Spiel).
 */
export function canPlaceFlag(world: World, x: number, y: number, why?: string[], at?: Tile[], owner = 0, checkLand = true): boolean {
  const m = world.map;
  if (!m.inBounds(x, y)) {
    why?.push("außerhalb der Karte");
    return false;
  }
  const land = world.territory[world.idx(x, y)];
  if (checkLand ? land !== owner : land !== owner && land !== -1) {
    why?.push(land === -1 ? "außerhalb des eigenen Gebiets" : `Gebiet von ${world.players[land].name}`);
    at?.push({ x, y });
    if (!why) return false;
  }
  let ok = checkLand ? world.territory[world.idx(x, y)] === owner : world.territory[world.idx(x, y)] <= -1 || world.territory[world.idx(x, y)] === owner;
  /** Grund merken; `tile` ist das Feld, das stört (für die Debug-Anzeige auf der Karte). */
  const fail = (reason: string, tile?: Tile) => {
    ok = false;
    why?.push(reason);
    if (tile) at?.push(tile);
    return !why; // true = sofort abbrechen
  };
  const here = { x, y };
  const t = m.getTerrain(x, y);
  if ((t === Terrain.Water || t === Terrain.Swamp) && fail(`Gelände: ${TERRAIN_NAMES[t]}`, here)) return false;
  const obj = m.getObject(x, y);
  if (obj !== MapObject.None && fail(`${OBJECT_NAMES[obj]} im Weg`, here)) return false;
  const i = world.idx(x, y);
  if (world.buildingAt[i] >= 0 && fail("hier steht ein Gebäude", here)) return false;
  if (world.footprintAt[i] >= 0 && fail("Platz eines großen Gebäudes", here)) return false;
  if (world.flagAt[i] >= 0 && fail("hier steht schon eine Flagge", here)) return false;
  // Flaggen brauchen Abstand: kein Nachbarfeld (auch Ecke an Ecke) darf eine Flagge haben
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if ((dx || dy) && world.flagIdAt(x + dx, y + dy) >= 0) {
        const touch = dx && dy ? ", Ecke an Ecke" : "";
        if (fail(`Flagge zu nah (${x + dx}/${y + dy}, ${screenDirection(dx, dy)}${touch})`, { x: x + dx, y: y + dy })) return false;
      }
    }
  }
  // Auf einer Straße muss die Flagge mindestens zwei Felder von den Enden entfernt sein
  const segId = world.roadAt[i];
  if (segId >= 0) {
    const seg = world.segments.get(segId)!;
    const k = seg.path.findIndex((p) => p.x === x && p.y === y);
    if ((k < 2 || k > seg.path.length - 3) && fail(`zu nah am Straßenende (Feld ${k} von ${seg.path.length - 1})`, here)) return false;
  }
  return ok;
}

function roadPassable(world: World, owner: number, x: number, y: number): boolean {
  if (world.territory[world.idx(x, y)] !== owner) return false;
  const t = world.map.getTerrain(x, y);
  if (t === Terrain.Water || t === Terrain.Swamp) return false;
  if (world.map.getObject(x, y) !== MapObject.None) return false;
  const i = world.idx(x, y);
  return world.buildingAt[i] < 0 && world.footprintAt[i] < 0 && world.roadAt[i] < 0 && world.flagAt[i] < 0;
}

function roadStepCost(world: World, fx: number, fy: number, tx: number, ty: number): number {
  return 1 + Math.abs(world.map.tileHeight(fx, fy) - world.map.tileHeight(tx, ty)) * 0.6;
}

/** Weg für eine neue Straße von einer Flagge zu einem Feld, oder null. Baut nichts. */
export function previewRoad(world: World, fromFlagId: number, tx: number, ty: number): Tile[] | null {
  const from = world.flags.get(fromFlagId);
  if (!from || !world.map.inBounds(tx, ty)) return null;
  if (from.x === tx && from.y === ty) return null;
  const target = world.flagIdAt(tx, ty);
  if (target >= 0 && world.flags.get(target)!.owner !== from.owner) return null;
  if (target < 0 && !canPlaceFlag(world, tx, ty, undefined, undefined, from.owner)) return null;
  const path = findTilePath(
    { x: from.x, y: from.y },
    { x: tx, y: ty },
    world.map.width,
    world.map.height,
    (x, y) => roadPassable(world, from.owner, x, y),
    (fx, fy, x, y) => roadStepCost(world, fx, fy, x, y),
    BALANCE.maxRoadLength,
  );
  if (!path || path.length < 2) return null;
  // Eine neue Flagge am Ziel darf nicht direkt neben einer Flagge auf dem eigenen Weg liegen
  return path;
}

/** Darf dieses Gebäude hier stehen? `why` sammelt alle Gründe dagegen, wie bei `canPlaceFlag`. */
export function canPlaceBuilding(world: World, type: BuildingType, x: number, y: number, why?: string[], at?: Tile[], owner = 0): boolean {
  const m = world.map;
  if (!m.inBounds(x, y)) {
    why?.push("außerhalb der Karte");
    return false;
  }
  // Das Langhaus kommt auf freies Land (es beansprucht sein Gebiet selbst), alles andere nur ins eigene Gebiet
  const checkLand = type !== "hq";
  const land = world.territory[world.idx(x, y)];
  let ok = checkLand ? land === owner : land === -1 || land === owner;
  if (!ok) {
    why?.push(land === -1 ? "außerhalb des eigenen Gebiets" : `Gebiet von ${world.players[land].name}`);
    at?.push({ x, y });
    if (!why) return false;
  }
  const fail = (reason: string, tile?: Tile) => {
    ok = false;
    why?.push(reason);
    if (tile) at?.push(tile);
    return !why;
  };
  const here = { x, y };
  const need = BUILDINGS[type].size;
  const sizeWhy: string[] | undefined = why ? [] : undefined;
  const size = siteSize(world, x, y, sizeWhy, need, at, owner);
  // Minen nur auf Minenplätzen (Berg), alles andere nie dort
  const fits = need === BuildSize.Mine ? size === BuildSize.Mine : size !== BuildSize.Mine && size >= need;
  if (!fits) {
    if (!why) return false;
    ok = false;
    why.push(...sizeWhy!);
  }
  const i = world.idx(x, y);
  if (world.footprintAt[i] >= 0 && fail("Platz eines großen Gebäudes", here)) return false;
  if (world.flagAt[i] >= 0 && fail("hier steht eine Flagge", here)) return false;
  if (world.roadAt[i] >= 0 && fail("hier verläuft eine Straße", here)) return false;
  if (world.buildingAt[i] >= 0 && fail("hier steht schon ein Gebäude", here)) return false;
  // Jedes Gebäude hat seine Flagge vorne rechts (ein Feld weiter in x-Richtung, im Bild rechts unten)
  const fx = x + 1;
  const fy = y;
  if (!m.inBounds(fx, fy)) {
    fail("kein Platz für die Flagge (Kartenrand)");
    return false;
  }
  const existing = world.flagIdAt(fx, fy);
  if (existing >= 0) {
    const ef = world.flags.get(existing)!;
    if (ef.owner !== owner && fail(`die Flagge rechts unten (${fx}/${fy}) gehört einem anderen Reich`, { x: fx, y: fy })) return false;
    if (ef.building !== null && fail(`die Flagge rechts unten (${fx}/${fy}) gehört schon zu einem Gebäude`, { x: fx, y: fy })) return false;
  } else {
    const flagWhy: string[] | undefined = why ? [] : undefined;
    if (!canPlaceFlag(world, fx, fy, flagWhy, at, owner, checkLand)) {
      if (!why) return false;
      ok = false;
      for (const r of flagWhy!) why.push(`Flaggenplatz ${fx}/${fy} (rechts unten): ${r}`);
    }
  }
  return ok;
}

/** Die drei Felder hinter einem Gebäude (im Bild: oben links, oben, oben rechts). */
export function backTiles(x: number, y: number): Tile[] {
  return [
    { x: x - 1, y },
    { x, y: y - 1 },
    { x: x - 1, y: y - 1 },
  ];
}

/** Warum ein Nachbarfeld einen Bauplatz verkleinert, oder null, wenn es frei ist. */
function blockedReason(world: World, x: number, y: number): string | null {
  const m = world.map;
  if (!m.inBounds(x, y)) return "Kartenrand";
  const t = m.getTerrain(x, y);
  if (t === Terrain.Water || t === Terrain.Swamp) return TERRAIN_NAMES[t];
  const obj = m.getObject(x, y);
  if (obj !== MapObject.None) return OBJECT_NAMES[obj];
  const i = world.idx(x, y);
  if (world.buildingAt[i] >= 0) return "Gebäude";
  if (world.footprintAt[i] >= 0) return "Platz eines großen Gebäudes";
  return null;
}

/**
 * Größe des Bauplatzes nach Gelände UND Umgebung:
 * - groß: Neigung bis 2, alle Nachbarfelder frei (außer der eigenen Flagge vorne rechts),
 *   kein Nachbarfeld steiler als 3, auf den drei Feldern dahinter keine Straße oder Flagge
 * - mittel: Neigung bis 3, die drei Felder dahinter frei
 * - klein: Neigung bis 4
 * Mit `why` werden die Gründe gesammelt, warum es nicht für `need` reicht.
 */
export function siteSize(world: World, x: number, y: number, why?: string[], need: BuildSize = BuildSize.Large, at?: Tile[], owner = 0): BuildSize {
  const m = world.map;
  const base = m.buildSize(x, y);
  if (need === BuildSize.Mine) {
    if (base !== BuildSize.Mine) {
      why?.push(sizeProblem(world, x, y, need));
      at?.push({ x, y });
    }
    return base;
  }
  if (base === BuildSize.Mine || base < BuildSize.Small) {
    why?.push(sizeProblem(world, x, y, need));
    at?.push({ x, y });
    return base;
  }
  if (base < need) {
    why?.push(sizeProblem(world, x, y, need));
    at?.push({ x, y });
  }
  let size = base;

  if (size === BuildSize.Large) {
    const problems: string[] = [];
    const tiles: Tile[] = [];
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if ((dx === 0 && dy === 0) || (dx === 1 && dy === 0)) continue;
        const nx = x + dx;
        const ny = y + dy;
        const r = blockedReason(world, nx, ny);
        if (r) problems.push(`${r} (${nx}/${ny}, ${screenDirection(dx, dy)})`);
        else if (m.tileSlope(nx, ny) > MAX_SLOPE_MEDIUM) problems.push(`zu steil (${nx}/${ny}, ${screenDirection(dx, dy)}, Neigung ${m.tileSlope(nx, ny)})`);
        else continue;
        tiles.push({ x: nx, y: ny });
      }
    }
    for (const t of backTiles(x, y)) {
      if (!m.inBounds(t.x, t.y)) continue;
      const i = world.idx(t.x, t.y);
      const where = `(${t.x}/${t.y}, ${screenDirection(t.x - x, t.y - y)})`;
      const land = world.territory[i];
      if (land !== -1 && land !== owner) problems.push(`fremdes Gebiet ${where}`);
      else if (world.roadAt[i] >= 0) problems.push(`Straße ${where}`);
      else if (world.flagAt[i] >= 0) problems.push(`Flagge ${where}`);
      else continue;
      tiles.push(t);
    }
    if (problems.length) {
      size = BuildSize.Medium;
      if (need === BuildSize.Large) {
        why?.push(...problems.map((p) => `Umgebung nicht frei: ${p}`));
        at?.push(...tiles);
      }
    }
  }

  if (size === BuildSize.Medium) {
    const problems: string[] = [];
    const tiles: Tile[] = [];
    for (const t of backTiles(x, y)) {
      const r = blockedReason(world, t.x, t.y);
      if (!r) continue;
      problems.push(`${r} (${t.x}/${t.y}, ${screenDirection(t.x - x, t.y - y)})`);
      tiles.push(t);
    }
    if (problems.length) {
      size = BuildSize.Small;
      if (need >= BuildSize.Medium) {
        why?.push(...problems.map((p) => `dahinter nicht frei: ${p}`));
        at?.push(...tiles);
      }
    }
  }
  return size;
}

/** Warum das Gelände für diese Größe nicht reicht (Spiegel der Regeln in `GameMap.buildSize`). */
function sizeProblem(world: World, x: number, y: number, need: BuildSize): string {
  const m = world.map;
  const t = m.getTerrain(x, y);
  if (t === Terrain.Water || t === Terrain.Swamp) return `Gelände: ${TERRAIN_NAMES[t]}`;
  const obj = m.getObject(x, y);
  if (obj !== MapObject.None) return `${OBJECT_NAMES[obj]} im Weg`;
  if (need === BuildSize.Mine) {
    if (t !== Terrain.Mountain) return "Minen nur auf Bergen";
    return `zu steil für eine Mine: Neigung ${m.tileSlope(x, y)}, erlaubt höchstens 2`;
  }
  if (t === Terrain.Mountain) return "Berg: hier gehen nur Minen und Flaggen";
  const slope = m.tileSlope(x, y);
  const max = need === BuildSize.Large ? MAX_SLOPE_LARGE : need === BuildSize.Medium ? MAX_SLOPE_MEDIUM : MAX_SLOPE_SMALL;
  return `zu steil: Neigung ${slope}, erlaubt höchstens ${max}`;
}
