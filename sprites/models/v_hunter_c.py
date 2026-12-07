"""Jäger C – Hütte mit Zielscheibe aus Stroh und Holzklotz"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.08, 0.08, 0.42, 0.32, 0.22, THATCH, 0.2)
    # Zielscheibe auf Dreibein, schräg zum Betrachter
    with s.at(0.22, -0.28, 0, rot=45):
        s.beam((-0.08, 0.04, 0), (0, 0, 0.17), 0.018, BEAM)
        s.beam((0.08, 0.04, 0), (0, 0, 0.17), 0.018, BEAM)
        s.beam((0, 0.1, 0), (0, 0.02, 0.17), 0.018, BEAM)
        s.cylinder((0, 0.0, 0.17), (0, -0.04, 0.17), 0.13, HAY, seg=14)
        s.cylinder((0, -0.041, 0.17), (0, -0.043, 0.17), 0.09, WHITE, seg=14, caps=True)
        s.cylinder((0, -0.044, 0.17), (0, -0.046, 0.17), 0.05, PAINT_RED, seg=12, caps=True)
    s.cylinder((-0.2, -0.28, 0), (-0.2, -0.28, 0.08), 0.05, BARK, seg=9, cap_mat=LOG_END)
