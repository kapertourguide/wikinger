"""Sägewerk – offene Halle mit Strohdach, Sägebock mit Stamm, Stammlager und Bretter (höher)"""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("sawdust", (0.31, -0.02, 0.15))]  # Sägebock: Späne


def build(s, anim, t):
    hut(s, -0.12, 0.12, 0.5, 0.4, 0.34, THATCH, 0.3, door=True)
    for px in (0.2, 0.42):
        for py in (-0.08, 0.3):
            s.box(px, py, 0, 0.04, 0.04, 0.32, BEAM)
    s.gable_roof(0.31, 0.11, 0.32, 0.22, 0.38, 0.16, THATCH, overhang=0.04, rot=0)
    s.box(0.31, 0.1, 0.0, 0.05, 0.3, 0.1, BEAM)
    s.cylinder((0.31, -0.06, 0.13), (0.31, 0.28, 0.13), 0.04, BARK, seg=9, cap_mat=LOG_END)
    logpile(s, -0.12, -0.24, rows=3, length=0.32, axis="x", n0=4)
    boards(s, 0.28, -0.3, n=6, length=0.24, rot=-45)
