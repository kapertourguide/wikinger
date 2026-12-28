import { describe, expect, it } from "vitest";
import { createMatch } from "../match";
import { readSave, writeSave } from "../save";
import { BuildSize, Resource } from "../types";
import { TERRITORY } from "../world/defs";
import { World } from "../world/World";
import { AiController } from "./AiPlayer";

function play(world: World, ai: AiController, seconds: number) {
  for (let i = 0; i < (seconds * 1000) / 50; i++) {
    world.tick();
    ai.update(50);
  }
}

describe("Neue Partie", () => {
  it("setzt alle Reiche weit genug auseinander, jedes mit Kohle und Eisen im Startgebiet", () => {
    for (const seed of [1, 2, 3]) {
      const world = createMatch({ size: 128, seed, opponents: 3, level: "normal" });
      expect(world.players.length).toBe(4);
      expect(world.players.filter((p) => p.ai).length).toBe(3);
      expect(world.player(0).ai).toBe(false);
      const hqs = world.players.map((p) => world.hqOf(p.id));
      for (let i = 0; i < hqs.length; i++) {
        for (let j = i + 1; j < hqs.length; j++) {
          expect(Math.hypot(hqs[i].x - hqs[j].x, hqs[i].y - hqs[j].y) >= TERRITORY.hqRadius * 2 + 6).toBe(true);
        }
      }
      for (const p of world.players) {
        // Im eigenen Gebiet gibt es einen Minenplatz mit Kohle und einen mit Eisen in Reichweite
        const reach = (res: Resource) => {
          const m = world.map;
          for (let y = 0; y < m.height; y++) {
            for (let x = 0; x < m.width; x++) {
              if (world.ownerAt(x, y) !== p.id || m.buildSize(x, y) !== BuildSize.Mine) continue;
              for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (m.inBounds(x + dx, y + dy) && m.resources[m.index(x + dx, y + dy)] === res && world.ownerAt(x + dx, y + dy) === p.id) return true;
            }
          }
          return false;
        };
        expect(reach(Resource.Coal)).toBe(true);
        expect(reach(Resource.Iron)).toBe(true);
      }
    }
  });

  it("freies Spiel ohne Gegner", () => {
    const world = createMatch({ size: 96, seed: 5, opponents: 0, level: "easy" });
    expect(world.players.length).toBe(1);
  });

  it("Stufe der KI wird gespeichert", () => {
    const world = createMatch({ size: 96, seed: 7, opponents: 2, level: "hard" });
    const { world: loaded } = readSave(writeSave(world));
    expect(loaded.player(1).ai).toBe(true);
    expect(loaded.player(1).aiLevel).toBe("hard");
    expect(loaded.player(0).ai).toBe(false);
  });
});

describe("KI-Gegner", () => {
  it("baut eine Wirtschaft auf und gewinnt Land", () => {
    const world = createMatch({ size: 96, seed: 3, opponents: 1, level: "normal" });
    const ai = new AiController(world);
    const start = world.player(1).land;
    play(world, ai, 30 * 60);
    const own = [...world.buildings.values()].filter((b) => b.owner === 1 && b.done);
    const types = new Set(own.map((b) => b.type));
    for (const t of ["woodcutter", "quarry", "sawmill", "outpost"] as const) expect(types.has(t)).toBe(true);
    expect(types.has("fisher") || types.has("hunter")).toBe(true);
    expect(world.player(1).land > start * 1.5).toBe(true);
    // Der Spieler (Reich 0) wird nicht angefasst
    expect([...world.buildings.values()].filter((b) => b.owner === 0).length).toBe(1);
  });

  it("ein geladenes Spiel mit KI läuft exakt wie das Original weiter", () => {
    const world = createMatch({ size: 96, seed: 3, opponents: 2, level: "hard" });
    const ai = new AiController(world);
    play(world, ai, 12 * 60);
    // Mitten in einer Bauplatzsuche speichern: Auch ihr Zwischenstand muss erhalten bleiben
    const searching = () => ai.toSave().memory.some((m) => m.search?.tiles && m.search.checked > 0);
    for (let i = 0; i < 20 * 120 && !searching(); i++) play(world, ai, 0.05);
    expect(searching()).toBe(true);
    const { world: loaded, file } = readSave(writeSave(world, undefined, ai.toSave()));
    const loadedAi = new AiController(loaded, file.ai);
    play(world, ai, 8 * 60);
    play(loaded, loadedAi, 8 * 60);
    expect(JSON.stringify(loaded.toSave())).toBe(JSON.stringify(world.toSave()));
    expect(loadedAi.toSave()).toEqual(ai.toSave());
  }, 60_000);

  it("Laden setzt die Zeit bis zum Stillstand nicht zurück", () => {
    const world = createMatch({ size: 96, seed: 3, opponents: 1, level: "normal" });
    play(world, new AiController(world), 1);
    for (let i = 0; i < 20 * 60 * 5; i++) world.tick(); // 5 Minuten ohne KI: kein Gebiet ändert sich
    const { world: loaded } = readSave(writeSave(world));
    for (let i = 0; i < 20; i++) loaded.tick();
    expect(loaded.stalemateFor).toBe(world.stalemateFor + 1000);
  });

  it("ein Stillstand beendet das Spiel nur, wenn kaum noch Land frei ist", () => {
    const world = createMatch({ size: 96, seed: 3, opponents: 1, level: "normal" });
    // Lange nichts tun: viel Land frei, also kein Sieger
    for (let i = 0; i < (45 * 60 * 1000) / 50; i++) world.tick();
    expect(world.winner).toBeNull();
    expect(world.freeLandShare() > TERRITORY.stalemateFreeShare).toBe(true);
    // Fast alles verteilt: nach 10 Minuten ohne Änderung gewinnt das größte Reich
    // Freies Land verteilen, bis 15 % übrig sind: keiner hat 50 %
    let left = Math.round(world.landTotal * world.freeLandShare()) - Math.round(world.landTotal * 0.15);
    let turn = 0;
    for (let i = 0; i < world.territory.length && left > 0; i++) {
      if (world.territory[i] !== -1 || world.map.terrain[i] === 0) continue;
      const owner = turn++ % 2;
      world.territory[i] = owner;
      world.players[owner].land++;
      left--;
    }
    expect(world.landShare(0) < TERRITORY.winShare && world.landShare(1) < TERRITORY.winShare).toBe(true);
    for (let i = 0; i < (9 * 60 * 1000) / 50; i++) world.tick();
    expect(world.winner).toBeNull(); // noch keine 10 Minuten
    for (let i = 0; i < (2 * 60 * 1000) / 50; i++) world.tick();
    expect(world.winner).not.toBeNull();
    expect(world.winReason).toBe("stalemate");
  });
});
