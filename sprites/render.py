#!/usr/bin/env python3
"""
Rendert Modelle aus sprites/models/<name>.py zu Spritesheets in public/sprites/ und Vorschauen in sprites/preview/.

    python3 sprites/render.py tree_1 building_woodcutter
    python3 sprites/render.py --all
    python3 sprites/render.py tree_1 --fast      (ohne Supersampling, zum schnellen Ausprobieren)
"""
import argparse
import importlib.util
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
sys.path.insert(0, os.path.join(HERE, "models"))

from werkstatt import iso  # noqa: E402
from werkstatt.iso import DIRECTIONS, PRESETS, Scene, facing_angle, render, screen_offset  # noqa: E402
import json  # noqa: E402
from werkstatt.preview import make_preview, make_zoom  # noqa: E402
from werkstatt.sheet import build_sheet, write_index  # noqa: E402
from werkstatt.trim import trim_sheet  # noqa: E402

OUT = os.path.join(HERE, "..", "public", "sprites")
PREVIEW = os.path.join(HERE, "preview")


def load_model(name):
    path = os.path.join(HERE, "models", name + ".py")
    spec = importlib.util.spec_from_file_location(f"models.{name}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def rotate_icon(arr, degrees):
    """Icon schräg stellen (lange, flache Dinge wie Werkzeuge füllen das Quadrat dann besser) und wieder einpassen."""
    import numpy as np
    from PIL import Image
    h, w = arr.shape[:2]
    im = Image.fromarray(arr, "RGBA").rotate(degrees, resample=Image.BICUBIC, expand=True)
    bb = im.getbbox()
    im = im.crop(bb)
    side = int(max(im.size) * 1.08)
    sq = Image.new("RGBA", (side, side), (0, 0, 0, 0))
    sq.paste(im, ((side - im.width) // 2, (side - im.height) // 2))
    return np.asarray(sq.resize((w, h), Image.LANCZOS))


def render_model(name, out_dir, preview=True):
    t0 = time.time()
    mod = load_model(name)
    preset = dict(PRESETS[getattr(mod, "PRESET", "object")])
    preset.update(getattr(mod, "PRESET_OVERRIDE", {}))
    dirs = DIRECTIONS[str(getattr(mod, "DIRS", "1"))]
    anims = getattr(mod, "ANIMS", {"": 1})
    frames, animations, warnings = [], {}, set()
    for dir_name, vec in dirs:
        phi = facing_angle(vec)
        for anim, count in anims.items():
            keys, pkeys = [], []
            for i in range(count):
                s = Scene()
                mod.build(s, anim, i / count if count > 1 else 0.0)
                main, player, warn = render(s, preset, phi)
                warnings.update(warn)
                label = "_".join(x for x in (anim, dir_name) if x)
                idx = f"_{i:02d}" if count > 1 else ""
                fname = name + (f"_{label}" if label else "") + idx
                frames.append((fname, main))
                keys.append(fname)
                if player is not None:
                    pname = name + "_" + "_".join(x for x in (anim, dir_name, "player") if x) + idx
                    frames.append((pname, player))
                    pkeys.append(pname)
            if count > 1:
                animations[label or "default"] = keys
                if pkeys:
                    animations["_".join(x for x in (label, "player") if x)] = pkeys
    W, H = build_sheet(name, frames, preset, animations, out_dir, trim=getattr(mod, "TRIM", False))
    trim_sheet(out_dir, name)
    smoke = getattr(mod, "SMOKE", None)
    fx = getattr(mod, "FX", None)
    if smoke or fx:
        # Rauch- und Effektpunkte ins JSON: Versatz vom Fußpunkt in logischen Pixeln
        path = os.path.join(out_dir, name + ".json")
        data = json.load(open(path, encoding="utf-8"))
        if smoke:
            data["meta"]["smoke"] = [screen_offset(p) for p in smoke]
        if fx:
            data["meta"]["fx"] = [{"t": t, "x": screen_offset(p)[0], "y": screen_offset(p)[1]} for t, p in fx]
        json.dump(data, open(path, "w", encoding="utf-8"), indent=1)
    if getattr(mod, "ICON", False):
        s = Scene()
        first = next(iter(anims))
        # Ein Modell kann für das Icon eine eigene Fassung bauen (z. B. Mühle mit Flügeln)
        getattr(mod, "build_icon", mod.build)(s, first, 0.0)
        icon, _, _ = render(s, PRESETS["icon"], facing_angle(dirs[0][1]), shadow=False)
        if getattr(mod, "ICON_ROTATE", 0):
            icon = rotate_icon(icon, mod.ICON_ROTATE)
        build_sheet(name + "_icon", [(name + "_icon", icon)], PRESETS["icon"], {}, out_dir)
    if preview:
        os.makedirs(PREVIEW, exist_ok=True)
        make_preview(frames, preset, os.path.join(PREVIEW, name + ".png"),
                     large=getattr(mod, "PRESET", "") == "large")
        if not preset.get("topdown"):
            make_zoom(frames, os.path.join(PREVIEW, name + "_zoom.png"))
    msg = f"{name}: {len(frames)} Bilder, Blatt {W}×{H}, {time.time() - t0:.1f} s"
    if warnings:
        msg += "  WARNUNG: " + "; ".join(sorted(warnings))
    print(msg, flush=True)


def main():
    p = argparse.ArgumentParser()
    p.add_argument("names", nargs="*")
    p.add_argument("--all", action="store_true")
    p.add_argument("--fast", action="store_true", help="ohne Supersampling (schneller, gröbere Kanten)")
    p.add_argument("--no-preview", action="store_true")
    p.add_argument("--out", default=OUT)
    a = p.parse_args()
    if a.fast:
        iso.SS = 1
    names = a.names
    if a.all:
        names = sorted(f[:-3] for f in os.listdir(os.path.join(HERE, "models")) if f.endswith(".py") and not f.startswith(("_", "v_")))
    if not names:
        p.error("Modellnamen angeben oder --all")
    for n in names:
        render_model(n, os.path.abspath(a.out), not a.no_preview)
    print(f"index.json: {len(write_index(os.path.abspath(a.out)))} Spritesheets")


if __name__ == "__main__":
    main()
