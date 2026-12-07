"""Ware Sense – langer Stiel mit gebogenem Blatt."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.01, rot=45):
        s.beam((-0.13, 0, 0.0), (0.1, 0, 0.03), 0.012, PLANKS)
        s.poly([(0.1, 0, 0.03), (0.0, -0.02, 0.07), (-0.05, -0.03, 0.08), (0.02, -0.01, 0.06)], STEEL)
