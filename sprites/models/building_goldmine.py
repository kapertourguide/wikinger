"""Goldmine – verschalter Schacht im Boden mit Seilwinde, Lore und Gestein mit Goldadern"""
from _palette import GOLD, ROCK_DARK
from _mine import finished

PRESET = "mine"
ICON = True


def build(s, anim, t):
    finished(s, ROCK_DARK, nuggets=GOLD)
