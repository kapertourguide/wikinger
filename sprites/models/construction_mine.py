"""Baustelle Mine – 4 Stufen: Grube ausgehoben, verschalt mit Balkenkranz, Windenpfosten, Winde und Schienen."""
from _parts import boards
import _mine as m

PRESET = "mine"
ANIMS = {"stage": 4}


def build(s, anim, t):
    k = min(3, int(round(t * 4)))
    m.spoil(s, size=0.7 + 0.15 * k)
    m.shaft(s, depth=0.25 + 0.08 * k, lined=(0, 0.5, 1, 1)[k])
    if k == 0:
        m.stakes(s)
    else:
        m.rim(s)
    if k >= 2:
        m.windlass_posts(s)
    if k >= 3:
        m.windlass(s, bucket_z=-0.05)
        m.rails(s, x1=0.42)
    boards(s, 0.36, -0.26, n=5 - k, length=0.22, rot=-45)
