#!/usr/bin/env python3
"""
Bodentexturen für das Gelände: nahtlos wiederholbar, schon in Spielperspektive (Iso 2:1).

    python3 sprites/terrain.py            → public/sprites/terrain_<boden>@2x.webp + Vorschau sprites/preview/terrain_<boden>.png

Eine Textur deckt PERIOD × PERIOD Felder ab (Bildschirm: 128·PERIOD × 64·PERIOD logische Pixel, gespeichert in 2×).
Muster am Boden werden über die Feldkoordinaten erzeugt (liegen also flach), Halme und Wellen im Bild (stehen senkrecht/waagerecht).
Das Spiel tönt jedes Feld zusätzlich nach Hangneigung ab: Mittelwert der Textur = Grundfarbe / TINT_FLAT.
"""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from werkstatt.webp import save_webp  # noqa: E402

OUT = os.path.join(HERE, "..", "public", "sprites")
PREVIEW = os.path.join(HERE, "preview")
PERIOD = 4  # Felder je Texturkachel
RES = 2
W, H = 128 * PERIOD * RES // 2 * 2 // 1, 64 * PERIOD * RES // 2 * 2 // 1  # 1024 × 512
W, H = 64 * 2 * PERIOD * RES // 2, 32 * 2 * PERIOD * RES // 2
TINT_FLAT = 0.78  # Tönung eines ebenen Felds im Spiel (muss zu terrainTint in terrainStyle.ts passen)

# Feldkoordinaten (i, j) jedes Pixels, Periode 1 = PERIOD Felder
sx = (np.arange(W) + 0.5) / RES
sy = (np.arange(H) + 0.5) / RES
SX, SY = np.meshgrid(sx, sy)
I = (SX / 32 + SY / 16) / 2
J = (SY / 16 - SX / 32) / 2
U = (I / PERIOD) % 1.0
V = (J / PERIOD) % 1.0


def rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[k:k + 2], 16) / 255 for k in (0, 2, 4)])


def pnoise(freq, seed):
    """Periodisches Wertrauschen 0..1 mit freq Zellen je Periode (auf den Feldkoordinaten)."""
    rng = np.random.default_rng(seed)
    g = rng.random((freq, freq))
    x, y = U * freq, V * freq
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    fx, fy = x - x0, y - y0
    fx, fy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
    x0 %= freq
    y0 %= freq
    x1, y1 = (x0 + 1) % freq, (y0 + 1) % freq
    a = g[x0, y0] * (1 - fx) + g[x1, y0] * fx
    b = g[x0, y1] * (1 - fx) + g[x1, y1] * fx
    return a * (1 - fy) + b * fy


def fbm(base, octaves, seed):
    tot, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        tot = tot + amp * pnoise(base * 2 ** o, seed + o * 31)
        norm += amp
        amp *= 0.5
    return tot / norm


def mix(a, b, t):
    t = np.clip(t, 0, 1)[..., None]
    return a * (1 - t) + b * t


def strokes(img, n, length, color_fn, seed, tilt=0.25, width=1, horizontal=False, alpha=0.9):
    """Kurze Striche im Bild (Halme, Nadeln, Wellen), nahtlos über die Kachelränder."""
    rng = np.random.default_rng(seed)
    pil = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), "RGB").convert("RGBA")
    layer = Image.new("RGBA", pil.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(n):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        L = rng.uniform(*length)
        if horizontal:
            dx, dy = L, rng.uniform(-0.15, 0.15) * L
        else:
            dx, dy = rng.uniform(-tilt, tilt) * L, -L
        c = color_fn(rng)
        col = tuple(int(v * 255) for v in c) + (int(alpha * 255),)
        for ox in (-W, 0, W):
            for oy in (-H, 0, H):
                d.line([(x + ox, y + oy), (x + ox + dx, y + oy + dy)], fill=col, width=width)
    pil.alpha_composite(layer)
    return np.asarray(pil.convert("RGB")) / 255.0


def dots(img, n, r, color_fn, seed):
    rng = np.random.default_rng(seed)
    pil = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8), "RGB")
    d = ImageDraw.Draw(pil)
    for _ in range(n):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        rr = rng.uniform(*r)
        c = tuple(int(v * 255) for v in color_fn(rng))
        for ox in (-W, 0, W):
            for oy in (-H, 0, H):
                d.ellipse([x + ox - rr, y + oy - rr * 0.55, x + ox + rr, y + oy + rr * 0.55], fill=c)
    return np.asarray(pil) / 255.0


def shade(c, f):
    return np.clip(c * f, 0, 1)


def match_mean(img, target):
    """Mittelwert auf Grundfarbe / TINT_FLAT ziehen, damit das Spiel nach dem Abtönen die gewohnte Farbe zeigt."""
    goal = np.clip(rgb(target) / TINT_FLAT, 0, 1)
    mean = img.reshape(-1, 3).mean(0)
    return np.clip(img * (goal / np.maximum(mean, 1e-3)), 0, 1)


