"""Lagerhaus C – Steinbau mit Holzschindeln, Ladeluke und Seilwinde"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.02, 0.06, 0.66, 0.48, 0.32, SHINGLES, 0.24, walls=STONE, socket=None, posts=False, gable=PLANKS, door=False)
    s.box(0.315, 0.06, 0.0, 0.02, 0.2, 0.22, DOOR)
    s.box(0.32, 0.06, 0.39, 0.02, 0.1, 0.09, DOOR)
    s.beam((0.31, 0.06, 0.52), (0.45, 0.06, 0.52), 0.025, BEAM)
    s.beam((0.44, 0.06, 0.52), (0.44, 0.06, 0.3), 0.006, BEAM)
    crate(s, 0.44, 0.06, 0.0001)
    s.box(0.44, 0.06, 0.24, 0.07, 0.07, 0.06, PLANKS)
    for x, y in ((0.4, -0.22), (0.3, -0.3)):
        crate(s, x, y, 0.09, rot=20)
    barrel(s, 0.15, -0.32)
    window_y(s, -0.12, 0.06 - 0.24, 0.17)
