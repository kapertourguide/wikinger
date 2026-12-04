export interface Tile {
  x: number;
  y: number;
}

const NEIGHBOURS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/**
 * A*-Suche für den Straßenbau über die vier Nachbarfelder.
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
  const h = (x: number, y: number) => Math.abs(x - goal.x) + Math.abs(y - goal.y);
  if (h(start.x, start.y) > maxLength) return null;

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
    for (const [dx, dy] of NEIGHBOURS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const nk = key(nx, ny);
      if (closed.has(nk)) continue;
      if (nk !== goalKey && !passable(nx, ny)) continue;
      const ng = g.get(cur)! + stepCost(cx, cy, nx, ny);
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
