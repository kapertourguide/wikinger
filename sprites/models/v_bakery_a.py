"""Bäckerei A – Haus mit Holzschindeln, runder Lehmofen davor, Brotbrett"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.08, 0.1, 0.56, 0.42, 0.26, SHINGLES, 0.24, walls=LOGS)
    chimney(s, -0.22, 0.2, 0.4, 0.2)
    s.blob(0.24, -0.24, 0.02, 0.16, 0.14, 0.15, CLAY, seg=10, rings=6)
    s.box(0.24, -0.24, 0, 0.3, 0.26, 0.03, STONE)
    s.box(0.34, -0.31, 0.03, 0.06, 0.06, 0.07, WINDOW)
    s.box(0.36, -0.32, 0.04, 0.03, 0.03, 0.04, EMBER)
    s.box(0.0, -0.3, 0, 0.18, 0.08, 0.08, PLANKS)
    for i in range(3):
        s.blob(-0.05 + i * 0.05, -0.3, 0.095, 0.022, 0.018, 0.014, BREAD, seg=7, rings=4)
