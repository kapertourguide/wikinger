"""Vorschau zum Prüfen: Sprite auf Wiesenfeldern mit Raster, in Render-Größe (2×) und Spielgröße (1×)."""
from PIL import Image, ImageDraw

MEADOW = (122, 154, 69)
GRID = (96, 124, 52)
BACK_TILES = [(-64, -32), (0, -64), (64, -32)]  # Felder hinter einem großen Gebäude (2×)


def _ground(draw, cx, cy, large=False, n=3):
    for i in range(-n, n + 1):
        for j in range(-n, n + 1):
            x, y = cx + (i - j) * 64, cy + (i + j) * 32
            shade = 1 + ((i * 7 + j * 13) % 5 - 2) * 0.015
            col = tuple(int(c * shade) for c in MEADOW)
            if large and (x - cx, y - cy) in BACK_TILES:
                col = (170, 150, 80)
            draw.polygon([(x, y - 32), (x + 64, y), (x, y + 32), (x - 64, y)], fill=col, outline=GRID)


def _to2x(frames):
    """Vorschau rechnet in 2× (Feld = 128 px breit): höher aufgelöste Bilder verkleinern."""
    from .iso import RES
    if RES == 2:
        return frames
    out = []
    for name, arr in frames:
        im = Image.fromarray(arr, "RGBA")
        im = im.resize((im.width * 2 // RES, im.height * 2 // RES), Image.LANCZOS)
        import numpy as np
        out.append((name, np.asarray(im)))
    return out


def make_preview(frames, preset, path, large=False, limit=24):
    frames = _to2x(frames)
    if preset.get("topdown"):
        tiles = [Image.fromarray(a, "RGBA") for _, a in frames[:limit]]
        out = Image.new("RGBA", (len(tiles) * 2 * 256 + 20, 2 * 256 + 20), (40, 40, 40, 255))
        for k, t in enumerate(tiles):
            for dx in (0, 1):
                for dy in (0, 1):
                    out.paste(t, (10 + k * 512 + dx * 256, 10 + dy * 256))
        out.save(path)
        return
    w, h = preset["w"], preset["h"]
    ay = preset.get("anchor_y", h // 2)
    pad = 48
    cw, ch = w + 2 * pad, h + 2 * pad
    sel = [f for f in frames if not f[0].endswith("_player")][:limit]
    cols = min(len(sel), 8)
    rows = (len(sel) + cols - 1) // cols
    small_h = ch // 2 + 10
    out = Image.new("RGBA", (cols * cw, rows * ch + small_h), (60, 66, 50, 255))
    for k, (name, arr) in enumerate(sel):
        cell = Image.new("RGBA", (cw, ch), (0, 0, 0, 0))
        d = ImageDraw.Draw(cell)
        cx, cy = cw // 2, pad + h - ay
        _ground(d, cx, cy, large)
        spr = Image.fromarray(arr, "RGBA")
        cell.alpha_composite(spr, (pad, pad))
        d.rectangle([pad, pad, pad + w - 1, pad + h - 1], outline=(255, 255, 255, 60))
        d.text((4, ch - 14), name[-28:], fill=(255, 255, 255, 255))
        out.alpha_composite(cell, ((k % cols) * cw, (k // cols) * ch))
        if k < cols:
            small = cell.resize((cw // 2, ch // 2), Image.LANCZOS)
            out.alpha_composite(small, ((k % cols) * cw + cw // 4, rows * ch + 5))
    out.save(path)


def make_zoom(frames, path, factor=4, limit=6):
    """Erste Bilder vergrößert auf Wiesengrün, zum Prüfen von Details."""
    crops = []
    for name, arr in [f for f in frames if not f[0].endswith("_player")][:limit]:
        im = Image.fromarray(arr, "RGBA")
        bb = im.getbbox()
        if not bb:
            continue
        bg = Image.new("RGBA", im.size, MEADOW + (255,))
        bg.alpha_composite(im)
        bg = bg.crop((max(bb[0] - 6, 0), max(bb[1] - 6, 0), min(bb[2] + 6, im.width), min(bb[3] + 6, im.height)))
        crops.append(bg.resize((bg.width * factor, bg.height * factor), Image.NEAREST))
    if not crops:
        return
    out = Image.new("RGBA", (sum(c.width for c in crops) + 8 * len(crops), max(c.height for c in crops)), (40, 40, 40, 255))
    x = 0
    for c in crops:
        out.paste(c, (x, 0))
        x += c.width + 8
    out.save(path)