def grass():
    """Wiese: ruhig, damit die Gebäude im Vordergrund stehen (Daniel: zu unruhig). Sanfte große Farbwechsel, wenige weiche Halme."""
    a, b, dark = rgb("#749c40"), rgb("#86aa48"), rgb("#62893a")
    img = mix(a, b, fbm(3, 3, 1) * 1.2 - 0.1)
    img = mix(img, dark, (fbm(8, 2, 2) - 0.6) * 1.5)
    img = img * (0.96 + 0.08 * fbm(32, 2, 3))[..., None]
    img = strokes(img, 2800, (2, 5), lambda r: shade(rgb("#668f38"), r.uniform(0.92, 1.05)), 11, alpha=0.55)
    img = strokes(img, 1800, (2, 4), lambda r: shade(rgb("#93b553"), r.uniform(0.95, 1.05)), 12, alpha=0.5)
    img = dots(img, 18, (1.0, 1.6), lambda r: rgb(["#e8dc84", "#eeeadc"][r.integers(2)]), 13)
    return match_mean(img, "#7a9a45")


def forest():
    a, b, brown = rgb("#52713a"), rgb("#64853e"), rgb("#6a5a38")
    img = mix(a, b, fbm(3, 3, 21))
    img = mix(img, brown, (fbm(6, 3, 22) - 0.52) * 1.6)
    img = img * (0.93 + 0.14 * fbm(32, 2, 23))[..., None]
    img = strokes(img, 2500, (2, 4), lambda r: shade(rgb("#7a5e3a"), r.uniform(0.9, 1.1)), 24, tilt=1.2, alpha=0.5)
    img = strokes(img, 1800, (2, 5), lambda r: shade(rgb("#48682c"), r.uniform(0.9, 1.1)), 25, alpha=0.5)
    img = dots(img, 60, (1.5, 2.6), lambda r: shade(rgb("#46642c"), r.uniform(0.9, 1.1)), 26)
    return match_mean(img, "#5b7f38")


def sand():
    a, b = rgb("#d2bc84"), rgb("#e2d2a0")
    img = mix(a, b, fbm(4, 3, 31))
    ripple = np.sin((I + J * 0.35) * 2 * np.pi * 2 + fbm(4, 2, 32) * 4)  # Riffel im Boden, periodisch über PERIOD
    img = img * (1 + 0.035 * ripple)[..., None]
    img = img * (0.9 + 0.2 * fbm(64, 1, 33))[..., None]
    img = dots(img, 260, (0.8, 1.8), lambda r: shade(rgb("#a89670"), r.uniform(0.8, 1.2)), 34)
    return match_mean(img, "#d4c08a")


def water():
    a, b = rgb("#2b6290"), rgb("#3a78a6")
    img = mix(a, b, fbm(4, 3, 41))
    img = img * (0.94 + 0.12 * fbm(16, 2, 42))[..., None]
    img = strokes(img, 900, (5, 12), lambda r: shade(rgb("#7fb2d6"), r.uniform(0.85, 1.1)), 43, horizontal=True, alpha=0.6)
    img = strokes(img, 700, (4, 9), lambda r: rgb("#24557e"), 44, horizontal=True, alpha=0.5)
    return match_mean(img, "#2f6a94")


def mountain():
    a, b, warm = rgb("#837b6e"), rgb("#a19a8e"), rgb("#8c7c64")
    img = mix(a, b, fbm(4, 4, 51))
    img = mix(img, warm, (fbm(6, 2, 52) - 0.5) * 1.6)
    # Felsplatten: Helligkeit je Platte, feine Fugen dazwischen
    plate = fbm(10, 2, 53)
    img = img * (0.9 + 0.2 * np.round(plate * 5) / 5)[..., None]
    crack = np.abs(fbm(8, 2, 54) - 0.5) < 0.007
    img = img * np.where(crack, 0.72, 1.0)[..., None]
    img = img * (0.9 + 0.2 * fbm(48, 2, 55))[..., None]
    img = dots(img, 380, (0.8, 1.8), lambda r: shade(rgb("#b4ad9f"), r.uniform(0.85, 1.1)), 56)
    img = dots(img, 260, (0.8, 1.6), lambda r: shade(rgb("#5f5a52"), r.uniform(0.85, 1.1)), 58)
    img = dots(img, 80, (1.0, 2.0), lambda r: shade(rgb("#6e8a4a"), r.uniform(0.8, 1.1)), 57)  # Flechten
    return match_mean(img, "#8c8374")


def snow():
    a, b = rgb("#dfe4ea"), rgb("#f3f5f8")
    img = mix(a, b, fbm(4, 3, 61))
    img = img * (0.95 + 0.08 * fbm(24, 2, 62))[..., None]
    img = mix(img, rgb("#c9d3df"), (fbm(8, 2, 63) - 0.6) * 2.5)
    img = dots(img, 200, (0.6, 1.2), lambda r: rgb("#ffffff"), 64)
    return match_mean(img, "#e4e6ea")


