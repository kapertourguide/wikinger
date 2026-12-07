"""Kiefer – hoher, rötlicher Stamm, flache, unregelmäßige dunkle Krone oben."""
from _palette import PINE, PINE_BARK

PRESET = "object"


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0.03, -0.02, 0.8), 0.045, PINE_BARK, r1=0.025, seg=8)
    s.beam((0.02, -0.01, 0.55), (-0.12, 0.05, 0.72), 0.02, PINE_BARK)
    s.beam((0.025, -0.015, 0.66), (0.15, -0.08, 0.8), 0.018, PINE_BARK)
    for i, (x, y, z, rx, rz) in enumerate([(0.02, -0.01, 0.88, 0.28, 0.12), (-0.15, 0.06, 0.76, 0.17, 0.09), (0.17, -0.09, 0.84, 0.17, 0.09), (0.0, 0.02, 1.0, 0.18, 0.1)]):
        s.blob(x, y, z, rx, rx * 0.9, rz, PINE, seg=9, rings=5, jitter=0.2, seed=50 + i, smooth=False)
