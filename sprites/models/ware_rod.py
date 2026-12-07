"""Ware Angel – langer Stock mit Schnur."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.0, rot=45):
        s.beam((-0.13, 0, 0.01), (0.13, 0, 0.05), 0.01, PLANKS)
        s.beam((0.13, 0, 0.05), (0.1, 0, 0.0), 0.004, NET)
