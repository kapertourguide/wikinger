import type { GameMap } from "../core/GameMap";
import { vertexToWorld, type Point } from "../core/iso";
import { BuildSize } from "../core/types";
import { BUILDINGS, type BuildingType, type Job, type WareType } from "../core/world/defs";
import type { Building, Flag, Settler, World } from "../core/world/World";

/**
 * Platzhalter-Grafik für Straßen, Gebäude, Flaggen, Waren und Siedler als einfache Zeichenbefehle.
 * Unabhängig von PixiJS, damit dieselben Formen auch in Tests oder Vorschauen gezeichnet werden können.
 * Wird später durch Sprites aus Blender ersetzt.
 */
export type DrawCmd =
  | { t: "poly"; pts: number[]; fill: number; alpha?: number }
  | { t: "line"; pts: number[]; width: number; color: number; alpha?: number }
  | { t: "circle"; x: number; y: number; r: number; fill: number; alpha?: number }
  | { t: "ellipse"; x: number; y: number; rx: number; ry: number; fill: number; alpha?: number };

export interface Drawable {
  depth: number;
  cmds: DrawCmd[];
}

/** Farbe eines Reichs (Flaggen, Fahnen, Grenzen). */
export function playerColor(world: World, owner: number): number {
  return world.players[owner]?.color ?? 0x2f6fd6;
}

export const WARE_COLORS: Record<WareType, number> = {
  log: 0x7a4a24,
  board: 0xe0b870,
  stone: 0xa8a8a8,
  fish: 0x7aa6c8,
  meat: 0xb0403a,
  grain: 0xe2c446,
  flour: 0xf2ede0,
  water: 0x3f8fd8,
  bread: 0xc0843c,
  pig: 0xeaa2a2,
  coal: 0x2a2a2a,
  ironore: 0x8a5a4a,
  iron: 0x6a7a8c,
  // Werkzeuge: Metallgrau mit leichtem Farbstich, damit man sie von Eisen unterscheidet
  axe: 0xb8c0c8,
  saw: 0xb8c0c8,
  hammer: 0xb8c0c8,
  pickaxe: 0xb8c0c8,
  shovel: 0xb8c0c8,
  rod: 0xb8c0c8,
  bow: 0xb8c0c8,
  scythe: 0xb8c0c8,
  cleaver: 0xb8c0c8,
  rollingpin: 0xb8c0c8,
};

const JOB_COLORS: Record<Job, number> = {
  carrier: 0xcdb98e,
  guard: 0x6a7a8a,
  builder: 0xd98a2b,
  leveler: 0xa8743a,
  woodcutter: 0x3f7a3a,
  forester: 0x2a5c30,
  stonemason: 0x8c8c8c,
  sawyer: 0x8a5a30,
  fisher: 0x3a6a9a,
  hunter: 0x6a4a2a,
  farmer: 0xc9a23a,
  wellkeeper: 0x4a90d0,
  miller: 0xe4ddcc,
  baker: 0xf0d8a0,
  pigbreeder: 0xc07a7a,
  butcher: 0xa03030,
  miner: 0x4a4038,
  smelter: 0x9a4a20,
  toolsmith: 0x5a6a7a,
};

interface HouseStyle {
  w: number;
  wall: number;
  roof: number;
  walls: number;
  roofColor: number;
}

