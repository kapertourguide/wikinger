import { describe, expect, it } from "vitest";
import { GameMap } from "../GameMap";
import { generateMap } from "../mapgen";
import { BuildSize, MapObject, Terrain } from "../types";
import type { BuildingType } from "./defs";
import { World } from "./World";

/** Flache Wiese mit einem Wäldchen rechts oben. */
function testMap(): GameMap {
  const map = new GameMap(40, 40, 1);
  map.terrain.fill(Terrain.Meadow);
  for (let y = 4; y <= 9; y++) for (let x = 26; x <= 31; x++) map.objects[map.index(x, y)] = MapObject.Tree;
  return map;
}

function run(world: World, seconds: number) {
  const ticks = (seconds * 1000) / 50;
  for (let i = 0; i < ticks; i++) world.tick();
}

describe("Straßen und Flaggen", () => {
  it("baut eine Straße und setzt am Ziel eine Flagge", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    const seg = world.buildRoad(hq.flag, 15, 10);
    expect(seg).not.toBeNull();
    expect(world.flagIdAt(15, 10)).toBeGreaterThan(0);
    expect(seg!.path.length).toBe(7);
  });

  it("verbietet Flaggen direkt nebeneinander", () => {
    const world = new World(testMap());
    world.placeHQ(8, 10);
    expect(world.canPlaceFlag(10, 10)).toBe(false);
    expect(world.canPlaceFlag(10, 11)).toBe(false);
    expect(world.canPlaceFlag(11, 10)).toBe(true);
  });

  it("teilt eine Straße, wenn eine Flagge darauf gesetzt wird", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    world.buildRoad(hq.flag, 17, 10);
    expect(world.segments.size).toBe(1);
    expect(world.placeFlag(13, 10)).not.toBeNull();
    expect(world.segments.size).toBe(2);
  });

  it("schickt einen Träger auf jeden Abschnitt", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    const seg = world.buildRoad(hq.flag, 15, 10)!;
    run(world, 10);
    const carrier = world.settlers.get(seg.carrier!);
    expect(carrier?.job).toBe("carrier");
    expect(carrier?.state).toBe("idle");
  });
});

describe("Meilenstein Phase 2", () => {
  it("Holzfäller beliefert ein Sägewerk über drei Flaggen", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    // Langhaus-Flagge (9,10) → (14,10) → (19,10)
    world.buildRoad(hq.flag, 14, 10);
    const f14 = world.flagIdAt(14, 10);
    world.buildRoad(f14, 19, 10);
    const f19 = world.flagIdAt(19, 10);

    const woodcutter = world.placeBuilding("woodcutter", 24, 10)!;
    const sawmill = world.placeBuilding("sawmill", 18, 16)!;
    expect(woodcutter).not.toBeNull();
    expect(sawmill).not.toBeNull();

    // Holzfäller-Flagge (25,10) → (19,10) → Sägewerk-Flagge (19,16): drei Flaggen
    expect(world.buildRoad(f19, 25, 10)).not.toBeNull();
    expect(world.buildRoad(f19, 19, 16)).not.toBeNull();

    run(world, 20 * 60);

    expect(woodcutter.done).toBe(true);
    expect(sawmill.done).toBe(true);
    expect(world.produced.log).toBeGreaterThan(5);
    expect(world.produced.board).toBeGreaterThan(5);
    // Bretter landen im Langhaus
    expect(world.hq.stock.board).toBeGreaterThan(14 - 4);
  });
});

/**
 * Alle Gebäude von Version 1 an einer Hauptstraße: Wald im Norden, Felsen, ein See im Südosten.
 * Das Langhaus liegt am westlichen Ende der Straße.
 */
