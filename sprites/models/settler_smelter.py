"""Innenberuf smelter – Laufen (und Tragen); Kittel in Berufsfarbe, eigenes Kennzeichen."""
from _figure import figure
from _palette import *

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8}


def build(s, anim, t):
    if anim == "carry":
        figure(s, t, pose="carry", hat="cap_grey", apron=APRON_LEATHER)
    else:
        figure(s, t, pose="walk", tool="shovel", hat="cap_grey", apron=APRON_LEATHER, carry_item=None)
