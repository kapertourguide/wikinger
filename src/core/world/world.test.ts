import { describe, expect, it } from "vitest";
import { GameMap } from "../GameMap";
import { generateMap } from "../mapgen";
import { BuildSize, MapObject, Resource, Terrain } from "../types";
import { MATERIAL_TYPES, TERRITORY, type BuildingType } from "./defs";
import { walkPath } from "./walking";
import { World, type Pos } from "./World";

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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    const seg = world.buildRoad(hq.flag, 15, 10);
    expect(seg).not.toBeNull();
    expect(world.flagIdAt(15, 10)).toBeGreaterThan(0);
    expect(seg!.path.length).toBe(7);
  });

  it("führt Straßen im Bild waagerecht über die Ecke", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 20); // Flagge auf 9/20
    world.debugClaimAll();
    // 4 Felder nach rechts oben im Gitter = im Bild genau waagerecht nach rechts
    const seg = world.buildRoad(hq.flag, 13, 16)!;
    expect(seg).not.toBeNull();
    expect(seg.path.length).toBe(5);
    for (let i = 1; i < seg.path.length; i++) {
      expect(seg.path[i].x - seg.path[i - 1].x).toBe(1);
      expect(seg.path[i].y - seg.path[i - 1].y).toBe(-1);
    }
    // Ein Träger braucht dafür so lange, wie die Strecke im Bild lang ist (4 × 1,79 Feldkanten)
    run(world, 20);
    expect(seg.carrier).not.toBeNull();
  });

  it("Straßen kreuzen sich nie an einer Ecke", () => {
    const map = new GameMap(40, 40, 1);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(8, 20); // Flagge auf 9/20
    world.debugClaimAll();
    // Waagerechte Straße entlang x + y = 29 von 9/20 bis 25/4
    const wall = world.buildRoad(hq.flag, 25, 4)!;
    expect(wall.path.every((t) => t.x + t.y === 29)).toBe(true);
    // Von unterhalb (Summe 34) nach oberhalb (Summe 24): es gibt keinen Schritt senkrecht über die Ecke,
    // also muss der Weg ein Feld mit Summe 29 betreten, und das geht nur außen um die Straße herum
    const below = world.placeFlag(20, 14)!;
    world.placeFlag(14, 10);
    const path = world.previewRoad(below.id, 14, 10);
    if (path) {
      for (let i = 1; i < path.length; i++) {
        const ds = path[i].x + path[i].y - (path[i - 1].x + path[i - 1].y);
        expect(Math.abs(ds) <= 1).toBe(true);
      }
      for (const t of path) if (t.x + t.y === 29) expect(t.x < 9 || t.x > 25).toBe(true);
    }
  });

  it("verbietet Flaggen direkt nebeneinander", () => {
    const world = new World(testMap());
    world.placeHQ(8, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    expect(world.canPlaceFlag(10, 10)).toBe(false);
    expect(world.canPlaceFlag(10, 11)).toBe(false);
    expect(world.canPlaceFlag(11, 10)).toBe(true);
  });

  it("teilt eine Straße, wenn eine Flagge darauf gesetzt wird", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    world.buildRoad(hq.flag, 17, 10);
    expect(world.segments.size).toBe(1);
    expect(world.placeFlag(13, 10)).not.toBeNull();
    expect(world.segments.size).toBe(2);
  });

  it("schickt einen Träger auf jeden Abschnitt", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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

  it("Arbeiter gehen über die Flagge hinaus und laufen um Bäume, Felsen und Gebäude herum", () => {
    const world = new World(testMap());
    const hq = world.placeHQ(8, 10);
    world.debugClaimAll();
    world.buildRoad(hq.flag, 14, 10);
    world.buildRoad(world.flagIdAt(14, 10), 19, 10);
    const woodcutter = world.placeBuilding("woodcutter", 24, 10, true)!;
    expect(world.buildRoad(world.flagIdAt(19, 10), 25, 10)).not.toBeNull();
    // Hindernisse zwischen Holzfäller und Wald: eine Felsreihe und ein Gebäude
    for (let x = 23; x <= 27; x++) world.map.objects[world.map.index(x, 8)] = MapObject.Rock;
    world.placeBuilding("well", 22, 6, true);

    const flag = world.flags.get(woodcutter.flag)!;
    const outs: { x: number; y: number }[][] = [];
    const backs: { x: number; y: number }[][] = [];
    const seen = new Map<number, string>();
    for (let i = 0; i < (8 * 60 * 1000) / 50 && (outs.length < 3 || backs.length < 3); i++) {
      world.tick();
      for (const s of world.settlers.values()) {
        if (s.job !== "woodcutter" || seen.get(s.id) === s.state) continue;
        seen.set(s.id, s.state);
        if (s.state === "to-target") outs.push(s.path.map((p) => ({ ...p })));
        if (s.state === "to-home") backs.push(s.path.map((p) => ({ ...p })));
      }
    }
    expect(outs.length).toBeGreaterThan(0);
    expect(backs.length).toBeGreaterThan(0);
    // Belegt ist nur die Feldmitte eines Baums, Felsens oder Gebäudes; Feldecken dazwischen sind erlaubt
    const blocked = (p: { x: number; y: number }) => {
      if (p.x % 1 !== 0.5 || p.y % 1 !== 0.5) return false;
      const x = Math.floor(p.x);
      const y = Math.floor(p.y);
      const o = world.map.getObject(x, y);
      return o === MapObject.Tree || o === MapObject.Rock || world.buildingIdAt(x, y) >= 0;
    };
    for (const path of outs) {
      // zuerst zur Flagge, dann nur über freie Felder; nur das Ziel (der Baum) ist belegt
      expect(path[0]).toEqual({ x: flag.x + 0.5, y: flag.y + 0.5 });
      expect(path.slice(0, -1).some(blocked)).toBe(false);
    }
    for (const path of backs) {
      // über die Flagge ins Haus
      expect(path[path.length - 2]).toEqual({ x: flag.x + 0.5, y: flag.y + 0.5 });
      expect(path[path.length - 1]).toEqual({ x: woodcutter.x + 0.5, y: woodcutter.y + 0.5 });
      expect(path.slice(0, -1).some(blocked)).toBe(false);
    }
  });

  it("zu Fuß geht es auf den Kanten zwischen Bäumen auch mitten in den Wald", () => {
    const world = new World(testMap()); // Wäldchen x 26–31, y 4–9, alle Felder mit Baum
    const walk = (a: Pos, b: Pos) => walkPath(world, a, b);
    const goal = { x: 29.5, y: 7.95 }; // Arbeitsplatz am Baum (29,7), tief im Wald
    const path = walk({ x: 20.5, y: 6.5 }, goal);
    expect(path.length).toBeGreaterThan(3);
    expect(path[path.length - 1]).toEqual(goal);
    // Unterwegs keine Baummitte betreten: im Wald nur Feldecken (ganze Zahlen)
    for (const p of path.slice(0, -1)) {
      const isCenter = p.x % 1 === 0.5 && p.y % 1 === 0.5;
      if (isCenter) expect(world.map.getObject(Math.floor(p.x), Math.floor(p.y))).toBe(MapObject.None);
    }
    // Ohne Kanten-Wege wäre der Baum nicht erreichbar gewesen: die Feldecken werden wirklich genutzt
    expect(path.some((p) => p.x % 1 === 0 && p.y % 1 === 0 && p.x >= 26 && p.x <= 32)).toBe(true);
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
  world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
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
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    const count = new Map<BuildSize, number>();
    for (let y = 0; y < 96; y++) for (let x = 0; x < 96; x++) count.set(world.buildSpot(x, y), (count.get(world.buildSpot(x, y)) ?? 0) + 1);
    expect(count.get(BuildSize.Large) ?? 0).toBeGreaterThan(200);
    expect(count.get(BuildSize.Medium) ?? 0).toBeGreaterThan(100);
    expect(count.get(BuildSize.Small) ?? 0).toBeGreaterThan(100);
  });
});

