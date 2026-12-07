"""Holzfäller – kleines Blockhaus mit Strohdach, Hackklotz und Holzstapel. Tür im Giebel nach +X (vorne rechts)."""
from _palette import BARK, BEAM, IRON, LOG_END, LOGS, PLANKS, STONE, THATCH

PRESET = "small"
ICON = True


def build(s, anim, t):
    with s.at(scale=1.1):
        # Sockel und Wände
        s.box(0, 0.03, 0, 0.6, 0.46, 0.05, STONE)
        s.box(0, 0.03, 0.05, 0.54, 0.4, 0.26, LOGS)
        for x in (-0.27, 0.27):
            for y in (-0.17, 0.23):
                s.box(x, y, 0.05, 0.045, 0.045, 0.2, BEAM)
        # Satteldach, First entlang X: Giebel mit Tür zeigt nach +X
        s.gable_roof(0, 0.03, 0.31, 0.54, 0.4, 0.24, THATCH, gable=LOGS, overhang=0.07, thick=0.04)
        # Tür und Türsturz
        s.box(0.275, 0.03, 0.05, 0.02, 0.13, 0.2, PLANKS)
        s.box(0.28, 0.03, 0.25, 0.025, 0.17, 0.025, BEAM)
        # Hackklotz mit Axt
        s.cylinder((0.38, -0.22, 0), (0.38, -0.22, 0.1), 0.065, BARK, seg=10, cap_mat=LOG_END)
        s.beam((0.37, -0.23, 0.1), (0.42, -0.17, 0.26), 0.02, BEAM)
        s.box(0.365, -0.235, 0.09, 0.08, 0.016, 0.05, IRON, rot=48)
        # Holzstapel an der −Y-Wand
        for row, n in ((0, 4), (1, 3), (2, 2)):
            for i in range(n):
                x = -0.19 + i * 0.075 + row * 0.037
                z = 0.035 + row * 0.062
                s.cylinder((x, -0.2, z), (x, -0.36, z), 0.034, BARK, seg=8, cap_mat=LOG_END)
