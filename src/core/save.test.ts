import { describe, expect, it } from "vitest";
import { generateMap } from "./mapgen";
import { readSave, writeSave } from "./save";
import { World } from "./world/World";

function run(world: World, seconds: number) {
  for (let i = 0; i < (seconds * 1000) / 50; i++) world.tick();
}

/** Zufallskarte mit Langhaus, ein paar Gebäuden und Straßen, die schon eine Weile läuft. */
function busyWorld(): World {
  const world = World.create(generateMap({ width: 64, height: 64, seed: 4711 }));
  world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
  const hq = world.hq;
  let placed = 0;
  for (let r = 3; r < 14 && placed < 6; r++) {
    for (let dy = -r; dy <= r && placed < 6; dy++) {
      for (let dx = -r; dx <= r && placed < 6; dx++) {
        const x = hq.x + dx;
        const y = hq.y + dy;
        const type = (["woodcutter", "well", "forester", "sawmill", "quarry", "hunter"] as const)[placed];
        if (!world.canPlaceBuilding(type, x, y) || !world.previewRoad(hq.flag, x + 1, y)) continue;
        const b = world.placeBuilding(type, x, y)!;
        if (world.buildRoad(hq.flag, x + 1, y)) placed++;
        else world.removeBuilding(b.id);
      }
    }
  }
  run(world, 180);
  return world;
}

const worldPart = (json: string) => JSON.stringify(JSON.parse(json).world);

