"""Bäckerei C – Steinhaus mit angebautem Kuppelofen und Holzvorrat"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.1, 0.1, 0.5, 0.42, 0.28, SHINGLES, 0.22, walls=STONE, socket=None, posts=False, gable=PLANKS)
    s.blob(0.0, -0.18, 0.0, 0.2, 0.14, 0.2, CLAY, seg=12, rings=7)
    chimney(s, 0.05, -0.2, 0.15, 0.14, w=0.06)
    s.box(0.12, -0.26, 0.02, 0.07, 0.05, 0.07, WINDOW)
    s.box(0.14, -0.27, 0.03, 0.04, 0.03, 0.04, EMBER)
    logpile(s, 0.3, -0.18, rows=2, length=0.14, axis="y", n0=3)
