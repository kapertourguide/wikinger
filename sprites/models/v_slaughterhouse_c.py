"""Schlachter C – Steinhaus mit Räucherkammer (rauchender Anbau)"""
from _palette import *
from _parts import *

PRESET = "medium"


def build(s, anim, t):
    hut(s, -0.06, 0.12, 0.5, 0.4, 0.26, THATCH, 0.22, walls=STONE, socket=None, posts=False, gable=LOGS)
    hut(s, 0.0, -0.24, 0.24, 0.2, 0.2, SHINGLES, 0.14, walls=PLANKS, door=False, socket=STONE)
    chimney(s, 0.08, -0.24, 0.3, 0.12, w=0.06)
    s.cylinder((0.3, -0.06, 0), (0.3, -0.06, 0.1), 0.06, BARK, seg=10, cap_mat=LOG_END)
