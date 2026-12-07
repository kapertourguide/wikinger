"""Ware Getreide – gebundene Garbe."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.16), 0.045, WHEAT, r1=0.06, seg=10)
    s.blob(0, 0, 0.17, 0.065, 0.065, 0.04, WHEAT, seg=8, rings=4, jitter=0.2, seed=3, smooth=False)
    s.cylinder((0, 0, 0.07), (0, 0, 0.085), 0.05, BELT, seg=10)
