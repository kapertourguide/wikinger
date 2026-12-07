"""Ware Baumstamm – kurzes Stammstück mit Schnittflächen."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.cylinder((-0.08, -0.08, 0.04), (0.08, 0.08, 0.04), 0.04, BARK, seg=10, cap_mat=LOG_END)
