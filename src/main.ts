import { Application, Container } from "pixi.js";
import { mapWorldBounds, pickTile, tileCenter } from "./core/iso";
import { generateMap } from "./core/mapgen";
import { BALANCE } from "./core/world/defs";
import { World } from "./core/world/World";
import { GameController } from "./game/GameController";
import { InputController } from "./input/InputController";
import { Camera } from "./render/Camera";
import { TerrainRenderer } from "./render/TerrainRenderer";
import { TileHighlight } from "./render/TileHighlight";
import { WorldRenderer } from "./render/WorldRenderer";
import { Hud } from "./ui/Hud";

const MAP_SIZE = 128;
const SPEEDS = [1, 2, 4];
/** Im Debugmodus zusätzlich schneller vorspulen. */
const DEBUG_SPEEDS = [1, 2, 4, 8, 16];

function seedFromUrl(): number | null {
  const s = new URLSearchParams(location.search).get("seed");
  return s !== null && /^\d+$/.test(s) ? Number(s) : null;
}

async function start() {
  const app = new Application();
  await app.init({
    resizeTo: window,
    background: "#1b2633",
    antialias: true,
    resolution: Math.min(window.devicePixelRatio || 1, 2),
    autoDensity: true,
  });
  document.getElementById("game")!.appendChild(app.canvas);

  // Ebenen: Gelände (mit Straßen) → Markierungen → Gebäude und Siedler
  const worldView = new Container();
  const terrain = new TerrainRenderer();
  const worldRenderer = new WorldRenderer();
  const highlight = new TileHighlight();
  terrain.overlayLayer.addChild(worldRenderer.groundView, highlight.view);
  worldView.addChild(terrain.view, worldRenderer.entityView);
  app.stage.addChild(worldView);

  const camera = new Camera();
  camera.resize(app.screen.width, app.screen.height);
  const hud = new Hud();

  const createWorld = (seed: number) => {
    const map = generateMap({ width: MAP_SIZE, height: MAP_SIZE, seed });
    const world = World.create(map);
    terrain.build(map);
    camera.setBounds(mapWorldBounds(map));
    const hq = world.hq;
    const c = tileCenter(map, hq.x, hq.y);
    camera.centerOn(c.x, c.y);
    camera.zoom = 1.3;
    const url = new URL(location.href);
    url.searchParams.set("seed", String(seed));
    history.replaceState(null, "", url);
    return world;
  };

  const randomSeed = () => Math.floor(Math.random() * 1_000_000);
  let world = createWorld(seedFromUrl() ?? randomSeed());
  const controller = new GameController(world, hud, highlight);
  // Debugmodus: Adresse mit ?debug=1 öffnen oder Taste I (wird weiter unten eingeschaltet)
  const debugFromUrl = new URLSearchParams(location.search).has("debug");
  controller.refresh();

  let speedIndex = 0;
  const speeds = () => (controller.debug ? DEBUG_SPEEDS : SPEEDS);
  const setDebug = (on: boolean) => {
    controller.debug = on;
    document.body.classList.toggle("debug", on);
    if (speedIndex >= speeds().length) speedIndex = 0;
    updateSpeedButton();
    controller.refresh();
  };
  let paused = false;
  const updateSpeedButton = () => {
    hud.btnSpeed.textContent = paused ? "Pause" : `${speeds()[speedIndex]}×`;
    hud.setActive(hud.btnSpeed, paused);
  };

  setDebug(debugFromUrl);

  const newMap = () => {
    world = createWorld(randomSeed());
    controller.setWorld(world);
  };
  const toggleGrid = () => {
    terrain.gridVisible = !terrain.gridVisible;
    hud.setActive(hud.btnGrid, terrain.gridVisible);
  };
  const toggleSpots = () => {
    worldRenderer.showBuildSpots = !worldRenderer.showBuildSpots;
    hud.setActive(hud.btnSpots, worldRenderer.showBuildSpots);
  };
  const cycleSpeed = () => {
    if (paused) paused = false;
    else speedIndex = (speedIndex + 1) % speeds().length;
    updateSpeedButton();
  };

  const tileAtScreen = (sx: number, sy: number) => {
    const p = camera.screenToWorld(sx, sy);
    return pickTile(world.map, p.x, p.y);
  };

  const input = new InputController(app.canvas, camera, {
    // Mit Finger oder Stift gibt es keine Vorschau beim Darüberfahren: Straßen dann erst nach Bestätigung bauen
    onTap: (sx, sy, pointerType) => controller.tap(tileAtScreen(sx, sy), pointerType !== "mouse"),
    onHover: (sx, sy) => controller.hoverTile(sx === null || sy === null ? null : tileAtScreen(sx, sy)),
    onKey: (key) => {
      if (key === "g") toggleGrid();
      else if (key === "b") toggleSpots();
      else if (key === "n") newMap();
      else if (key === "i") {
        setDebug(!controller.debug);
        hud.toast(controller.debug ? "Debugmodus an" : "Debugmodus aus");
      }
      else if (key === " ") {
        paused = !paused;
        updateSpeedButton();
      } else controller.key(key);
    },
  });

  const zoomCenter = (f: number) => camera.zoomAt(camera.screenW / 2, camera.screenH / 2, f);
  hud.btnZoomIn.addEventListener("click", () => zoomCenter(1.25));
  hud.btnZoomOut.addEventListener("click", () => zoomCenter(0.8));
  hud.btnGrid.addEventListener("click", toggleGrid);
  hud.btnSpots.addEventListener("click", toggleSpots);
  hud.btnSpeed.addEventListener("click", cycleSpeed);
  hud.btnNew.addEventListener("click", newMap);
  hud.btnModeCancel.addEventListener("click", () => controller.cancelMode());
  hud.btnModeConfirm.addEventListener("click", () => controller.confirm());

  // Feste Simulationsschritte, Darstellung dazwischen weich interpoliert
  let accumulator = 0;
  let panelTimer = 0;
  let statsTimer = 0;
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS, 250);
    if (!paused) accumulator += dt * speeds()[speedIndex];
    let steps = 0;
    while (accumulator >= BALANCE.tickMs && steps < 40) {
      world.tick();
      accumulator -= BALANCE.tickMs;
      steps++;
    }
    if (steps === 40) accumulator = 0; // Rechner zu langsam: nicht hinterherlaufen

    for (const t of world.changedTiles) terrain.refreshObjectsAt(t.x, t.y);
    world.changedTiles.length = 0;
    for (const v of world.changedHeights) terrain.markHeightChanged(v.x, v.y);
    world.changedHeights.length = 0;
    terrain.flushHeightChanges();

    camera.resize(app.screen.width, app.screen.height);
    input.update(dt);
    camera.apply(worldView);
    const view = camera.viewRect();
    const visible = terrain.cull(view);
    worldRenderer.update(world, view, accumulator / BALANCE.tickMs, dt);

    panelTimer += dt;
    if (panelTimer > 300) {
      panelTimer = 0;
      controller.refresh();
    }
    statsTimer += dt;
    if (statsTimer > 500) {
      statsTimer = 0;
      const minutes = Math.floor(world.time / 60000);
      const seconds = Math.floor((world.time % 60000) / 1000);
      const extra = controller.debug ? ` · ${world.settlers.size} Siedler · ${world.wares.size} Waren · ${steps} Ticks/Bild` : "";
      hud.showStats(
        `${Math.round(ticker.FPS)} FPS · Zoom ${camera.zoom.toFixed(2)} · ${visible} Chunks · Spielzeit ${minutes}:${String(seconds).padStart(2, "0")} · Seed ${world.map.seed}${extra}`,
      );
    }
  });
}

start().catch((err) => {
  console.error(err);
  document.body.insertAdjacentHTML(
    "beforeend",
    `<pre style="position:fixed;inset:20px;color:#fff;white-space:pre-wrap">Fehler beim Start:\n${String(err)}</pre>`,
  );
});
