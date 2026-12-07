"""Steinbruch B – Steinhütte mit Strohdach, Haufen gebrochener Steine"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.04, 0.06, 0.44, 0.34, 0.22, THATCH, 0.2, walls=STONE, socket=None, posts=False, gable=STONE)
    stone_heap(s, 0.26, -0.24, n=9, r=0.07, seed=5)
    stone_heap(s, -0.12, -0.3, n=5, r=0.05, seed=9)
    s.beam((0.3, 0.2, 0), (0.33, 0.24, 0.18), 0.015, BEAM)
