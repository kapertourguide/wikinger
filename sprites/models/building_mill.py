"""Mühle – Turmwindmühle aus Stein mit Kegeldach aus Stroh (Flügel: building_mill_sails)"""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("flour", (0.27, 0.04, 0.06))]  # Mühlentür: Mehlstaub


def build(s, anim, t):
    s.cylinder((0, 0.04, 0), (0, 0.04, 0.5), 0.24, STONE, r1=0.19, seg=16, caps=True)
    s.cone(0, 0.04, 0.5, 0.24, 0.22, THATCH, seg=16)
    door_at(s, 0.225, 0.04, 0, w=0.11, h=0.18)
    window_x(s, 0.2, 0.04, 0.3)
    sack(s, 0.33, -0.12)
    sack(s, 0.3, -0.21)


def build_icon(s, anim, t):
    """Icon: Turm mit Flügeln (im Spiel sind die Flügel ein eigenes, drehendes Sprite)."""
    import importlib
    build(s, anim, t)
    importlib.import_module("building_mill_sails").build(s, "spin", 0.0)
