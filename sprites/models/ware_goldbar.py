"""Ware Goldbarren – drei gestapelte Barren."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def bar(s, y, z):
    """Gegossener Barren: unten breiter als oben."""
    a, b, h = (0.075, 0.03), (0.062, 0.019), 0.038
    lo = [(-a[0], y - a[1], z), (a[0], y - a[1], z), (a[0], y + a[1], z), (-a[0], y + a[1], z)]
    hi = [(-b[0], y - b[1], z + h), (b[0], y - b[1], z + h), (b[0], y + b[1], z + h), (-b[0], y + b[1], z + h)]
    for i in range(4):
        j = (i + 1) % 4
        s.quad(lo[i], lo[j], hi[j], hi[i], GOLD)
    s.poly(hi, GOLD)


def build(s, anim, t):
    for y in (-0.035, 0.035):
        bar(s, y, 0)
    bar(s, 0, 0.04)
