"""Eisenschmelze – offener Schmelzofen unter Schindeldach auf Pfosten, Blasebalg"""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("glow", (0.15, 0.04, 0.1)), ("embers", (0.15, 0.04, 0.14))]  # Ofenöffnung: Glut und aufsteigende Funken
SMOKE = [(0.0, 0.04, 0.64)]  # Schornstein oben (Feldeinheiten): hier steigt im Spiel Rauch auf


def build(s, anim, t):
    for px in (-0.24, 0.24):
        for py in (-0.18, 0.26):
            s.box(px, py, 0, 0.045, 0.045, 0.34, BEAM)
    s.gable_roof(0, 0.04, 0.34, 0.52, 0.48, 0.2, SHINGLES, overhang=0.06, thick=0.04)
    s.box(0, 0.04, 0, 0.26, 0.24, 0.2, STONE)
    s.box(0.13, 0.04, 0.06, 0.02, 0.1, 0.08, EMBER)
    chimney(s, 0, 0.04, 0.2, 0.42, w=0.1)
    s.blob(-0.18, -0.08, 0.06, 0.07, 0.04, 0.05, FUR, seg=7, rings=4)
    stone_heap(s, 0.34, -0.24, n=6, r=0.05, seed=2, mat=COAL)
