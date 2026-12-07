"""Baustelle Mine – 4 Stufen: abgesteckter Stollen, Pfosten, Türsturz, Schienen."""
from _palette import BEAM, IRON, ROCK, WINDOW
from _parts import boards

PRESET = "mine"
ANIMS = {"stage": 4}


def build(s, anim, t):
    k = min(3, int(round(t * 4)))
    s.blob(-0.12, 0.12, -0.05, 0.42, 0.4, 0.36, ROCK, seg=10, rings=6, jitter=0.12, seed=4, smooth=False)
    s.box(0.24, 0.05, 0.0, 0.06, 0.2 if k else 0.12, 0.2 if k else 0.1, WINDOW)
    boards(s, 0.36, -0.26, n=5 - k, length=0.22, rot=-45)
    if k >= 1:
        for dy in (-0.12, 0.12):
            s.box(0.29, 0.05 + dy, 0, 0.05, 0.05, 0.24, BEAM)
    if k >= 2:
        s.box(0.29, 0.05, 0.23, 0.06, 0.32, 0.05, BEAM)
    if k >= 3:
        for dy in (-0.05, 0.05):
            s.beam((0.25, 0.05 + dy, 0.01), (0.5, 0.05 + dy, 0.01), 0.012, IRON)
