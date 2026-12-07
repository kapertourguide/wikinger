"""Sägewerk B – Werkstatt mit Vordach über der Sägegrube (große Rahmensäge)"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.1, 0.1, 0.56, 0.42, 0.28, THATCH, 0.24)
    for px in (0.24, 0.42):
        s.box(px, -0.22, 0, 0.04, 0.04, 0.24, BEAM)
    s.beam((0.24, -0.22, 0.24), (0.42, -0.22, 0.24), 0.03, BEAM)
    s.box(0.33, -0.22, 0.0, 0.2, 0.06, 0.13, BEAM)
    s.cylinder((0.22, -0.22, 0.16), (0.46, -0.22, 0.16), 0.045, BARK, seg=9, cap_mat=LOG_END)
    s.box(0.33, -0.22, 0.12, 0.012, 0.012, 0.18, IRON)
    logpile(s, -0.2, -0.26, rows=2, length=0.3, axis="x", n0=3)
    boards(s, 0.42, 0.25, n=7, length=0.22, rot=0)
