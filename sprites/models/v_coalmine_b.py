"""Mine B – Stolleneingang mit kleinem Schindeldach und Seilwinde"""
from _palette import *
from _parts import *

PRESET = "mine"

def mound(s):
    """Felshügel, in dem der Stollen liegt."""
    s.blob(-0.12, 0.12, -0.05, 0.42, 0.4, 0.36, ROCK, seg=10, rings=6, jitter=0.12, seed=4, smooth=False)


def build(s, anim, t):
    mound(s)
    s.box(0.24, 0.05, 0.0, 0.06, 0.22, 0.2, WINDOW)
    for dy in (-0.13, 0.13):
        for dx in (0.28, 0.46):
            s.box(dx, 0.05 + dy, 0, 0.04, 0.04, 0.26, BEAM)
    s.gable_roof(0.37, 0.05, 0.26, 0.24, 0.3, 0.12, SHINGLES, overhang=0.04)
    s.cylinder((0.42, -0.22, 0.14), (0.42, -0.1, 0.14), 0.05, PLANKS, seg=10)
    for dy in (-0.22, -0.1):
        s.box(0.42, dy, 0, 0.03, 0.02, 0.15, BEAM)
    s.beam((0.42, -0.24, 0.14), (0.47, -0.24, 0.08), 0.012, BEAM)
    stone_heap(s, 0.15, -0.3, n=7, r=0.06, seed=6, mat=COAL)
