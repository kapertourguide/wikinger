"""Baustelle medium – 4 Stufen nach Baufortschritt: abgesteckt, Fundament, Wände mit Gerüst, Dachstuhl."""
from _construction import site

PRESET = "medium"
ANIMS = {"stage": 4}


def build(s, anim, t):
    site(s, min(3, int(round(t * 4))), 0.0, 0.06, 0.62, 0.46, 0.28, 0.24, mat_at=(0.36, -0.32))
