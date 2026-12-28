/**
 * Welche Sprites es gibt, ohne PixiJS: Die Formen-Module (worldShapes, objectShapes) fragen hier,
 * ob sie ein Sprite nehmen können oder den Platzhalter zeichnen. Gefüllt wird das von sprites.ts.
 */
export interface SpriteInfo {
  /** Gibt es dieses Bild (Frame-Name, z. B. "building_woodcutter")? */
  has(key: string): boolean;
  /** Oberkante des sichtbaren Inhalts über dem Fußpunkt, in Weltpixeln. */
  top(key: string): number;
  /** Bildnamen einer Animation, z. B. animation("building_mill_sails", "spin"). */
  animation(sheet: string, name: string): string[] | null;
  /** Rauchpunkte eines Spritesheets (Versatz vom Fußpunkt in Weltpixeln), z. B. Schornsteine. */
  smoke(sheet: string): [number, number][] | null;
  /** Arbeitseffekte (Glut, Funken, Staub) als Versatz vom Fußpunkt. */
  fx(sheet: string): WorkFx[] | null;
  /** Bildadresse eines Icons für die Oberfläche, z. B. "ware_log_icon". */
  icon(key: string): string | null;
}

const NONE: SpriteInfo = { has: () => false, top: () => 0, animation: () => null, smoke: () => null, fx: () => null, icon: () => null };

export let spriteInfo: SpriteInfo = NONE;

export function setSpriteInfo(info: SpriteInfo): void {
  spriteInfo = info;
}

/** Bild einer Animation passend zur Zeit (ms), oder null, wenn es sie nicht gibt. */
export function animFrame(sheet: string, name: string, time: number, frameMs: number): string | null {
  const frames = spriteInfo.animation(sheet, name);
  if (!frames || frames.length === 0) return null;
  return frames[Math.floor(time / frameMs) % frames.length];
}

/** Arbeitseffekt eines Gebäudes: Art und Versatz vom Fußpunkt (logische Pixel). */
export interface WorkFx {
  t: "glow" | "embers" | "sparks" | "sawdust" | "flour";
  x: number;
  y: number;
}
