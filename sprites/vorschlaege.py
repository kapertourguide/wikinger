#!/usr/bin/env python3
"""Vergleichsbilder für Varianten: python3 sprites/vorschlaege.py outpost forester … → preview/vorschlag_<name>.png"""
import json
import os
import sys

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from werkstatt.preview import _ground  # noqa: E402

SRC = os.path.join(HERE, "varianten_out")
BLUE = (47, 111, 214)


def tinted(sheet, frame, tint):
    x, y, w, h = frame["x"], frame["y"], frame["w"], frame["h"]
    im = sheet.crop((x, y, x + w, y + h)).convert("RGBA")
    r, g, b, a = im.split()
    r = r.point(lambda v: v * tint[0] // 255)
    g = g.point(lambda v: v * tint[1] // 255)
    b = b.point(lambda v: v * tint[2] // 255)
    return Image.merge("RGBA", (r, g, b, a))


def cell(name):
    data = json.load(open(os.path.join(SRC, name + ".json")))
    sheet = Image.open(os.path.join(SRC, name + ".png"))
    frames = data["frames"]
    main = frames[name]["frame"]
    anchor = frames[name]["anchor"]["y"]
    w, h = main["w"], main["h"]
    im = sheet.crop((main["x"], main["y"], main["x"] + w, main["y"] + h)).convert("RGBA")
    if name + "_player" in frames:
        im.alpha_composite(tinted(sheet, frames[name + "_player"]["frame"], BLUE))
    scale = int(data.get("meta", {}).get("scale", "2"))
    if scale != 2:
        w, h = w * 2 // scale, h * 2 // scale
        im = im.resize((w, h), Image.LANCZOS)
    pad = 40
    c = Image.new("RGBA", (w + 2 * pad, h + 2 * pad), (0, 0, 0, 0))
    d = ImageDraw.Draw(c)
    cx, cy = c.width // 2, pad + int(h * anchor)
    _ground(d, cx, cy, large=w >= 384, n=4)
    c.alpha_composite(im, (pad, pad))
    bb = im.getbbox()
    crop = c.crop((max(pad + bb[0] - 30, 0), max(pad + bb[1] - 20, 0), min(pad + bb[2] + 30, c.width), min(cy + 50, c.height)))
    return crop


def row(building, zoom=2):
    names = sorted(f[:-5] for f in os.listdir(SRC) if f.startswith(f"v_{building}_") and f.endswith(".json"))
    cells = [cell(n) for n in names]
    hh = max(c.height for c in cells)
    out = Image.new("RGBA", (sum(c.width for c in cells) + 12 * (len(cells) + 1), hh + 30), (50, 56, 44, 255))
    x = 12
    d = ImageDraw.Draw(out)
    for n, c in zip(names, cells):
        out.alpha_composite(c, (x, 26 + hh - c.height))
        d.text((x + 4, 6), n.split("_")[-1].upper(), fill=(255, 240, 200, 255))
        x += c.width + 12
    out = out.resize((out.width * zoom // 2 * 2 // 2, out.height * zoom // 2 * 2 // 2), Image.LANCZOS) if zoom != 2 else out
    return out, names, cells


if __name__ == "__main__":
    for b in sys.argv[1:]:
        img, _, _ = row(b)
        img.save(os.path.join(HERE, "preview", f"vorschlag_{b}.png"))
        print(b, img.size)