function economyWorld() {
  const map = new GameMap(64, 48, 3);
  map.terrain.fill(Terrain.Meadow);
  for (let y = 6; y <= 16; y++) for (let x = 6; x <= 22; x++) if ((x + y) % 2 === 0) map.objects[map.index(x, y)] = MapObject.Tree;
  for (const [x, y] of [[34, 16], [36, 17], [38, 16], [35, 15], [37, 14]]) map.objects[map.index(x, y)] = MapObject.Rock;
  for (let y = 31; y <= 42; y++) for (let x = 40; x <= 56; x++) map.terrain[map.index(x, y)] = Terrain.Water;

  const world = new World(map);
  const hq = world.placeHQ(8, 24);
  let prev = hq.flag;
  for (let x = 13; x <= 53; x += 4) {
    expect(world.buildRoad(prev, x, 24)).not.toBeNull();
    prev = world.flagIdAt(x, 24);
  }
  const place = (type: BuildingType, x: number, north: boolean) => {
    const b = world.placeBuilding(type, x - 1, north ? 21 : 27)!;
    expect(b).not.toBeNull();
    expect(world.buildRoad(b.flag, x, 24)).not.toBeNull();
    return b;
  };
  const buildings = [
    place("woodcutter", 13, true),
    place("forester", 17, true),
    place("sawmill", 21, true),
    place("well", 29, true),
    place("mill", 33, true),
    place("quarry", 37, true),
    place("bakery", 41, true),
    place("well", 45, true),
    place("hunter", 13, false),
    place("farm", 21, false),
    place("pigfarm", 29, false),
    place("slaughterhouse", 37, false),
    place("fisher", 45, false),
  ];
  return { world, buildings };
}

describe("Phase 3: Produktionsketten", () => {
  it("alle Ketten produzieren, und die Wirtschaft läuft 30 Minuten ohne Stau", () => {
    const { world, buildings } = economyWorld();
    let maxFullFlags = 0;
    for (let minute = 1; minute <= 30; minute++) {
      run(world, 60);
      if (minute >= 20) {
        const full = [...world.flags.values()].filter((f) => f.wares.length >= 8).length;
        maxFullFlags = Math.max(maxFullFlags, full);
      }
    }
    expect(buildings.every((b) => b.done)).toBe(true);
    const p = world.produced;
    expect(p.board).toBeGreaterThan(20);
    expect(p.stone).toBeGreaterThan(5);
    expect(p.grain).toBeGreaterThan(10);
    expect(p.flour).toBeGreaterThan(5);
    expect(p.water).toBeGreaterThan(10);
    expect(p.bread).toBeGreaterThan(5);
    expect(p.pig).toBeGreaterThan(2);
    expect(p.meat).toBeGreaterThan(5);
    expect(p.fish).toBeGreaterThan(5);
    // Kein Dauerstau in den letzten 10 Minuten
    expect(maxFullFlags).toBe(0);
  });

  it("der Förster pflanzt Setzlinge, die zu Bäumen werden", () => {
    const map = new GameMap(30, 30, 5);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(8, 10);
    const forester = world.placeBuilding("forester", 14, 10)!;
    world.buildRoad(hq.flag, 15, 10);
    run(world, 60);
    expect(forester.done).toBe(true);
    const saplings = () => map.objects.filter((o) => o === MapObject.Sapling).length;
    const trees = () => map.objects.filter((o) => o === MapObject.Tree).length;
    run(world, 120);
    expect(saplings() + trees()).toBeGreaterThan(5);
    run(world, 180);
    expect(trees()).toBeGreaterThan(3);
  });

  it("Betriebe pausieren, wenn niemand ihre Ware braucht und das Lager voll ist", () => {
    const map = new GameMap(30, 30, 6);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(8, 10);
    const well = world.placeBuilding("well", 14, 10)!;
    world.buildRoad(hq.flag, 15, 10);
    run(world, 10 * 60);
    expect(well.paused).toBe(true);
    const water = world.hq.stock.water;
    expect(water).toBeGreaterThanOrEqual(10);
    run(world, 5 * 60);
    expect(world.hq.stock.water).toBe(water);
  });
});

