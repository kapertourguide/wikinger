"""Ware Münzen – zwei Stapel und einzelne Münzen."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    coins(s, -0.03, 0.035, 5, r=0.038, h=0.016)
    coins(s, 0.045, -0.02, 3, r=0.038, h=0.016)
    coins(s, -0.035, -0.05, 1, r=0.038, h=0.016)
