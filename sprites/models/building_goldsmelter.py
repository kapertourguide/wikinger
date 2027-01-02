"""Goldschmelze – runder Lehmofen mit Schornstein unter halb offenem Schindeldach, Golderz und fertige Barren davor."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("glow", (0.1, -0.18, 0.09)), ("embers", (0.1, -0.18, 0.13))]
SMOKE = [(0.06, -0.06, 0.6)]


def build(s, anim, t):
    # Schuppen hinten
    hut(s, -0.14, 0.2, 0.44, 0.3, 0.24, SHINGLES, 0.18, walls=LOGS, door=False)
    # Kuppelofen vorn
    ox, oy = 0.06, -0.06
    s.cylinder((ox, oy, 0), (ox, oy, 0.05), 0.21, STONE, seg=14)
    dome = ((0.05, 0.18), (0.12, 0.176), (0.18, 0.155), (0.23, 0.12), (0.27, 0.07))
    for (z0, r0), (z1, r1) in zip(dome, dome[1:]):
        s.cylinder((ox, oy, z0), (ox, oy, z1), r0, CLAY, r1=r1, seg=14)
    s.cylinder((ox, oy, 0.22), (ox, oy, 0.58), 0.075, CLAY, r1=0.05, seg=10)
    s.cylinder((ox, oy, 0.56), (ox, oy, 0.59), 0.062, STONE_DARK, seg=10)
    s.cylinder((ox, oy, 0.3), (ox, oy, 0.315), 0.074, IRON, seg=10, caps=False)
    # Ofenmund nach vorn links, flüssiges Gold in der Rinne
    s.box(ox + 0.02, oy - 0.16, 0.05, 0.12, 0.06, 0.1, STONE_DARK)
    s.box(ox + 0.02, oy - 0.187, 0.055, 0.08, 0.012, 0.07, EMBER)
    s.box(ox + 0.02, oy - 0.25, 0.02, 0.05, 0.13, 0.02, STONE_DARK)
    s.box(ox + 0.02, oy - 0.25, 0.04, 0.025, 0.12, 0.004, GOLD)
    # Golderz und Kohle
    ore_heap(s, -0.3, -0.22, n=8, r=0.06, seed=4, mat=ROCK_DARK, nuggets=GOLD)
    stone_heap(s, 0.36, 0.2, n=6, r=0.05, seed=2, mat=COAL)
    # Barrenstapel auf Brett
    s.box(0.34, -0.24, 0, 0.2, 0.16, 0.02, PLANKS)
    for i in range(3):
        s.box(0.34, -0.29 + i * 0.05, 0.02, 0.13, 0.036, 0.03, GOLD)
    for i in range(2):
        s.box(0.34, -0.265 + i * 0.05, 0.05, 0.13, 0.036, 0.03, GOLD)
