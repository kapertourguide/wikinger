"""Mühle B – Turmwindmühle aus Stein mit Kegeldach aus Stroh"""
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
    s.cylinder((0, 0.04, 0), (0, 0.04, 0.5), 0.24, STONE, r1=0.19, seg=16, caps=True)
    s.cone(0, 0.04, 0.5, 0.24, 0.22, THATCH, seg=16)
    door_at(s, 0.225, 0.04, 0, w=0.11, h=0.18)
    window_x(s, 0.2, 0.04, 0.3)
    sails(s, 0.17, -0.13, 0.52, r=0.44, ang=30)
    sack(s, 0.33, -0.12)
    sack(s, 0.3, -0.21)
