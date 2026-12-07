"""Schweinezucht B – langer Stall aus Brettern mit Futtertrog und Schweinen davor"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    hut(s, -0.45, 0.35, 1.3, 0.46, 0.22, THATCH, 0.24, walls=PLANKS, door=False)
    door_at(s, 0.2, 0.35, 0.05)
    s.box(-0.45, -0.05, 0, 0.9, 0.08, 0.05, PLANKS)
    for i, x in enumerate((-0.75, -0.5, -0.25, 0.0)):
        pig(s, x, -0.18, rot=90 + (i % 2) * 20)
    fence(s, [(-1.05, -0.35), (0.2, -0.35)], h=0.07)
