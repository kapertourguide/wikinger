"""Bauarbeiter – Wikinger mit hammer; Laufen (Werkzeug über der Schulter), Tragen, Arbeiten. Kittel in Berufsfarbe."""
from _figure import figure

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8, "carry": 8, "work": 8}


def build(s, anim, t):
    figure(s, t, pose=anim, tool="hammer", hat="cap_leather")
