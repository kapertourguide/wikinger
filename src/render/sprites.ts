import { Assets, type Spritesheet, type Texture } from "pixi.js";
import { setSpriteInfo, type SpriteInfo, type WorkFx } from "./spriteInfo";

/**
 * Lädt die Spritesheets aus public/sprites (erzeugt von sprites/render.py oder blender/render_sprites.py).
 * Welche es gibt, steht in public/sprites/index.json. Fehlt eine Datei, bleibt es beim Platzhalter.
 */
interface FrameData {
  anchor?: { x: number; y: number };
  sourceSize: { w: number; h: number };
  opaque?: { x: number; y: number; w: number; h: number };
}

interface SheetData {
  frames: Record<string, FrameData>;
  animations?: Record<string, string[]>;
  meta?: { scale?: string; smoke?: [number, number][]; fx?: WorkFx[] };
}

class SpriteLibrary implements SpriteInfo {
  private readonly textures = new Map<string, Texture>();
  private readonly tops = new Map<string, number>();
  private readonly anims = new Map<string, string[]>();
  private readonly smokes = new Map<string, [number, number][]>();
  private readonly fxs = new Map<string, WorkFx[]>();

  has(key: string): boolean {
    return this.textures.has(key);
  }

  top(key: string): number {
    return this.tops.get(key) ?? 0;
  }

  animation(sheet: string, name: string): string[] | null {
    return this.anims.get(`${sheet}:${name}`) ?? null;
  }

  smoke(sheet: string): [number, number][] | null {
    return this.smokes.get(sheet) ?? null;
  }

  fx(sheet: string): WorkFx[] | null {
    return this.fxs.get(sheet) ?? null;
  }

  texture(key: string): Texture | null {
    return this.textures.get(key) ?? null;
  }

  async load(base: string = import.meta.env.BASE_URL): Promise<number> {
    let names: string[] = [];
    let textures: string[] = [];
    try {
      const res = await fetch(`${base}sprites/index.json`, { cache: "no-cache" });
      if (!res.ok) return 0;
      const idx = (await res.json()) as { sheets?: string[]; textures?: string[] };
      names = idx.sheets ?? [];
      textures = idx.textures ?? [];
    } catch {
      return 0;
    }
    const texResults = await Promise.allSettled(textures.map((n) => this.loadTexture(base, n)));
    texResults.forEach((r, i) => {
      if (r.status === "rejected") console.warn(`Textur ${textures[i]} nicht geladen:`, r.reason);
    });
    const results = await Promise.allSettled(names.map((n) => this.loadSheet(base, n)));
    results.forEach((r, i) => {
      if (r.status === "rejected") console.warn(`Sprite ${names[i]} nicht geladen:`, r.reason);
    });
    setSpriteInfo(this);
    return results.filter((r) => r.status === "fulfilled").length;
  }

  /** Einzelne, wiederholbare Textur (Gelände): <name>@2x.png, wird über die Fläche gekachelt. */
  private async loadTexture(base: string, name: string): Promise<void> {
    const tex = (await Assets.load(`${base}sprites/${name}@2x.png`)) as Texture;
    const src = tex.source;
    src.style.addressMode = "repeat";
    src.style.mipmapFilter = "linear";
    src.autoGenerateMipmaps = true;
    src.style.update();
    src.updateMipmaps();
    this.textures.set(name, tex);
  }

  private async loadSheet(base: string, name: string): Promise<void> {
    const sheet = (await Assets.load(`${base}sprites/${name}.json`)) as Spritesheet;
    // Verkleinerte Fassungen (Mipmaps): die Sprites liegen in hoher Auflösung vor und flimmern sonst beim Herauszoomen
    const src = sheet.textureSource;
    src.style.mipmapFilter = "linear";
    src.autoGenerateMipmaps = true;
    src.style.update();
    src.updateMipmaps();
    const data = sheet.data as unknown as SheetData;
    const scale = Number(data.meta?.scale ?? 1) || 1;
    for (const [key, tex] of Object.entries(sheet.textures)) {
      const fr = data.frames[key];
      this.textures.set(key, tex);
      if (fr) {
        const ay = fr.anchor?.y ?? 1;
        const topPx = fr.opaque ? fr.opaque.y : 0;
        this.tops.set(key, (ay * fr.sourceSize.h - topPx) / scale);
      }
    }
    for (const [anim, keys] of Object.entries(data.animations ?? {})) this.anims.set(`${name}:${anim}`, keys);
    if (data.meta?.smoke?.length) this.smokes.set(name, data.meta.smoke);
    if (data.meta?.fx?.length) this.fxs.set(name, data.meta.fx);
  }
}

export const sprites = new SpriteLibrary();
