"""Getreidefeld (frisch gesät) – Ackererde mit Furchen und kleinen Keimlingen, füllt das Feld."""
from _palette import SOIL, SPROUT

PRESET = "object"
ROWS = 7


def build(s, anim, t):
    s.box(0, 0, 0, 0.92, 0.92, 0.008, SOIL)
    for i in range(ROWS):
        y = -0.39 + i * 0.13
        s.box(0, y, 0.008, 0.86, 0.04, 0.012, SOIL)
        for j in range(9):
            x = -0.38 + j * 0.095 + (i % 2) * 0.04
            s.cylinder((x, y, 0.02), (x, y, 0.045), 0.012, SPROUT, r1=0.0, seg=5, smooth=False)
