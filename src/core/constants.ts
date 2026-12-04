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

/** Kantenlänge eines Render-Chunks in Feldern. */
export const CHUNK_SIZE = 16;
