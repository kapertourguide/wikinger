"""Ware Nudelholz – Rolle mit zwei Griffen."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.03, rot=45):
        s.cylinder((-0.07, 0, 0), (0.07, 0, 0), 0.028, PLANKS_LIGHT, seg=10)
        for sx in (-1, 1):
            s.cylinder((sx * 0.07, 0, 0), (sx * 0.11, 0, 0), 0.01, PLANKS, seg=6)
