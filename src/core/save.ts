import type { AiSave } from "./ai/AiPlayer";
import { World, type WorldSave } from "./world/World";

/**
 * Spielstand-Datei. Bei Änderungen am Format SAVE_VERSION erhöhen und in `readSave` umwandeln.
 */
export const SAVE_VERSION = 2;

export interface SaveFile {
  game: "wikinger-siedler";
  version: number;
  savedAt: string;
  /** Kamera und andere Ansichtseinstellungen, damit man dort weiterspielt, wo man war. */
  view?: { x: number; y: number; zoom: number };
  world: WorldSave;
  /** Gedächtnis der KI-Gegner (fehlt in älteren Spielständen: dann denkt die KI neu los). */
  ai?: AiSave;
}

export function writeSave(world: World, view?: SaveFile["view"], ai?: AiSave): string {
  const file: SaveFile = {
    game: "wikinger-siedler",
    version: SAVE_VERSION,
    savedAt: new Date().toISOString(),
    view,
    world: world.toSave(),
    ai,
  };
  return JSON.stringify(file);
}

/** Liest einen Spielstand. Wirft einen Fehler mit verständlicher Meldung, wenn die Datei nicht passt. */
export function readSave(json: string): { world: World; file: SaveFile } {
  let file: SaveFile;
  try {
    file = JSON.parse(json);
  } catch {
    throw new Error("Das ist keine gültige Spielstand-Datei (kein JSON).");
  }
  if (!file || file.game !== "wikinger-siedler") throw new Error("Das ist kein Spielstand von diesem Spiel.");
  if (typeof file.version !== "number" || file.version > SAVE_VERSION) {
    throw new Error(`Spielstand-Version ${file.version} ist neuer als dieses Spiel (${SAVE_VERSION}).`);
  }
  return { world: World.fromSave(file.world), file };
}
