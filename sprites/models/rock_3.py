"""Felsen 3 – flacher, geschichteter Steinhaufen (Platten übereinander). 3 Abbaustufen (6 Steine)."""
from _palette import ROCK, ROCK_DARK, ROCK_LIGHT
from _rocks import boulder, chips, moss, stage_of

PRESET = "object"
ANIMS = {"stage": 3}


def build(s, anim, t):
    k = stage_of(t)
    layers = [(0.0, 0.34, 0.28, 0.1, ROCK_DARK, 0), (0.08, 0.27, 0.23, 0.09, ROCK, 15), (0.15, 0.2, 0.17, 0.08, ROCK_LIGHT, -10)]
    for i, (z, rx, ry, rz, mat, rot) in enumerate(layers[: 3 - k]):
        with s.at(0.0, 0.03, z, rot=rot):
            s.blob(0, 0, rz * 0.5, rx, ry, rz, mat, seg=8, rings=4, jitter=0.12, seed=31 + i, smooth=False)
    boulder(s, 0.22, -0.16, 0.08, 0.07, 0.07, ROCK, seed=34)
    if k == 0:
        moss(s, -0.15, 0.1, 0.17, 0.07, 35)
    if k >= 1:
        chips(s, 0.04, -0.14, 4 + 3 * k, 0.3, 36 + k)
