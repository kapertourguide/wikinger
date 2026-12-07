"""Mühle C – achteckige Holländermühle mit Schindelhaube auf Steinsockel"""
from _palette import *
from _parts import *

PRESET = "medium"

def sails(s, hx, hy, hz, r=0.42, ang=15):
    """Windmühlenflügel, Nabe bei (hx, hy, hz), Flügelebene schaut zum Betrachter (+X/−Y)."""
    import math
    ax = (0.707, -0.707, 0)
    e1 = (0.707 * 0.707, 0.707 * 0.707, 0)  # waagerecht in der Ebene
    for k in range(4):
        a = math.radians(ang + 90 * k)
        dx, dy, dz = math.cos(a) * 0.707, math.cos(a) * 0.707, math.sin(a)
        tip = (hx + dx * r, hy + dy * r, hz + dz * r)
        s.beam((hx, hy, hz), tip, 0.022, BEAM)
        # Segeltuch neben dem Arm
        b = math.radians(ang + 90 * k + 90)
        ox, oy, oz = math.cos(b) * 0.707 * 0.1, math.cos(b) * 0.707 * 0.1, math.sin(b) * 0.1
        p0 = (hx + dx * r * 0.25, hy + dy * r * 0.25, hz + dz * r * 0.25)
        s.quad(p0, tip, (tip[0] + ox, tip[1] + oy, tip[2] + oz), (p0[0] + ox, p0[1] + oy, p0[2] + oz), SAIL)
    s.cylinder((hx - 0.03, hy + 0.03, hz), (hx + 0.03, hy - 0.03, hz), 0.035, BEAM, seg=8)


def build(s, anim, t):
    import math
    pts = [(math.cos(2 * math.pi * i / 8 + math.pi / 8) * 0.27, 0.04 + math.sin(2 * math.pi * i / 8 + math.pi / 8) * 0.27) for i in range(8)]
    s.prism(pts, 0, 0.12, STONE)
    pts2 = [(x * 0.82, 0.04 + (y - 0.04) * 0.82) for x, y in pts]
    s.prism(pts2, 0.12, 0.52, PLANKS)
    s.blob(0, 0.04, 0.52, 0.2, 0.2, 0.14, SHINGLES, seg=10, rings=6)
    door_at(s, 0.245, 0.04, 0.0, w=0.11, h=0.17)
    s.box(0.28, 0.04, 0.12, 0.08, 0.3, 0.02, PLANKS)
    sails(s, 0.16, -0.12, 0.56, r=0.44, ang=45)
