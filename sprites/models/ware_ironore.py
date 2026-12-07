"""Ware Eisenerz – Haufen rötlicher Brocken."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    stone_heap(s, 0, 0, n=6, r=0.05, seed=6, mat=ORE)
