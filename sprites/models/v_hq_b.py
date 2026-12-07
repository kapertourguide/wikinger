"""Langhaus B – Langhaus mit Holzschindeln, gekreuzten Giebelbalken und Anbau"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    cx, cy, L, W = -0.45, 0.45, 1.4, 0.7
    s.box(cx, cy, 0, L + 0.06, W + 0.06, 0.06, STONE)
    s.box(cx, cy, 0.06, L, W, 0.32, PLANKS)
    s.gable_roof(cx, cy, 0.38, L, W, 0.4, SHINGLES, gable=PLANKS, overhang=0.08, thick=0.05)
    for ex in (cx - L / 2 - 0.08, cx + L / 2 + 0.08):
        for sgn in (-1, 1):
            s.beam((ex, cy + sgn * 0.12, 0.66), (ex, cy - sgn * 0.12, 0.9), 0.03, BEAM)
    door_at(s, cx + L / 2, cy, 0.06, w=0.18, h=0.24)
    hut(s, -0.2, -0.08, 0.36, 0.3, 0.22, SHINGLES, 0.16, walls=PLANKS, door=False, ridge="y")
    for i in range(4):
        window_y(s, cx - 0.55 + i * 0.3, cy - W / 2, 0.22)
    flag(s, 0.3, -0.3, 0, h=0.72)
