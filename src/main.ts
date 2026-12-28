import { Application, Container } from "pixi.js";
import { mapWorldBounds, pickTile, tileCenter } from "./core/iso";
import { AiController } from "./core/ai/AiPlayer";
import { createMatch, type MatchOptions } from "./core/match";
import { readSave, writeSave, type SaveFile } from "./core/save";
import { BALANCE, TERRITORY } from "./core/world/defs";
import { World } from "./core/world/World";
import { GameController } from "./game/GameController";
import { AUTOSAVE_ID, listSlots, loadAuto, migrateSlots, newSlotId, saveAuto, saveSlot, type SlotInfo } from "./game/saveSlots";
import { InputController } from "./input/InputController";
import { Camera } from "./render/Camera";
import { TerrainRenderer } from "./render/TerrainRenderer";
import { TileHighlight } from "./render/TileHighlight";
import { WorldRenderer } from "./render/WorldRenderer";
import { sprites } from "./render/sprites";
import { Hud } from "./ui/Hud";
import { LoadingScreen } from "./ui/LoadingScreen";
import { EconomyWindow } from "./ui/EconomyWindow";
import { NewGameDialog } from "./ui/NewGameDialog";
import { SaveMenu } from "./ui/SaveMenu";
import { VictoryDialog } from "./ui/VictoryDialog";

const SPEEDS = [1, 2, 4];
/** Im Debugmodus zusätzlich schneller vorspulen. */
const DEBUG_SPEEDS = [1, 2, 4, 8, 16];

function seedFromUrl(): number | null {
  const s = new URLSearchParams(location.search).get("seed");
  return s !== null && /^\d+$/.test(s) ? Number(s) : null;
}

