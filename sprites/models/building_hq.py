"""Langhaus – Wikinger-Langhaus mit Grasdach über alle 4 Felder, Drachenkopf am First, Fahne in Reichsfarbe."""
from _palette import *
from _parts import *

PRESET = "large"
ICON = True


def build(s, anim, t):
    # 2 × 2 Felder: x von −1,5 bis 0,5, y von −0,5 bis 1,5; Halle diagonal ausgefüllt, Tür im Giebel nach +X
    cx, cy, L, W = -0.5, 0.52, 1.78, 0.98
    s.box(cx, cy, 0, L + 0.06, W + 0.06, 0.06, STONE)
    s.box(cx, cy, 0.06, L, W, 0.34, LOGS)
    s.hip_roof(cx, cy, 0.4, L, W, 0.5, TURF, ridge=0.68, overhang=0.11)
    fx = cx + L / 2
    door_at(s, fx, cy, 0.06, w=0.2, h=0.27)
    for dy in (-0.24, 0.24):
        s.box(fx + 0.01, cy + dy, 0.06, 0.035, 0.045, 0.34, BEAM)
    # Drachenkopf am vorderen Firstende
    r_end = (cx + L / 2 * 0.68, cy, 0.9)
    s.beam(r_end, (r_end[0] + 0.14, cy, 1.04), 0.045, BEAM)
    s.beam((r_end[0] + 0.14, cy, 1.04), (r_end[0] + 0.24, cy, 1.01), 0.04, PAINT_RED)
    for i in range(5):
        window_y(s, cx - 0.66 + i * 0.32, cy - W / 2, 0.22)
    # Hof vorne: Fahne, Fässer, Holzstapel
    flag(s, 0.42, -0.4, 0, h=0.75)
    barrel(s, 0.48, 0.92)
    barrel(s, 0.4, 1.02)
    logpile(s, -0.95, -0.2, rows=3, length=0.3, axis="x", n0=4)
