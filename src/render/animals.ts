/**
 * Tiere auf der Karte – reine Darstellung, ohne Einfluss auf das Spiel:
 * Schafherden auf freien Wiesen, Vogelschwärme über dem Wald, springende Fische im Wasser.
 * Alles ergibt sich aus Kartenseed, Feld und Spielzeit; nichts wird gespeichert.
 */
import { Terrain, MapObject } from "../core/types";
import type { World } from "../core/world/World";
import { animFrame } from "./spriteInfo";
import { groundPoint, settlerDir, type DrawCmd, type Drawable } from "./worldShapes";

/** Pseudozufall 0..1 je Feld. */
function hash(c: number, r: number, seed: number, salt: number): number {
  const v = Math.sin(c * 127.1 + r * 311.7 + seed * 0.013 + salt * 74.7) * 43758.5453;
  return v - Math.floor(v);
}

function freeMeadow(world: World, c: number, r: number): boolean {
  const m = world.map;
  if (!m.inBounds(c, r) || m.getTerrain(c, r) !== Terrain.Meadow || m.getObject(c, r) !== MapObject.None) return false;
  const i = r * m.width + c;
  return world.buildingAt[i] < 0 && world.footprintAt[i] < 0 && world.roadAt[i] < 0 && world.flagAt[i] < 0;
}

const SHEEP_RATE = 0.006;
const BIRD_RATE = 0.012;
const FISH_RATE = 0.025;

/** Tiere im Feldbereich c0..c1 × r0..r1 sammeln. */
export function collectAnimals(
  world: World,
  c0: number,
  c1: number,
  r0: number,
  r1: number,
  items: Drawable[],
): void {
  const m = world.map;
  const time = world.time;
  const sheepOk = animFrame("sheep", "graze_SW", 0, 100) !== null;
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      const terrain = m.getTerrain(c, r);
      if (sheepOk && terrain === Terrain.Meadow && hash(c, r, m.seed, 1) < SHEEP_RATE && freeMeadow(world, c, r)) {
        sheepFlock(world, c, r, time, items);
      } else if (m.getObject(c, r) === MapObject.Tree && hash(c, r, m.seed, 2) < BIRD_RATE) {
        birdFlock(world, c, r, time, items);
      } else if (terrain === Terrain.Water && hash(c, r, m.seed, 3) < FISH_RATE) {
        fishJump(world, c, r, time, items);
      }
    }
  }
}

/** Drei Schafe: grasen, trotten ein Stück, grasen, trotten zurück. */
function sheepFlock(world: World, c: number, r: number, time: number, items: Drawable[]): void {
  const m = world.map;
  const offs = [
    [0.5, 0.5],
    [-0.05, 1.05],
    [1.1, 0.05],
  ];
  offs.forEach(([ox, oy], k) => {
    const h = hash(c, r, m.seed, 10 + k);
    const ang = h * Math.PI * 2;
    const ax = c + ox;
    const ay = r + oy;
    let bx = ax + Math.cos(ang) * 0.55;
    let by = ay + Math.sin(ang) * 0.55;
    if (!freeMeadow(world, Math.floor(bx), Math.floor(by))) {
      bx = ax;
      by = ay;
    }
    const period = 15000 + k * 2300;
    const u = ((time + h * period) % period) / period;
    let x = ax;
    let y = ay;
    let walking = false;
    let dx = bx - ax;
    let dy = by - ay;
    if (u < 0.4) {
      // grast bei A, schaut noch in Richtung zurück
      dx = -dx;
      dy = -dy;
    } else if (u < 0.5) {
      const t = (u - 0.4) / 0.1;
      x = ax + (bx - ax) * t;
      y = ay + (by - ay) * t;
      walking = true;
    } else if (u < 0.9) {
      x = bx;
      y = by;
    } else {
      const t = (u - 0.9) / 0.1;
      x = bx + (ax - bx) * t;
      y = by + (ay - by) * t;
      dx = -dx;
      dy = -dy;
      walking = true;
    }
    if (bx === ax && by === ay) {
      walking = false;
      dx = Math.cos(ang);
      dy = Math.sin(ang);
    }
    const dir = settlerDir(dx, dy);
    const key = walking
      ? animFrame("sheep", `walk_${dir}`, time + k * 70, 110)
      : animFrame("sheep", `graze_${dir}`, time + h * 5000, 260);
    if (!key) return;
    const p = groundPoint(m, x, y);
    items.push({ depth: x + y, cmds: [], sprites: [{ key, x: p.x, y: p.y }] });
  });
}

