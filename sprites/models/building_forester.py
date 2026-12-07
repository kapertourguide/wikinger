"""Förster – Hütte mit Grasdach, junger Baum und Schubkarre mit Setzlingen"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    hut(s, -0.06, 0.04, 0.44, 0.34, 0.22, TURF, 0.2)
    s.cylinder((0.3, -0.26, 0), (0.3, -0.26, 0.18), 0.02, BARK, seg=6)
    for k, (z, r, h) in enumerate([(0.1, 0.14, 0.22), (0.22, 0.1, 0.2)]):
        s.cylinder((0.3, -0.26, z), (0.3, -0.26, z + h), r, SPRUCE, r1=0, seg=8, smooth=False)
    s.box(-0.05, -0.3, 0.05, 0.16, 0.1, 0.05, PLANKS)
    s.cylinder((0.03, -0.35, 0.03), (0.03, -0.25, 0.03), 0.03, BEAM, seg=8)
    s.beam((-0.13, -0.33, 0.05), (-0.22, -0.36, 0.08), 0.015, BEAM)
    s.beam((-0.13, -0.27, 0.05), (-0.22, -0.24, 0.08), 0.015, BEAM)
    for x in (-0.09, -0.02):
        sapling(s, x, -0.3, 0.07)
