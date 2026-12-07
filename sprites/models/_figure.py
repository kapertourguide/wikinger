"""Siedler-Figur (Wikinger), schaut nach −Y. Kittel in Material PLAYER: das Spiel färbt ihn in der Berufsfarbe."""
import math

from _palette import BELT, BOOTS, HAIR, PLAYER, SKIN, TROUSERS

HIP = 0.2
LEG = 0.2
SHOULDER = 0.355
ARM = 0.155


def limb(s, top, length, angle, r, mat, side=0.0, r1=None):
    """Glied vom Gelenk top aus nach unten, nach vorn/hinten geschwenkt (angle, Grad) und seitlich (side, Grad)."""
    with s.at(*top, tilt_x=angle, tilt_y=side):
        s.cylinder((0, 0, 0), (0, 0, -length), r, mat, r1=r1, seg=6)
        end = (0, 0, -length)
    return end


def figure(s, t, pose="walk", moving=True):
    ph = 2 * math.pi * t
    swing = math.sin(ph) * 30 if moving else 0.0
    bob = (abs(math.cos(ph)) * 0.012) if moving else 0.0
    hip = HIP + bob
    # Beine mit Stiefeln
    for side, sg in ((-1, 1), (1, -1)):
        x = side * 0.036
        a = math.radians(sg * swing)
        limb(s, (x, 0, hip), LEG - 0.02, sg * swing, 0.024, TROUSERS, r1=0.02)
        fy = (LEG - 0.02) * math.sin(a)
        fz = hip - (LEG - 0.02) * math.cos(a)
        s.box(x, fy - 0.012, max(0.0, fz - 0.025), 0.04, 0.065, 0.03, BOOTS)
    # Rumpf: Kittel (einfärbbar), Gürtel
    s.cylinder((0, 0, hip - 0.04), (0, 0, SHOULDER + bob), 0.068, PLAYER, r1=0.058, seg=10)
    s.cylinder((0, 0, hip + 0.01), (0, 0, hip + 0.03), 0.07, BELT, seg=10, caps=False)
    s.blob(0, 0, SHOULDER + bob + 0.01, 0.07, 0.05, 0.025, PLAYER, seg=8, rings=4)
    # Kopf mit Haar und Bart
    hz = SHOULDER + bob + 0.085
    s.cylinder((0, 0, SHOULDER + bob), (0, 0, hz - 0.03), 0.02, SKIN, seg=6, caps=False)
    s.blob(0, 0, hz, 0.05, 0.05, 0.056, SKIN, seg=9, rings=6)
    s.blob(0, 0.012, hz + 0.018, 0.053, 0.05, 0.045, HAIR, seg=9, rings=5)
    s.blob(0, -0.036, hz - 0.032, 0.034, 0.022, 0.036, HAIR, seg=7, rings=4)
    # Arme
    for side, sg in ((-1, -1), (1, 1)):
        top = (side * 0.078, 0, SHOULDER + bob - 0.01)
        if pose == "carry":
            # Arme hoch, halten die Last über dem Kopf
            limb(s, top, ARM, -165 + sg * 4, 0.018, PLAYER, side=side * 12, r1=0.016)
        else:
            limb(s, top, ARM, sg * swing * 0.9, 0.018, PLAYER, side=side * 8, r1=0.016)
