"""Förster B – Rundhütte mit Kegeldach, Setzlinge in Reihen"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    s.cylinder((0, 0.06, 0), (0, 0.06, 0.22), 0.24, LOGS, seg=14, caps=True)
    s.cone(0, 0.06, 0.22, 0.32, 0.32, THATCH, seg=14)
    door_at(s, 0.24, 0.06, 0, w=0.1, h=0.17)
    for i in range(4):
        for j in range(2):
            sapling(s, -0.25 + i * 0.1, -0.3 - j * 0.1, 0.09 + 0.02 * ((i + j) % 2))
