"""Setzling – junge Fichte an einem Stützpfahl (vom Förster gepflanzt)."""
from _palette import BARK, BEAM, DIRT, SPRUCE

PRESET = "object"


def build(s, anim, t):
    with s.at(scale=1.45):
        _build(s)


def _build(s):
    s.cylinder((0, 0, 0), (0, 0, 0.015), 0.07, DIRT, r1=0.06, seg=10)
    s.cylinder((0, 0, 0), (0, 0, 0.1), 0.012, BARK, seg=6, caps=False)
    for k, (z, r, h) in enumerate([(0.05, 0.075, 0.13), (0.12, 0.055, 0.12), (0.19, 0.035, 0.1)]):
        s.cylinder((0, 0, z), (0, 0, z + h), r, SPRUCE, r1=0.0, seg=8, smooth=False)
    s.box(0.05, -0.03, 0, 0.012, 0.012, 0.2, BEAM)
    s.beam((0.05, -0.03, 0.12), (0.0, 0.0, 0.11), 0.005, BEAM)
