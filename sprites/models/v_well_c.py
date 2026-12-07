"""Brunnen C – offener Steinbrunnen mit Holzgalgen, Eimern und Trog"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    s.cylinder((0, 0.02, 0), (0, 0.02, 0.12), 0.15, STONE, seg=14, caps=False)
    s.cylinder((0, 0.02, 0.1), (0, 0.02, 0.105), 0.12, WATER, seg=14)
    s.box(0, -0.13, 0.0, 0.03, 0.03, 0.32, BEAM)
    s.beam((0, -0.13, 0.31), (0, 0.06, 0.31), 0.022, BEAM)
    s.beam((0, 0.03, 0.31), (0, 0.03, 0.2), 0.008, BEAM)
    s.cylinder((0, 0.03, 0.15), (0, 0.03, 0.2), 0.03, PLANKS, seg=8)
    s.box(0.25, -0.12, 0, 0.1, 0.24, 0.06, PLANKS)
    s.box(0.25, -0.12, 0.059, 0.07, 0.2, 0.004, WATER)
    barrel(s, -0.22, -0.18, 0.04, 0.08)
