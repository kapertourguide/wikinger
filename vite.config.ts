import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vite";

/**
 * Fasst alle Sprite-Beschreibungen (public/sprites/<name>.json) zu einer Datei sprites/pack.json zusammen,
 * damit der Browser beim Start nicht für jedes Spritesheet eine eigene JSON-Datei holt.
 * Im Dev-Server wird sie bei jedem Aufruf frisch gebaut, neu gerenderte Sprites sind also nach dem Neuladen da.
 * Format: siehe SpritePack in src/render/sprites.ts.
 */
function spritePack(): Plugin {
  const dir = join(import.meta.dirname, "public", "sprites");
  const build = (): string => {
    const index = JSON.parse(readFileSync(join(dir, "index.json"), "utf-8")) as { sheets?: string[]; textures?: string[] };
    // Die Prüfsumme kommt an die Bildadresse: So passt nie ein altes Bild aus dem Browser-Cache zu neuen Bildpositionen
    const image = (file: string) => {
      const content = readFileSync(join(dir, file));
      return { file: `${file}?v=${createHash("sha256").update(content).digest("hex").slice(0, 8)}`, bytes: content.length };
    };
    const pack = { sheets: {}, textures: {}, icons: {} } as Record<"sheets" | "textures" | "icons", Record<string, unknown>>;
    for (const name of index.sheets ?? []) {
      const data = JSON.parse(readFileSync(join(dir, `${name}.json`), "utf-8")) as { meta: { image: string } };
      if (!existsSync(join(dir, data.meta.image))) continue; // fehlt das Bild, zeichnet das Spiel den Platzhalter
      if (name.endsWith("_icon")) pack.icons[name] = image(data.meta.image).file;
      else pack.sheets[name] = { ...image(data.meta.image), data };
    }
    for (const name of index.textures ?? []) if (existsSync(join(dir, `${name}@2x.webp`))) pack.textures[name] = image(`${name}@2x.webp`);
    return JSON.stringify(pack);
  };
  return {
    name: "sprite-pack",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.split("?")[0].endsWith("/sprites/pack.json")) return next();
        try {
          const json = build();
          res.setHeader("Content-Type", "application/json");
          res.end(json);
        } catch (e) {
          next(e);
        }
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "sprites/pack.json", source: build() });
    },
  };
}

export default defineConfig({ plugins: [spritePack()] });
