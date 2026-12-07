"""Felsen 1 – großer Findling mit zwei Begleitsteinen und etwas Moos. 3 Abbaustufen (6 Steine)."""
from _palette import ROCK, ROCK_DARK, ROCK_LIGHT
from _rocks import boulder, chips, moss, stage_of

PRESET = "object"
ANIMS = {"stage": 3}


def build(s, anim, t):
    k = stage_of(t)
    size = (1.0, 0.78, 0.55)[k]
    boulder(s, -0.02, 0.04, 0.3 * size, 0.26 * size, 0.27 * size, ROCK, seed=11)
    boulder(s, 0.06, 0.0, 0.16 * size, 0.15 * size, 0.2 * size, ROCK_LIGHT, seed=12, bury=0.1)
    if k < 2:
        boulder(s, 0.24, -0.14, 0.11, 0.1, 0.09, ROCK_DARK, seed=13)
    if k < 1:
        boulder(s, -0.26, -0.16, 0.09, 0.08, 0.07, ROCK, seed=14)
        moss(s, -0.12, 0.12, 0.2, 0.06, 15)
    if k >= 1:
        chips(s, 0.08, -0.12, 4 + 3 * k, 0.28, 16 + k)
