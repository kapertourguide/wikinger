"""Ware Säge – Sägeblatt mit Holzgriff."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.0, rot=45):
        s.poly([(-0.1, 0, 0.02), (0.1, 0, 0.015), (0.1, 0, 0.06), (-0.1, 0, 0.075)], STEEL)
        s.box(-0.12, 0, 0.02, 0.04, 0.02, 0.06, PLANKS)
