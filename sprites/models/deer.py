"""Hirsch – Wild für den Jäger (nur Darstellung): äst, hebt zwischendurch den Kopf. Schaut nach −Y, 6 Richtungen."""
import math

from _palette import BONE, DEER, DEER_DARK, DEER_LIGHT

PRESET = "settler"
DIRS = "6"
ANIMS = {"graze": 8}


def build(s, anim, t):
    # Körper (längs der Blickrichtung −Y), Beine, Hals und Kopf; der Kopf senkt sich zum Äsen
    s.blob(0, 0.02, 0.26, 0.07, 0.16, 0.075, DEER, seg=10, rings=6)
    s.blob(0, 0.15, 0.27, 0.04, 0.03, 0.04, DEER_LIGHT, seg=6, rings=4)  # Spiegel (helles Hinterteil)
    for x in (-0.04, 0.04):
        for y in (-0.09, 0.12):
            s.cylinder((x, y, 0.24), (x, y, 0.0), 0.014, DEER, r1=0.009, seg=6)
            s.cylinder((x, y, 0.02), (x, y, 0.0), 0.011, DEER_DARK, seg=6)
    down = 0.5 - 0.5 * math.cos(2 * math.pi * t)  # 0 = Kopf oben, 1 = äst
    down = min(1.0, down * 1.4)
    neck_base = (0, -0.11, 0.3)
    head = (0, -0.2 - 0.03 * down, 0.43 - 0.33 * down)
    s.cylinder(neck_base, head, 0.035, DEER, r1=0.025, seg=7)
    hx, hy, hz = head
    s.blob(hx, hy - 0.035, hz, 0.03, 0.06, 0.03, DEER, seg=7, rings=4)
    s.blob(hx, hy - 0.09, hz - 0.01, 0.015, 0.015, 0.014, DEER_DARK, seg=5, rings=3)
    for sx in (-1, 1):
        # Geweih
        s.beam((hx + sx * 0.015, hy - 0.01, hz + 0.02), (hx + sx * 0.06, hy + 0.02, hz + 0.12), 0.01, BONE)
        s.beam((hx + sx * 0.04, hy + 0.0, hz + 0.07), (hx + sx * 0.08, hy - 0.03, hz + 0.1), 0.008, BONE)
        s.beam((hx + sx * 0.055, hy + 0.015, hz + 0.1), (hx + sx * 0.04, hy + 0.05, hz + 0.15), 0.008, BONE)
        # Ohren
        s.blob(hx + sx * 0.03, hy + 0.0, hz + 0.02, 0.018, 0.008, 0.01, DEER, seg=5, rings=3)
