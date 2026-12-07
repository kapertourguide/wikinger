"""Eisenschmelze A – Rennofen aus Lehm (Kegel mit Glut) neben einer Hütte, Erz- und Kohlehaufen"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.16, 0.16, 0.42, 0.34, 0.24, SHINGLES, 0.2)
    s.cylinder((0.18, -0.12, 0), (0.18, -0.12, 0.36), 0.14, CLAY, r1=0.07, seg=12)
    s.box(0.27, -0.2, 0.02, 0.06, 0.06, 0.07, WINDOW)
    s.box(0.29, -0.21, 0.03, 0.04, 0.03, 0.05, EMBER)
    s.cylinder((0.18, -0.12, 0.36), (0.18, -0.12, 0.38), 0.05, EMBER, seg=8)
    stone_heap(s, -0.18, -0.26, n=6, r=0.05, seed=4, mat=ORE)
    stone_heap(s, 0.36, 0.14, n=6, r=0.05, seed=7, mat=COAL)
