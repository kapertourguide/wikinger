import { Assets, Spritesheet, type SpritesheetData, type Texture } from "pixi.js";
import { setSpriteInfo, type SpriteInfo, type WorkFx } from "./spriteInfo";

/**
 * Lädt die Spritesheets aus public/sprites (erzeugt von sprites/render.py oder blender/render_sprites.py).
 * Welche es gibt, steht in public/sprites/index.json; vite.config.ts fasst alle Beschreibungen zu sprites/pack.json
 * zusammen. Fehlt eine Datei, bleibt es beim Platzhalter.
 */
type FrameData = SpritesheetData["frames"][string] & {
  sourceSize: { w: number; h: number };
  opaque?: { x: number; y: number; w: number; h: number };
};

interface SheetData extends SpritesheetData {
  frames: Record<string, FrameData>;
  animations?: Record<string, string[]>;
  meta: SpritesheetData["meta"] & { smoke?: [number, number][]; fx?: WorkFx[] };
}

/** Bilddatei (mit Prüfsumme in der Adresse) und ihre Größe für die Ladeanzeige. */
interface PackImage {
  file: string;
  bytes: number;
}

/** Inhalt von sprites/pack.json. Icons sind nur Adressen: Die Oberfläche zeigt sie als <img>, nicht als Textur. */
interface SpritePack {
  sheets: Record<string, PackImage & { data: SheetData }>;
  textures: Record<string, PackImage>;
  icons: Record<string, string>;
}

class SpriteLibrary implements SpriteInfo {
  private readonly textures = new Map<string, Texture>();
  private readonly tops = new Map<string, number>();
  private readonly anims = new Map<string, string[]>();
  private readonly smokes = new Map<string, [number, number][]>();
  private readonly fxs = new Map<string, WorkFx[]>();
  private readonly icons = new Map<string, string>();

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

  icon(key: string): string | null {
    return this.icons.get(key) ?? null;
  }

  /** Lädt alles; onProgress bekommt den Anteil der geladenen Bilddaten (0 bis 1). */
  async load(onProgress: (share: number) => void = () => {}, base: string = import.meta.env.BASE_URL): Promise<number> {
    const dir = `${base}sprites/`;
    let pack: SpritePack;
    try {
      const res = await fetch(`${dir}pack.json`, { cache: "no-cache" });
      if (!res.ok) return 0;
      pack = (await res.json()) as SpritePack;
    } catch {
      return 0;
    }
    for (const [name, file] of Object.entries(pack.icons)) this.icons.set(name, dir + file);

    const total = [...Object.values(pack.textures), ...Object.values(pack.sheets)].reduce((sum, i) => sum + i.bytes, 0);
    let done = 0;
    let sheets = 0;
    const track = async (name: string, image: PackImage, job: Promise<void>, isSheet: boolean) => {
      try {
        await job;
        if (isSheet) sheets++;
      } catch (e) {
        console.warn(`Sprite ${name} nicht geladen:`, e);
      }
      done += image.bytes;
      onProgress(done / total);
    };
    await Promise.all([
      ...Object.entries(pack.textures).map(([n, t]) => track(n, t, this.loadTexture(n, dir + t.file), false)),
      ...Object.entries(pack.sheets).map(([n, s]) => track(n, s, this.loadSheet(n, dir + s.file, s.data), true)),
    ]);
    setSpriteInfo(this);
    return sheets;
  }

  /** Icons schon einmal in den Browser-Cache holen, damit Fenster beim ersten Öffnen nicht leer aufgehen. */
  preloadIcons(): void {
    for (const url of this.icons.values()) new Image().src = url;
  }

  /** Einzelne, wiederholbare Textur (Gelände): <name>@2x.webp, wird über die Fläche gekachelt. */
  private async loadTexture(name: string, url: string): Promise<void> {
    const tex = await Assets.load<Texture>(url);
    const src = tex.source;
    src.style.addressMode = "repeat";
    src.style.mipmapFilter = "linear";
    src.autoGenerateMipmaps = true;
    src.style.update();
    src.updateMipmaps();
    this.textures.set(name, tex);
  }

  private async loadSheet(name: string, url: string, data: SheetData): Promise<void> {
    const sheet = new Spritesheet(await Assets.load<Texture>(url), data);
    sheet.parseSync();
    // Verkleinerte Fassungen (Mipmaps): die Sprites liegen in hoher Auflösung vor und flimmern sonst beim Herauszoomen
    const src = sheet.textureSource;
    src.style.mipmapFilter = "linear";
    src.autoGenerateMipmaps = true;
    src.style.update();
    src.updateMipmaps();
    const scale = Number(data.meta.scale ?? 1) || 1;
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
    if (data.meta.smoke?.length) this.smokes.set(name, data.meta.smoke);
    if (data.meta.fx?.length) this.fxs.set(name, data.meta.fx);
  }
}

export const sprites = new SpriteLibrary();
