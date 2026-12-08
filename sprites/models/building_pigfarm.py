"""Schweinezucht – Stall mit Strohdach und großem eingezäuntem Gehege. Die Schweine selbst liegen als
eigene Bildfolge darüber (building_pigfarm_pigs), damit sie sich im Spiel bewegen."""
from _palette import *
from _parts import *

PRESET = "large"
ICON = True


def pen_ground(s):
    s.box(-0.3, 0.0, 0.0, 1.1, 0.6, 0.008, DIRT)


def pen(s):
    """Alles, was Schweine verdecken kann: Stall, Zaun, Trog."""
    hut(s, -0.6, 0.6, 0.8, 0.5, 0.24, THATCH, 0.26)
    fence(s, [(-0.85, 0.3), (-0.85, -0.3), (0.25, -0.3), (0.25, 0.3), (-0.2, 0.3)], h=0.08)
    s.box(-0.2, 0.2, 0, 0.3, 0.07, 0.05, PLANKS)


def build(s, anim, t):
    pen(s)
    pen_ground(s)


def build_icon(s, anim, t):
    build(s, anim, t)
    for x, y, r in ((-0.6, 0.0, 20), (-0.35, -0.12, -40), (-0.1, 0.08, 70), (0.05, -0.15, 0)):
        pig(s, x, y, rot=r)
