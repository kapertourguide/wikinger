/**
 * Zentrale Maße. Diese Werte müssen zum Blender-Render-Setup passen:
 * 1 Kartenfeld = 64 × 32 Pixel (logisch), gerendert wird in doppelter Auflösung.
 */
export const TILE_WIDTH = 64;
export const TILE_HEIGHT = 32;
export const HALF_W = TILE_WIDTH / 2; // 32
export const HALF_H = TILE_HEIGHT / 2; // 16

/** Pixel, um die ein Eckpunkt pro Höhenstufe nach oben wandert. */
export const HEIGHT_STEP = 8;
export const MAX_HEIGHT = 10;

/**
 * Größte erlaubte Neigung (Höhenunterschied der vier Ecken) je Gebäudegröße.
 * Mittlere und große Gebäude werden vor dem Bau vom Planierer eingeebnet.
 */
export const MAX_SLOPE_LARGE = 2;
export const MAX_SLOPE_MEDIUM = 3;
export const MAX_SLOPE_SMALL = 4;
/** Auf Bergen: bis zu dieser Neigung ist eine Mine möglich. */
export const MAX_SLOPE_MINE = 2;

/** Kantenlänge eines Render-Chunks in Feldern. */
export const CHUNK_SIZE = 16;
