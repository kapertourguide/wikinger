"""Steinbruch A – offener Unterstand mit Strohdach, behauene Blöcke und Steinhaufen"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    for px in (-0.2, 0.2):
        for py in (-0.06, 0.24):
            s.box(px, py, 0, 0.045, 0.045, 0.28, BEAM)
    s.gable_roof(0, 0.09, 0.28, 0.44, 0.34, 0.16, THATCH, overhang=0.06, thick=0.04)
    s.box(0, 0.24, 0, 0.42, 0.03, 0.2, PLANKS)
    block(s, -0.08, 0.1, 0.12, 0.09, 0.08)
    block(s, 0.08, 0.12, 0.1, 0.1, 0.07, rot=15)
    stone_heap(s, 0.2, -0.28, n=8, r=0.06, seed=3)
    block(s, -0.18, -0.26, 0.1, 0.08, 0.07, rot=-20)
    block(s, -0.18, -0.26 + 0.0, 0.07, 0.06, 0.12, rot=-20)
