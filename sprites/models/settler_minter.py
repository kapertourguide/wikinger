"""Münzer (Innenberuf) – nur Laufen; Kittel in Berufsfarbe, eigenes Kennzeichen."""
from _figure import figure
from _palette import *

PRESET = "settler"
DIRS = "6"
ANIMS = {"walk": 8}


def build(s, anim, t):
    figure(s, t, pose="walk", tool="hammer", hat="cap_blue", apron=APRON_LEATHER)
