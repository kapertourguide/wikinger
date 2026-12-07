"""Werkzeugmacher B – Haus mit Schornstein und Werkzeugwand (Äxte, Sensen) an der Seite"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.06, 0.1, 0.58, 0.42, 0.28, SHINGLES, 0.24)
    chimney(s, -0.26, 0.22, 0.42, 0.2)
    y = 0.1 - 0.21 - 0.03
    s.box(-0.06, y, 0.06, 0.4, 0.015, 0.2, PLANKS)
    for i in range(5):
        x = -0.22 + i * 0.08
        s.beam((x, y - 0.012, 0.08), (x, y - 0.012, 0.22), 0.012, BEAM)
        s.box(x + 0.02, y - 0.015, 0.19, 0.04, 0.01, 0.03, IRON)
    s.box(0.36, -0.22, 0, 0.04, 0.04, 0.08, BEAM)
    s.box(0.36, -0.22, 0.08, 0.1, 0.04, 0.035, IRON)
