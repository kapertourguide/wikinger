/**
 * Sprite-Testseite (nur im Dev-Server: http://localhost:5173/sprite-test.html).
 * Baut jedes Gebäude fertig um das Langhaus herum und zeichnet alles mit den echten Renderern des Spiels.
 * Ziehen verschiebt, Mausrad zoomt. ?seed=… wählt eine andere Karte.
 */
import { Application, Container } from "pixi.js";
import { mapWorldBounds, tileCenter } from "../core/iso";
import { createMatch } from "../core/match";
import { BALANCE, BUILDINGS, PLAYER_BUILDINGS, type BuildingType } from "../core/world/defs";
import type { World } from "../core/world/World";
import { Camera } from "../render/Camera";
import { sprites } from "../render/sprites";
import { TerrainRenderer } from "../render/TerrainRenderer";
import { WorldRenderer } from "../render/WorldRenderer";

/** Jedes Gebäude fertig in die Nähe des Langhauses setzen; gibt die nicht platzierbaren zurück. */
function placeAll(world: World, types: BuildingType[]): BuildingType[] {
  const missing: BuildingType[] = [];
  for (const type of types) {
    let ok = false;
    for (let r = 2; r <= 9 && !ok; r++) {
      for (let dy = -r; dy <= r && !ok; dy++) {
        for (let dx = -r; dx <= r && !ok; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
          ok = world.placeBuilding(type, world.hq.x + dx, world.hq.y + dy, true, 0) !== null;
        }
      }
    }
    if (!ok) missing.push(type);
  }
  return missing;
}

/** Baustellen in allen Stufen (Fortschritt 0 %, 30 %, 60 %, 90 %) für jede Größe, etwas abseits vom Langhaus. */
function placeSites(world: World): void {
  const types: BuildingType[] = ["woodcutter", "sawmill", "farm", "coalmine"];
  for (const type of types) {
    for (const f of [0, 0.3, 0.6, 0.9]) {
      let placed = false;
      for (let r = 2; r <= 9 && !placed; r++) {
        for (let dy = -r; dy <= r && !placed; dy++) {
          for (let dx = -r; dx <= r && !placed; dx++) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
            const b = world.placeBuilding(type, world.hq.x + dx, world.hq.y + dy, false, 0);
            if (b) {
              const total = Object.values(BUILDINGS[type].cost).reduce((a, n) => a + (n ?? 0), 0);
              b.used = Math.round(f * total);
              placed = true;
            }
          }
        }
      }
    }
  }
}

/** Jede Gebäudeflagge per Straße ans Netz hängen (zuerst ans Langhaus, sonst an eine schon verbundene Flagge). */
function connectRoads(world: World): void {
  const hqFlag = world.flags.get(world.hq.flag)!;
  const connected = [hqFlag];
  const todo = [...world.buildings.values()]
    .filter((b) => b.id !== world.hq.id)
    .map((b) => world.flags.get(b.flag)!)
    .sort((a, b) => Math.hypot(a.x - hqFlag.x, a.y - hqFlag.y) - Math.hypot(b.x - hqFlag.x, b.y - hqFlag.y));
  for (const f of todo) {
    const near = [...connected].sort((a, b) => Math.hypot(a.x - f.x, a.y - f.y) - Math.hypot(b.x - f.x, b.y - f.y));
    for (const n of near.slice(0, 6)) {
      if (world.buildRoad(f.id, n.x, n.y)) {
        connected.push(f);
        break;
      }
    }
  }
}

async function start() {
  const info = document.getElementById("info")!;
  const app = new Application();
  await app.init({ resizeTo: window, background: "#1b2633", antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true });
  document.body.prepend(app.canvas);
  const count = await sprites.load();

  // Karte suchen, auf der auch die Minen Platz haben
  const first = Number(new URLSearchParams(location.search).get("seed") ?? 7);
  let world: World | null = null;
  let missing: BuildingType[] = [];
  for (let seed = first; seed < first + 20; seed++) {
    const w = createMatch({ size: 96, seed, opponents: 0, level: "normal" });
    const miss = placeAll(w, PLAYER_BUILDINGS);
    if (!world || miss.length < missing.length) {
      world = w;
      missing = miss;
    }
    if (miss.length === 0) break;
  }
  const w = world!;
  placeSites(w);
  connectRoads(w);

  const worldView = new Container();
  const terrain = new TerrainRenderer();
  const renderer = new WorldRenderer();
  terrain.overlayLayer.addChild(renderer.groundView);
  worldView.addChild(terrain.view, renderer.entityView);
  app.stage.addChild(worldView);
  terrain.build(w.map, (x, y) => w.stonesLeft(x, y));
  w.staticDirty = true;

  const camera = new Camera();
  camera.resize(app.screen.width, app.screen.height);
  camera.setBounds(mapWorldBounds(w.map));
  const c = tileCenter(w.map, w.hq.x, w.hq.y);
  camera.zoom = 1.6;
  camera.centerOn(c.x, c.y);

  const withSprite = PLAYER_BUILDINGS.filter((t) => sprites.has(`building_${t}`)).length;
  info.textContent =
    `Seed ${w.map.seed} · ${count} Spritesheets · ${withSprite} von ${PLAYER_BUILDINGS.length} Gebäuden als Sprite` +
    (missing.length ? ` · kein Platz für: ${missing.map((t) => BUILDINGS[t].name).join(", ")}` : "");

  // Ziehen und Zoomen
  let drag: { x: number; y: number } | null = null;
  app.canvas.addEventListener("pointerdown", (e) => (drag = { x: e.clientX, y: e.clientY }));
  window.addEventListener("pointerup", () => (drag = null));
  window.addEventListener("pointermove", (e) => {
    if (!drag) return;
    camera.panBy(e.clientX - drag.x, e.clientY - drag.y);
    drag = { x: e.clientX, y: e.clientY };
  });
  app.canvas.addEventListener("wheel", (e) => {
    e.preventDefault();
    camera.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.15 : 1 / 1.15);
  }, { passive: false });
  window.addEventListener("resize", () => camera.resize(app.screen.width, app.screen.height));

  // Die Welt läuft (Träger, Arbeiter, Waren); mit ?still bleibt sie stehen und nur Animationen laufen
  const still = new URLSearchParams(location.search).has("still");
  let acc = 0;
  app.ticker.add((ticker) => {
    if (still) w.time += ticker.deltaMS;
    else {
      acc += Math.min(ticker.deltaMS, 250);
      while (acc >= BALANCE.tickMs) {
        w.tick();
        acc -= BALANCE.tickMs;
      }
    }
    camera.apply(worldView);
    const view = camera.viewRect();
    for (const t of w.changedTiles) terrain.refreshObjectsAt(t.x, t.y);
    w.changedTiles.length = 0;
    terrain.cull(view);
    terrain.animate(ticker.deltaMS);
    renderer.update(w, view, still ? 0 : acc / BALANCE.tickMs, ticker.deltaMS);
  });
  // Für Prüfungen von außen
  (window as unknown as { spriteTest: unknown }).spriteTest = { world: w, camera, renderer, terrain };
}

start();
