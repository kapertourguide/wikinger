"""Ware Fleisch – Schinken mit Knochen."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    with s.at(0, 0, 0.04, rot=45):
        s.blob(-0.02, 0, 0, 0.07, 0.05, 0.045, MEAT, seg=8, rings=5)
        s.cylinder((0.04, 0, 0.0), (0.1, 0, 0.0), 0.012, BONE, seg=6)
        s.blob(0.1, 0, 0, 0.018, 0.018, 0.018, BONE, seg=6, rings=4)
