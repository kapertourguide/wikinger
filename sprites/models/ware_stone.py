"""Ware Stein – behauener Quader."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.box(0, 0, 0, 0.12, 0.1, 0.075, ROCK, rot=45)
    s.box(0.0, 0.0, 0.075, 0.1, 0.08, 0.004, ROCK_LIGHT, rot=45)
