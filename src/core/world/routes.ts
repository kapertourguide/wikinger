/** Wege im Straßennetz: kürzeste Verbindungen zwischen Flaggen. */
import { FlagHeap } from "./FlagHeap";
import { type Pos, type Flag, type Segment, center } from "./model";

export class RouteNet {
  /** Zähler für Änderungen am Straßennetz; der Zwischenspeicher gilt nur für denselben Stand. */
  private version = 0;
  private readonly cache = new Map<number, { v: number; dist: Map<number, number>; parent: Map<number, Segment> }>();

  constructor(
    private readonly flags: ReadonlyMap<number, Flag>,
    private readonly segments: ReadonlyMap<number, Segment>,
  ) {}

  /** Nach jeder Änderung an Straßenabschnitten aufrufen. */
  invalidate(): void {
    this.version++;
  }

  /** Wegstrecke von einer Flagge zu allen erreichbaren Flaggen (zwischengespeichert; nicht verändern). */
  distances(from: number): ReadonlyMap<number, number> {
    return this.tree(from).dist;
  }

  /** Kürzeste Folge von Abschnitten zwischen zwei Flaggen (Dijkstra), [] wenn gleich, null wenn getrennt. */
  routeFlags(from: number, to: number): { seg: Segment; from: number }[] | null {
    if (from === to) return [];
    const t = this.tree(to);
    if (!t.dist.has(from)) return null;
    const steps: { seg: Segment; from: number }[] = [];
    let cur = from;
    while (cur !== to) {
      const seg = t.parent.get(cur)!;
      steps.push({ seg, from: cur });
      cur = seg.a === cur ? seg.b : seg.a;
    }
    return steps;
  }

  /**
   * Kürzeste Wege im Flaggen-Netz zu einer Flagge (Dijkstra vom Ziel aus). Ergebnis wird zwischengespeichert,
   * bis sich das Netz ändert: `parent` ist je Flagge der erste Abschnitt Richtung Ziel.
   */
  private tree(root: number): { dist: Map<number, number>; parent: Map<number, Segment> } {
    const cached = this.cache.get(root);
    if (cached && cached.v === this.version) return cached;
    const dist = new Map<number, number>([[root, 0]]);
    const parent = new Map<number, Segment>();
    // Bei gleicher Entfernung gilt, was zuerst entdeckt wurde: So sind die Wege eindeutig
    const order = new Map<number, number>([[root, 0]]);
    const open = new FlagHeap();
    open.push(root, 0, 0);
    const done = new Set<number>();
    while (open.size) {
      const { flag: cur, dist: best } = open.pop();
      if (done.has(cur)) continue; // inzwischen auf kürzerem Weg erreicht
      done.add(cur);
      const flag = this.flags.get(cur);
      if (!flag) continue;
      for (const sid of flag.segments) {
        const seg = this.segments.get(sid)!;
        const other = seg.a === cur ? seg.b : seg.a;
        if (done.has(other)) continue;
        const nd = best + seg.path.length - 1;
        if (nd < (dist.get(other) ?? Infinity)) {
          dist.set(other, nd);
          parent.set(other, seg);
          let rank = order.get(other);
          if (rank === undefined) order.set(other, (rank = order.size));
          open.push(other, nd, rank);
        }
      }
    }
    if (this.cache.size > 4000) this.cache.clear();
    const t = { v: this.version, dist, parent };
    this.cache.set(root, t);
    return t;
  }

  /** Erster Abschnitt auf dem Weg zu einer Flagge (null = schon da oder kein Weg). */
  firstHop(from: number, to: number): number | null {
    if (from === to) return null;
    return this.tree(to).parent.get(from)?.id ?? null;
  }
}

/** Feldmitten entlang der Straßen von Flagge zu Flagge (ohne das Startfeld). */
export function routeWaypoints(steps: { seg: Segment; from: number }[]): Pos[] {
  const out: Pos[] = [];
  for (const { seg, from } of steps) {
    const tiles = seg.a === from ? seg.path : [...seg.path].reverse();
    for (let i = 1; i < tiles.length; i++) out.push(center(tiles[i]));
  }
  return out;
}

export function segmentWaypoints(seg: Segment, fromIndex: number, toIndex: number): Pos[] {
  const out: Pos[] = [];
  const step = toIndex >= fromIndex ? 1 : -1;
  for (let i = fromIndex + step; step > 0 ? i <= toIndex : i >= toIndex; i += step) out.push(center(seg.path[i]));
  return out;
}