describe("Lagerhaus", () => {
  /** Lange Straße nach Osten: Langhaus im Westen, Lagerhaus und Brunnen weit im Osten. */
  function storeWorld() {
    const map = new GameMap(70, 30, 11);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(4, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    let prev = hq.flag;
    for (let x = 9; x <= 61; x += 4) {
      world.buildRoad(prev, x, 12);
      prev = world.flagIdAt(x, 12);
    }
    const store = world.placeBuilding("storehouse", 56, 9)!;
    world.buildRoad(store.flag, 57, 12);
    const well = world.placeBuilding("well", 60, 9)!;
    world.buildRoad(well.flag, 61, 12);
    world.debugFinish(store);
    world.debugFinish(well);
    well.settings.ignoreStockTarget = true;
    return { world, hq, store, well };
  }

  it("Waren gehen ins nächstgelegene Lager", () => {
    const { world, hq, store } = storeWorld();
    run(world, 180);
    expect(store.stock.water).toBeGreaterThan(5);
    expect(hq.stock.water).toBe(0);
  });

  it("Arbeiter und Träger kommen aus dem nächsten Lager mit Werkzeug", () => {
    const map = new GameMap(70, 30, 12);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(4, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    const store = world.placeBuilding("storehouse", 56, 9)!;
    world.debugFinish(store);
    store.stock.axe = 1;
    const wc = world.placeBuilding("woodcutter", 60, 9)!;
    world.debugFinish(wc);
    // Nur das Lagerhaus ist mit dem Holzfäller verbunden
    expect(world.buildRoad(store.flag, 61, 9)).not.toBeNull();
    run(world, 10);
    const worker = world.settlers.get(wc.worker!);
    expect(worker?.job).toBe("woodcutter");
    expect(store.stock.axe).toBe(0);
    expect(hq.stock.axe).toBe(3);
    // Abreißen: das Werkzeug kommt ins Lager zurück, aus dem der Arbeiter kam
    world.removeBuilding(wc.id);
    expect(store.stock.axe).toBe(1);
    expect(hq.stock.axe).toBe(3);
  });

  it("Bestand über alle Lager wird zusammengezählt", () => {
    const { world, hq, store } = storeWorld();
    store.stock.bread = 3;
    hq.stock.bread = 2;
    expect(world.totalStock().bread).toBe(5);
  });
});

describe("Prioritäten", () => {
  function grainWorld() {
    const map = new GameMap(40, 30, 13);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(6, 10);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    const mill = world.placeBuilding("mill", 14, 9)!;
    const pig = world.placeBuilding("pigfarm", 14, 16)!;
    world.buildRoad(hq.flag, 15, 9);
    world.buildRoad(world.flagIdAt(15, 9), 15, 16);
    world.debugFinish(mill);
    world.debugFinish(pig);
    return { world, hq, mill, pig };
  }

  it("knappes Getreide geht zuerst an den Betrieb mit Vorrang", () => {
    const a = grainWorld();
    a.hq.stock.grain = 2;
    run(a.world, 60);
    expect(a.mill.stock.grain + a.world.produced.flour).toBe(2); // Standard: Mühle zuerst
    expect(a.pig.stock.grain).toBe(0);

    const b = grainWorld();
    b.world.distribution.grain = ["pigfarm", "mill"];
    b.hq.stock.grain = 2;
    run(b.world, 60);
    expect(b.pig.stock.grain + b.world.produced.pig).toBeGreaterThanOrEqual(1);
    expect(b.mill.stock.grain).toBe(0);
  });

  it("Transport-Reihenfolge lässt sich ändern und wird bereinigt", () => {
    const { world } = grainWorld();
    world.setTransportOrder(["bread", "bread", "fish"]);
    expect(world.transportOrder[0]).toBe("bread");
    expect(world.transportOrder[1]).toBe("fish");
    expect(world.transportOrder.length).toBe(MATERIAL_TYPES.length);
  });
});

describe("Gebiet und Außenposten", () => {
  function landWorld() {
    const map = new GameMap(60, 40, 21);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(10, 20); // Radius 9, ohne debugClaimAll
    return { map, world, hq };
  }

  it("das Langhaus beansprucht einen Radius von 9 Feldern", () => {
    const { world } = landWorld();
    expect(world.ownerAt(10, 20)).toBe(0);
    expect(world.ownerAt(19, 20)).toBe(0);
    expect(world.ownerAt(21, 20)).toBe(-1);
    expect(world.players[0].land).toBeGreaterThan(250);
  });

  it("gebaut wird nur im eigenen Gebiet", () => {
    const { world, hq } = landWorld();
    expect(world.canPlaceBuilding("well", 15, 20)).toBe(true);
    const why: string[] = [];
    expect(world.canPlaceBuilding("well", 30, 20, why)).toBe(false);
    expect(why[0]).toContain("außerhalb des eigenen Gebiets");
    expect(world.canPlaceFlag(30, 20)).toBe(false);
    // Straßen enden an der Grenze
    expect(world.buildRoad(hq.flag, 30, 20)).toBeNull();
  });

  it("ein versorgter Außenposten beansprucht erst 5, dann mehr Felder", () => {
    const { world, hq } = landWorld();
    const post = world.placeBuilding("outpost", 17, 20)!;
    expect(post).not.toBeNull();
    world.buildRoad(hq.flag, 18, 20);
    world.debugFinish(post);
    hq.stock.fish = 20;
    const before = world.players[0].land;
    run(world, 30);
    expect(post.meals).toBe(1);
    expect(post.claim).toBe(TERRITORY.outpostStartRadius);
    expect(world.ownerAt(22, 20)).toBe(0); // 5 Felder östlich vom Posten
    expect(world.players[0].land).toBeGreaterThan(before);
    // Nach 7 Mahlzeiten (alle 2 Minuten eine): Radius 5 + 3 = 8
    run(world, 13 * 60);
    expect(post.meals).toBeGreaterThanOrEqual(7);
    expect(post.claim).toBe(8);
    expect(World.outpostRadius(100)).toBe(TERRITORY.outpostMaxRadius);
  });

  it("ohne Nahrung schrumpft das Gebiet, Bebautes bleibt", () => {
    const { world, hq } = landWorld();
    const post = world.placeBuilding("outpost", 17, 20)!;
    world.buildRoad(hq.flag, 18, 20);
    world.debugFinish(post);
    // Genau 4 Fisch: 4 Mahlzeiten, dann ist nichts mehr da
    hq.stock.fish = 4;
    run(world, 8 * 60);
    expect(post.claim).toBe(6);
    // Eine Straße bis kurz vor den Gebietsrand: die bleibt
    const f = world.placeFlag(21, 22)!;
    expect(world.buildRoad(f.id, 21, 17)).not.toBeNull();
    const landBefore = world.players[0].land;
    // 90 s Hunger je Stufe: nach 11 Minuten ist alles bis auf Bebautes und Langhaus-Land weg
    run(world, 11 * 60);
    expect(post.claim).toBe(0);
    expect(world.players[0].land).toBeLessThan(landBefore);
    expect(world.ownerAt(22, 20)).toBe(-1); // freies Feld im alten Radius
    expect(world.ownerAt(21, 22)).toBe(0); // Flagge bleibt
    expect(world.ownerAt(21, 19)).toBe(0); // Straße bleibt
    expect(world.ownerAt(17, 20)).toBe(0); // Außenposten selbst (liegt im Langhaus-Radius)
    // Wieder versorgt: erst der Startradius, dann weiter
    hq.stock.fish = 10;
    run(world, 90);
    expect(post.claim).toBe(TERRITORY.outpostStartRadius);
  });

  it("ein abgerissener Außenposten gibt sein Land frei, ein Nachbar übernimmt Abgedecktes", () => {
    const { world, hq } = landWorld();
    const post = world.placeBuilding("outpost", 17, 20)!;
    world.buildRoad(hq.flag, 18, 20);
    world.debugFinish(post);
    hq.stock.fish = 6;
    run(world, 60);
    expect(post.claim).toBe(TERRITORY.outpostStartRadius);
    expect(world.ownerAt(21, 20)).toBe(0);
    // Zweites Reich, dessen Langhaus-Radius bis 21/20 reicht
    world.placeHQ(30, 20, 1);
    expect(world.ownerAt(21, 20)).toBe(0); // gehört noch Reich 0
    world.removeBuilding(post.id);
    expect(world.ownerAt(21, 20)).toBe(1); // jetzt Reich 1
    const free = world.ownerAt(20, 24);
    expect(free === -1 || free === 1).toBe(true);
  });

  it("ohne Nahrung beansprucht der Außenposten nichts", () => {
    const { world, hq } = landWorld();
    const post = world.placeBuilding("outpost", 17, 20)!;
    world.buildRoad(hq.flag, 18, 20);
    world.debugFinish(post);
    const before = world.players[0].land;
    run(world, 120);
    expect(post.meals).toBe(0);
    expect(world.players[0].land).toBe(before);
  });

  it("Gebiet anderer Reiche bleibt gesperrt", () => {
    const { world } = landWorld();
    world.placeHQ(45, 20, 1);
    expect(world.players.length).toBe(2);
    expect(world.ownerAt(45, 20)).toBe(1);
    expect(world.canPlaceBuilding("well", 44, 18)).toBe(false); // für Reich 0
    expect(world.canPlaceBuilding("well", 44, 18, undefined, undefined, 1)).toBe(true);
    // Bereits beanspruchtes Land wechselt nicht den Besitzer
    world.claim(1, 10, 20, 5);
    expect(world.ownerAt(10, 20)).toBe(0);
  });

  it("wer 50 % des Landes besitzt, gewinnt", () => {
    const { world } = landWorld();
    expect(world.winner).toBeNull();
    world.claim(0, 35, 20, 25);
    run(world, 1);
    expect(world.landShare(0)).toBeGreaterThanOrEqual(0.5);
    expect(world.winner).toBe(0);
  });
});

describe("Metall-Kette und Werkzeug", () => {
  /** Wiese mit einem Berg im Norden: links Kohle, rechts Eisen. */
  function metalWorld() {
    const map = new GameMap(50, 30, 31);
    map.terrain.fill(Terrain.Meadow);
    for (let y = 2; y <= 9; y++) {
      for (let x = 26; x <= 42; x++) {
        const i = map.index(x, y);
        map.terrain[i] = Terrain.Mountain;
        map.resources[i] = x <= 33 ? Resource.Coal : Resource.Iron;
      }
    }
    const world = new World(map);
    const hq = world.placeHQ(10, 18);
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    hq.stock.fish = 40;
    /** Verbindet die Flagge mit der nächsten erreichbaren Flagge des Netzes. */
    const connect = (b: { flag: number }) => {
      const f = world.flags.get(b.flag)!;
      const others = [...world.flags.values()]
        .filter((o) => o.id !== f.id && (o.id === hq.flag || world.routeFlags(o.id, hq.flag) !== null))
        .sort((a, c) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(c.x - f.x, c.y - f.y));
      const ok = others.some((o) => world.buildRoad(o.id, f.x, f.y) !== null);
      expect(ok).toBe(true);
    };
    return { map, world, hq, connect };
  }

  it("Minen nur auf Bergen", () => {
    const { world } = metalWorld();
    expect(world.canPlaceBuilding("coalmine", 30, 6)).toBe(true);
    const why: string[] = [];
    expect(world.canPlaceBuilding("coalmine", 20, 20, why)).toBe(false);
    expect(why[0]).toContain("nur auf Bergen");
    expect(world.canPlaceBuilding("well", 30, 6)).toBe(false);
  });

  it("Mine → Schmelze → Werkzeugmacher liefert das fehlende Werkzeug", () => {
    const { world, hq, connect } = metalWorld();
    hq.stock.axe = 0;
    hq.stock.board += 20;
    // Ein Holzfäller wartet auf seine Axt
    const wc = world.placeBuilding("woodcutter", 16, 22)!;
    connect(wc);
    world.debugFinish(wc);
    for (const [type, x, y] of [
      ["coalmine", 30, 8],
      ["ironmine", 38, 8],
      ["smelter", 20, 14],
      ["toolsmith", 24, 18],
    ] as const) {
      const b = world.placeBuilding(type, x, y)!;
      expect(b).not.toBeNull();
      connect(b);
      world.debugFinish(b);
    }
    expect(world.chooseTool(0)).toBe("axe");
    run(world, 12 * 60);
    expect(world.produced.coal).toBeGreaterThan(2);
    expect(world.produced.ironore).toBeGreaterThan(2);
    expect(world.produced.iron).toBeGreaterThan(1);
    expect(world.produced.axe).toBeGreaterThanOrEqual(1);
    // Die Axt kam im Lager an und der Holzfäller hat seinen Arbeiter
    expect(wc.worker).not.toBeNull();
  });

  it("eine Mine erschöpft, wenn der Berg leer ist", () => {
    const { map, world, connect } = metalWorld();
    // Nur ein einziges Kohlefeld mit 2 Einheiten im Umkreis lassen
    for (let i = 0; i < map.resources.length; i++) map.resources[i] = Resource.None;
    map.resources[map.index(30, 6)] = Resource.Coal;
    const mine = world.placeBuilding("coalmine", 30, 7)!;
    connect(mine);
    world.debugFinish(mine);
    expect(world.mineReserve(mine)).toBe(8);
    run(world, 10 * 60);
    expect(world.produced.coal).toBe(8);
    expect(mine.exhausted).toBe(true);
    expect(world.mineReserve(mine)).toBe(0);
  });

  it("Granitmine liefert Steine, Goldmine Golderz, beide nur mit Nahrung", () => {
    const { map, world, hq, connect } = metalWorld();
    for (let i = 0; i < map.resources.length; i++) {
      if (map.resources[i] === Resource.Coal) map.resources[i] = Resource.Granite;
      else if (map.resources[i] === Resource.Iron) map.resources[i] = Resource.Gold;
    }
    hq.stock.stone = 0;
    expect(world.mineReserve({ type: "goldmine", x: 30, y: 7, owner: 0 })).toBe(0);
    const granite = world.placeBuilding("granitemine", 30, 8)!;
    const gold = world.placeBuilding("goldmine", 38, 8)!;
    for (const b of [granite, gold]) {
      connect(b);
      world.debugFinish(b);
    }
    // Lange Straße mit Flaggen teilen, sonst bringt der einzige Träger nur Steine (die gehen vor Golderz)
    for (const seg of [...world.segments.values()]) for (let k = 4; k < seg.path.length - 2; k += 4) world.placeFlag(seg.path[k].x, seg.path[k].y);
    const before = { granite: world.mineReserve(granite), gold: world.mineReserve(gold) };
    run(world, 8 * 60);
    expect(world.produced.stone).toBeGreaterThan(5);
    // Jede Einheit Granit gibt 2 Steine, jede Einheit Gold 1 Golderz (eine Einheit kann gerade in Arbeit sein)
    expect(Math.abs((before.granite - world.mineReserve(granite)) * 2 - world.produced.stone)).toBeLessThanOrEqual(2);
    expect(world.produced.goldore).toBeGreaterThan(2);
    expect(hq.stock.goldore).toBeGreaterThan(0);

    // Ohne Nahrung steht der Betrieb
    hq.stock.fish = 0;
    run(world, 10 * 60);
    const { stone, goldore } = world.produced;
    run(world, 2 * 60);
    expect(world.produced.stone).toBe(stone);
    expect(world.produced.goldore).toBe(goldore);
  });

  it("Eisen- und Goldschmelze brauchen je eine Zange", () => {
    const { world, hq, connect } = metalWorld();
    hq.stock.tongs = 1;
    const iron = world.placeBuilding("smelter", 20, 14)!;
    const gold = world.placeBuilding("goldsmelter", 24, 18)!;
    for (const b of [iron, gold]) {
      connect(b);
      world.debugFinish(b);
    }
    run(world, 60);
    expect([iron, gold].filter((b) => b.worker !== null).length).toBe(1);
    expect(hq.stock.tongs).toBe(0);
    expect(world.chooseTool(0)).toBe("tongs");
    hq.stock.tongs = 1;
    run(world, 60);
    expect([iron, gold].every((b) => b.worker !== null)).toBe(true);
  });

  it("der Werkzeugmacher pausiert, wenn von jedem Werkzeug genug da ist", () => {
    const { world, hq } = metalWorld();
    for (const t of ["axe", "saw", "hammer", "pickaxe", "shovel", "rod", "bow", "scythe", "cleaver", "rollingpin", "tongs"] as const) hq.stock[t] = 3;
    expect(world.chooseTool(0)).toBeNull();
    hq.stock.bow = 1;
    expect(world.chooseTool(0)).toBe("bow");
  });
});

describe("Met und Gold", () => {
  /** Wiese mit einer Straße vom Langhaus nach rechts; `place` baut fertig angeschlossene Gebäude daran. */
  function luxuryWorld() {
    const map = new GameMap(50, 30, 5);
    map.terrain.fill(Terrain.Meadow);
    const world = new World(map);
    const hq = world.placeHQ(8, 14);
    world.debugClaimAll();
    let prev = hq.flag;
    for (let x = 13; x <= 37; x += 4) {
      expect(world.buildRoad(prev, x, 14)).not.toBeNull();
      prev = world.flagIdAt(x, 14);
    }
    const place = (type: BuildingType, x: number, north: boolean) => {
      const b = world.placeBuilding(type, x - 1, north ? 11 : 17)!;
      expect(b).not.toBeNull();
      expect(world.buildRoad(b.flag, x, 14)).not.toBeNull();
      world.debugFinish(b);
      return b;
    };
    return { map, world, hq, place };
  }

  it("Honig, Wasser und Getreide werden zu Met", () => {
    const { world, hq, place } = luxuryWorld();
    hq.stock.grain = 12;
    place("beekeeper", 25, true);
    place("well", 21, true);
    place("brewery", 17, false);
    run(world, 12 * 60);
    expect(world.produced.honey).toBeGreaterThan(3);
    expect(world.produced.mead).toBeGreaterThan(3);
    expect(hq.stock.mead).toBeGreaterThan(0);
    // Jeder Met verbraucht ein Getreide
    expect(12 - hq.stock.grain).toBeGreaterThanOrEqual(world.produced.mead);
  });

  it("ohne Getreide gibt es keinen Met", () => {
    const { world, hq, place } = luxuryWorld();
    hq.stock.honey = 5;
    hq.stock.water = 5;
    place("brewery", 17, false);
    run(world, 4 * 60);
    expect(world.produced.mead).toBe(0);
  });

  it("Golderz und Kohle werden zu Barren, daraus Münzen und Schmuck", () => {
    const { world, hq, place } = luxuryWorld();
    hq.stock.goldore = 30;
    hq.stock.coal = 60;
    const hammers = hq.stock.hammer;
    place("goldsmelter", 17, true);
    place("mint", 21, false);
    place("goldsmith", 25, true);
    run(world, 15 * 60);
    expect(world.produced.goldbar).toBeGreaterThan(8);
    // Münzer und Goldschmied haben je einen Hammer mitgenommen; jeder Arbeitsgang kostet eine Kohle
    expect(hq.stock.hammer).toBe(hammers - 2);
    expect(60 - hq.stock.coal).toBeGreaterThanOrEqual(world.produced.goldbar + world.produced.coin / 2 + world.produced.jewelry);
    // Ein Barren ergibt 2 Münzen; bei 20 Münzen pausiert die Prägerei und der Goldschmied bekommt genug ab
    expect(world.produced.coin % 2).toBe(0);
    expect(world.produced.coin).toBeGreaterThanOrEqual(10);
    expect(world.produced.jewelry).toBeGreaterThan(2);
    expect(world.produced.coin / 2 + world.produced.jewelry).toBeLessThanOrEqual(world.produced.goldbar);
    expect(hq.stock.coin).toBeGreaterThan(0);
    expect(hq.stock.jewelry).toBeGreaterThan(0);
  });

  it("ohne Kohle oder Hammer entstehen keine Münzen", () => {
    const a = luxuryWorld();
    a.hq.stock.goldbar = 5;
    a.place("mint", 21, false);
    run(a.world, 4 * 60);
    expect(a.world.produced.coin).toBe(0);

    const b = luxuryWorld();
    Object.assign(b.hq.stock, { goldbar: 5, coal: 5, hammer: 0 });
    const mint = b.place("mint", 21, false);
    run(b.world, 4 * 60);
    expect(mint.worker).toBeNull();
    expect(b.world.chooseTool(0)).toBe("hammer");
  });

  it("der Imker findet mehr Honig bei Bäumen und Feldern, weniger auf verbautem Grund", () => {
    const { map, world, place } = luxuryWorld();
    const b = place("beekeeper", 25, true);
    const meadow = world.honeyChance(b);
    const around = (fill: (i: number) => void) => {
      for (let y = b.y - 6; y <= b.y - 1; y++) for (let x = b.x - 6; x <= b.x + 6; x++) fill(map.index(x, y));
    };
    around((i) => (map.objects[i] = MapObject.Tree));
    const trees = world.honeyChance(b);
    around((i) => (map.objects[i] = MapObject.Field));
    const fields = world.honeyChance(b);
    around((i) => {
      map.objects[i] = MapObject.None;
      map.terrain[i] = Terrain.Mountain;
    });
    const rock = world.honeyChance(b);
    expect(trees).toBeGreaterThan(meadow);
    expect(fields).toBeGreaterThan(trees);
    expect(rock).toBeLessThan(meadow);
  });
});
