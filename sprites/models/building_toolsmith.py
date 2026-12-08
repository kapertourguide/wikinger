"""Werkzeugmacher – Schmiede ohne Vordach, offene vordere Ecke: Esse mit Feuer und Amboss im Eingang sichtbar."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("glow", (0.06, 0.0, 0.21)), ("sparks", (0.2, 0.2, 0.17))]  # Esse glüht, am Amboss sprühen Funken im Hammertakt
SMOKE = [(0.04, 0.04, 0.69)]  # Schornstein oben (Feldeinheiten): hier steigt im Spiel Rauch auf


def build(s, anim, t):
    cx, cy, sx, sy, h = -0.06, 0.1, 0.56, 0.44, 0.36
    s.box(cx, cy, 0, sx + 0.06, sy + 0.06, 0.04, STONE)
    z0 = 0.04
    # Rückwand (−X), rechte Wand (+Y) ganz, linke Wand (−Y) nur hinten: Front und vordere linke Ecke offen
    s.box(cx - sx / 2 + 0.03, cy, z0, 0.06, sy, h, LOGS)
    s.box(cx, cy + sy / 2 - 0.03, z0, sx, 0.06, h, LOGS)
    s.box(cx - sx / 4, cy - sy / 2 + 0.03, z0, sx / 2, 0.06, h, LOGS)
    for px, py in ((cx + sx / 2, cy - sy / 2 + 0.03), (cx + sx / 2, cy + sy / 2 - 0.03), (cx, cy - sy / 2 + 0.03)):
        s.box(px, py, z0, 0.05, 0.05, h, BEAM)
    s.box(cx + sx / 2, cy, z0 + h - 0.04, 0.05, sy, 0.05, BEAM)
    s.box(cx + sx / 4, cy - sy / 2 + 0.03, z0 + h - 0.04, sx / 2, 0.05, 0.05, BEAM)
    s.gable_roof(cx, cy, z0 + h, sx, sy, 0.24, SHINGLES, gable=PLANKS, overhang=0.035, thick=0.035)
    # Esse mit Feuer in der offenen vorderen Ecke, Schornstein durchs Dach
    ex, ey = cx + 0.12, cy - 0.1
    s.box(ex, ey, z0, 0.18, 0.16, 0.15, STONE)
    s.box(ex, ey, z0 + 0.15, 0.14, 0.12, 0.012, EMBER)
    s.blob(ex, ey, z0 + 0.16, 0.05, 0.045, 0.035, EMBER, seg=7, rings=4)
    s.cylinder((ex, ey, z0 + 0.24), (ex, ey, z0 + 0.36), 0.07, STONE_DARK, r1=0.04, seg=8, caps=False)
    chimney(s, ex - 0.02, ey + 0.04, z0 + h + 0.05, 0.22, w=0.09)
    # Amboss auf Klotz im Eingang
    ax, ay = cx + sx / 2 - 0.02, cy + 0.1
    s.cylinder((ax, ay, z0), (ax, ay, z0 + 0.08), 0.05, BARK, seg=9, cap_mat=LOG_END)
    s.box(ax, ay, z0 + 0.08, 0.13, 0.06, 0.045, IRON)
    s.box(ax + 0.08, ay, z0 + 0.095, 0.05, 0.035, 0.022, IRON)
    s.beam((ax - 0.02, ay - 0.03, z0 + 0.13), (ax + 0.05, ay - 0.06, z0 + 0.135), 0.012, BEAM)
    # Wassertrog draußen
    s.box(0.36, -0.24, 0, 0.1, 0.2, 0.06, PLANKS)
    s.box(0.36, -0.24, 0.059, 0.07, 0.16, 0.004, WATER)
