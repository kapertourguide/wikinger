"""Sägewerk C – großes Blockhaus, riesiger Stammstapel links, Bretterstapel rechts"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, 0.0, 0.12, 0.6, 0.44, 0.28, THATCH, 0.26)
    logpile(s, -0.06, -0.24, rows=4, length=0.42, axis="x", n0=5, r=0.036)
    boards(s, 0.4, -0.12, n=8, length=0.24, rot=90)
    boards(s, 0.4, -0.26, n=5, length=0.24, rot=90)
