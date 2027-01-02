import type { GameMap } from "../core/GameMap";
import { vertexToWorld, type Point } from "../core/iso";
import { BuildSize, Resource } from "../core/types";
import { BUILDINGS, type BuildingType, type Job, type WareType } from "../core/world/defs";
import type { Building, Flag, Segment, Settler, World } from "../core/world/World";
import { animFrame, spriteInfo, type WorkFx } from "./spriteInfo";

/**
 * Platzhalter-Grafik für Straßen, Gebäude, Flaggen, Waren und Siedler als einfache Zeichenbefehle.
 * Unabhängig von PixiJS, damit dieselben Formen auch in Tests oder Vorschauen gezeichnet werden können.
 * Wird später durch Sprites aus Blender ersetzt.
 */
export type DrawCmd =
  | { t: "poly"; pts: number[]; fill: number; alpha?: number }
  | { t: "line"; pts: number[]; width: number; color: number; alpha?: number; texture?: string }
  | { t: "circle"; x: number; y: number; r: number; fill: number; alpha?: number }
  | { t: "ellipse"; x: number; y: number; rx: number; ry: number; fill: number; alpha?: number };

/** Ein Sprite aus public/sprites, gezeichnet vor den Zeichenbefehlen desselben Objekts. */
export interface SpritePart {
  key: string;
  x: number;
  y: number;
  /** Einfärben (Teile in Spielerfarbe). */
  tint?: number;
  /** Größe (Bäume und Felsen variieren je Feld). */
  scale?: number;
  /** Drehung um den Fußpunkt in Bogenmaß (fallender Baum). */
  rotation?: number;
  /** Deckkraft (verblassender Baumstumpf). */
  alpha?: number;
}

export interface Drawable {
  depth: number;
  cmds: DrawCmd[];
  sprites?: SpritePart[];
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
  goldore: 0xd8a830,
  goldbar: 0xf0c030,
  coin: 0xf0d060,
  jewelry: 0xe8b8d0,
  honey: 0xd99a2b,
  mead: 0xc88a3a,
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
  tongs: 0xb8c0c8,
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
  beekeeper: 0xd8b040,
  brewer: 0x7a5a2a,
  minter: 0x8a7a3a,
  goldsmith: 0x7a3a6a,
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
  granitemine: { w: 14, wall: 7, roof: 10, walls: 0x5a5048, roofColor: 0xa29c92 },
  goldmine: { w: 14, wall: 7, roof: 10, walls: 0x5a5048, roofColor: 0xd8a830 },
  smelter: { w: 19, wall: 15, roof: 13, walls: 0x8a8078, roofColor: 0x9a4a20 },
  toolsmith: { w: 19, wall: 14, roof: 14, walls: 0xa89070, roofColor: 0x5a6a7a },
  beekeeper: { w: 16, wall: 11, roof: 12, walls: 0x9c7a50, roofColor: 0xd8b040 },
  brewery: { w: 21, wall: 14, roof: 15, walls: 0xa88a5e, roofColor: 0x8a6a2a },
  goldsmelter: { w: 19, wall: 15, roof: 13, walls: 0x8a8078, roofColor: 0xd8a830 },
  mint: { w: 20, wall: 15, roof: 14, walls: 0x9a948a, roofColor: 0x8a7a3a },
  goldsmith: { w: 20, wall: 14, roof: 14, walls: 0xb09a80, roofColor: 0x7a3a6a },
};

function shade(color: number, f: number): number {
  const c = (s: number) => Math.max(0, Math.min(255, Math.round(((color >> s) & 255) * f)));
  return (c(16) << 16) | (c(8) << 8) | c(0);
}

export function groundPoint(map: GameMap, x: number, y: number): Point {
  return vertexToWorld(x, y, map.heightAt(x, y));
}

/** Linie einer Straße durch die Feldmitten (x, y, x, y, …). */
export function roadPoints(world: World, seg: Segment): number[] {
  const pts: number[] = [];
  for (const t of seg.path) {
    const p = groundPoint(world.map, t.x + 0.5, t.y + 0.5);
    pts.push(p.x, p.y);
  }
  return pts;
}

