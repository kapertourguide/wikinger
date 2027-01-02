"""Imker – kleine Hütte mit Strohdach, davor drei Bienenkörbe auf einer Bank, Blumen ringsum."""
from _palette import *
from _parts import *

PRESET = "small"
ICON = True


def hive(s, x, y, z, size=1.0):
    """Bienenkorb aus Strohwülsten mit dunklem Flugloch nach vorn links (−Y)."""
    for i, (r, h) in enumerate(((0.07, 0.0), (0.072, 0.032), (0.064, 0.064), (0.048, 0.094), (0.026, 0.118))):
        s.blob(x, y, z + (h + 0.02) * size, r * size, r * size, 0.024 * size, HAY, seg=12, rings=5)
    s.blob(x + 0.012, y - 0.064 * size, z + 0.025 * size, 0.016 * size, 0.014 * size, 0.014 * size, WINDOW, seg=7, rings=4)


def build(s, anim, t):
    hut(s, -0.1, 0.12, 0.38, 0.3, 0.2, THATCH, 0.2)
    # Bank mit Bienenkörben vor der linken Wand
    for px in (-0.24, 0.0, 0.24):
        s.box(px + 0.04, -0.24, 0, 0.03, 0.1, 0.07, BEAM)
    s.box(0.04, -0.24, 0.07, 0.56, 0.14, 0.02, PLANKS)
    for i, px in enumerate((-0.14, 0.04, 0.22)):
        hive(s, px, -0.24, 0.09, 1.0 if i != 1 else 1.12)
    # Blumen
    for i, (x, y) in enumerate(((0.3, 0.3), (0.36, 0.22), (0.24, 0.36), (-0.34, -0.34), (-0.26, -0.4), (0.38, -0.4), (0.3, -0.42), (0.4, 0.3))):
        s.cylinder((x, y, 0), (x, y, 0.05), 0.006, SPROUT, seg=5, caps=False)
        s.blob(x, y, 0.06, 0.02, 0.02, 0.014, (FLOWER_BLUE, GOLD, WHITE)[i % 3], seg=6, rings=3)
