"""Träger – Wikinger mit Bart; Laufen und Tragen (Arme über dem Kopf, das Spiel legt die Ware darauf).
Kittel einfärbbar: Das Spiel nutzt diese Figur auch für alle Berufe ohne eigenes Sprite, in deren Berufsfarbe."""
from _figure import figure

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8, "carry": 8}


def build(s, anim, t):
    figure(s, t, pose="carry" if anim == "carry" else "walk")
