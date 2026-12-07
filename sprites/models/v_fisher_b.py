"""Fischer B – Hütte mit Grasdach und kieloben liegendem Boot"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.08, 0.1, 0.4, 0.32, 0.22, TURF, 0.2)
    with s.at(0.12, -0.28, 0.0, rot=12):
        s.blob(0, 0, 0.0, 0.26, 0.08, 0.07, PLANKS, seg=10, rings=6)
        s.box(0, 0, 0.0, 0.5, 0.2, 0.0001, PLANKS)
    s.beam((0.28, 0.14, 0), (0.36, 0.16, 0.26), 0.014, BEAM)
