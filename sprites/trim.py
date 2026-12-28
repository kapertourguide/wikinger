#!/usr/bin/env python3
"""
Schneidet vorhandene Spritesheets in public/sprites/ zu (siehe werkstatt/trim.py). render.py macht das selbst;
nötig ist der Aufruf nur nach einem Render aus Blender (blender/render_sprites.py).

    python3 sprites/trim.py                    alle
    python3 sprites/trim.py building_mill …    einzelne
"""
import argparse
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from werkstatt.trim import trim_sheet  # noqa: E402


def main():
    p = argparse.ArgumentParser()
    p.add_argument("names", nargs="*")
    p.add_argument("--out", default=os.path.join(HERE, "..", "public", "sprites"))
    a = p.parse_args()
    # Icons bleiben, wie sie sind: Die Oberfläche zeigt ihr PNG direkt als Bild
    names = a.names or sorted(f[:-5] for f in os.listdir(a.out) if f.endswith(".json") and f != "index.json")
    before = after = 0
    for n in names:
        if n.endswith("_icon"):
            continue
        b, c = trim_sheet(a.out, n)
        before += b
        after += c
    mb = 4 * 4 / 3 / 2**20  # RGBA mit Mipmaps
    print(f"Grafikspeicher: {before * mb:.0f} MB -> {after * mb:.0f} MB")


if __name__ == "__main__":
    main()
