"""Kohlemine – Stolleneingang aus Balken im Felshügel, Lore und Kohlehaufen"""
from _palette import *
from _parts import *

PRESET = "mine"
ICON = True

def mound(s):
    """Felshügel, in dem der Stollen liegt."""
    s.blob(-0.12, 0.12, -0.05, 0.42, 0.4, 0.36, ROCK, seg=10, rings=6, jitter=0.12, seed=4, smooth=False)


def build(s, anim, t):
    mound(s)
    s.box(0.24, 0.05, 0.0, 0.06, 0.24, 0.22, WINDOW)
    for dy in (-0.12, 0.12):
        s.box(0.29, 0.05 + dy, 0, 0.05, 0.05, 0.24, BEAM)
    s.box(0.29, 0.05, 0.23, 0.06, 0.32, 0.05, BEAM)
    for dy in (-0.05, 0.05):
        s.beam((0.25, 0.05 + dy, 0.01), (0.55, 0.05 + dy, 0.01), 0.012, IRON)
    with s.at(0.42, 0.05, 0.02):
        s.box(0, 0, 0.03, 0.14, 0.1, 0.07, PLANKS)
        s.blob(0, 0, 0.1, 0.06, 0.045, 0.03, COAL, seg=7, rings=4)
    stone_heap(s, 0.3, -0.28, n=8, r=0.07, seed=5, mat=COAL)
