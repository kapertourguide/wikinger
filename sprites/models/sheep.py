"""Schaf – Deko-Tier auf Wiesen (nur Darstellung): grast und trottet ein Stück. Schaut nach −Y, 6 Richtungen."""
import math

from _palette import SHEEP_FACE, WOOL

PRESET = "settler"
DIRS = "6"
ANIMS = {"graze": 8, "walk": 8}


def build(s, anim, t):
    ph = 2 * math.pi * t
    walking = anim == "walk"
    bob = abs(math.sin(ph)) * 0.008 if walking else 0.0
    # Wollkörper aus mehreren Knäueln
    for x, y, z, r in ((0, 0.03, 0.15, 0.1), (0.0, -0.05, 0.16, 0.09), (0.0, 0.1, 0.14, 0.085), (0.05, 0.02, 0.15, 0.07),
                       (-0.05, 0.02, 0.15, 0.07)):
        s.blob(x, y, z + bob, r * 0.95, r, r * 0.85, WOOL, seg=8, rings=5)
    # Beine
    for i, (x, y) in enumerate(((-0.04, -0.07), (0.04, -0.07), (-0.04, 0.11), (0.04, 0.11))):
        sw = math.sin(ph + (0 if i in (0, 3) else math.pi)) * 22 if walking else 0.0
        with s.at(x, y, 0.09, tilt_x=sw):
            s.cylinder((0, 0, 0), (0, 0, -0.09), 0.017, SHEEP_FACE, r1=0.014, seg=6, caps=False)
    # Kopf: beim Grasen gesenkt (nickt), beim Laufen oben
    down = 0.0 if walking else min(1.0, (0.55 - 0.45 * math.cos(ph)) * 1.2)
    hy, hz = -0.15 - 0.04 * down, 0.21 - 0.15 * down + bob
    s.cylinder((0, -0.08, 0.17 + bob), (0, hy + 0.02, hz + 0.01), 0.04, WOOL, r1=0.03, seg=7)  # Hals
    s.blob(0, hy, hz, 0.035, 0.055, 0.035, SHEEP_FACE, seg=7, rings=4)
    s.blob(0, hy + 0.04, hz + 0.03, 0.045, 0.035, 0.03, WOOL, seg=7, rings=4)  # Wollkappe
    for sx in (-1, 1):
        s.blob(sx * 0.045, hy + 0.025, hz + 0.005, 0.025, 0.01, 0.012, SHEEP_FACE, seg=5, rings=3)  # Ohren
    s.blob(0, 0.17, 0.15 + bob, 0.025, 0.02, 0.03, WOOL, seg=6, rings=3)  # Schwänzchen
