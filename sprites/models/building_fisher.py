"""Fischer – Hütte mit Trockengestell für Stockfisch (helle Fische), Angel an der Hütte"""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def build(s, anim, t):
    hut(s, -0.04, 0.1, 0.42, 0.3, 0.22, THATCH, 0.2)
    for x in (-0.18, 0.32):
        s.box(x, -0.24, 0, 0.03, 0.03, 0.3, BEAM)
    for z in (0.28, 0.18):
        s.beam((-0.18, -0.24, z), (0.32, -0.24, z), 0.016, BEAM)
        for i in range(6):
            x = -0.12 + i * 0.08
            s.blob(x, -0.24, z - 0.05, 0.016, 0.01, 0.045, FISH, seg=6, rings=4)
    # Angel an der Hütte (lehnt an der −Y-Wand)
    s.beam((0.06, -0.075, 0.0), (-0.02, -0.07, 0.46), 0.012, BEAM)
    s.beam((-0.02, -0.07, 0.46), (-0.01, -0.09, 0.3), 0.004, NET)
