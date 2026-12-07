"""Bauernhof – Bauernhaus, Kornspeicher auf Pfählen, Zaun, Heuhaufen auf den hinteren Feldern (belegt 4 Felder)."""
from _palette import *
from _parts import *

PRESET = "large"
ICON = True


def build(s, anim, t):
    hut(s, -0.42, 0.62, 0.9, 0.56, 0.28, THATCH, 0.3)
    for px in (-0.06, 0.18):
        for py in (-0.18, 0.04):
            s.cylinder((px, py, 0), (px, py, 0.14), 0.025, BEAM, seg=6)
            s.blob(px, py, 0.14, 0.045, 0.045, 0.02, STONE, seg=6, rings=3)
    with s.at(0.06, -0.07, 0.16):
        hut(s, 0, 0, 0.3, 0.26, 0.16, THATCH, 0.16, socket=None, walls=PLANKS, door=False)
    fence(s, [(-1.3, -0.4), (-0.3, -0.4), (-0.3, -0.12)], h=0.08)
    # Heuhaufen hinter und neben dem Haus (Felder hinten links)
    for x, y, r in ((-1.12, 0.05, 0.15), (-1.2, 0.42, 0.13), (-0.85, -0.18, 0.12)):
        s.blob(x, y, 0.0, r, r * 0.9, r * 1.45, HAY, seg=10, rings=6)
    sack(s, 0.3, 0.3)
    sack(s, 0.36, 0.22)