describe("Speichern und Laden", () => {
  it("ein geladener Spielstand läuft exakt wie das Original weiter", () => {
    const original = busyWorld();
    expect(original.settlers.size).toBeGreaterThan(3);
    const saved = writeSave(original);
    const { world: loaded } = readSave(saved);

    // Direkt nach dem Laden identisch
    expect(worldPart(writeSave(loaded))).toBe(worldPart(saved));

    // Und nach 5 weiteren Minuten immer noch
    run(original, 300);
    run(loaded, 300);
    expect(worldPart(writeSave(loaded))).toBe(worldPart(writeSave(original)));
    expect(loaded.produced).toEqual(original.produced);
  });

  it("baut Belegungen (Flaggen, Straßen, Gebäude) wieder auf", () => {
    const original = busyWorld();
    const { world: loaded } = readSave(writeSave(original));
    expect(Array.from(loaded.flagAt)).toEqual(Array.from(original.flagAt));
    expect(Array.from(loaded.roadAt)).toEqual(Array.from(original.roadAt));
    expect(Array.from(loaded.buildingAt)).toEqual(Array.from(original.buildingAt));
    expect(Array.from(loaded.footprintAt)).toEqual(Array.from(original.footprintAt));
  });

  it("speichert Prioritäten und Gebäude-Einstellungen mit", () => {
    const original = busyWorld();
    original.setTransportOrder(["bread", "fish"]);
    original.distribution.grain = ["pigfarm", "mill", "brewery"];
    const b = [...original.buildings.values()].find((x) => x.type !== "hq")!;
    b.settings.timeFactor = 0.5;
    const { world: loaded } = readSave(writeSave(original));
    expect(loaded.transportOrder.slice(0, 2)).toEqual(["bread", "fish"]);
    expect(loaded.distribution.grain).toEqual(["pigfarm", "mill", "brewery"]);
    expect(loaded.buildings.get(b.id)!.settings.timeFactor).toBe(0.5);
  });

  it("speichert Gebiet, Reiche und Sieger mit", () => {
    const original = World.create(generateMap({ width: 96, height: 96, seed: 77 }));
    // Zweites Reich an der ersten freien Stelle weit weg vom Spieler
    let placed = false;
    for (let y = 8; y < 88 && !placed; y++) {
      for (let x = 8; x < 88 && !placed; x++) {
        if (Math.hypot(x - original.hq.x, y - original.hq.y) < 30) continue;
        if (original.canPlaceBuilding("hq", x, y, undefined, undefined, 1)) {
          original.placeHQ(x, y, 1);
          placed = true;
        }
      }
    }
    expect(placed).toBe(true);
    run(original, 60);
    const { world: loaded } = readSave(writeSave(original));
    expect(loaded.players.length).toBe(2);
    expect(Array.from(loaded.territory)).toEqual(Array.from(original.territory));
    expect(loaded.players.map((p) => p.land)).toEqual(original.players.map((p) => p.land));
  });

  it("wandelt Spielstände der Version 1 um (ein Spieler, ohne Gebiet)", () => {
    const original = busyWorld();
    const file = JSON.parse(writeSave(original));
    // Ein Spielstand, wie ihn Version 1 geschrieben hat
    const p = file.world.players[0];
    file.version = 1;
    file.world.hqId = p.hqId;
    file.world.produced = p.produced;
    file.world.wanted = p.wanted;
    file.world.transportOrder = p.transportOrder;
    file.world.distribution = p.distribution;
    delete file.world.players;
    delete file.world.territory;
    delete file.world.winner;
    for (const k of ["flags", "segments", "buildings", "wares", "settlers"]) for (const e of file.world[k]) delete e.owner;

    const { world: loaded } = readSave(JSON.stringify(file));
    expect(loaded.players.length).toBe(1);
    expect(loaded.hq.id).toBe(original.hq.id);
    expect(loaded.produced).toEqual(original.produced);
    expect([...loaded.buildings.values()].every((b) => b.owner === 0)).toBe(true);
    // Gebiet rund um Langhaus und Gebäude
    for (const b of loaded.buildings.values()) expect(loaded.ownerAt(b.x, b.y)).toBe(0);
    run(loaded, 60); // läuft weiter
  });

  it("ergänzt in älteren Spielständen die Waren der Metall-Kette", () => {
    const original = busyWorld();
    const data = JSON.parse(writeSave(original));
    const metal = ["coal", "ironore", "iron", "goldore", "goldbar", "coin", "jewelry", "honey", "mead", "tongs"];
    const strip = (rec: Record<string, unknown>) => metal.forEach((t) => delete rec[t]);
    for (const b of data.world.buildings) {
      strip(b.stock);
      strip(b.delivered);
    }
    for (const p of data.world.players) {
      strip(p.produced);
      strip(p.wanted);
      p.transportOrder = p.transportOrder.filter((t: string) => !metal.includes(t));
      // Eigene Reihenfolge von damals, ohne die später dazugekommene Brauerei
      p.distribution = { grain: ["pigfarm", "mill"], water: ["bakery", "pigfarm"] };
    }
    delete data.world.resourceAmount;
    const { world } = readSave(JSON.stringify(data));
    expect(world.hq.stock.iron).toBe(0);
    expect(world.produced.coal).toBe(0);
    expect(world.player(0).wanted.ironore).toBe(true);
    expect(world.transportOrder).toContain("iron");
    expect(world.transportOrder).toContain("goldore");
    expect(world.hq.stock.goldore).toBe(0);
    expect(world.hq.stock.tongs).toBe(2); // sonst käme das Reich nie wieder an Eisen
    expect(world.distribution.grain).toEqual(["pigfarm", "mill", "brewery"]);
    expect(world.distribution.coal).toEqual(["smelter", "goldsmelter", "mint", "goldsmith"]);
    run(world, 30);
    expect(world.hq.stock.coal).toBe(0);
  });

  it("ist klein genug für den Browser-Speicher", () => {
    const world = World.create(generateMap({ width: 128, height: 128, seed: 1 }));
    world.debugClaimAll(); // Tests: ganze Karte gehört Reich 0
    expect(writeSave(world).length).toBeLessThan(500_000);
  });

  it("lehnt fremde und kaputte Dateien verständlich ab", () => {
    expect(() => readSave("kein json")).toThrow("kein JSON");
    expect(() => readSave(JSON.stringify({ game: "etwas anderes" }))).toThrow("kein Spielstand");
    expect(() => readSave(JSON.stringify({ game: "wikinger-siedler", version: 99 }))).toThrow("neuer als dieses Spiel");
  });
});
