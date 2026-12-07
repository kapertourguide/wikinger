"""Ware Fisch – zwei silbrige Fische."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    for k, (x, y) in enumerate(((-0.02, 0.03), (0.03, -0.02))):
        with s.at(x, y, 0.025 + k * 0.03, rot=45 + k * 20):
            s.blob(0, 0, 0, 0.09, 0.025, 0.025, SILVER, seg=8, rings=4)
            s.tri((0.08, 0, 0), (0.13, 0, 0.03), (0.13, 0, -0.03), SILVER)
