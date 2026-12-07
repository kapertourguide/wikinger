"""Außenposten – Holzwachturm auf Steinsockel, Plattform mit Brüstung, Fahne in Reichsfarbe"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    s.box(0, 0, 0, 0.36, 0.36, 0.08, STONE)
    for px in (-0.14, 0.14):
        for py in (-0.14, 0.14):
            s.box(px, py, 0.08, 0.05, 0.05, 0.5, BEAM)
    s.beam((-0.14, -0.14, 0.12), (0.14, -0.14, 0.45), 0.025, BEAM)
    s.beam((0.14, -0.14, 0.12), (0.14, 0.14, 0.45), 0.025, BEAM)
    s.box(0, 0, 0.55, 0.42, 0.42, 0.04, PLANKS)
    for sx, sy, w, d in ((0, -0.2, 0.42, 0.03), (0.2, 0, 0.03, 0.42), (0, 0.2, 0.42, 0.03), (-0.2, 0, 0.03, 0.42)):
        s.box(sx, sy, 0.59, w, d, 0.08, LOGS)
    s.hip_roof(0, 0, 0.78, 0.36, 0.36, 0.16, THATCH, ridge=0, overhang=0.06)
    for px in (-0.17, 0.17):
        for py in (-0.17, 0.17):
            s.box(px, py, 0.59, 0.03, 0.03, 0.19, BEAM)
    door_at(s, 0.18, 0, 0.08, w=0.1, h=0.16)
    flag(s, 0, 0, 0.94, h=0.3)
