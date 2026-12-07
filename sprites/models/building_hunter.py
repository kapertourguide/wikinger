"""Jäger – Hütte mit Grasdach, Felle über einem Balken, Bogenständer und Zielscheibe"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    hut(s, -0.06, 0.06, 0.42, 0.32, 0.22, TURF, 0.2)
    s.box(0.1, -0.26, 0, 0.03, 0.03, 0.16, BEAM)
    s.box(0.36, -0.26, 0, 0.03, 0.03, 0.16, BEAM)
    s.beam((0.1, -0.26, 0.15), (0.36, -0.26, 0.15), 0.02, BEAM)
    s.quad((0.12, -0.25, 0.16), (0.24, -0.25, 0.16), (0.24, -0.22, 0.06), (0.12, -0.22, 0.06), FUR)
    s.quad((0.25, -0.27, 0.16), (0.34, -0.27, 0.16), (0.34, -0.3, 0.07), (0.25, -0.3, 0.07), FUR)
    for i in range(2):
        s.beam((0.28, 0.2 - i * 0.04, 0), (0.29, 0.21 - i * 0.04, 0.24), 0.012, BEAM)
    # Zielscheibe auf Dreibein, schräg zum Betrachter
    with s.at(0.38, 0.34, 0, rot=45):
        s.beam((-0.07, 0.04, 0), (0, 0, 0.16), 0.016, BEAM)
        s.beam((0.07, 0.04, 0), (0, 0, 0.16), 0.016, BEAM)
        s.beam((0, 0.09, 0), (0, 0.02, 0.16), 0.016, BEAM)
        s.cylinder((0, 0.0, 0.16), (0, -0.035, 0.16), 0.11, HAY, seg=14)
        s.cylinder((0, -0.036, 0.16), (0, -0.038, 0.16), 0.075, WHITE, seg=14, caps=True)
        s.cylinder((0, -0.039, 0.16), (0, -0.041, 0.16), 0.04, PAINT_RED, seg=12, caps=True)
