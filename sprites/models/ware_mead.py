"""Ware Met – Holzkrug mit Schaum."""
from _palette import *
from _parts import *

PRESET = "ware"
ICON = True


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.11), 0.055, PLANKS, r1=0.047, seg=12)
    for z in (0.015, 0.08):
        s.cylinder((0, 0, z), (0, 0, z + 0.013), 0.056 - z * 0.06, IRON, seg=12, caps=False)
    s.blob(0, 0, 0.112, 0.05, 0.05, 0.022, WHITE, seg=9, rings=5, jitter=0.12, seed=2)
    s.blob(0.03, -0.035, 0.098, 0.015, 0.013, 0.022, WHITE, seg=7, rings=4)
    ring(s, 0.046, 0.046, 0.055, 0.032, 0.009, PLANKS, seg=10, tilt=90, rot=45)
