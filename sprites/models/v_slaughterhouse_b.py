"""Schlachter B – Blockhaus mit kleinem Schweinepferch und Fässern"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.1, 0.12, 0.52, 0.4, 0.26, THATCH, 0.24)
    fence(s, [(0.08, -0.12), (0.42, -0.12), (0.42, -0.42), (0.08, -0.42), (0.08, -0.12)], h=0.08)
    pig(s, 0.25, -0.26, rot=30)
    barrel(s, -0.2, -0.24)
    barrel(s, -0.1, -0.3)
