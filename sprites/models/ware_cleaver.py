"""Ware Beil – kurzer Griff mit breitem Blatt."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.01, rot=45):
        s.beam((-0.09, 0, 0.0), (0.02, 0, 0.0), 0.016, PLANKS)
        s.box(0.06, 0, -0.02, 0.08, 0.01, 0.07, STEEL)
