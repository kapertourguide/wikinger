"""Mine C – hoher hölzerner Förderturm über dem Schacht"""
from _palette import *
from _parts import *

PRESET = "mine"

def mound(s):
    """Felshügel, in dem der Stollen liegt."""
    s.blob(-0.12, 0.12, -0.05, 0.42, 0.4, 0.36, ROCK, seg=10, rings=6, jitter=0.12, seed=4, smooth=False)


def build(s, anim, t):
    mound(s)
    for dx in (0.12, 0.38):
        for dy in (-0.14, 0.12):
            s.beam((dx, dy, 0), (0.25 + (dx - 0.25) * 0.4, -0.01 + (dy + 0.01) * 0.4, 0.62), 0.035, BEAM)
    s.box(0.25, -0.01, 0.6, 0.18, 0.18, 0.03, PLANKS)
    s.cylinder((0.25, -0.1, 0.68), (0.25, 0.08, 0.68), 0.07, PLANKS, seg=12)
    s.beam((0.25, -0.01, 0.62), (0.25, -0.01, 0.12), 0.006, BEAM)
    s.box(0.25, -0.01, 0, 0.2, 0.2, 0.06, PLANKS)
    s.box(0.25, -0.01, 0.06, 0.12, 0.12, 0.004, WINDOW)
    stone_heap(s, 0.42, -0.28, n=7, r=0.06, seed=8, mat=COAL)
