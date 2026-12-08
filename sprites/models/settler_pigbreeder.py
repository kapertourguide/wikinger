"""Innenberuf pigbreeder – Laufen (und Tragen); Kittel in Berufsfarbe, eigenes Kennzeichen."""
from _figure import figure
from _palette import *

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8}


def build(s, anim, t):
    if anim == "carry":
        figure(s, t, pose="carry", hat="hat_brown", apron=None)
    else:
        figure(s, t, pose="walk", tool="staff", hat="hat_brown", apron=None, carry_item=None)
