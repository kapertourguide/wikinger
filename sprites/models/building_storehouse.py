"""Lagerhaus – Speicher auf Stelzen mit Strohdach, Leiter und Kisten (etwas größer)"""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True


def build(s, anim, t):
    with s.at(0.02, -0.02, 0, scale=1.2):
        _build(s)


def _build(s):
    for px in (-0.28, 0.0, 0.28):
        for py in (-0.16, 0.24):
            s.cylinder((px, py, 0), (px, py, 0.16), 0.035, BEAM, seg=7)
            s.blob(px, py, 0.16, 0.06, 0.06, 0.025, STONE, seg=7, rings=3)
    s.box(0, 0.04, 0.18, 0.66, 0.46, 0.03, PLANKS)
    with s.at(0, 0, 0.21):
        hut(s, 0, 0.04, 0.6, 0.4, 0.22, THATCH, 0.24, walls=LOGS, socket=None, door=False)
        door_at(s, 0.3, 0.04, 0, w=0.12, h=0.17)
    # Leiter zur Tür
    for dy in (-0.04, 0.04):
        s.beam((0.48, 0.04 + dy, 0), (0.33, 0.04 + dy, 0.22), 0.015, BEAM)
    for k in range(4):
        f = (k + 1) / 5
        s.beam((0.48 - 0.15 * f, -0.0, 0.22 * f), (0.48 - 0.15 * f, 0.08, 0.22 * f), 0.01, BEAM)
    crate(s, 0.15, -0.3, 0.09, rot=15)
    crate(s, 0.02, -0.32, 0.08, rot=-10)
    sack(s, -0.12, -0.3)
