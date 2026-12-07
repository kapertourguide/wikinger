"""Fischer A – Hütte mit Strohdach, Netz auf Trockengestell, Fischkorb"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.06, 0.08, 0.44, 0.32, 0.22, THATCH, 0.2)
    for x in (0.05, 0.4):
        s.box(x, -0.26, 0, 0.025, 0.025, 0.22, BEAM)
    s.beam((0.05, -0.26, 0.21), (0.4, -0.26, 0.21), 0.018, BEAM)
    s.quad((0.06, -0.26, 0.2), (0.39, -0.26, 0.2), (0.39, -0.28, 0.05), (0.06, -0.28, 0.05), NET)
    s.cylinder((0.3, 0.12, 0), (0.3, 0.12, 0.06), 0.05, THATCH, r1=0.06, seg=10)