/** Platzhalter-Häuser: Größe und Farben pro Gebäude, damit man sie auseinanderhalten kann. */
const HOUSES: Record<BuildingType, HouseStyle> = {
  hq: { w: 27, wall: 20, roof: 24, walls: 0xb89468, roofColor: 0x8c3b2a },
  storehouse: { w: 21, wall: 16, roof: 15, walls: 0xb59870, roofColor: 0x7a4a2c },
  outpost: { w: 11, wall: 24, roof: 12, walls: 0x8a7a64, roofColor: 0x4a3a2a },
  woodcutter: { w: 16, wall: 11, roof: 13, walls: 0x9c7a50, roofColor: 0x55703c },
  forester: { w: 16, wall: 11, roof: 13, walls: 0xa08458, roofColor: 0x2f6a3a },
  quarry: { w: 16, wall: 10, roof: 10, walls: 0x9a948a, roofColor: 0x6a5a4a },
  sawmill: { w: 22, wall: 15, roof: 16, walls: 0xa88a5e, roofColor: 0x40607e },
  fisher: { w: 16, wall: 11, roof: 12, walls: 0x9c7a50, roofColor: 0x3a6a8a },
  hunter: { w: 16, wall: 11, roof: 12, walls: 0x8a6a48, roofColor: 0x6a4a2a },
  well: { w: 10, wall: 6, roof: 12, walls: 0x9a948a, roofColor: 0x7a4a2a },
  farm: { w: 27, wall: 15, roof: 20, walls: 0xc2a070, roofColor: 0xc9a23a },
  mill: { w: 19, wall: 24, roof: 16, walls: 0xd8c8a8, roofColor: 0x7a3a2a },
  bakery: { w: 21, wall: 14, roof: 15, walls: 0xc8a878, roofColor: 0xa04a2a },
  pigfarm: { w: 27, wall: 13, roof: 16, walls: 0xb08a60, roofColor: 0xb06a6a },
  slaughterhouse: { w: 21, wall: 14, roof: 14, walls: 0xb09a80, roofColor: 0x8a2a2a },
  coalmine: { w: 14, wall: 7, roof: 10, walls: 0x5a5048, roofColor: 0x2a2a2a },
  ironmine: { w: 14, wall: 7, roof: 10, walls: 0x5a5048, roofColor: 0x8a5a4a },
  smelter: { w: 19, wall: 15, roof: 13, walls: 0x8a8078, roofColor: 0x9a4a20 },
  toolsmith: { w: 19, wall: 14, roof: 14, walls: 0xa89070, roofColor: 0x5a6a7a },
};

