"""Eisenmine – verschalter Schacht im Boden mit Seilwinde, Lore und rötlichem Erz"""
from _palette import ORE
from _mine import finished

PRESET = "mine"
ICON = True


def build(s, anim, t):
    finished(s, ORE)
