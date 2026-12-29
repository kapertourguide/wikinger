/** Wege zu Fuß abseits der Straßen. */
import { MapObject, Terrain } from "../types";
import type { Pos } from "./model";
import { isoLength } from "./pathfinding";
import type { World } from "./World";

/** Kann ein Siedler zu Fuß über dieses Feld gehen? Nicht durch Gebäude (samt Platz großer Gebäude), Bäume, Felsen oder Wasser. */
function walkable(world: World, x: number, y: number): boolean {
  if (!world.map.inBounds(x, y)) return false;
  if (world.map.getTerrain(x, y) === Terrain.Water) return false;
  const i = world.idx(x, y);
  if (world.buildingAt[i] >= 0 || world.footprintAt[i] >= 0) return false;
  const o = world.map.objects[i];
  return o !== MapObject.Tree && o !== MapObject.Rock;
}

/**
 * Weg zu Fuß abseits der Straßen, um Hindernisse herum. Wegpunkte sind Feldmitten (nur freie Felder) und Feldecken:
 * Bäume und Felsen stehen in der Feldmitte, auf den Kanten dazwischen ist Platz – so geht es auch durch den Wald.
 * Kanten und Ecken an Gebäuden sind gesperrt, Kanten zwischen zwei Wasserfeldern auch. Start- und Zielfeld dürfen belegt
 * sein (der Baum, den der Holzfäller fällt). Gibt die Wegpunkte bis einschließlich to zurück; ohne Weg geht es direkt.
 */
export function walkPath(world: World, from: Pos, to: Pos): Pos[] {
  const W = world.map.width;
  const H = world.map.height;
  const sx = Math.floor(from.x);
  const sy = Math.floor(from.y);
  const gx = Math.floor(to.x);
  const gy = Math.floor(to.y);
  if (sx === gx && sy === gy) return [to];
  const nCenters = W * H;
  const VW = W + 1;
  // Knoten: Feldmitte id = y·W + x; Ecke id = nCenters + j·(W+1) + i
  const pos = (id: number): Pos =>
    id < nCenters ? { x: (id % W) + 0.5, y: Math.floor(id / W) + 0.5 } : { x: (id - nCenters) % VW, y: Math.floor((id - nCenters) / VW) };
  const built = (x: number, y: number) => {
    if (!world.map.inBounds(x, y)) return false;
    const i = world.idx(x, y);
    return world.buildingAt[i] >= 0 || world.footprintAt[i] >= 0;
  };
  const water = (x: number, y: number) => !world.map.inBounds(x, y) || world.map.getTerrain(x, y) === Terrain.Water;
  const centerOk = (x: number, y: number) => (x === sx && y === sy) || (x === gx && y === gy) || walkable(world, x, y);
  const cornerOk = (i: number, j: number) =>
    i >= 0 && j >= 0 && i <= W && j <= H && !built(i - 1, j - 1) && !built(i, j - 1) && !built(i - 1, j) && !built(i, j) &&
    !(water(i - 1, j - 1) && water(i, j - 1) && water(i - 1, j) && water(i, j));
  // Kante zwischen zwei Ecken: die beiden angrenzenden Felder dürfen keine Gebäude sein und nicht beide Wasser
  const edgeOk = (ax: number, ay: number, bx: number, by: number) => {
    const [t1x, t1y, t2x, t2y] = ax === bx ? [ax - 1, Math.min(ay, by), ax, Math.min(ay, by)] : [Math.min(ax, bx), ay - 1, Math.min(ax, bx), ay];
    return !built(t1x, t1y) && !built(t2x, t2y) && !(water(t1x, t1y) && water(t2x, t2y));
  };
  const neighbours = (id: number): number[] => {
    const out: number[] = [];
    if (id < nCenters) {
      const x = id % W;
      const y = Math.floor(id / W);
      for (const [i, j] of [[x, y], [x + 1, y], [x + 1, y + 1], [x, y + 1]]) if (cornerOk(i, j)) out.push(nCenters + j * VW + i);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        if (world.map.inBounds(nx, ny) && centerOk(nx, ny)) out.push(ny * W + nx);
      }
    } else {
      const i = (id - nCenters) % VW;
      const j = Math.floor((id - nCenters) / VW);
      for (const [ni, nj] of [[i + 1, j], [i - 1, j], [i, j + 1], [i, j - 1]]) {
        if (cornerOk(ni, nj) && edgeOk(i, j, ni, nj)) out.push(nCenters + nj * VW + ni);
      }
      for (const [tx, ty] of [[i - 1, j - 1], [i, j - 1], [i - 1, j], [i, j]]) {
        if (world.map.inBounds(tx, ty) && centerOk(tx, ty)) out.push(ty * W + tx);
      }
    }
    return out;
  };
  // A* mit Bild-Länge (waagerecht über die Ecke ist weiter)
  const startId = sy * W + sx;
  const goalId = gy * W + gx;
  const goalPos = pos(goalId);
  const h = (id: number) => {
    const p = pos(id);
    return isoLength(goalPos.x - p.x, goalPos.y - p.y);
  };
  const g = new Map<number, number>([[startId, 0]]);
  const came = new Map<number, number>();
  const heap: [number, number][] = [[h(startId), startId]];
  const push = (item: [number, number]) => {
    heap.push(item);
    let k = heap.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heap[p][0] <= heap[k][0]) break;
      [heap[p], heap[k]] = [heap[k], heap[p]];
      k = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === k) break;
        [heap[m], heap[k]] = [heap[k], heap[m]];
        k = m;
      }
    }
    return top;
  };
  let found = false;
  let expanded = 0;
  while (heap.length && expanded < 8000) {
    const [f, id] = pop();
    const gid = g.get(id)!;
    if (f > gid + h(id) + 1e-9) continue; // veralteter Eintrag
    if (id === goalId) {
      found = true;
      break;
    }
    expanded++;
    const p = pos(id);
    for (const n of neighbours(id)) {
      const q = pos(n);
      const ng = gid + isoLength(q.x - p.x, q.y - p.y);
      if (ng < (g.get(n) ?? Infinity)) {
        g.set(n, ng);
        came.set(n, id);
        push([ng + h(n), n]);
      }
    }
  }
  if (!found) return [to];
  const ids: number[] = [];
  for (let id = goalId; id !== startId; id = came.get(id)!) ids.push(id);
  ids.reverse();
  // Zielmitte durch den genauen Arbeitsplatz ersetzen
  return [...ids.slice(0, -1).map(pos), to];
}
