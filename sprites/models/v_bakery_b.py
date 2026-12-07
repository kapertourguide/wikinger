"""Bäckerei B – Fachwerkhaus mit großem Steinschornstein und Brotregal unter dem Vordach"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.06, 0.08, 0.6, 0.42, 0.28, SHINGLES, 0.24, walls=PLANKS)
    chimney(s, -0.3, 0.24, 0.2, 0.42, w=0.12)
    for px in (-0.24, 0.12):
        s.box(px, -0.24, 0, 0.03, 0.03, 0.22, BEAM)
    s.box(-0.06, -0.2, 0.22, 0.44, 0.12, 0.02, SHINGLES)
    for z in (0.06, 0.13):
        s.box(-0.06, -0.24, z, 0.32, 0.07, 0.012, PLANKS)
        for i in range(5):
            s.blob(-0.18 + i * 0.06, -0.24, z + 0.022, 0.022, 0.02, 0.014, BREAD, seg=7, rings=4)
    sack(s, 0.3, -0.24)
