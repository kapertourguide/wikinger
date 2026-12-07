"""Jäger A – Blockhütte mit Geweih über der Tür und Fellspanner"""
from _palette import *
from _parts import *

PRESET = "small"


def build(s, anim, t):
    hut(s, -0.06, 0.06, 0.44, 0.34, 0.22, THATCH, 0.2)
    # Geweih über der Tür (Giebel +X)
    x = 0.175
    s.blob(x, 0.06, 0.36, 0.02, 0.03, 0.025, FUR)
    for sgn in (-1, 1):
        s.beam((x, 0.06 + sgn * 0.02, 0.37), (x, 0.06 + sgn * 0.11, 0.47), 0.016, BONE)
        s.beam((x, 0.06 + sgn * 0.06, 0.41), (x, 0.06 + sgn * 0.05, 0.5), 0.013, BONE)
        s.beam((x, 0.06 + sgn * 0.09, 0.44), (x, 0.06 + sgn * 0.15, 0.5), 0.013, BONE)
    # Fellspanner: Rahmen mit hellem Fell, vorne links
    with s.at(0.12, -0.3, 0, rot=-20):
        for px in (-0.13, 0.13):
            s.box(px, 0, 0, 0.03, 0.03, 0.3, BEAM)
        for z in (0.04, 0.27):
            s.beam((-0.13, 0, z), (0.13, 0, z), 0.02, BEAM)
        s.poly([(-0.1, -0.005, 0.24), (0.0, -0.005, 0.27), (0.1, -0.005, 0.24), (0.11, -0.005, 0.07), (0.0, -0.005, 0.05), (-0.11, -0.005, 0.07)], FUR_LIGHT)
