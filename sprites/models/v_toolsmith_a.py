"""Werkzeugmacher A – Schmiede mit offener Front, Esse mit Glut und Amboss"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.12, 0.14, 0.46, 0.36, 0.26, SHINGLES, 0.22)
    chimney(s, -0.2, 0.22, 0.4, 0.2)
    for px in (0.16, 0.4):
        s.box(px, -0.2, 0, 0.035, 0.035, 0.26, BEAM)
    s.box(0.2, -0.06, 0.26, 0.42, 0.36, 0.025, SHINGLES)
    s.box(0.28, 0.08, 0, 0.14, 0.12, 0.12, STONE)
    s.box(0.28, 0.08, 0.12, 0.1, 0.08, 0.01, EMBER)
    s.box(0.28, -0.14, 0, 0.04, 0.04, 0.08, BEAM)
    s.box(0.28, -0.14, 0.08, 0.1, 0.04, 0.035, IRON)
