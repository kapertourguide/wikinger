"""Steinbruch – Blockhütte, Schubkarre und gestapelte Steinquader"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    hut(s, -0.06, 0.08, 0.42, 0.32, 0.22, THATCH, 0.2)
    for i, (x, y, z) in enumerate([(0.18, -0.24, 0), (0.3, -0.24, 0), (0.24, -0.24, 0.07), (0.18, -0.34, 0), (0.3, -0.34, 0)]):
        s.box(x, y, z, 0.1, 0.08, 0.07, ROCK)
    s.box(-0.1, -0.3, 0.05, 0.16, 0.1, 0.05, PLANKS)
    s.cylinder((-0.02, -0.35, 0.03), (-0.02, -0.25, 0.03), 0.03, BEAM, seg=8)
    stone_heap(s, -0.1, -0.3, n=3, r=0.03, seed=2)
