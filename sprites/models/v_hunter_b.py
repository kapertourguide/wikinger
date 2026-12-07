"""Jäger B – Hütte mit Grasdach, Felle über einem Balken, Bogenständer"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.06, 0.06, 0.42, 0.32, 0.22, TURF, 0.2)
    s.box(0.1, -0.26, 0, 0.03, 0.03, 0.16, BEAM)
    s.box(0.36, -0.26, 0, 0.03, 0.03, 0.16, BEAM)
    s.beam((0.1, -0.26, 0.15), (0.36, -0.26, 0.15), 0.02, BEAM)
    s.quad((0.12, -0.25, 0.16), (0.24, -0.25, 0.16), (0.24, -0.22, 0.06), (0.12, -0.22, 0.06), FUR)
    s.quad((0.25, -0.27, 0.16), (0.34, -0.27, 0.16), (0.34, -0.3, 0.07), (0.25, -0.3, 0.07), FUR)
    for i in range(2):
        s.beam((0.28, 0.2 - i * 0.04, 0), (0.29, 0.21 - i * 0.04, 0.24), 0.012, BEAM)
