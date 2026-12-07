"""Baustelle large – 4 Stufen nach Baufortschritt: abgesteckt, Fundament, Wände mit Gerüst, Dachstuhl."""
from _construction import site

PRESET = "large"
ANIMS = {"stage": 4}


def build(s, anim, t):
    site(s, min(3, int(round(t * 4))), -0.45, 0.5, 1.3, 0.7, 0.3, 0.34, mat_at=(0.3, -0.32))
