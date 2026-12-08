"""Bäckerei – Haus mit Holzschindeln und Schornstein, Lehmofen in der linken Ecke, Brotauslage vor dem Haus."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("glow", (-0.17, -0.34, 0.06))]  # Ofenloch: Glut flackert
SMOKE = [(-0.1, 0.24, 0.62)]  # Schornstein oben (Feldeinheiten): hier steigt im Spiel Rauch auf


def build(s, anim, t):
    hut(s, 0.04, 0.14, 0.54, 0.42, 0.26, SHINGLES, 0.24, walls=LOGS)
    chimney(s, -0.1, 0.24, 0.4, 0.2)
    # Ofen in der linken Ecke
    s.box(-0.3, -0.26, 0, 0.3, 0.26, 0.03, STONE)
    s.blob(-0.3, -0.26, 0.02, 0.15, 0.13, 0.15, CLAY, seg=10, rings=6)
    s.box(-0.2, -0.32, 0.03, 0.06, 0.06, 0.07, WINDOW)
    s.box(-0.18, -0.33, 0.04, 0.03, 0.03, 0.04, EMBER)
    logpile(s, -0.36, 0.08, rows=2, length=0.12, axis="y", n0=3)
    # Brotauslage vor dem Haus (vorne rechts, neben der Tür)
    with s.at(0.36, -0.22, 0, rot=-45):
        for lx in (-0.12, 0.12):
            for ly in (-0.04, 0.04):
                s.box(lx, ly, 0, 0.02, 0.02, 0.09, BEAM)
        s.box(0, 0, 0.09, 0.3, 0.12, 0.02, PLANKS)
        for i in range(5):
            s.blob(-0.1 + i * 0.05, 0, 0.125, 0.022, 0.02, 0.016, BREAD, seg=7, rings=4)
        for z in (0.05,):
            s.box(0, 0, z, 0.26, 0.1, 0.012, PLANKS)
