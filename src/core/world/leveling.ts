/** Planierer: ebnet Baustellen ein, bevor der Bauarbeiter kommt. */
import { Terrain } from "../types";
import { BALANCE } from "./defs";
import type { Pos, Building, Settler } from "./model";
import type { Tile } from "./pathfinding";
import { sendHome } from "./workers";
import type { World } from "./World";

/** Die vier Ecken eines Gebäudefelds als Eckpunkt-Koordinaten (oben, rechts, unten, links). */
function buildingCorners(b: Building): Tile[] {
  return [
    { x: b.x, y: b.y },
    { x: b.x + 1, y: b.y },
    { x: b.x + 1, y: b.y + 1 },
    { x: b.x, y: b.y + 1 },
  ];
}

/**
 * Eine Ecke darf nicht verändert werden, wenn sie Wasser oder ein anderes Gebäude berührt.
 * (Gebäude können wegen der Flaggenabstände derzeit keine Ecke teilen; die Regel schützt für später.)
 */
export function isCornerLocked(world: World, b: Building, v: Tile): boolean {
  for (const [dx, dy] of [
    [-1, -1],
    [0, -1],
    [-1, 0],
    [0, 0],
  ]) {
    const x = v.x + dx;
    const y = v.y + dy;
    if (!world.map.inBounds(x, y)) continue;
    const other = world.buildingAt[world.idx(x, y)];
    if (other >= 0 && other !== b.id) return true;
    if (world.map.getTerrain(x, y) === Terrain.Water) return true;
  }
  return false;
}

/** Zielhöhe: die Höhe einer festen Ecke, sonst der gerundete Mittelwert. */
function levelTargetFor(world: World, b: Building): number {
  const corners = buildingCorners(b);
  const locked = corners.find((v) => isCornerLocked(world, b, v));
  if (locked) return world.map.vertexHeight(locked.x, locked.y);
  return Math.round(corners.reduce((sum, v) => sum + world.map.vertexHeight(v.x, v.y), 0) / 4);
}

/** Nächste Ecke, die noch nicht auf Zielhöhe ist (null = fertig). */
function nextLevelCorner(world: World, b: Building): Tile | null {
  const target = (b.levelTarget ??= levelTargetFor(world, b));
  for (const v of buildingCorners(b)) {
    if (!isCornerLocked(world, b, v) && world.map.vertexHeight(v.x, v.y) !== target) return v;
  }
  return null;
}

/** Eine Ecke um eine Stufe Richtung Zielhöhe verändern. */
function levelStep(world: World, b: Building, v: Tile): void {
  const h = world.map.vertexHeight(v.x, v.y);
  const target = b.levelTarget ?? h;
  if (h === target) return;
  world.map.setVertexHeight(v.x, v.y, h + Math.sign(target - h));
  world.changedHeights.push(v);
  world.staticDirty = true;
}

/** Sofort einebnen (Langhaus beim Start, Debug „fertigbauen“). */
export function levelInstant(world: World, b: Building): void {
  let v: Tile | null;
  let guard = 0;
  while ((v = nextLevelCorner(world, b)) && guard++ < 100) levelStep(world, b, v);
  b.leveled = true;
}

/** Wo der Planierer beim Bearbeiten einer Ecke steht: etwas innerhalb des Felds. */
function cornerSpot(b: Building, v: Tile): Pos {
  return { x: (b.x + 0.5) * 0.4 + v.x * 0.6, y: (b.y + 0.5) * 0.4 + v.y * 0.6 };
}

export function updateLeveler(world: World, s: Settler, dt: number): void {
  if (s.state === "returning") {
    world.removeSettler(s, true);
    return;
  }
  const b = s.building !== null ? world.buildings.get(s.building) : undefined;
  if (!b || b.leveled) {
    if (b) b.leveler = null;
    if (b) sendHome(world, s);
    else world.removeSettler(s, true);
    return;
  }
  if (s.state === "to-level") {
    s.state = "leveling";
    s.timer = BALANCE.levelStepTime;
    const v = nextLevelCorner(world, b);
    if (v) s.path = [cornerSpot(b, v)];
    return;
  }
  // Planieren: an der nächsten Ecke eine Stufe abtragen oder aufschütten
  s.timer -= dt;
  if (s.timer > 0) return;
  const v = nextLevelCorner(world, b);
  if (v) levelStep(world, b, v);
  const next = nextLevelCorner(world, b);
  if (next) {
    s.timer = BALANCE.levelStepTime;
    s.path = [cornerSpot(b, next)];
    return;
  }
  b.leveled = true;
  b.leveler = null;
  sendHome(world, s);
}
