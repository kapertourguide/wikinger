"""Schweinezucht C – Wohnhaus mit Grasdach und drei kleinen Koben"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    hut(s, -0.6, 0.6, 0.6, 0.5, 0.26, TURF, 0.26)
    for k, x in enumerate((-0.8, -0.45, -0.1)):
        s.box(x, -0.05, 0, 0.3, 0.3, 0.006, DIRT)
        s.box(x, 0.06, 0, 0.3, 0.08, 0.16, PLANKS)
        s.gable_roof(x, 0.08, 0.16, 0.3, 0.12, 0.05, THATCH, overhang=0.02)
        fence(s, [(x - 0.15, 0.02), (x - 0.15, -0.2), (x + 0.15, -0.2), (x + 0.15, 0.02)], h=0.07)
        pig(s, x, -0.08, rot=30 * k)
    barrel(s, 0.25, 0.2)
