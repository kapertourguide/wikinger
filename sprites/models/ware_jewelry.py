"""Ware Schmuck – Armreif mit rotem Edelstein."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    ring(s, 0, 0, 0.065, 0.055, 0.015, GOLD, seg=14, tilt=90, rot=45)
    s.blob(0, 0, 0.13, 0.027, 0.027, 0.025, GEM, seg=7, rings=4, smooth=False)
