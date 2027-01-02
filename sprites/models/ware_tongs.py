"""Ware Zange – Schmiedezange mit langen Griffen und offenem Maul."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True
ICON_ROTATE = 35  # Icon schräg: füllt die Kachel besser


def build(s, anim, t):
    with s.at(0, 0, 0.02, rot=45):
        for sg in (-1, 1):
            s.beam((-0.11, sg * 0.04, 0), (0.025, 0, 0), 0.016, IRON)
            s.beam((0.025, 0, 0), (0.07, -sg * 0.038, 0), 0.02, STEEL)
            s.beam((0.07, -sg * 0.038, 0), (0.115, -sg * 0.01, 0), 0.02, STEEL)
        s.cylinder((0.025, 0, -0.008), (0.025, 0, 0.018), 0.018, STEEL, seg=8)
