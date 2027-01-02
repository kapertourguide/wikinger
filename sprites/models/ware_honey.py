"""Ware Honig – Tontopf, randvoll mit Honig, mit Honiglöffel."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.blob(0, 0, 0.05, 0.062, 0.062, 0.052, CLAY, seg=12, rings=7)
    s.cylinder((0, 0, 0.085), (0, 0, 0.11), 0.048, CLAY, r1=0.055, seg=12)
    s.cylinder((0, 0, 0.1), (0, 0, 0.114), 0.046, HONEY, seg=12)
    s.blob(0.03, -0.045, 0.075, 0.014, 0.012, 0.035, HONEY, seg=7, rings=5)
    s.beam((0.0, 0.0, 0.1), (-0.03, 0.03, 0.18), 0.012, PLANKS_LIGHT)
