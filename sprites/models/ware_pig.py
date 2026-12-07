"""Ware Schwein – kleines rosa Schwein."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    pig(s, 0, 0, rot=-15, size=1.3)
