"""Innenberuf miner – Laufen (und Tragen); Kittel in Berufsfarbe, eigenes Kennzeichen."""
from _figure import figure
from _palette import *

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8}


def build(s, anim, t):
    if anim == "carry":
        figure(s, t, pose="carry", hat="hood_dark", apron=None)
    else:
        figure(s, t, pose="walk", tool="pickaxe", hat="hood_dark", apron=None, carry_item=None)
