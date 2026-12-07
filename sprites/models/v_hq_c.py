"""Langhaus C – Langhaus mit Grasdach hinter einer Palisade mit Tor"""
from _palette import *
from _parts import *

PRESET = "large"


def build(s, anim, t):
    import math
    cx, cy, L, W = -0.5, 0.5, 1.3, 0.66
    s.box(cx, cy, 0, L + 0.06, W + 0.06, 0.05, STONE)
    s.box(cx, cy, 0.05, L, W, 0.28, LOGS)
    s.hip_roof(cx, cy, 0.33, L, W, 0.38, TURF, ridge=0.65, overhang=0.09)
    door_at(s, cx + L / 2, cy, 0.05, w=0.16, h=0.22)
    # Palisade vorne (zwei Seiten), Tor vor der Tür
    pts = [(-1.2, -0.25), (0.35, -0.25), (0.35, 1.15)]
    for (ax, ay), (bx, by) in zip(pts, pts[1:]):
        n = int(math.hypot(bx - ax, by - ay) / 0.065)
        for i in range(n + 1):
            f = i / n
            x, y = ax + (bx - ax) * f, ay + (by - ay) * f
            if abs(x - 0.35) < 0.01 and 0.38 < y < 0.62:
                continue
            s.cylinder((x, y, 0), (x, y, 0.24 + 0.02 * (i % 2)), 0.03, BARK, seg=6, cap_mat=LOG_END)
    for gy in (0.36, 0.64):
        s.box(0.35, gy, 0, 0.05, 0.05, 0.36, BEAM)
    s.beam((0.35, 0.33, 0.35), (0.35, 0.67, 0.35), 0.05, BEAM)
    flag(s, 0.35, 0.64, 0.36, h=0.4)
