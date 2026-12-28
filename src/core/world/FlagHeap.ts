interface Entry {
  flag: number;
  dist: number;
  rank: number;
}

const before = (a: Entry, b: Entry) => a.dist < b.dist || (a.dist === b.dist && a.rank < b.rank);

/** Binär-Heap für die Wegsuche im Straßennetz: kleinste Entfernung zuerst, bei Gleichstand kleinster `rank`. */
export class FlagHeap {
  private readonly items: Entry[] = [];

  get size(): number {
    return this.items.length;
  }

  push(flag: number, dist: number, rank: number): void {
    const items = this.items;
    const e: Entry = { flag, dist, rank };
    let i = items.length;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (!before(e, items[p])) break;
      items[i] = items[p];
      i = p;
    }
    items[i] = e;
  }

  /** Nur aufrufen, wenn `size` > 0. */
  pop(): Entry {
    const items = this.items;
    const top = items[0];
    const last = items.pop()!;
    const n = items.length;
    if (n > 0) {
      let i = 0;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && before(items[c + 1], items[c])) c++;
        if (!before(items[c], last)) break;
        items[i] = items[c];
        i = c;
      }
      items[i] = last;
    }
    return top;
  }
}
