"""Fichte – häufigster Baum, Variante 1."""
from _palette import BARK, SPRUCE

PRESET = "object"


def build(s, anim, t):
    s.cylinder((0, 0, 0), (0, 0, 0.35), 0.05, BARK, r1=0.035, seg=8)
    # drei Stufen, nach oben schmaler, leicht unregelmäßig
    for k, (z, r, h) in enumerate([(0.18, 0.32, 0.42), (0.4, 0.25, 0.38), (0.62, 0.17, 0.36)]):
        with s.at(0.01 * k, -0.01 * k, z, rot=17 * k):
            s.cylinder((0, 0, 0), (0, 0, h), r, SPRUCE, r1=0.0, seg=9, smooth=False)
