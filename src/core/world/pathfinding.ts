export interface Tile {
  x: number;
  y: number;
}

/**
 * Nachbarfelder für Straßen: die vier Felder an den Kanten und dazu die beiden, die im Bild
 * direkt links und rechts liegen (über die Ecke hinweg). Senkrecht über die Ecke geht es nicht,
 * damit sich zwei Straßen nie an einer Ecke kreuzen können.
 */
export const ROAD_NEIGHBOURS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, -1],
  [-1, 1],
];

/**
 * Länge eines Schritts, wie er im Bild aussieht, in Feldkanten-Längen.
 * Im Bild ist ein Feld 64 × 32 Pixel: Kante = √(32² + 16²) ≈ 35,8 px,
 * waagerecht über die Ecke = 64 px (≈ 1,79 Kanten), senkrecht über die Ecke = 32 px (≈ 0,89).
 */
export function isoLength(dx: number, dy: number): number {
  const sx = (dx - dy) * 2;
  const sy = dx + dy;
  return Math.hypot(sx, sy) / Math.sqrt(5);
}

/** Kosten eines waagerechten Schritts über die Ecke (im Verhältnis zu einem Schritt über die Kante). */
export const HORIZONTAL_STEP = isoLength(1, -1);

/** Kleinste Zahl an Straßenschritten von (dx, dy) zum Ziel. */
function minSteps(dx: number, dy: number): number {
  const k = dx * dy < 0 ? Math.min(Math.abs(dx), Math.abs(dy)) : 0;
  return Math.abs(dx) + Math.abs(dy) - k;
}

/** Untere Schranke der Wegkosten (für A*): waagerechte Schritte sparen Weg, wo dx und dy entgegengesetzt sind. */
function minCost(dx: number, dy: number): number {
  const k = dx * dy < 0 ? Math.min(Math.abs(dx), Math.abs(dy)) : 0;
  return Math.abs(dx) + Math.abs(dy) - 2 * k + k * HORIZONTAL_STEP;
}

/**
 * A*-Suche für den Straßenbau über die Nachbarfelder (ROAD_NEIGHBOURS).
 * `passable` entscheidet, welche Felder betreten werden dürfen (Start und Ziel sind immer erlaubt).
 * `stepCost` erlaubt teurere Schritte, z. B. bergauf.
 * Gibt den Weg inklusive Start und Ziel zurück oder null.
 */
export function findTilePath(
  start: Tile,
  goal: Tile,
  width: number,
  height: number,
  passable: (x: number, y: number) => boolean,
  stepCost: (fx: number, fy: number, tx: number, ty: number) => number,
  maxLength: number,
): Tile[] | null {
  const key = (x: number, y: number) => y * width + x;
  const startKey = key(start.x, start.y);
  const goalKey = key(goal.x, goal.y);
  const h = (x: number, y: number) => minCost(goal.x - x, goal.y - y);
  if (minSteps(goal.x - start.x, goal.y - start.y) > maxLength) return null;

  const g = new Map<number, number>([[startKey, 0]]);
  const came = new Map<number, number>();
  const steps = new Map<number, number>([[startKey, 0]]);
  // Einfache Prioritätsliste als Binär-Heap
  const heap: [number, number][] = [[h(start.x, start.y), startKey]];
  const push = (item: [number, number]) => {
    heap.push(item);
    let i = heap.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p][0] <= heap[i][0]) break;
      [heap[p], heap[i]] = [heap[i], heap[p]];
      i = p;
    }
  };
  const pop = (): [number, number] => {
    const top = heap[0];
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < heap.length && heap[l][0] < heap[m][0]) m = l;
        if (r < heap.length && heap[r][0] < heap[m][0]) m = r;
        if (m === i) break;
        [heap[m], heap[i]] = [heap[i], heap[m]];
        i = m;
      }
    }
    return top;
  };

  const closed = new Set<number>();
  while (heap.length) {
    const [, cur] = pop();
    if (cur === goalKey) {
      const path: Tile[] = [];
      let k: number | undefined = cur;
      while (k !== undefined) {
        path.push({ x: k % width, y: Math.floor(k / width) });
        k = came.get(k);
      }
      return path.reverse();
    }
    if (closed.has(cur)) continue;
    closed.add(cur);
    const cx = cur % width;
    const cy = Math.floor(cur / width);
    const curSteps = steps.get(cur)!;
    if (curSteps >= maxLength) continue;
    for (const [dx, dy] of ROAD_NEIGHBOURS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      if (nk !== goalKey && !passable(nx, ny)) continue;
      const ng = g.get(cur)! + stepCost(cx, cy, nx, ny) * (dx && dy ? HORIZONTAL_STEP : 1);
      if (ng < (g.get(nk) ?? Infinity)) {
        g.set(nk, ng);
        came.set(nk, cur);
        steps.set(nk, curSteps + 1);
        push([ng + h(nx, ny), nk]);
      }
    }
  }
  return null;
}
