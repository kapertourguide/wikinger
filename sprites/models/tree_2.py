"""Birke – heller Stamm mit dunklen Flecken, lockere hellgrüne Krone aus mehreren Büscheln."""
from _palette import BEAM, BIRCH_BARK, BIRCH_LEAVES

PRESET = "object"


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0.02, -0.01, 0.62), 0.04, BIRCH_BARK, r1=0.022, seg=8)
    for z in (0.12, 0.24, 0.37, 0.5):
        s.cylinder((0.003, 0, z), (0.004, 0, z + 0.015), 0.042 - z * 0.03, BEAM, seg=8, caps=False)
    s.beam((0.01, 0, 0.42), (0.14, -0.06, 0.6), 0.018, BIRCH_BARK)
    for i, (x, y, z, r) in enumerate([(0.0, 0.0, 0.72, 0.26), (0.15, -0.08, 0.6, 0.19), (-0.13, 0.07, 0.58, 0.18), (0.05, 0.09, 0.88, 0.17), (-0.05, -0.1, 0.8, 0.15)]):
        s.blob(x, y, z, r, r * 0.95, r * 0.85, BIRCH_LEAVES, seg=8, rings=5, jitter=0.18, seed=40 + i, smooth=False)
