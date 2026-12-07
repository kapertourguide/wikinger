"""Lagerhaus A – großes Bretterhaus mit Grasdach, Fässer und Säcke vor dem Tor"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.02, 0.06, 0.7, 0.5, 0.28, TURF, 0.26, walls=PLANKS, door=False)
    s.box(0.335, 0.06, 0.05, 0.02, 0.22, 0.22, DOOR)
    s.box(0.345, 0.06, 0.27, 0.025, 0.26, 0.03, BEAM)
    for i, (x, y) in enumerate([(0.42, -0.2), (0.32, -0.3), (0.2, -0.3)]):
        barrel(s, x, y)
    for x, y in ((0.0, -0.3), (-0.1, -0.3), (-0.05, -0.36)):
        sack(s, x, y)
    crate(s, -0.25, -0.3, 0.1, rot=10)
    crate(s, -0.25, -0.3, 0.0001)
