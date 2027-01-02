"""Granitmine – verschalter Schacht im Boden mit Seilwinde, Lore und hellen Granitbrocken"""
from _palette import ROCK_LIGHT
from _mine import finished

PRESET = "mine"
ICON = True


def build(s, anim, t):
    finished(s, ROCK_LIGHT)
