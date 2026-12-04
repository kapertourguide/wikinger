import { describe, expect, it } from "vitest";
import { GameMap } from "./GameMap";
import { pickTile, tileCenter, vertexToWorld, worldToFlatTile } from "./iso";
import { generateMap } from "./mapgen";
import { BuildSize, MapObject, Terrain } from "./types";

describe("Isometrie", () => {
  it("rechnet Eckpunkte hin und zurück (flach)", () => {
    for (const [i, j] of [[0, 0], [5, 3], [17, 40], [127, 0]]) {
      const p = vertexToWorld(i, j, 0);
      const back = worldToFlatTile(p.x, p.y);
      expect(back.x).toBeCloseTo(i);
      expect(back.y).toBeCloseTo(j);
    }
  });

  it("findet das richtige Feld auch auf Hügeln", () => {
    const map = generateMap({ width: 64, height: 64, seed: 1234 });
    let checked = 0;
    for (let r = 2; r < 62; r += 3) {
      for (let c = 2; c < 62; c += 3) {
        const p = tileCenter(map, c, r);
        const hit = pickTile(map, p.x, p.y);
        expect(hit).not.toBeNull();
        // Ein höheres Feld davor darf den Mittelpunkt verdecken, aber nie eines dahinter
        expect(hit!.x + hit!.y).toBeGreaterThanOrEqual(c + r);
        if (hit!.x === c && hit!.y === r) checked++;
      }
    }
    expect(checked).toBeGreaterThan(300);
  });
});

describe("Kartengenerator", () => {
  it("ist deterministisch", () => {
    const a = generateMap({ width: 48, height: 48, seed: 99 });
    const b = generateMap({ width: 48, height: 48, seed: 99 });
    expect(Array.from(a.heights)).toEqual(Array.from(b.heights));
    expect(Array.from(a.terrain)).toEqual(Array.from(b.terrain));
    expect(Array.from(a.objects)).toEqual(Array.from(b.objects));
  });

  it("erzeugt Wasser, Wiese, Wald und Berge", () => {
    const map = generateMap({ width: 128, height: 128, seed: 42 });
    const counts = new Map<Terrain, number>();
    for (const t of map.terrain) counts.set(t, (counts.get(t) ?? 0) + 1);
    expect(counts.get(Terrain.Water) ?? 0).toBeGreaterThan(0);
    expect(counts.get(Terrain.Meadow) ?? 0).toBeGreaterThan(1000);
    expect(counts.get(Terrain.Forest) ?? 0).toBeGreaterThan(0);
    expect(counts.get(Terrain.Mountain) ?? 0).toBeGreaterThan(0);
  });

  it("hält Wasser eben", () => {
    const map = generateMap({ width: 64, height: 64, seed: 7 });
    for (let r = 0; r < 64; r++)
      for (let c = 0; c < 64; c++)
        if (map.getTerrain(c, r) === Terrain.Water) expect(map.tileSlope(c, r)).toBe(0);
  });
});

describe("Bauplätze", () => {
  it("bewertet Neigung, Wasser und Objekte", () => {
    const map = new GameMap(4, 4, 0);
    map.terrain.fill(Terrain.Meadow);
    expect(map.buildSize(1, 1)).toBe(BuildSize.Large);
    map.setVertexHeight(2, 1, 2);
    expect(map.buildSize(1, 1)).toBe(BuildSize.Large); // Neigung 2: groß mit Planierer
    map.setVertexHeight(2, 1, 3);
    expect(map.buildSize(1, 1)).toBe(BuildSize.Medium);
    map.setVertexHeight(2, 1, 4);
    expect(map.buildSize(1, 1)).toBe(BuildSize.Small);
    map.setVertexHeight(2, 1, 5);
    expect(map.buildSize(1, 1)).toBe(BuildSize.Flag);
    map.objects[map.index(0, 0)] = MapObject.Tree;
    expect(map.buildSize(0, 0)).toBe(BuildSize.None);
    map.terrain[map.index(3, 3)] = Terrain.Water;
    expect(map.buildSize(3, 3)).toBe(BuildSize.None);
  });
});
