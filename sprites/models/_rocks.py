"""Gemeinsame Teile für Felsen: kantige Brocken, Bruchsteine. Stufe 0 = unberührt, 2 = fast abgebaut."""
import math
import random

from _palette import MOSS, ROCK, ROCK_DARK, ROCK_LIGHT


def boulder(s, x, y, rx, ry, rz, mat=ROCK, seed=0, bury=0.35, jitter=0.18):
    """Kantiger Brocken, zum Teil im Boden (bury = Anteil der Höhe unter der Erde)."""
    s.blob(x, y, rz * (1 - bury), rx, ry, rz, mat, seg=8, rings=5, jitter=jitter, seed=seed, smooth=False)


def chips(s, x, y, n, r, seed):
    """Bruchsteine rund um eine Stelle (Spuren des Steinmetzes)."""
    rnd = random.Random(seed)
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(r * 0.5, r)
        rr = rnd.uniform(0.022, 0.04)
        mat = (ROCK_LIGHT, ROCK, ROCK_DARK)[i % 3]
        s.blob(x + math.cos(a) * d, y + math.sin(a) * d, rr * 0.4, rr, rr * 0.85, rr * 0.6, mat,
               seg=5, rings=3, jitter=0.2, seed=seed * 10 + i, smooth=False)


def moss(s, x, y, z, r, seed):
    s.blob(x, y, z, r, r * 0.8, r * 0.35, MOSS, seg=6, rings=3, jitter=0.25, seed=seed)


def stage_of(t):
    return min(2, int(round(t * 3)))
