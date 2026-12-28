#!/usr/bin/env python3
"""Hintergrundszene für die Oberflächen-Entwürfe: ein Stück Dorf aus den echten Spiel-Sprites (Zoom 1,5)."""
import json
import os
import sys

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
sys.path.insert(0, os.path.join(ROOT, "sprites"))
from werkstatt.trim import full_frame  # noqa: E402

SPR = os.path.join(ROOT, "public", "sprites")
OUT = os.path.join(ROOT, "sprites", "ui_out")
Z = 2.2
W, H = 1280, 760
OX, OY = 560, -210
BLUE = (0x2F, 0x6F, 0xD6)

_sheets = {}


def frame(sheet, key=None):
    if sheet not in _sheets:
        data = json.load(open(os.path.join(SPR, sheet + ".json"), encoding="utf-8"))
        _sheets[sheet] = (data, Image.open(os.path.join(SPR, data["meta"]["image"])).convert("RGBA"))
    d, im = _sheets[sheet]
    key = key or next(iter(d["frames"]))
    f = d["frames"][key]
    crop = full_frame(im, f)
    s = Z / 4
    crop = crop.resize((max(1, round(crop.width * s)), max(1, round(crop.height * s))), Image.LANCZOS)
    return crop, f["anchor"]["x"], f["anchor"]["y"]


def tile_xy(c, r):
    return OX + (c - r) * 32 * Z, OY + (c + r) * 16 * Z


def tint(im, rgb):
    a = np.asarray(im).astype(float)
    a[..., :3] *= np.array(rgb) / 255.0
    return Image.fromarray(a.clip(0, 255).astype(np.uint8), "RGBA")


def tiled(tex_name, scale):
    t = Image.open(os.path.join(SPR, tex_name)).convert("RGBA")
    t = t.resize((round(t.width * scale), round(t.height * scale)), Image.LANCZOS)
    out = Image.new("RGBA", (W, H))
    for y in range(0, H, t.height):
        for x in range(0, W, t.width):
            out.paste(t, (x, y))
    return out


def main():
    os.makedirs(OUT, exist_ok=True)
    img = tiled("terrain_meadow@2x.webp", Z / 2)
    a = np.asarray(img).astype(float)
    a[..., :3] *= 0.8  # wie TINT_FLAT im Spiel
    img = Image.fromarray(a.astype(np.uint8), "RGBA")
    # Wege von Flagge zu Flagge
    road = tiled("terrain_road@2x.webp", Z / 2)
    mask = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(mask)
    paths = [[(8, 7), (9, 7), (10, 7), (11, 7), (12, 6)], [(8, 7), (9, 8), (10, 9), (10, 10), (10, 11)],
             [(8, 7), (7, 8), (6, 9), (5, 10)], [(12, 6), (13, 6), (14, 6), (15, 6)]]
    for p in paths:
        pts = [tile_xy(c + 0.5, r + 0.5) for c, r in p]
        d.line(pts, fill=255, width=round(11 * Z), joint="curve")
        for q in pts:
            d.ellipse((q[0] - 5.5 * Z, q[1] - 5.5 * Z, q[0] + 5.5 * Z, q[1] + 5.5 * Z), fill=255)
    img.paste(road, (0, 0), mask)

    objs = []  # (Tiefe, sheet, c, r, key, Spielerfarbe?)
    objs.append((7 + 6, "building_hq", 7, 6, None))
    objs.append((11 + 5, "building_woodcutter", 11, 5, None))
    objs.append((9 + 10, "building_sawmill", 9, 10, None))
    objs.append((4 + 9, "building_well", 4, 9, None))
    for c, r in ((8, 7), (12, 6), (10, 11), (5, 10), (15, 6)):
        objs.append((c + r + 0.9, "flag", c, r, "flag_wave_00"))
    rnd = np.random.default_rng(3)
    trees = [(c, r) for c in range(0, 7) for r in range(10, 22) if c + 10 < r + 6] + \
            [(c, r) for c in range(13, 22) for r in range(-2, 5)] + [(c, r) for c in range(14, 20) for r in range(9, 16)] + \
            [(c, r) for c in range(2, 7) for r in range(1, 6)]
    for c, r in trees:
        if rnd.random() < 0.7:
            objs.append((c + r + 1, rnd.choice(["tree_1", "tree_2", "tree_3"]), c + rnd.uniform(-0.15, 0.15), r + rnd.uniform(-0.15, 0.15), None))
    for c, r in ((11.2, 13.4), (11.8, 13.9), (12.3, 13.1)):
        objs.append((c + r, "sheep", c, r, "sheep_graze_SW_02"))
    for c, r, k in ((9.6, 7.5, "settler_carrier_walk_E_02"), (10.5, 9.4, "settler_carrier_carry_SE_04"), (6.8, 8.6, "settler_carrier_walk_W_05")):
        objs.append((c + r, "settler_carrier", c, r, k))
    objs.sort(key=lambda o: o[0])
    for _, sheet, c, r, key in objs:
        try:
            im, ax, ay = frame(sheet, key)
        except (KeyError, FileNotFoundError):
            continue
        x, y = tile_xy(c + 0.5, r + 0.5)
        img.alpha_composite(im, (round(x - im.width * ax), round(y - im.height * ay)))
        pkey = (key.replace("_00", "_player_00") if key and "flag" in key else (sheet + "_player" if key is None else None))
        if sheet == "settler_carrier":
            pkey = key.rsplit("_", 1)[0] + "_player_" + key.rsplit("_", 1)[1]
        if pkey and pkey in _sheets[sheet][0]["frames"]:
            pim, _, _ = frame(sheet, pkey)
            col = BLUE if sheet != "settler_carrier" else (0xCD, 0xB9, 0x8E)
            img.alpha_composite(tint(pim, col), (round(x - im.width * ax), round(y - im.height * ay)))
    img.convert("RGB").save(os.path.join(OUT, "szene.jpg"), quality=88)
    print("szene.jpg", img.size)


if __name__ == "__main__":
    main()