function shade(color: number, f: number): number {
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((color >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

export function groundPoint(map: GameMap, x: number, y: number): Point {
  return vertexToWorld(x, y, map.heightAt(x, y));
}

/** Straßen als Linien durch die Feldmitten. */
export function roadShapes(world: World): DrawCmd[] {
  const out: DrawCmd[] = [];
  for (const seg of world.segments.values()) {
    const pts: number[] = [];
    for (const t of seg.path) {
      const p = groundPoint(world.map, t.x + 0.5, t.y + 0.5);
      pts.push(p.x, p.y);
    }
    out.push({ t: "line", pts, width: 9, color: 0x6e5333, alpha: 0.55 });
    out.push({ t: "line", pts, width: 5, color: 0xc8a56e, alpha: 0.95 });
  }
  return out;
}

function boxCmds(p: Point, s: HouseStyle, wallH: number, withRoof: boolean): DrawCmd[] {
  const { w } = s;
  const h = w / 2;
  const L = [p.x - w, p.y];
  const B = [p.x, p.y + h];
  const R = [p.x + w, p.y];
  const T = [p.x, p.y - h];
  const up = (q: number[], d: number) => [q[0], q[1] - d];
  const cmds: DrawCmd[] = [
    { t: "ellipse", x: p.x + 4, y: p.y + 3, rx: w * 1.05, ry: h * 1.1, fill: 0x000000, alpha: 0.18 },
    { t: "poly", pts: [...L, ...B, ...up(B, wallH), ...up(L, wallH)], fill: shade(s.walls, 0.82) },
    { t: "poly", pts: [...B, ...R, ...up(R, wallH), ...up(B, wallH)], fill: s.walls },
  ];
  if (withRoof) {
    const apex = [p.x, p.y - wallH - s.roof];
    cmds.push(
      { t: "poly", pts: [...up(L, wallH), ...up(T, wallH), ...apex], fill: shade(s.roofColor, 1.15) },
      { t: "poly", pts: [...up(T, wallH), ...up(R, wallH), ...apex], fill: shade(s.roofColor, 1.05) },
      { t: "poly", pts: [...up(L, wallH), ...up(B, wallH), ...apex], fill: shade(s.roofColor, 0.8) },
      { t: "poly", pts: [...up(B, wallH), ...up(R, wallH), ...apex], fill: s.roofColor },
    );
    // Tür
    cmds.push({
      t: "poly",
      pts: [p.x + 4, p.y + h - 2, p.x + 10, p.y + h - 5, p.x + 10, p.y + h - 5 - wallH * 0.6, p.x + 4, p.y + h - 2 - wallH * 0.6],
      fill: 0x3a2818,
    });
  } else {
    cmds.push({ t: "poly", pts: [...up(L, wallH), ...up(T, wallH), ...up(R, wallH), ...up(B, wallH)], fill: 0xc9ad7a, alpha: 0.9 });
  }
  return cmds;
}

export function buildingShape(world: World, b: Building): Drawable {
  const p = groundPoint(world.map, b.x + 0.5, b.y + 0.5);
  const style = HOUSES[b.type];
  let cmds: DrawCmd[];
  if (b.done) {
    cmds = boxCmds(p, style, style.wall, true);
    if (b.type === "mill") {
      // Windmühlenflügel
      const hx = p.x + 2;
      const hy = p.y - style.wall - 4;
      const a = b.paused ? 0.4 : world.time / 900;
      for (let k = 0; k < 4; k++) {
        const ang = a + (k * Math.PI) / 2;
        cmds.push({ t: "line", pts: [hx, hy, hx + Math.cos(ang) * 16, hy + Math.sin(ang) * 16], width: 2.5, color: 0x5a4030 });
      }
    }
    if (b.type === "outpost" || b.type === "hq") {
      // Fahne in der Farbe des Reichs auf dem Dach
      const top = p.y - style.wall - style.roof;
      const color = playerColor(world, b.owner);
      cmds.push(
        { t: "line", pts: [p.x, top, p.x, top - 14], width: 1.5, color: 0x3a2a1a },
        { t: "poly", pts: [p.x, top - 14, p.x + 10, top - 11, p.x, top - 8], fill: color },
      );
    }
    if (b.type === "outpost" && (b.meals ?? 0) === 0) {
      // Noch keine Nahrung bekommen: kleines leeres Schälchen als Hinweis
      const py = p.y - style.wall - style.roof - 22;
      cmds.push(
        { t: "circle", x: p.x - 8, y: py, r: 6, fill: 0x1d1610, alpha: 0.8 },
        { t: "ellipse", x: p.x - 8, y: py + 1, rx: 4, ry: 2, fill: 0xd8c8a0 },
      );
    }
    if (b.paused) {
      // Kleines Pausenzeichen über dem Dach
      const py = p.y - style.wall - style.roof - 10;
      cmds.push(
        { t: "circle", x: p.x, y: py, r: 6, fill: 0x1d1610, alpha: 0.8 },
        { t: "poly", pts: [p.x - 3, py - 3, p.x - 1, py - 3, p.x - 1, py + 3, p.x - 3, py + 3], fill: 0xf0c060 },
        { t: "poly", pts: [p.x + 1, py - 3, p.x + 3, py - 3, p.x + 3, py + 3, p.x + 1, py + 3], fill: 0xf0c060 },
      );
    }
  } else {
    const progress = world.buildProgress(b);
    const w = style.w;
    // Baustelle: Bretterboden, wachsende Wände, Fortschrittsbalken
    cmds = [{ t: "poly", pts: [p.x - w, p.y, p.x, p.y + w / 2, p.x + w, p.y, p.x, p.y - w / 2], fill: 0xa98f62 }];
    if (progress > 0) cmds.push(...boxCmds(p, style, Math.max(2, style.wall * progress), false));
    const bw = 28;
    const by = p.y - style.wall - 14;
    cmds.push(
      { t: "poly", pts: [p.x - bw / 2 - 1, by - 1, p.x + bw / 2 + 1, by - 1, p.x + bw / 2 + 1, by + 5, p.x - bw / 2 - 1, by + 5], fill: 0x1d1610, alpha: 0.85 },
      { t: "poly", pts: [p.x - bw / 2, by, p.x - bw / 2 + bw * progress, by, p.x - bw / 2 + bw * progress, by + 4, p.x - bw / 2, by + 4], fill: 0xf0c060 },
    );
  }
  return { depth: b.x + b.y + 1, cmds };
}

const WARE_SLOTS: [number, number][] = [
  [-9, 2],
  [9, 2],
  [-4, 7],
  [4, 7],
  [-14, -2],
  [14, -2],
  [0, 11],
  [-18, 3],
];

function wareBlock(x: number, y: number, type: WareType): DrawCmd[] {
  // Kleiner isometrischer Klotz
  const c = WARE_COLORS[type];
  return [
    { t: "poly", pts: [x - 4, y - 3, x, y - 1, x, y + 2, x - 4, y], fill: shade(c, 0.75) },
    { t: "poly", pts: [x, y - 1, x + 4, y - 3, x + 4, y, x, y + 2], fill: shade(c, 0.9) },
    { t: "poly", pts: [x - 4, y - 3, x, y - 5, x + 4, y - 3, x, y - 1], fill: c },
  ];
}

export function flagShape(world: World, f: Flag): Drawable {
  const p = groundPoint(world.map, f.x + 0.5, f.y + 0.5);
  const cmds: DrawCmd[] = [
    { t: "ellipse", x: p.x, y: p.y + 1, rx: 5, ry: 2.5, fill: 0x000000, alpha: 0.25 },
    { t: "line", pts: [p.x, p.y, p.x, p.y - 26], width: 2, color: 0x3a2a1a },
    { t: "poly", pts: [p.x, p.y - 26, p.x + 12, p.y - 22, p.x, p.y - 17], fill: playerColor(world, f.owner) },
  ];
  f.wares.forEach((wid, i) => {
    const w = world.wares.get(wid);
    const slot = WARE_SLOTS[i % WARE_SLOTS.length];
    if (w) cmds.push(...wareBlock(p.x + slot[0], p.y + slot[1], w.type));
  });
  return { depth: f.x + f.y + 1.05, cmds };
}

export function settlerShape(world: World, s: Settler, alpha: number): Drawable {
  const x = s.px + (s.x - s.px) * alpha;
  const y = s.py + (s.y - s.py) * alpha;
  const p = groundPoint(world.map, x, y);
  // Ein bisschen Wippen beim Laufen
  const moving = s.x !== s.px || s.y !== s.py;
  const bob = moving ? Math.abs(Math.sin((x + y) * 9)) * 1.5 : 0;
  const cmds: DrawCmd[] = [
    { t: "ellipse", x: p.x, y: p.y, rx: 5, ry: 2.5, fill: 0x000000, alpha: 0.25 },
    { t: "ellipse", x: p.x, y: p.y - 7 - bob, rx: 3.6, ry: 6, fill: JOB_COLORS[s.job] },
    { t: "circle", x: p.x, y: p.y - 15 - bob, r: 3, fill: 0xf0c8a0 },
  ];
  if (s.carrying) cmds.push(...wareBlock(p.x, p.y - 21 - bob, s.carrying));
  if (s.state === "gathering" || s.state === "working" || s.state === "building" || s.state === "leveling") {
    // Arbeitsbewegung: kleines Werkzeug schwingt
    const a = Math.sin(world.time / 90) * 0.8;
    cmds.push({ t: "line", pts: [p.x + 3, p.y - 10, p.x + 3 + Math.cos(a) * 7, p.y - 10 - Math.sin(a) * 7], width: 1.5, color: 0x2a2018 });
  }
  return { depth: x + y + 0.02, cmds };
}

/** Markierungen für mögliche Bauplätze, wie das Häuschen-Raster im Original. */
export function buildSpotShape(world: World, x: number, y: number, size: BuildSize): DrawCmd[] {
  const p = groundPoint(world.map, x + 0.5, y + 0.5);
  switch (size) {
    case BuildSize.Large:
      return [{ t: "poly", pts: [p.x - 7, p.y, p.x, p.y + 3.5, p.x + 7, p.y, p.x, p.y - 3.5], fill: 0xf2d24b, alpha: 0.9 }, { t: "poly", pts: [p.x - 6, p.y - 1, p.x, p.y - 10, p.x + 6, p.y - 1], fill: 0xf2d24b, alpha: 0.9 }];
    case BuildSize.Medium:
      return [{ t: "poly", pts: [p.x - 5, p.y, p.x, p.y + 2.5, p.x + 5, p.y, p.x, p.y - 2.5], fill: 0xe8a33d, alpha: 0.9 }, { t: "poly", pts: [p.x - 4, p.y - 1, p.x, p.y - 7, p.x + 4, p.y - 1], fill: 0xe8a33d, alpha: 0.9 }];
    case BuildSize.Small:
      return [{ t: "poly", pts: [p.x - 3.5, p.y, p.x, p.y + 1.75, p.x + 3.5, p.y, p.x, p.y - 1.75], fill: 0xd9cf9a, alpha: 0.9 }, { t: "poly", pts: [p.x - 3, p.y - 1, p.x, p.y - 5, p.x + 3, p.y - 1], fill: 0xd9cf9a, alpha: 0.9 }];
    case BuildSize.Mine:
      // Stolleneingang: graues Dreieck mit dunkler Öffnung
      return [
        { t: "poly", pts: [p.x - 6, p.y + 1, p.x, p.y - 8, p.x + 6, p.y + 1], fill: 0x9a948a, alpha: 0.95 },
        { t: "poly", pts: [p.x - 2.5, p.y + 1, p.x, p.y - 3, p.x + 2.5, p.y + 1], fill: 0x1e1a16, alpha: 0.95 },
      ];
    case BuildSize.Flag:
      return [{ t: "line", pts: [p.x, p.y, p.x, p.y - 7], width: 1.2, color: 0xffffff, alpha: 0.7 }];
    default:
      return [];
  }
}

export function buildingName(type: BuildingType): string {
  return BUILDINGS[type].name;
}

/**
 * Grenzlinien: entlang jeder Feldkante, an der das Gebiet den Besitzer wechselt, in der Farbe des Reichs.
 * Gibt je Reich eine Liste von Linienstücken [x1, y1, x2, y2] zurück.
 */
export function borderSegments(world: World): Map<number, number[]> {
  const m = world.map;
  const out = new Map<number, number[]>();
  const v = (i: number, j: number) => vertexToWorld(i, j, m.vertexHeight(i, j));
  for (let r = 0; r < m.height; r++) {
    for (let c = 0; c < m.width; c++) {
      const o = world.ownerAt(c, r);
      if (o < 0) continue;
      let list = out.get(o);
      if (!list) out.set(o, (list = []));
      const edge = (a: Point, b: Point) => {
        // Etwas nach innen versetzt, damit sich Grenzen zweier Reiche nicht überdecken
        const cx = (a.x + b.x) / 2;
        const cy = (a.y + b.y) / 2;
        const mid = vertexToWorld(c + 0.5, r + 0.5, m.tileHeight(c, r));
        const k = 0.12;
        list!.push(a.x + (mid.x - cx) * k, a.y + (mid.y - cy) * k, b.x + (mid.x - cx) * k, b.y + (mid.y - cy) * k);
      };
      if (world.ownerAt(c, r - 1) !== o) edge(v(c, r), v(c + 1, r));
      if (world.ownerAt(c - 1, r) !== o) edge(v(c, r), v(c, r + 1));
      if (world.ownerAt(c + 1, r) !== o) edge(v(c + 1, r), v(c + 1, r + 1));
      if (world.ownerAt(c, r + 1) !== o) edge(v(c, r + 1), v(c + 1, r + 1));
    }
  }
  return out;
}