describe("Gebäude-Einstellungen und Debug-Befehle", () => {
  function wellWorld() {
    const map = new GameMap(30, 30, 7);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(8, 10);
    const well = world.placeBuilding("well", 14, 10)!;
    world.buildRoad(hq.flag, 15, 10);
    world.debugFinish(well);
    well.settings.ignoreStockTarget = true;
    return { world, well };
  }

  it("angehaltene Gebäude produzieren nichts", () => {
    const { world, well } = wellWorld();
    well.settings.stopped = true;
    run(world, 120);
    expect(world.produced.water).toBe(0);
    well.settings.stopped = false;
    run(world, 120);
    expect(world.produced.water).toBeGreaterThan(5);
  });

  it("der Zeitfaktor beschleunigt die Arbeit", () => {
    const slow = wellWorld();
    const fast = wellWorld();
    fast.well.settings.timeFactor = 0.5;
    // Kurz messen, bevor die Träger zum Engpass werden
    run(slow.world, 50);
    run(fast.world, 50);
    expect(fast.world.produced.water).toBeGreaterThan(slow.world.produced.water * 1.4);
  });

  it("fertigbauen und Lager auffüllen", () => {
    const { world, well } = wellWorld();
    expect(well.done).toBe(true);
    const boards = world.hq.stock.board;
    world.debugFillHQ();
    expect(world.hq.stock.board).toBe(boards + 30);
    const mill = world.placeBuilding("mill", 14, 14)!;
    world.debugAddStock(mill, "board", 2);
    expect(mill.delivered.board).toBe(2);
    world.debugFinish(mill);
    expect(mill.done).toBe(true);
    world.debugAddStock(mill, "grain", 3);
    expect(mill.stock.grain).toBe(3);
  });

  it("der Radius-Bonus vergrößert das Suchgebiet", () => {
    const map = new GameMap(40, 40, 8);
    map.terrain.fill(Terrain.Meadow);
    map.objects[map.index(30, 10)] = MapObject.Tree; // 9 Felder vom Holzfäller entfernt
    const world = new World(map);
    const hq = world.placeHQ(8, 10);
    const wc = world.placeBuilding("woodcutter", 21, 10)!;
    world.buildRoad(hq.flag, 22, 10);
    world.debugFinish(wc);
    run(world, 60);
    expect(world.produced.log).toBe(0);
    wc.settings.radiusBonus = 4;
    expect(world.workRadius(wc)).toBe(10);
    run(world, 60);
    expect(world.produced.log).toBe(1);
  });
});

describe("Planierer", () => {
  function slopedWorld() {
    const map = new GameMap(30, 30, 9);
    map.terrain.fill(Terrain.Meadow);
    // Feld (15,10) mit Neigung 2: Ecken 0 / 2 / 1 / 1
    map.setVertexHeight(15, 10, 0);
    map.setVertexHeight(16, 10, 2);
    map.setVertexHeight(16, 11, 1);
    map.setVertexHeight(15, 11, 1);
    const world = new World(map);
    const hq = world.placeHQ(5, 10);
    return { map, world, hq };
  }

  it("ebnet ein großes Gebäude ein, bevor gebaut wird", () => {
    const { map, world, hq } = slopedWorld();
    expect(map.tileSlope(15, 10)).toBe(2);
    const farm = world.placeBuilding("farm", 15, 10)!;
    expect(farm).not.toBeNull();
    expect(farm.leveled).toBe(false);
    world.buildRoad(hq.flag, 16, 10);

    // Während des Planierens wird noch nichts verbaut
    let sawLeveler = false;
    for (let i = 0; i < 20 * 30 && !farm.leveled; i++) {
      world.tick();
      if (farm.leveler !== null) sawLeveler = true;
      expect(farm.used).toBe(0);
      expect(farm.builder).toBeNull(); // Bauarbeiter bleibt im Lager
    }
    // Ziel ist Höhe 1: zwei Ecken müssen je eine Stufe à 3 Sekunden verändert werden
    expect(farm.leveled).toBe(true);
    expect(world.time).toBeGreaterThan(6000);
    expect(sawLeveler).toBe(true);
    run(world, 60);
    expect(farm.leveled).toBe(true);
    expect(map.tileSlope(15, 10)).toBe(0);
    expect(world.changedHeights.length).toBeGreaterThan(0);
    run(world, 120);
    expect(farm.done).toBe(true);
    // Schaufel ist zurück im Lager
    expect(world.hq.stock.shovel).toBe(3);
  });

  it("kleine Gebäude brauchen keinen Planierer", () => {
    const { world } = slopedWorld();
    const well = world.placeBuilding("well", 15, 10)!;
    expect(well.leveled).toBe(true);
  });

  it("verändert keine Ecken, die Wasser berühren", () => {
    // Nachbargebäude können wegen der Flaggenabstände keine Ecke teilen; Wasser schon
    const { map, world, hq } = slopedWorld();
    map.terrain[map.index(14, 11)] = Terrain.Water; // teilt die Ecke (15,11); Wasser vorne links erlaubt „mittel“
    const shared = map.vertexHeight(15, 11);
    const farm = world.placeBuilding("mill", 15, 10)!;
    expect(farm).not.toBeNull();
    world.buildRoad(hq.flag, 16, 10);
    run(world, 120);
    expect(farm.leveled).toBe(true);
    expect(map.vertexHeight(15, 11)).toBe(shared);
    // Zielhöhe ist die der festen Ecke
    expect(map.tileSlope(15, 10)).toBe(0);
    expect(map.vertexHeight(15, 10)).toBe(shared);
  });
});

