"""Flagge (Straßenknoten): Holzpfahl auf Steinchen, wehendes Tuch in Reichsfarbe (6 Bilder Schleife)."""
import math

from _palette import BEAM, PLAYER, STONE
from _parts import stone_heap

PRESET = "flag"
ANIMS = {"wave": 6}

COLS, ROWS = 6, 2
CLOTH_W, CLOTH_H = 0.27, 0.16


def build(s, anim, t):
    stone_heap(s, 0, 0, n=4, r=0.03, seed=3, mat=STONE)
    s.cylinder((0, 0, 0), (0, 0, 0.62), 0.018, BEAM, r1=0.014, seg=7)
    s.blob(0, 0, 0.625, 0.022, 0.022, 0.018, BEAM, seg=6, rings=4)
    top = 0.6
    d = (0.707, 0.707)  # im Bild nach rechts
    n = (0.707, -0.707)  # zum Betrachter

    def pt(u, v):
        # u: 0 am Pfahl … 1 am Ende, v: 0 oben … 1 unten
        phase = 2 * math.pi * (t - u * 0.85)
        amp = 0.055 * u
        x = d[0] * u * CLOTH_W + n[0] * amp * math.sin(phase)
        y = d[1] * u * CLOTH_W + n[1] * amp * math.sin(phase)
        z = top - v * CLOTH_H - 0.02 * u * u + 0.012 * u * math.sin(phase + 1.2)
        return (x, y, z)

    for i in range(COLS):
        for j in range(ROWS):
            u0, u1 = i / COLS, (i + 1) / COLS
            v0, v1 = j / ROWS, (j + 1) / ROWS
            s.quad(pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1), PLAYER)
