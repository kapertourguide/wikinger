"""Met-Brauerei – Haus mit Holzschindeln, davor Kupferkessel über dem Feuer und Metfässer."""
from _palette import *
from _parts import *

PRESET = "medium"
ICON = True
FX = [("glow", (-0.18, -0.34, 0.05))]  # Feuer unter dem Kessel
SMOKE = [(-0.12, 0.26, 0.64)]


def big_barrel(s, x, y, z, r=0.075, length=0.17):
    """Liegendes Fass, Boden nach vorn links (−Y)."""
    s.cylinder((x, y - length / 2, z), (x, y, z), r * 0.88, PLANKS, r1=r, seg=12, cap_mat=PLANKS_LIGHT)
    s.cylinder((x, y, z), (x, y + length / 2, z), r, PLANKS, r1=r * 0.88, seg=12)
    for dy in (-0.06, 0.05):
        s.cylinder((x, y + dy, z), (x, y + dy + 0.014, z), r + 0.003, IRON, seg=12, caps=False)


def build(s, anim, t):
    hut(s, 0.02, 0.16, 0.56, 0.4, 0.26, SHINGLES, 0.24, walls=LOGS)
    chimney(s, -0.12, 0.26, 0.4, 0.22)
    # Kupferkessel auf Steinen über dem Feuer
    kx, ky = -0.2, -0.26
    for a in range(5):
        an = 2 * math.pi * a / 5 + 0.3
        s.box(kx + math.cos(an) * 0.1, ky + math.sin(an) * 0.1, 0, 0.06, 0.05, 0.07, STONE_DARK, rot=math.degrees(an))
    s.blob(kx, ky, 0.03, 0.06, 0.06, 0.03, EMBER, seg=8, rings=4)
    s.cylinder((kx, ky, 0.07), (kx, ky, 0.2), 0.09, COPPER, r1=0.125, seg=14)
    s.cylinder((kx, ky, 0.195), (kx, ky, 0.21), 0.135, COPPER, seg=14)
    s.cylinder((kx, ky, 0.205), (kx, ky, 0.213), 0.115, HONEY, seg=14)
    s.beam((kx + 0.02, ky, 0.2), (kx + 0.1, ky + 0.06, 0.34), 0.016, PLANKS_LIGHT)  # Rührstab
    # Metfässer: zwei liegend, eins obenauf
    for px in (0.1, 0.27):
        big_barrel(s, px, -0.24, 0.085)
    big_barrel(s, 0.185, -0.24, 0.215)
    s.box(0.185, -0.3, 0, 0.36, 0.02, 0.025, BEAM)
    sack(s, 0.4, 0.34)
