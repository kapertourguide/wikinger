"""Außenposten B – runder Palisadenturm mit Kegeldach aus Stroh"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    import math
    for i in range(18):
        a = 2 * math.pi * i / 18
        x, y = math.cos(a) * 0.2, math.sin(a) * 0.2
        s.cylinder((x, y, 0), (x, y, 0.5 + 0.03 * (i % 2)), 0.032, BARK, seg=6, cap_mat=LOG_END)
    s.cylinder((0, 0, 0.4), (0, 0, 0.5), 0.2, LOGS, seg=14, caps=True)
    s.cone(0, 0, 0.5, 0.29, 0.3, THATCH, seg=14)
    door_at(s, 0.2, 0, 0.0, w=0.1, h=0.17)
    flag(s, 0, 0, 0.78, h=0.28)