describe("Bauplatzgröße nach Umgebung", () => {
  function flatWorld() {
    const map = new GameMap(30, 30, 10);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    world.placeHQ(4, 4);
    return { map, world };
  }

  it("freie Wiese ist ein großer Platz", () => {
    const { world } = flatWorld();
    expect(world.siteSize(15, 15)).toBe(BuildSize.Large);
  });

  it("ein Baum daneben macht ihn mittel, ein Baum dahinter klein", () => {
    const { map, world } = flatWorld();
    map.objects[map.index(15, 16)] = MapObject.Tree; // vorne links
    expect(world.siteSize(15, 15)).toBe(BuildSize.Medium);
    map.objects[map.index(15, 14)] = MapObject.Tree; // dahinter
    expect(world.siteSize(15, 15)).toBe(BuildSize.Small);
    const why: string[] = [];
    world.canPlaceBuilding("farm", 15, 15, why);
    expect(why.some((r) => r.includes("15/14") && r.includes("Baum"))).toBe(true);
  });

  it("große Gebäude belegen die drei Felder dahinter", () => {
    const { world } = flatWorld();
    const farm = world.placeBuilding("farm", 15, 15)!;
    expect(farm).not.toBeNull();
    for (const [x, y] of [[14, 15], [15, 14], [14, 14]]) {
      expect(world.footprintAt[world.map.index(x, y)]).toBe(farm.id);
      expect(world.canPlaceFlag(x, y)).toBe(false);
      expect(world.canPlaceBuilding("well", x, y)).toBe(false);
    }
    // Straßen führen außen herum
    const f = world.placeFlag(12, 14)!;
    const road = world.buildRoad(f.id, 16, 13)!;
    expect(road).not.toBeNull();
    for (const t of road.path) expect(world.footprintAt[world.map.index(t.x, t.y)]).toBe(-1);
    // Abreißen gibt den Platz frei
    world.removeBuilding(farm.id);
    expect(world.footprintAt[world.map.index(14, 14)]).toBe(-1);
  });

  it("es gibt große, mittlere und kleine Plätze auf einer Zufallskarte", () => {
    const world = World.create(generateMap({ width: 96, height: 96, seed: 42 }));
    const count = new Map<BuildSize, number>();
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) count.set(world.buildSpot(x, y), (count.get(world.buildSpot(x, y)) ?? 0) + 1);
    expect(count.get(BuildSize.Large) ?? 0).toBeGreaterThan(200);
    expect(count.get(BuildSize.Medium) ?? 0).toBeGreaterThan(100);
    expect(count.get(BuildSize.Small) ?? 0).toBeGreaterThan(100);
  });
});