const loading = new LoadingScreen();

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

  // Sprites aus public/sprites laden; was fehlt, zeichnet das Spiel als Platzhalter
  const spriteCount = await sprites.load((share) => loading.progress(share));
  if (spriteCount > 0) console.info(`${spriteCount} Spritesheets geladen`);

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

  /** Welt anzeigen: Gelände aufbauen, Kamera setzen (gespeicherte Ansicht oder Langhaus), Seed in die Adresse. */
  const showWorld = (w: World, view?: SaveFile["view"]) => {
    terrain.build(w.map, (x, y) => w.stonesLeft(x, y));
    w.changedTiles.length = 0;
    w.changedHeights.length = 0;
    w.staticDirty = true;
    camera.setBounds(mapWorldBounds(w.map));
    if (view) {
      camera.zoom = view.zoom;
      camera.centerOn(view.x, view.y);
    } else {
      const c = tileCenter(w.map, w.hq.x, w.hq.y);
      camera.zoom = 1.3;
      camera.centerOn(c.x, c.y);
    }
    const url = new URL(location.href);
    url.searchParams.set("seed", String(w.map.seed));
    history.replaceState(null, "", url);
  };

  const createWorld = (opts: MatchOptions) => {
    const w = createMatch(opts);
    showWorld(w);
    return w;
  };

  const randomSeed = () => Math.floor(Math.random() * 1_000_000);
  const urlSeed = seedFromUrl();
  let world = createWorld({ size: 128, seed: urlSeed ?? randomSeed(), opponents: 2, level: "normal" });
  let ai = new AiController(world);
  const controller = new GameController(world, hud, highlight);
  // Debugmodus: Adresse mit ?debug=1 öffnen oder Taste I (wird weiter unten eingeschaltet)
  const debugFromUrl = new URLSearchParams(location.search).has("debug");
  controller.refresh();
  // Nur im Entwicklungsmodus: Zugriff für Tests im Browser (z. B. Feld auswählen in der Handy-Vorschau)
  if (import.meta.env.DEV) (window as unknown as { __game: unknown }).__game = { controller, camera, getWorld: () => world };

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

  // ---------------------------------------------------------------- Speichern und Laden
  const viewState = () => ({ x: camera.x, y: camera.y, zoom: camera.zoom });
  const slotInfo = (id: string, name: string): SlotInfo => ({
    id,
    name,
    savedAt: new Date().toISOString(),
    gameTime: world.time,
    seed: world.map.seed,
  });
  void migrateSlots();
  let autosaveFailed = false;
  const autosave = () => {
    try {
      saveAuto(slotInfo(AUTOSAVE_ID, "Letztes Spiel"), writeSave(world, viewState(), ai.toSave()));
      autosaveFailed = false;
    } catch (e) {
      console.warn("Autosave fehlgeschlagen:", e);
      // Einmal melden, nicht alle 2 Minuten
      if (!autosaveFailed) hud.toast(`Automatisches Speichern geht nicht: ${(e as Error).message}`);
      autosaveFailed = true;
    }
  };
  const loadGame = (json: string) => {
    const { world: loaded, file } = readSave(json); // wirft bei Fehlern, die alte Welt bleibt dann
    world = loaded;
    ai = new AiController(world, file.ai);
    announcedWinner = world.winner;
    showWorld(world, file.view);
    controller.setWorld(world);
    economy.close();
  };
  let menuPaused = false;
  const menu = new SaveMenu({
    save: (name) => saveSlot(slotInfo(newSlotId(), name), writeSave(world, viewState(), ai.toSave())),
    load: loadGame,
    setPaused: (p) => (menuPaused = p),
    toast: (t) => hud.toast(t),
  });
  hud.btnMenu.addEventListener("click", () => menu.toggle());
  const economy = new EconomyWindow(() => world);
  hud.btnEconomy.addEventListener("click", () => economy.toggle());
  const lastAuto = listSlots().find((s) => s.id === AUTOSAVE_ID);

  let started = false;
  const startMatch = (opts: MatchOptions) => {
    if (started && world.time > 60_000) autosave(); // das laufende Spiel bleibt unter „Letztes Spiel“ erhalten
    try {
      world = createWorld(opts);
    } catch (e) {
      hud.toast(e instanceof Error ? e.message : String(e));
      newGame.open(started);
      return;
    }
    started = true;
    ai = new AiController(world);
    announcedWinner = null;
    controller.setWorld(world);
    economy.close();
  };
  const newGame = new NewGameDialog({
    start: startMatch,
    continueLast: lastAuto
      ? () => {
          const json = loadAuto();
          if (!json) return;
          try {
            loadGame(json);
            started = true;
          } catch (e) {
            hud.toast(e instanceof Error ? e.message : String(e));
            newGame.open(false);
          }
        }
      : null,
    setPaused: (p) => (dialogPaused = p),
  });
  let dialogPaused = false;
  const victory = new VictoryDialog({ newGame: () => newGame.open(true), setPaused: (p) => (dialogPaused = p) });
  const newMap = () => newGame.open(started);
  if (urlSeed !== null) started = true; // Entwickeln: mit ?seed= direkt losspielen
  else newGame.open(false);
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

  /**
   * Handy: Liegt das angetippte Feld unter dem Infofeld (Blatt von unten) oder der Hinweisleiste,
   * rückt die Karte sanft nach oben, bis es in der Mitte der freien Fläche darüber steht.
   */
  let panAnim = 0;
  const keepTapVisible = (sx: number, sy: number) => {
    requestAnimationFrame(() => {
      const sheet = [document.getElementById("mode-banner"), document.getElementById("info")]
        .map((el) => el?.getBoundingClientRect())
        .find((r) => r && r.height > 0 && r.top > camera.screenH * 0.3 && r.left < sx && r.right > sx);
      if (!sheet || sy < sheet.top - 28) return;
      const free = sheet.top;
      let left = sy - free * 0.5; // so weit nach oben schieben (Bildschirmpixel)
      cancelAnimationFrame(panAnim);
      let last = performance.now();
      const step = (now: number) => {
        const k = Math.min(1, (now - last) / 60);
        last = now;
        const d = left * Math.min(1, 0.25 * k * 4);
        camera.panBy(0, -d);
        left -= d;
        if (Math.abs(left) > 0.5) panAnim = requestAnimationFrame(step);
      };
      panAnim = requestAnimationFrame(step);
    });
  };

  const tileAtScreen = (sx: number, sy: number) => {
    const p = camera.screenToWorld(sx, sy);
    return pickTile(world.map, p.x, p.y);
  };

  const input = new InputController(app.canvas, camera, {
    // Mit Finger oder Stift gibt es keine Vorschau beim Darüberfahren: Straßen dann erst nach Bestätigung bauen
    onTap: (sx, sy, pointerType) => {
      controller.tap(tileAtScreen(sx, sy), pointerType !== "mouse");
      keepTapVisible(sx, sy);
    },
    onHover: (sx, sy) => controller.hoverTile(sx === null || sy === null ? null : tileAtScreen(sx, sy)),
    onKey: (key) => {
      if (newGame.isOpen || victory.isOpen) {
        if (key === "escape") newGame.isOpen ? newGame.close() : victory.close();
        return;
      }
      if (menu.isOpen) {
        if (key === "escape") menu.close();
        return;
      }
      if (economy.isOpen && key === "escape") {
        economy.close();
        return;
      }
      if (key === "m") menu.open();
      else if (key === "p") economy.toggle();
      else if (key === "g") toggleGrid();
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
  hud.onClose = () => controller.deselect();
  hud.btnModeConfirm.addEventListener("click", () => controller.confirm());

  // ---------------------------------------------------------------- Zurück-Geste auf dem Handy abfangen
  /*
   * Android: Wischen vom Bildschirmrand ist „Zurück“ und schließt die Seite, wenn es keinen
   * Verlauf gibt. Wir legen nach einer Berührung einen Verlaufseintrag an; „Zurück“ landet dann
   * hier: erst Dialog schließen, Straßenbau abbrechen oder Auswahl aufheben, sonst nur ein Hinweis.
   * Ein zweites Zurückwischen direkt danach verlässt das Spiel wie gewohnt. Der Eintrag wird erst
   * bei der nächsten Berührung neu angelegt (Chrome überspringt Einträge ohne Nutzeraktion).
   */
  let backGuard = false;
  const armBackGuard = (e: PointerEvent) => {
    if (backGuard || e.pointerType === "mouse") return;
    history.pushState({ backGuard: true }, "", location.href);
    backGuard = true;
  };
  window.addEventListener("pointerdown", armBackGuard, { capture: true });
  window.addEventListener("popstate", () => {
    if (!backGuard) return;
    backGuard = false;
    if (newGame.isOpen) newGame.close();
    else if (victory.isOpen) victory.close();
    else if (menu.isOpen) menu.close();
    else if (economy.isOpen) economy.close();
    else if (controller.hasSomethingToCancel) controller.key("escape");
    else {
      hud.toast("Nochmal zurückwischen, um das Spiel zu verlassen");
      return;
    }
    // Etwas wurde geschlossen: Schutz gleich wieder aktiv lassen (beim nächsten Tippen neu anlegen)
  });

  // Feste Simulationsschritte, Darstellung dazwischen weich interpoliert
  let accumulator = 0;
  let panelTimer = 0;
  let statsTimer = 0;
  let announcedWinner: number | null = world.winner;
  // Automatisch speichern: alle 2 Minuten echte Zeit, und beim Schließen oder Wegwechseln der Seite
  let lastAutosaveGameTime = world.time;
  setInterval(() => {
    if (world.time !== lastAutosaveGameTime) {
      lastAutosaveGameTime = world.time;
      autosave();
    }
  }, 120_000);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden" && world.time > 0) autosave();
  });
  app.ticker.add((ticker) => {
    const dt = Math.min(ticker.deltaMS, 250);
    if (!paused && !menuPaused && !dialogPaused) accumulator += dt * speeds()[speedIndex];
    let steps = 0;
    while (accumulator >= BALANCE.tickMs && steps < 40) {
      world.tick();
      ai.update(BALANCE.tickMs);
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
    terrain.animate(dt);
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
      const land = `Gebiet ${(world.landShare(0) * 100).toFixed(1)} % von ${TERRITORY.winShare * 100} %`;
      hud.showStats(
        `${land} · ${Math.round(ticker.FPS)} FPS · Zoom ${camera.zoom.toFixed(2)} · ${visible} Chunks · Spielzeit ${minutes}:${String(seconds).padStart(2, "0")} · Seed ${world.map.seed}${extra}`,
      );
      hud.showRealms(world, controller.debug ? (id) => ai.planOf(id) : null);
      if (world.winner !== null && announcedWinner !== world.winner) {
        announcedWinner = world.winner;
        victory.open(world);
      }
    }
  });

  loading.close();
  sprites.preloadIcons();
}

start().catch((err) => {
  console.error(err);
  loading.close();
  document.body.insertAdjacentHTML(
    "beforeend",
    `<pre style="position:fixed;inset:20px;color:#fff;white-space:pre-wrap">Fehler beim Start:\n${String(err)}</pre>`,
  );
});
