import { describe, expect, it } from "vitest";
import { GameMap } from "../GameMap";
import { MapObject, Terrain } from "../types";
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
