"""Schlachter – Haus mit Vordach, hängende Fleischstücke, Hackklotz"""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True


def build(s, anim, t):
    hut(s, -0.06, 0.1, 0.56, 0.42, 0.26, THATCH, 0.24)
    for px in (-0.2, 0.2):
        s.box(px, -0.24, 0, 0.03, 0.03, 0.26, BEAM)
    s.box(0.0, -0.18, 0.26, 0.5, 0.16, 0.02, THATCH)
    s.beam((-0.2, -0.24, 0.24), (0.2, -0.24, 0.24), 0.02, BEAM)
    for i in range(3):
        x = -0.12 + i * 0.12
        s.beam((x, -0.24, 0.24), (x, -0.24, 0.2), 0.006, BEAM)
        s.blob(x, -0.24, 0.13, 0.035, 0.025, 0.07, MEAT, seg=7, rings=5)
    s.cylinder((0.32, -0.12, 0), (0.32, -0.12, 0.1), 0.06, BARK, seg=10, cap_mat=LOG_END)
