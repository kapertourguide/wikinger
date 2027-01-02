"""Goldschmied – Haus mit Grasdach und überdachter Werkbank, großer Goldring als Schild, Schmuck in der Auslage."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("sparks", (-0.06, -0.24, 0.17))]
SMOKE = [(-0.16, 0.26, 0.62)]


def build(s, anim, t):
    hut(s, 0.0, 0.16, 0.54, 0.4, 0.26, TURF, 0.24, walls=LOGS)
    chimney(s, -0.16, 0.26, 0.4, 0.2)
    # Goldring mit Edelstein als Schild am Giebel
    ring(s, 0.37, 0.16, 0.37, 0.06, 0.014, GOLD, seg=14, tilt=90, rot=90)
    s.blob(0.375, 0.16, 0.435, 0.024, 0.024, 0.024, GEM, seg=7, rings=4, smooth=False)
    # Werkbank unter rotem Tuchdach vor der linken Wand
    for px in (-0.26, 0.22):
        s.box(px, -0.34, 0, 0.03, 0.03, 0.25, BEAM)
    s.quad((-0.29, -0.37, 0.24), (0.25, -0.37, 0.24), (0.25, -0.04, 0.31), (-0.29, -0.04, 0.31), PAINT_RED)
    s.quad((-0.29, -0.37, 0.235), (0.25, -0.37, 0.235), (0.25, -0.37, 0.205), (-0.29, -0.37, 0.205), CLOTH)
    s.box(-0.02, -0.24, 0.09, 0.44, 0.14, 0.02, PLANKS_LIGHT)
    for px in (-0.2, 0.16):
        s.box(px, -0.24, 0, 0.03, 0.12, 0.09, BEAM)
    s.box(-0.06, -0.24, 0.11, 0.07, 0.05, 0.035, IRON)  # kleiner Amboss
    ring(s, 0.08, -0.26, 0.12, 0.03, 0.009, GOLD, seg=10, gap=0.15)
    ring(s, -0.17, -0.26, 0.12, 0.026, 0.009, GOLD, seg=10)
    # Auslage auf Kiste vorn rechts: Goldkelch und Edelsteine
    s.box(0.38, -0.2, 0, 0.14, 0.14, 0.1, PLANKS)
    s.box(0.38, -0.2, 0.1, 0.15, 0.15, 0.008, PAINT_RED)
    s.cylinder((0.38, -0.18, 0.108), (0.38, -0.18, 0.15), 0.01, GOLD, seg=7)
    s.cylinder((0.38, -0.18, 0.145), (0.38, -0.18, 0.195), 0.018, GOLD, r1=0.036, seg=10)
    s.blob(0.34, -0.245, 0.122, 0.016, 0.016, 0.016, GEM, seg=6, rings=3, smooth=False)
    s.blob(0.42, -0.24, 0.122, 0.015, 0.015, 0.015, FLOWER_BLUE, seg=6, rings=3, smooth=False)
