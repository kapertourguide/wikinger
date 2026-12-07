"""Ware Mehl – heller Mehlsack, oben zugebunden."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.blob(0, 0, 0.055, 0.06, 0.055, 0.06, FLOUR, seg=9, rings=6)
    s.cylinder((0, 0, 0.1), (0, 0, 0.13), 0.022, FLOUR, r1=0.03, seg=8)
    s.cylinder((0, 0, 0.105), (0, 0, 0.115), 0.025, BELT, seg=8)
