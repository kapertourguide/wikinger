"""Ware Bogen – gespannter Holzbogen."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    import math
    with s.at(0, 0, 0.01, rot=45):
        pts = [(-0.12 + 0.24 * i / 8, 0, 0.01 + 0.07 * math.sin(math.pi * i / 8)) for i in range(9)]
        for a, b in zip(pts, pts[1:]):
            s.beam(a, b, 0.012, PLANKS)
        s.beam(pts[0], pts[-1], 0.004, NET)
