"""Baumstumpf – bleibt nach dem Fällen eine Weile stehen (nur Darstellung): Schnittfläche, Wurzeln, ein paar Späne."""
from _palette import BARK, LOG_END, PLANKS_LIGHT

PRESET = "object"


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.07), 0.075, BARK, r1=0.065, seg=10, cap_mat=LOG_END)
    for k, (dx, dy) in enumerate(((0.09, 0.02), (-0.05, 0.08), (-0.06, -0.07), (0.04, -0.09))):
        s.cylinder((0, 0, 0.02), (dx, dy, 0.0), 0.022, BARK, r1=0.01, seg=6)
    for k, (x, y) in enumerate(((0.12, -0.08), (0.16, -0.02), (0.1, -0.13))):
        s.box(x, y, 0, 0.03, 0.012, 0.005, PLANKS_LIGHT, rot=30 * k)
