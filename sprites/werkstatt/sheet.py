"""Spritesheet (WebP) + JSON im PixiJS-Format, gleich wie blender/render_sprites.py."""
import json
import math
import os

from PIL import Image

from .iso import RES
from .webp import save_webp


def build_sheet(name, frames, preset, animations, out_dir, trim=False):
    h, w = frames[0][1].shape[:2]
    ax = 0.5
    ay = round(1 - preset["anchor_y"] / preset["h"], 4) if "anchor_y" in preset else 0.5
    if trim:
        # Alle Bilder auf den gemeinsamen sichtbaren Bereich zuschneiden, Anker mitführen
        import numpy as np
        a = np.zeros((h, w), bool)
        for _, arr in frames:
            a |= arr[..., 3] > 0
        ys, xs = np.nonzero(a)
        if len(xs):
            x0, x1 = int(max(0, xs.min() - 2)), int(min(w, xs.max() + 3))
            y0, y1 = int(max(0, ys.min() - 2)), int(min(h, ys.max() + 3))
            ax = round((w * 0.5 - x0) / (x1 - x0), 5)
            ay = round((h * ay - y0) / (y1 - y0), 5)
            frames = [(f, arr[y0:y1, x0:x1]) for f, arr in frames]
            h, w = y1 - y0, x1 - x0
    n = len(frames)
    cols = max(1, min(n, 4096 // w))
    rows = math.ceil(n / cols)
    W, H = cols * w, rows * h
    sheet = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    meta = {}
    for k, (fname, arr) in enumerate(frames):
        c, r = k % cols, k // cols
        im = Image.fromarray(arr, "RGBA")
        sheet.paste(im, (c * w, r * h))
        bb = im.getchannel("A").point(lambda a: 255 if a > 40 else 0).getbbox() or (0, 0, w, h)
        meta[fname] = {
            "frame": {"x": c * w, "y": r * h, "w": w, "h": h},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
            "sourceSize": {"w": w, "h": h},
            "anchor": {"x": ax, "y": ay},
            "opaque": {"x": bb[0], "y": bb[1], "w": bb[2] - bb[0], "h": bb[3] - bb[1]},
        }
    os.makedirs(out_dir, exist_ok=True)
    save_webp(sheet, os.path.join(out_dir, name + ".webp"))
    data = {"frames": meta}
    if animations:
        data["animations"] = animations
    data["meta"] = {"app": "sprites/render.py", "image": name + ".webp", "format": "RGBA8888",
                    "size": {"w": W, "h": H}, "scale": str(RES)}
    with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)
    return W, H


def write_index(out_dir):
    """public/sprites/index.json: welche Spritesheets es gibt. Das Spiel lädt genau diese."""
    names = sorted(f[:-5] for f in os.listdir(out_dir) if f.endswith(".json") and f != "index.json")
    textures = sorted(f[:-8] for f in os.listdir(out_dir) if f.startswith("terrain_") and f.endswith("@2x.webp"))
    with open(os.path.join(out_dir, "index.json"), "w", encoding="utf-8") as f:
        json.dump({"sheets": names, "textures": textures}, f, indent=1)
    return names