/** Ein kleiner Vogelschwarm kreist über dem Wald. */
function birdFlock(world: World, c: number, r: number, time: number, items: Drawable[]): void {
  const m = world.map;
  const h = hash(c, r, m.seed, 20);
  const center = groundPoint(m, c + 0.5, r + 0.5);
  const turn = h < 0.5 ? 1 : -1;
  const cmds: DrawCmd[] = [];
  for (let k = 0; k < 4; k++) {
    const a = turn * (time / (5200 + h * 2000)) * Math.PI * 2 + k * 0.45 + h * 6;
    const rad = 46 + k * 5;
    const x = center.x + Math.cos(a) * rad;
    const gy = center.y + Math.sin(a) * rad * 0.5;
    const y = gy - 62 - Math.sin(a * 2 + k) * 4;
    const flap = Math.sin(time / 85 + k * 1.7 + h * 9) * 2.2;
    const w = 3.4;
    cmds.push({ t: "ellipse", x, y: gy, rx: 2.2, ry: 0.9, fill: 0x000000, alpha: 0.1 });
    cmds.push({ t: "line", pts: [x - w, y - flap, x, y + 0.6, x + w, y - flap], width: 1.1, color: 0x2b2622, alpha: 0.9 });
  }
  // über allem zeichnen (fliegt über Bäume und Häuser)
  items.push({ depth: 1e6 + c + r, cmds });
}

/** Ab und zu springt ein Fisch und hinterlässt Ringe. */
function fishJump(world: World, c: number, r: number, time: number, items: Drawable[]): void {
  const m = world.map;
  const h = hash(c, r, m.seed, 30);
  const period = 7000 + h * 6000;
  const t = ((time + h * 50000) % period) / 1;
  const jump = 650;
  if (t > jump + 1400) return;
  const p = groundPoint(m, c + 0.3 + h * 0.4, r + 0.3 + hash(c, r, m.seed, 31) * 0.4);
  const dirx = h < 0.5 ? 1 : -1;
  const cmds: DrawCmd[] = [];
  if (t < jump) {
    const u = t / jump;
    const x = p.x + dirx * (u - 0.5) * 12;
    const y = p.y - Math.sin(u * Math.PI) * 8;
    const tilt = Math.cos(u * Math.PI) * 1.4;
    cmds.push({ t: "ellipse", x, y, rx: 2.4, ry: 1.1, fill: 0xc8d2d8 });
    cmds.push({ t: "line", pts: [x - dirx * 2.2, y + tilt * 0.6, x - dirx * 3.6, y + tilt * 1.4], width: 1, color: 0x9aa6ae });
  }
  // Ringe beim Ab- und Eintauchen
  for (const [sx, t0] of [
    [p.x - dirx * 6, 0],
    [p.x + dirx * 6, jump],
  ] as const) {
    const v = (t - t0) / 1400;
    if (v < 0 || v > 1) continue;
    const rx = 1.5 + v * 7;
    const pts: number[] = [];
    for (let i = 0; i <= 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      pts.push(sx + Math.cos(a) * rx, p.y + Math.sin(a) * rx * 0.45);
    }
    cmds.push({ t: "line", pts, width: 0.8, color: 0xffffff, alpha: 0.55 * (1 - v) });
  }
  items.push({ depth: c + r + 0.1, cmds });
}
