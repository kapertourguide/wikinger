"""Ware Bretter – drei gestapelte Bretter."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    for i in range(3):
        s.box(0, 0, i * 0.018, 0.22, 0.07, 0.016, PLANKS_LIGHT, rot=45 + (i % 2) * 6)
