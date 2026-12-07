"""Eisenschmelze B – Steinhaus mit Holzschindeln und großem Schornstein, Kohlehaufen"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.06, 0.1, 0.58, 0.42, 0.28, SHINGLES, 0.22, walls=STONE, socket=None, posts=False, gable=PLANKS)
    chimney(s, 0.12, 0.2, 0.25, 0.5, w=0.13)
    s.box(0.24, -0.11, 0.0, 0.02, 0.12, 0.12, WINDOW)
    s.box(0.245, -0.11, 0.01, 0.02, 0.08, 0.07, EMBER)
    stone_heap(s, 0.36, -0.24, n=7, r=0.06, seed=3, mat=COAL)
    stone_heap(s, -0.2, -0.26, n=6, r=0.05, seed=8, mat=ORE)