def swamp():
    a, b = rgb("#56603c"), rgb("#6d7646")
    img = mix(a, b, fbm(4, 3, 71))
    pud = fbm(6, 3, 72)
    img = mix(img, rgb("#3c5450"), (pud - 0.56) * 6)
    img = mix(img, rgb("#4f6a68"), (pud - 0.62) * 8)
    img = img * (0.88 + 0.24 * fbm(40, 2, 73))[..., None]
    img = strokes(img, 3500, (4, 9), lambda r: shade(rgb("#7a8040"), r.uniform(0.8, 1.2)), 74, tilt=0.15)
    img = strokes(img, 2500, (3, 7), lambda r: shade(rgb("#3e4a26"), r.uniform(0.8, 1.2)), 75, tilt=0.15)
    return match_mean(img, "#5f6a45")


def road():
    """Festgetretener Erdweg (wird im Spiel als breite Linie mit dieser Textur gezeichnet)."""
    a, b = rgb("#8f7048"), rgb("#ad8c5c")
    img = mix(a, b, fbm(8, 3, 81))
    img = img * (0.9 + 0.2 * fbm(48, 2, 82))[..., None]
    img = mix(img, rgb("#7a6a3e"), (fbm(12, 2, 83) - 0.62) * 3)
    img = dots(img, 420, (0.8, 1.8), lambda r: shade(rgb("#c9b48a"), r.uniform(0.85, 1.1)), 84)
    img = dots(img, 260, (0.7, 1.5), lambda r: shade(rgb("#5e4a30"), r.uniform(0.85, 1.1)), 85)
    return match_mean(img, "#9a7a50")


TERRAINS = {"meadow": grass, "forest": forest, "sand": sand, "water": water, "mountain": mountain, "snow": snow, "swamp": swamp, "road": road}


def water_waves():
    """Durchsichtige Lage mit hellen Wellenlichtern; zieht im Spiel über das Wasser (RGBA)."""
    rng = np.random.default_rng(91)
    layer = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    d = ImageDraw.Draw(layer)
    for _ in range(520):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        L = rng.uniform(6, 16)
        a = int(rng.uniform(70, 150))
        col = (220, 236, 248, a)
        for ox in (-W, 0, W):
            for oy in (-H, 0, H):
                # leicht gebogene Welle aus zwei Strichen
                d.line([(x + ox, y + oy), (x + ox + L / 2, y + oy - 0.8), (x + ox + L, y + oy)], fill=col, width=1)
    for _ in range(160):
        x, y = rng.uniform(0, W), rng.uniform(0, H)
        for ox in (-W, 0, W):
            for oy in (-H, 0, H):
                d.ellipse([x + ox - 1, y + oy - 0.6, x + ox + 1, y + oy + 0.6], fill=(255, 255, 255, 140))
    return layer


def preview(name, img):
    """2 × 2 Kacheln mit Feldraster: zeigt Nähte und wie das Muster auf den Rauten wirkt."""
    tile = Image.fromarray((img * 255).astype(np.uint8), "RGB")
    big = Image.new("RGB", (W * 2, H * 2))
    for x in (0, W):
        for y in (0, H):
            big.paste(tile, (x, y))
    d = ImageDraw.Draw(big, "RGBA")
    step_x, step_y = 64 * RES // 2 * 2 // 2 * 1, 32
    for k in range(-40, 40):
        x0 = k * 128
        d.line([(x0, 0), (x0 + 2 * H * 2, H * 2)], fill=(0, 0, 0, 40))
        d.line([(x0, 0), (x0 - 2 * H * 2, H * 2)], fill=(0, 0, 0, 40))
    big = big.crop((0, 0, W * 2, H * 2))
    big.save(os.path.join(PREVIEW, f"terrain_{name}.png"))


def main():
    names = sys.argv[1:] or list(TERRAINS)
    os.makedirs(OUT, exist_ok=True)
    os.makedirs(PREVIEW, exist_ok=True)
    if not sys.argv[1:] or "water_waves" in names:
        save_webp(water_waves(), os.path.join(OUT, "terrain_water_waves@2x.webp"))
        print("terrain_water_waves: RGBA")
        names = [n for n in names if n != "water_waves"]
    for n in names:
        img = TERRAINS[n]()
        save_webp(Image.fromarray((img * 255 + 0.5).astype(np.uint8), "RGB"), os.path.join(OUT, f"terrain_{n}@2x.webp"))
        preview(n, img)
        print(f"terrain_{n}: {W}×{H}, Mittel {np.round(img.reshape(-1, 3).mean(0) * TINT_FLAT, 3)}")
    # Liste der Texturen ins Inhaltsverzeichnis
    idx_path = os.path.join(OUT, "index.json")
    idx = json.load(open(idx_path)) if os.path.exists(idx_path) else {"sheets": []}
    idx["textures"] = sorted(f[:-8] for f in os.listdir(OUT) if f.startswith("terrain_") and f.endswith("@2x.webp"))
    json.dump(idx, open(idx_path, "w"), indent=1)


if __name__ == "__main__":
    main()
