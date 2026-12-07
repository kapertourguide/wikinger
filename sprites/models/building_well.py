"""Brunnen – runder Steinbrunnen mit kleinem Strohdach und Kurbel"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.13), 0.16, STONE, seg=16, caps=False)
    s.cylinder((0, 0, 0.11), (0, 0, 0.115), 0.13, WATER, seg=16)
    for y in (-0.13, 0.13):
        s.box(0, y, 0.1, 0.035, 0.035, 0.25, BEAM)
    s.gable_roof(0, 0, 0.35, 0.22, 0.3, 0.13, THATCH, overhang=0.05, rot=90)
    s.cylinder((0, -0.15, 0.27), (0, 0.15, 0.27), 0.022, BEAM, seg=8)
    s.beam((0, -0.17, 0.27), (0.05, -0.17, 0.22), 0.012, BEAM)
    s.cylinder((0, 0, 0.16), (0, 0, 0.21), 0.03, PLANKS, seg=8)
