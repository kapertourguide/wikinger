"""Ware Eisen – zwei Barren."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    for i, (x, y) in enumerate(((-0.03, 0.03), (0.03, -0.03))):
        s.box(x, y, 0, 0.13, 0.05, 0.035, STEEL, rot=45)
    s.box(0, 0, 0.035, 0.13, 0.05, 0.035, STEEL, rot=45)
