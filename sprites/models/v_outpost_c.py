"""Außenposten C – kleines Wachhaus mit Grasdach und hohem Fahnenmast"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    top = hut(s, 0.02, 0.04, 0.4, 0.34, 0.22, TURF, 0.2, socket=STONE)
    window_y(s, -0.05, 0.04 - 0.17, 0.14)
    chimney(s, -0.12, 0.12, 0.3, 0.14)
    flag(s, 0.18, -0.24, 0, h=0.62)
    s.cylinder((0.3, -0.12, 0), (0.3, -0.12, 0.12), 0.03, BARK, seg=7, cap_mat=LOG_END)
