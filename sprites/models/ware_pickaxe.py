"""Ware Spitzhacke – Stiel mit gebogenem Eisenkopf."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.02, rot=45):
        s.beam((-0.11, 0, 0), (0.08, 0, 0.01), 0.016, PLANKS)
        s.beam((0.08, 0, -0.06), (0.08, 0, 0.07), 0.014, STEEL)
