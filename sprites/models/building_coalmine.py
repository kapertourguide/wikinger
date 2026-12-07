"""Kohlemine – verschalter Schacht im Boden mit Seilwinde, Lore und Kohlehaufen"""
from _palette import COAL
from _mine import finished

PRESET = "mine"
ICON = True


def build(s, anim, t):
    finished(s, COAL)
