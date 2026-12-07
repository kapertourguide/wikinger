"""Brunnen B – Ziehbrunnen mit langem Schwengel (Wippe) und Holzkasten"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    s.box(0, 0, 0, 0.26, 0.26, 0.12, PLANKS)
    s.box(0, 0, 0.115, 0.2, 0.2, 0.006, WATER)
    s.box(-0.24, 0.1, 0, 0.04, 0.04, 0.32, BEAM)
    s.beam((-0.42, 0.1, 0.18), (0.06, 0.1, 0.44), 0.025, BEAM)
    s.blob(-0.42, 0.1, 0.17, 0.05, 0.05, 0.05, ROCK, seg=6, rings=4, smooth=False)
    s.beam((0.05, 0.1, 0.43), (0.05, 0.05, 0.2), 0.008, BEAM)
    s.cylinder((0.05, 0.05, 0.15), (0.05, 0.05, 0.2), 0.03, PLANKS, seg=8)
