"""Baustelle small – 4 Stufen nach Baufortschritt: abgesteckt, Fundament, Wände mit Gerüst, Dachstuhl."""
from _construction import site

PRESET = "small"
ANIMS = {"stage": 4}


def build(s, anim, t):
    site(s, min(3, int(round(t * 4))), 0.0, 0.04, 0.5, 0.4, 0.24, 0.22, mat_at=(0.32, -0.3))
