"""Getreidefeld (reif) – dichte goldene Halme in Reihen, bereit zur Ernte."""
from _palette import SOIL, WHEAT

PRESET = "object"
ROWS = 7


def build(s, anim, t):
    s.box(0, 0, 0, 0.92, 0.92, 0.008, SOIL)
    for i in range(ROWS):
        y = -0.39 + i * 0.13
        s.box(0, y, 0.008, 0.86, 0.06, 0.05, WHEAT)
        for j in range(14):
            x = -0.41 + j * 0.063 + (i % 2) * 0.03
            # Ähren: schlanke Büschel, leicht unterschiedlich hoch
            h = 0.08 + 0.02 * ((i * 7 + j * 3) % 3)
            s.blob(x, y, h, 0.022, 0.03, 0.05, WHEAT, seg=6, rings=4, jitter=0.2, seed=i * 20 + j, smooth=False)
