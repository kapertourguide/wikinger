"""Ware Brot – runder Laib mit heller Mehlkruste."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.blob(0, 0, 0.035, 0.075, 0.065, 0.045, BREAD, seg=10, rings=6)
    s.blob(0, 0, 0.06, 0.05, 0.043, 0.022, FLOUR, seg=8, rings=4)
