"""Ware Hammer – Stiel mit Eisenkopf."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    with s.at(0, 0, 0.02, rot=45):
        s.beam((-0.1, 0, 0), (0.08, 0, 0.01), 0.016, PLANKS)
        s.box(0.08, 0, -0.01, 0.03, 0.03, 0.06, STEEL)
