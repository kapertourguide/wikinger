"""Münzprägerei – gemauertes Haus mit Schindeldach, großes Münzschild, Prägestock und Münztruhe davor."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("sparks", (-0.18, -0.27, 0.2))]  # Prägehammer schlägt Funken
SMOKE = [(-0.14, 0.24, 0.66)]


def build(s, anim, t):
    hut(s, 0.0, 0.14, 0.56, 0.42, 0.28, SHINGLES, 0.24, walls=STONE, gable=PLANKS, socket=STONE_DARK)
    chimney(s, -0.14, 0.24, 0.42, 0.22)
    window_y(s, 0.12, -0.07, 0.15)
    # Münzschild am Giebel
    s.cylinder((0.35, 0.14, 0.4), (0.375, 0.14, 0.4), 0.075, GOLD, seg=16)
    s.cylinder((0.376, 0.14, 0.4), (0.38, 0.14, 0.4), 0.05, HONEY, seg=12)
    # Prägestock: Klotz, Stempel, schwerer Hammer am Galgen
    px, py = -0.18, -0.27
    s.cylinder((px, py, 0), (px, py, 0.12), 0.08, BARK, seg=10, cap_mat=LOG_END)
    s.cylinder((px, py, 0.12), (px, py, 0.16), 0.035, IRON, seg=9)
    for dx in (-0.12, 0.12):
        s.box(px + dx, py, 0, 0.035, 0.035, 0.34, BEAM)
    s.box(px, py, 0.33, 0.3, 0.045, 0.04, BEAM)
    s.cylinder((px, py, 0.27), (px, py, 0.34), 0.016, IRON, seg=6)
    s.box(px, py, 0.2, 0.09, 0.07, 0.08, IRON)
    # Offene Truhe mit Münzen und Stapel daneben
    with s.at(0.22, -0.27, 0, rot=0):
        s.box(0, 0, 0, 0.18, 0.12, 0.085, PLANKS)
        for dx in (-0.07, 0.07):
            s.box(dx, 0, 0, 0.016, 0.124, 0.088, IRON)
        s.blob(0, 0, 0.085, 0.075, 0.045, 0.03, GOLD, seg=10, rings=5, jitter=0.12, seed=3, smooth=False)
        s.box(0, 0.065, 0.085, 0.18, 0.02, 0.1, PLANKS)
    coins(s, 0.38, -0.27, 5, r=0.03)
    coins(s, 0.38, -0.2, 3, r=0.03)
