"""Felsen 2 – hoher, spitzer Fels (Granitnadel) mit Geröll am Fuß. 3 Abbaustufen (6 Steine)."""
from _palette import ROCK, ROCK_DARK, ROCK_LIGHT
from _rocks import boulder, chips, stage_of

PRESET = "object"
ANIMS = {"stage": 3}


def build(s, anim, t):
    k = stage_of(t)
    h = (0.58, 0.4, 0.24)[k]
    with s.at(0, 0.02, 0, rot=20):
        # kantige Nadel aus zwei übereinander gesetzten Brocken
        s.blob(0, 0, h * 0.42, 0.2, 0.17, h * 0.5, ROCK, seg=7, rings=5, jitter=0.16, seed=21, smooth=False)
        if k < 2:
            s.blob(0.03, -0.02, h * 0.8, 0.11, 0.1, h * 0.32, ROCK_LIGHT, seg=6, rings=4, jitter=0.18, seed=22, smooth=False)
    boulder(s, 0.2, -0.12, 0.09, 0.08, 0.08, ROCK_DARK, seed=23)
    boulder(s, -0.18, -0.1, 0.07, 0.07, 0.06, ROCK, seed=24)
    chips(s, 0.02, -0.08, 3 + 3 * k, 0.26, 25 + k)