/**
 * Lagen einer Straße von unten nach oben. Jede wird erst über alle Straßen hinweg gezeichnet, dann kommt die nächste
 * (siehe RoadRenderer).
 */
export function roadStyles(): Omit<Extract<DrawCmd, { t: "line" }>, "t" | "pts">[] {
  return spriteInfo.has("terrain_road")
    ? [
        // Erdweg: weicher dunkler Rand ins Gras, Weg mit Textur, ausgetretene hellere Mitte
        { width: 13, color: 0x3e3020, alpha: 0.22 },
        { width: 10, color: 0x5a4630, alpha: 0.35 },
        { width: 8, color: 0xc7c7c7, texture: "terrain_road" },
        { width: 3.5, color: 0xffffff, alpha: 0.35, texture: "terrain_road" },
      ]
    : [
        { width: 9, color: 0x6e5333, alpha: 0.55 },
        { width: 5, color: 0xc8a56e, alpha: 0.95 },
      ];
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

/**
 * Rauchwölkchen über einem Schornstein (x, y): steigen auf, werden größer, treiben nach rechts und verblassen.
 * Ohne Zustand, nur aus der Zeit berechnet; seed versetzt die Wölkchen je Gebäude.
 */
function smokeCmds(x: number, y: number, time: number, seed: number): DrawCmd[] {
  const out: DrawCmd[] = [];
  const n = 6;
  for (let k = 0; k < n; k++) {
    const ph = (time / 2600 + k / n + seed * 0.37) % 1;
    const rise = ph * 30;
    out.push({
      t: "circle",
      x: x + ph * 9 + Math.sin(ph * 6 + k) * 1.5,
      y: y - 1 - rise,
      r: 1.6 + ph * 4.5,
      fill: ph < 0.15 ? 0x6e6a66 : 0xd8d6d2,
      alpha: 0.42 * (1 - ph) * Math.min(1, ph * 6),
    });
  }
  return out;
}

/** Pseudozufall 0..1 aus zwei Zahlen (für Funken und Staub, ohne Zustand). */
function rnd(a: number, b: number): number {
  const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return v - Math.floor(v);
}

/**
 * Arbeitseffekte am Gebäude. Glut glimmt, solange jemand im Haus ist; Funken, Späne und Mehlstaub nur,
 * während gerade etwas hergestellt wird.
 */
function workFxCmds(fx: WorkFx, x: number, y: number, time: number, working: boolean, seed: number): DrawCmd[] {
  const out: DrawCmd[] = [];
  switch (fx.t) {
    case "glow": {
      const f = 0.75 + 0.25 * Math.sin(time / 90 + seed) * Math.sin(time / 37 + seed * 2);
      const k = (working ? 1 : 0.55) * f;
      out.push({ t: "ellipse", x, y, rx: 5.5, ry: 3.6, fill: 0xff7a1a, alpha: 0.18 * k });
      out.push({ t: "ellipse", x, y, rx: 3.2, ry: 2.2, fill: 0xffa040, alpha: 0.35 * k });
      out.push({ t: "ellipse", x, y, rx: 1.5, ry: 1.1, fill: 0xffe08a, alpha: 0.7 * k });
      break;
    }
    case "embers": {
      if (!working) break;
      for (let i = 0; i < 6; i++) {
        const ph = (time / 1400 + i / 6 + seed * 0.13) % 1;
        const cyc = Math.floor(time / 1400 + i / 6 + seed * 0.13);
        const dx = (rnd(i, cyc) - 0.5) * 6 + Math.sin(ph * 9 + i) * 1.2;
        out.push({ t: "circle", x: x + dx, y: y - ph * 16, r: 0.7, fill: ph < 0.5 ? 0xffd070 : 0xff8030, alpha: 0.9 * (1 - ph) });
      }
      break;
    }
    case "sparks": {
      if (!working) break;
      // Hammertakt: alle 650 ms ein Schlag, die Funken fliegen 260 ms im Bogen
      const beat = time / 650 + seed * 0.29;
      const ph = (beat % 1) / 0.4;
      if (ph > 1) break;
      const n = Math.floor(beat);
      for (let i = 0; i < 7; i++) {
        const a = -Math.PI * (0.15 + 0.7 * rnd(i, n));
        const v = 7 + 7 * rnd(i + 9, n);
        const px = x + Math.cos(a) * v * ph;
        const py = y + Math.sin(a) * v * ph + 9 * ph * ph;
        out.push({ t: "circle", x: px, y: py, r: 0.65, fill: i % 2 ? 0xffe9a0 : 0xffb040, alpha: 1 - ph });
      }
      out.push({ t: "circle", x, y, r: 2.2 * (1 - ph), fill: 0xfff2c0, alpha: 0.6 * (1 - ph) });
      break;
    }
    case "sawdust": {
      if (!working) break;
      for (let i = 0; i < 8; i++) {
        const ph = (time / 700 + i / 8 + seed * 0.2) % 1;
        const cyc = Math.floor(time / 700 + i / 8 + seed * 0.2);
        const dx = (rnd(i, cyc) - 0.3) * 9 * ph;
        out.push({ t: "circle", x: x + dx, y: y - 2 + ph * 9 + ph * ph * 3, r: 0.6, fill: 0xe6c88e, alpha: 0.9 * (1 - ph) });
      }
      break;
    }
    case "flour": {
      if (!working) break;
      for (let i = 0; i < 4; i++) {
        const ph = (time / 2200 + i / 4 + seed * 0.31) % 1;
        out.push({
          t: "circle",
          x: x + ph * 10 + Math.sin(ph * 5 + i) * 1.5,
          y: y - ph * 7,
          r: 1.2 + ph * 3.2,
          fill: 0xf4f0e6,
          alpha: 0.5 * (1 - ph) * Math.min(1, ph * 5),
        });
      }
      break;
    }
  }
  return out;
}

/** Name des Baustellen-Sprites je Gebäudegröße. */
const CONSTRUCTION_SPRITE: Partial<Record<BuildSize, string>> = {
  [BuildSize.Small]: "construction_small",
  [BuildSize.Medium]: "construction_medium",
  [BuildSize.Large]: "construction_large",
  [BuildSize.Mine]: "construction_mine",
};

export function buildingShape(world: World, b: Building): Drawable {
  const p = groundPoint(world.map, b.x + 0.5, b.y + 0.5);
  const style = HOUSES[b.type];
  const color = playerColor(world, b.owner);
  let cmds: DrawCmd[];
  const sprites: SpritePart[] = [];
  if (b.done) {
    const key = `building_${b.type}`;
    const useSprite = spriteInfo.has(key);
    let roofTop: number;
    if (useSprite) {
      cmds = [];
      sprites.push({ key, x: p.x, y: p.y });
      if (spriteInfo.has(`${key}_player`)) sprites.push({ key: `${key}_player`, x: p.x, y: p.y, tint: color });
      roofTop = p.y - spriteInfo.top(key);
    } else {
      cmds = boxCmds(p, style, style.wall, true);
      roofTop = p.y - style.wall - style.roof;
    }
    // Rauch aus dem Schornstein, solange gearbeitet wird
    const smoke = useSprite && !b.paused && b.worker !== null ? spriteInfo.smoke(key) : null;
    if (smoke) for (const [dx, dy] of smoke) cmds.push(...smokeCmds(p.x + dx, p.y + dy, world.time, b.id));
    // Arbeit im Haus: Glut, Funken, Späne, Mehlstaub
    const fxs = useSprite && !b.paused && b.worker !== null ? spriteInfo.fx(key) : null;
    if (fxs) {
      const w = world.settlers.get(b.worker!);
      const working = !!w && w.state === "working";
      if (w) for (const fx of fxs) cmds.push(...workFxCmds(fx, p.x + fx.x, p.y + fx.y, world.time, working, b.id));
    }
    // Schweine im Gehege bewegen sich (eigene Bildfolge über dem Gebäude)
    if (b.type === "pigfarm" && useSprite) {
      const frame = animFrame("building_pigfarm_pigs", "idle", world.time + b.id * 331, 150);
      if (frame) sprites.push({ key: frame, x: p.x, y: p.y });
    }
    if (b.type === "mill") {
      const frame = animFrame("building_mill_sails", "spin", b.paused ? 0 : world.time, 70);
      if (frame) {
        sprites.push({ key: frame, x: p.x, y: p.y });
      } else {
        // Windmühlenflügel
        const hx = p.x + 2;
        const hy = useSprite ? roofTop + 12 : p.y - style.wall - 4;
        const a = b.paused ? 0.4 : world.time / 900;
        for (let k = 0; k < 4; k++) {
          const ang = a + (k * Math.PI) / 2;
          cmds.push({ t: "line", pts: [hx, hy, hx + Math.cos(ang) * 16, hy + Math.sin(ang) * 16], width: 2.5, color: 0x5a4030 });
        }
      }
    }
    if ((b.type === "outpost" || b.type === "hq") && !spriteInfo.has(`building_${b.type}_player`)) {
      // Fahne in der Farbe des Reichs auf dem Dach
      cmds.push(
        { t: "line", pts: [p.x, roofTop, p.x, roofTop - 14], width: 1.5, color: 0x3a2a1a },
        { t: "poly", pts: [p.x, roofTop - 14, p.x + 10, roofTop - 11, p.x, roofTop - 8], fill: color },
      );
    }
    if (b.type === "outpost" && (b.meals ?? 0) === 0) {
      // Noch keine Nahrung bekommen: kleines leeres Schälchen als Hinweis
      const py = roofTop - 22;
      cmds.push(
        { t: "circle", x: p.x - 8, y: py, r: 6, fill: 0x1d1610, alpha: 0.8 },
        { t: "ellipse", x: p.x - 8, y: py + 1, rx: 4, ry: 2, fill: 0xd8c8a0 },
      );
    }
    if (b.paused) {
      // Kleines Pausenzeichen über dem Dach
      const py = roofTop - 10;
      cmds.push(
        { t: "circle", x: p.x, y: py, r: 6, fill: 0x1d1610, alpha: 0.8 },
        { t: "poly", pts: [p.x - 3, py - 3, p.x - 1, py - 3, p.x - 1, py + 3, p.x - 3, py + 3], fill: 0xf0c060 },
        { t: "poly", pts: [p.x + 1, py - 3, p.x + 3, py - 3, p.x + 3, py + 3, p.x + 1, py + 3], fill: 0xf0c060 },
      );
    }
  } else {
    const progress = world.buildProgress(b);
    const w = style.w;
    const sheet = CONSTRUCTION_SPRITE[BUILDINGS[b.type].size];
    const stages = sheet ? spriteInfo.animation(sheet, "stage") : null;
    let barY: number;
    if (sheet && (stages || spriteInfo.has(sheet))) {
      // Baustelle als Sprite: Stufe nach Baufortschritt
      const key = stages ? stages[Math.min(stages.length - 1, Math.floor(progress * stages.length))] : sheet;
      cmds = [];
      sprites.push({ key, x: p.x, y: p.y });
      barY = p.y - spriteInfo.top(key) - 8;
    } else {
      // Baustelle: Bretterboden, wachsende Wände, Fortschrittsbalken
      cmds = [{ t: "poly", pts: [p.x - w, p.y, p.x, p.y + w / 2, p.x + w, p.y, p.x, p.y - w / 2], fill: 0xa98f62 }];
      if (progress > 0) cmds.push(...boxCmds(p, style, Math.max(2, style.wall * progress), false));
      barY = p.y - style.wall - 14;
    }
    const bw = 28;
    const by = barY;
    cmds.push(
      { t: "poly", pts: [p.x - bw / 2 - 1, by - 1, p.x + bw / 2 + 1, by - 1, p.x + bw / 2 + 1, by + 5, p.x - bw / 2 - 1, by + 5], fill: 0x1d1610, alpha: 0.85 },
      { t: "poly", pts: [p.x - bw / 2, by, p.x - bw / 2 + bw * progress, by, p.x - bw / 2 + bw * progress, by + 4, p.x - bw / 2, by + 4], fill: 0xf0c060 },
    );
  }
  return { depth: b.x + b.y + 1, cmds, sprites };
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
  const sprites: SpritePart[] = [];
  let cmds: DrawCmd[];
  // Jede Flagge weht etwas versetzt, damit nicht alle im Gleichtakt flattern
  const t = world.time + f.id * 137;
  const frame = animFrame("flag", "wave", t, 120);
  const cloth = animFrame("flag", "wave_player", t, 120);
  if (frame) {
    sprites.push({ key: frame, x: p.x, y: p.y });
    if (cloth) sprites.push({ key: cloth, x: p.x, y: p.y, tint: playerColor(world, f.owner) });
    cmds = [];
  } else {
    cmds = [
      { t: "ellipse", x: p.x, y: p.y + 1, rx: 5, ry: 2.5, fill: 0x000000, alpha: 0.25 },
      { t: "line", pts: [p.x, p.y, p.x, p.y - 26], width: 2, color: 0x3a2a1a },
      { t: "poly", pts: [p.x, p.y - 26, p.x + 12, p.y - 22, p.x, p.y - 17], fill: playerColor(world, f.owner) },
    ];
  }
  f.wares.forEach((wid, i) => {
    const w = world.wares.get(wid);
    const slot = WARE_SLOTS[i % WARE_SLOTS.length];
    if (w) warePart(p.x + slot[0], p.y + slot[1], w.type, sprites, cmds);
  });
  return { depth: f.x + f.y + 1.05, cmds, sprites };
}

/** Laufrichtungen der Siedler-Sprites (Bildrichtung → Richtung in Feldkoordinaten wie in sprites/werkstatt/iso.py, Blender-Achsen). */
const SETTLER_DIRS: [string, number, number][] = [
  ["E", 1, 1],
  ["SE", 1, 0],
  ["SW", 0, -1],
  ["W", -1, -1],
  ["NW", -1, 0],
  ["NE", 0, 1],
];
/** Zuletzt gelaufene Richtung je Siedler, damit Stehende nicht in eine Standardrichtung springen. */
const lastDir = new Map<number, string>();

export function settlerDir(dx: number, dy: number): string {
  // Spielzeile +y entspricht Blender −Y
  const bx = dx;
  const by = -dy;
  let best = "SW";
  let bestDot = -Infinity;
  for (const [name, vx, vy] of SETTLER_DIRS) {
    const d = (bx * vx + by * vy) / Math.hypot(vx, vy);
    if (d > bestDot) {
      bestDot = d;
      best = name;
    }
  }
  return best;
}

/** Ware als Sprite (Fußpunkt unten Mitte), sonst Platzhalter-Klotz. */
function warePart(x: number, y: number, type: WareType, sprites: SpritePart[], cmds: DrawCmd[]): void {
  const key = `ware_${type}`;
  if (spriteInfo.has(key)) sprites.push({ key, x, y: y + 3 });
  else cmds.push(...wareBlock(x, y, type));
}

export function settlerShape(world: World, s: Settler, alpha: number): Drawable {
  const x = s.px + (s.x - s.px) * alpha;
  const y = s.py + (s.y - s.py) * alpha;
  const p = groundPoint(world.map, x, y);
  const moving = s.x !== s.px || s.y !== s.py;
  const working = s.state === "gathering" || s.state === "working" || s.state === "building" || s.state === "leveling";
  // Eigenes Sprite des Berufs, sonst die Trägerfigur mit Kittel in Berufsfarbe
  const sheet = spriteInfo.animation(`settler_${s.job}`, "walk_SW") ? `settler_${s.job}` : spriteInfo.animation("settler_carrier", "walk_SW") ? "settler_carrier" : null;
  if (sheet) {
    let dir = lastDir.get(s.id) ?? "SW";
    if (moving) {
      dir = settlerDir(s.x - s.px, s.y - s.py);
      lastDir.set(s.id, dir);
    }
    // Beim Arbeiten zum Ziel schauen: Baum, Felsen, Feld … oder die Baustelle
    const workFrames = working ? spriteInfo.animation(sheet, `work_${dir}`) : null;
    if (working && workFrames) {
      const b = s.building !== null ? world.buildings.get(s.building) : undefined;
      const tx = s.target ? s.target.x + 0.5 : b ? b.x + 0.5 : x;
      const ty = s.target ? s.target.y + 0.5 : b ? b.y + 0.5 : y;
      if (Math.hypot(tx - x, ty - y) > 0.05) dir = settlerDir(tx - x, ty - y);
    }
    const anim = working && workFrames ? "work" : s.carrying ? "carry" : "walk";
    const frames = spriteInfo.animation(sheet, `${anim}_${dir}`) ?? spriteInfo.animation(sheet, `walk_${dir}`)!;
    const idx = moving || anim === "work" ? Math.floor((world.time + s.id * 53) / 90) % frames.length : 0;
    const key = frames[idx];
    const sprites: SpritePart[] = [{ key, x: p.x, y: p.y }];
    const cloth = spriteInfo.animation(sheet, `${anim}_${dir}_player`);
    if (cloth) sprites.push({ key: cloth[idx], x: p.x, y: p.y, tint: JOB_COLORS[s.job] });
    const cmds: DrawCmd[] = [];
    // Last über dem Kopf, auf den erhobenen Händen
    if (s.carrying) warePart(p.x, p.y - spriteInfo.top(key) + 3, s.carrying, sprites, cmds);
    if (working && anim !== "work") {
      // Figur ohne eigene Arbeitsbewegung: kleines Werkzeug schwingt
      const a = Math.sin(world.time / 90) * 0.8;
      cmds.push({ t: "line", pts: [p.x + 3, p.y - 9, p.x + 3 + Math.cos(a) * 7, p.y - 9 - Math.sin(a) * 7], width: 1.5, color: 0x2a2018 });
    }
    return { depth: x + y + 0.02, cmds, sprites };
  }
  // Platzhalter
  const bob = moving ? Math.abs(Math.sin((x + y) * 9)) * 1.5 : 0;
  const cmds: DrawCmd[] = [
    { t: "ellipse", x: p.x, y: p.y, rx: 5, ry: 2.5, fill: 0x000000, alpha: 0.25 },
    { t: "ellipse", x: p.x, y: p.y - 7 - bob, rx: 3.6, ry: 6, fill: JOB_COLORS[s.job] },
    { t: "circle", x: p.x, y: p.y - 15 - bob, r: 3, fill: 0xf0c8a0 },
  ];
  if (s.carrying) cmds.push(...wareBlock(p.x, p.y - 21 - bob, s.carrying));
  if (working) {
    // Arbeitsbewegung: kleines Werkzeug schwingt
    const a = Math.sin(world.time / 90) * 0.8;
    cmds.push({ t: "line", pts: [p.x + 3, p.y - 10, p.x + 3 + Math.cos(a) * 7, p.y - 10 - Math.sin(a) * 7], width: 1.5, color: 0x2a2018 });
  }
  return { depth: x + y + 0.02, cmds };
}

/** Farbe eines Minenplatzes nach dem Rohstoff, von dem dort am meisten liegt. */
const ORE_COLORS: Record<Resource, number> = {
  [Resource.None]: 0x6e675e,
  [Resource.Coal]: 0x3a3836,
  [Resource.Iron]: 0xb0583a,
  [Resource.Gold]: 0xf0c030,
  [Resource.Granite]: 0xc4c0b8,
};

/** Rohstoff, von dem eine Mine auf diesem Platz am meisten erreicht. */
function mainResource(world: World, x: number, y: number): Resource {
  let best = Resource.None;
  let most = 0;
  for (const def of Object.entries(BUILDINGS) as [BuildingType, (typeof BUILDINGS)[BuildingType]][]) {
    const mine = def[1].mine;
    if (!mine) continue;
    const n = world.mineReserve({ type: def[0], x, y, owner: world.ownerAt(x, y) });
    if (n > most) {
      most = n;
      best = mine.resource;
    }
  }
  return best;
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
      // Stolleneingang: Dreieck in der Farbe des Rohstoffs mit dunkler Öffnung
      return [
        { t: "poly", pts: [p.x - 6, p.y + 1, p.x, p.y - 8, p.x + 6, p.y + 1], fill: ORE_COLORS[mainResource(world, x, y)], alpha: 0.95 },
        { t: "poly", pts: [p.x - 2.5, p.y + 1, p.x, p.y - 3, p.x + 2.5, p.y + 1], fill: 0x141210, alpha: 0.95 },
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

/** Ein Linienzug der Reichsgrenze in Weltpixeln; closed = geschlossener Ring. */
export interface BorderLine {
  pts: number[];
  closed: boolean;
}

/** Abstand der Grenzlinie nach innen (Pixel), damit sich die Grenzen zweier Nachbarreiche nicht überdecken. */
const BORDER_INSET = 3;

/**
 * Reichsgrenzen als zusammenhängende Linienzüge je Reich.
 * Die Grenzkanten der Felder werden so ausgerichtet, dass das eigene Gebiet immer rechts liegt, zu Ringen verkettet
 * und dann an jedem Eckpunkt gemeinsam nach innen versetzt (mit Gehrung). So stoßen die Stücke an den Ecken sauber aneinander.
 */
export function borderSegments(world: World): Map<number, BorderLine[]> {
  const m = world.map;
  const W = m.width + 1;
  const key = (i: number, j: number) => j * W + i;
  // Gerichtete Grenzkanten je Reich: Startpunkt → Liste der Endpunkte
  const edges = new Map<number, Map<number, number[]>>();
  for (let r = 0; r < m.height; r++) {
    for (let c = 0; c < m.width; c++) {
      const o = world.ownerAt(c, r);
      if (o < 0) continue;
      let byStart = edges.get(o);
      if (!byStart) edges.set(o, (byStart = new Map()));
      const add = (i0: number, j0: number, i1: number, j1: number) => {
        const k0 = key(i0, j0);
        const list = byStart!.get(k0);
        if (list) list.push(key(i1, j1));
        else byStart!.set(k0, [key(i1, j1)]);
      };
      // Umlauf um das Feld: oben → rechts → unten → links (im Bild im Uhrzeigersinn, Gebiet rechts der Laufrichtung)
      if (world.ownerAt(c, r - 1) !== o) add(c, r, c + 1, r);
      if (world.ownerAt(c + 1, r) !== o) add(c + 1, r, c + 1, r + 1);
      if (world.ownerAt(c, r + 1) !== o) add(c + 1, r + 1, c, r + 1);
      if (world.ownerAt(c - 1, r) !== o) add(c, r + 1, c, r);
    }
  }
  const pos = (k: number): Point => {
    const i = k % W;
    const j = (k - i) / W;
    return vertexToWorld(i, j, m.vertexHeight(i, j));
  };
  const out = new Map<number, BorderLine[]>();
  for (const [owner, byStart] of edges) {
    const lines: BorderLine[] = [];
    for (const start of [...byStart.keys()]) {
      while ((byStart.get(start)?.length ?? 0) > 0) {
        // Kette verfolgen, bis sie sich schließt oder abbricht
        const chain = [start];
        let cur = start;
        for (;;) {
          const nexts = byStart.get(cur);
          if (!nexts || nexts.length === 0) break;
          const nx = nexts.pop()!;
          if (nexts.length === 0) byStart.delete(cur);
          chain.push(nx);
          cur = nx;
          if (cur === start) break;
        }
        const closed = chain.length > 2 && chain[chain.length - 1] === start;
        if (closed) chain.pop();
        lines.push(insetLine(chain.map(pos), closed));
      }
    }
    out.set(owner, lines);
  }
  return out;
}

/** Linienzug nach rechts (ins Gebiet) versetzen, mit Gehrung an den Ecken. */
function insetLine(p: Point[], closed: boolean): BorderLine {
  const n = p.length;
  const normal = (a: Point, b: Point) => {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    return { x: -dy / len, y: dx / len };
  };
  const pts: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = closed ? p[(i - 1 + n) % n] : p[Math.max(0, i - 1)];
    const next = closed ? p[(i + 1) % n] : p[Math.min(n - 1, i + 1)];
    const n1 = i > 0 || closed ? normal(prev, p[i]) : normal(p[i], next);
    const n2 = i < n - 1 || closed ? normal(p[i], next) : n1;
    let mx = n1.x + n2.x;
    let my = n1.y + n2.y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) {
      mx = n1.x;
      my = n1.y;
    } else {
      mx /= ml;
      my /= ml;
    }
    const scale = BORDER_INSET / Math.max(0.35, mx * n1.x + my * n1.y);
    pts.push(p[i].x + mx * scale, p[i].y + my * scale);
  }
  return { pts, closed };
}
