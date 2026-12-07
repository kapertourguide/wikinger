"""Förster A – Blockhütte mit Strohdach, Setzlingsbeet mit Zaun davor"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.04, 0.06, 0.48, 0.36, 0.24, THATCH, 0.22)
    fence(s, [(0.12, -0.18), (0.42, -0.18), (0.42, -0.42), (0.12, -0.42)], h=0.07)
    s.box(0.27, -0.3, 0, 0.26, 0.2, 0.012, DIRT)
    for (x, y) in ((0.2, -0.24), (0.3, -0.24), (0.2, -0.35), (0.3, -0.35), (0.38, -0.3)):
        sapling(s, x, y, 0.1)
    s.beam((0.3, 0.05, 0), (0.33, 0.07, 0.2), 0.015, BEAM)
