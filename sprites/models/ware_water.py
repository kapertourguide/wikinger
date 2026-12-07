"""Ware Wasser – Holzeimer mit Wasser."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.1), 0.045, PLANKS, r1=0.055, seg=10, caps=True)
    s.cylinder((0, 0, 0.09), (0, 0, 0.095), 0.05, WATER, seg=10)
    for z in (0.02, 0.075):
        s.cylinder((0, 0, z), (0, 0, z + 0.01), 0.05 + z * 0.1, IRON, seg=10, caps=False)
    s.beam((-0.055, 0, 0.1), (0, 0, 0.15), 0.006, IRON)
    s.beam((0.055, 0, 0.1), (0, 0, 0.15), 0.006, IRON)
