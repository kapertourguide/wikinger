"""Ware Axt – Holzstiel mit Eisenkopf."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.02, rot=45):
        s.beam((-0.11, 0, 0), (0.1, 0, 0.02), 0.016, PLANKS)
        s.box(0.09, 0, -0.02, 0.035, 0.012, 0.07, STEEL)
