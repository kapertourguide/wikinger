"""Bauernhof A – langes Bauernhaus und Scheune im Winkel, Strohdächer"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    hut(s, -0.4, 0.15, 1.1, 0.5, 0.26, THATCH, 0.3, door=False)
    door_at(s, 0.15, 0.15, 0.05)
    hut(s, -0.7, 0.85, 0.5, 0.7, 0.3, THATCH, 0.3, walls=PLANKS, door=False, ridge="y")
    s.box(-0.44, 0.85, 0.0, 0.02, 0.26, 0.28, DOOR)
    window_y(s, -0.5, 0.15 - 0.25, 0.16)
    window_y(s, -0.2, 0.15 - 0.25, 0.16)
    s.blob(0.05, -0.3, 0.0, 0.14, 0.12, 0.16, HAY, seg=10, rings=6)
