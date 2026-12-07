"""Langhaus A – klassisches Wikinger-Langhaus mit Grasdach, Drachenkopf am First, Fahne"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    cx, cy, L, W = -0.42, 0.42, 1.5, 0.74
    s.box(cx, cy, 0, L + 0.06, W + 0.06, 0.06, STONE)
    s.box(cx, cy, 0.06, L, W, 0.3, LOGS)
    s.hip_roof(cx, cy, 0.36, L, W, 0.42, TURF, ridge=0.7, overhang=0.1)
    # Giebelfront mit Tür (+X)
    fx = cx + L / 2
    door_at(s, fx, cy, 0.06, w=0.18, h=0.24)
    for dy in (-0.2, 0.2):
        s.box(fx + 0.01, cy + dy, 0.06, 0.03, 0.04, 0.3, BEAM)
    # Drachenkopf am Firstende
    r_end = (cx + L / 2 * 0.7, cy, 0.78)
    s.beam(r_end, (r_end[0] + 0.12, cy, 0.9), 0.04, BEAM)
    s.beam((r_end[0] + 0.12, cy, 0.9), (r_end[0] + 0.2, cy, 0.88), 0.035, PAINT_RED)
    for i in range(4):
        window_y(s, cx - 0.5 + i * 0.32, cy - W / 2, 0.2)
    flag(s, fx + 0.12, cy - 0.42, 0, h=0.7)
    barrel(s, fx + 0.1, cy + 0.36)
