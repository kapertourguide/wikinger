"""Bauernhof C – Bauernhaus mit Grasdach, Heuhaufen und Leiterwagen"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    hut(s, -0.5, 0.5, 1.0, 0.56, 0.28, TURF, 0.3)
    for x, y in ((-0.6, -0.15), (-0.32, -0.25)):
        s.blob(x, y, 0.0, 0.13, 0.12, 0.2, HAY, seg=10, rings=6)
    with s.at(0.12, -0.18, 0, rot=-30):
        s.box(0, 0, 0.08, 0.3, 0.16, 0.03, PLANKS)
        for sy in (-0.08, 0.08):
            s.box(0, sy, 0.1, 0.3, 0.012, 0.06, PLANKS)
        for wx in (-0.1, 0.1):
            for wy in (-0.09, 0.09):
                s.cylinder((wx, wy, 0.06), (wx, wy * 1.2, 0.06), 0.06, PLANKS, seg=10)
        s.blob(0, 0, 0.12, 0.12, 0.07, 0.06, HAY, seg=8, rings=5)
        s.beam((0.15, 0, 0.09), (0.35, 0, 0.05), 0.02, BEAM)
