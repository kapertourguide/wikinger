"""Werkzeugmacher C – Werkstatt mit Vordach, großem Schleifstein und Werkbank"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.1, 0.12, 0.52, 0.4, 0.28, SHINGLES, 0.22, walls=PLANKS)
    chimney(s, -0.24, 0.24, 0.42, 0.2)
    s.box(0.0, -0.18, 0.28, 0.5, 0.16, 0.02, SHINGLES)
    for px in (-0.22, 0.22):
        s.box(px, -0.24, 0, 0.03, 0.03, 0.28, BEAM)
    s.cylinder((0.3, -0.26, 0.12), (0.3, -0.2, 0.12), 0.1, STONE, seg=14)
    s.box(0.3, -0.23, 0, 0.04, 0.12, 0.05, BEAM)
    s.box(-0.05, -0.24, 0, 0.26, 0.09, 0.1, PLANKS)
    s.box(-0.1, -0.24, 0.1, 0.06, 0.02, 0.012, IRON)
    s.box(0.0, -0.24, 0.1, 0.04, 0.05, 0.03, IRON)
