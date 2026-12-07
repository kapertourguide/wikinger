"""Ware Schaufel – Stiel mit Blatt."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.01, rot=45):
        s.beam((-0.12, 0, 0.01), (0.05, 0, 0.01), 0.015, PLANKS)
        s.poly([(0.05, -0.035, 0.01), (0.13, -0.03, 0.01), (0.14, 0, 0.01), (0.13, 0.03, 0.01), (0.05, 0.035, 0.01)], STEEL)
