"""Wiederkehrende Teile für Gebäude. Alle Maße in Feldeinheiten; Tür-/Giebelseite ist +X."""
import math

from _palette import (BARK, BEAM, IRON, LOG_END, LOGS, PLANKS, PLAYER, SACK, SPRUCE, STONE, STONE_DARK, THATCH,
                      WINDOW, ROCK)


def hut(s, x, y, sx, sy, wall_h, roof_mat, roof_h, walls=LOGS, socket=STONE, gable=None, overhang=0.07,
        door=True, posts=True, ridge="x", socket_h=0.05):
    """Haus: Sockel, Wände, Eckpfosten, Satteldach. ridge="x": Giebel (mit Tür) nach +X; "y": Traufseite nach +X.
    Gibt die Firsthöhe zurück."""
    if socket is not None:
        s.box(x, y, 0, sx + 0.06, sy + 0.06, socket_h, socket)
    z0 = socket_h if socket is not None else 0
    s.box(x, y, z0, sx, sy, wall_h, walls)
    top = z0 + wall_h
    if posts:
        for px in (-sx / 2, sx / 2):
            for py in (-sy / 2, sy / 2):
                s.box(x + px, y + py, z0, 0.045, 0.045, wall_h - 0.06, BEAM)
    if ridge == "x":
        s.gable_roof(x, y, top, sx, sy, roof_h, roof_mat, gable=gable or walls, overhang=overhang, thick=0.04)
    else:
        s.gable_roof(x, y, top, sy, sx, roof_h, roof_mat, gable=gable or walls, overhang=overhang, thick=0.04, rot=90)
    if door:
        door_at(s, x + sx / 2, y, z0)
    return top + roof_h


def door_at(s, x, y, z, w=0.13, h=0.2):
    """Tür auf einer +X-Wand bei x."""
    s.box(x + 0.006, y, z, 0.02, w, h, PLANKS)
    s.box(x + 0.012, y, z + h, 0.025, w + 0.04, 0.025, BEAM)


def window_y(s, x, y, z, w=0.07, h=0.06):
    """Fenster auf einer −Y-Wand bei y."""
    s.box(x, y - 0.006, z, w + 0.03, 0.02, h + 0.03, BEAM)
    s.box(x, y - 0.012, z + 0.015, w, 0.02, h, WINDOW)


def window_x(s, x, y, z, w=0.07, h=0.06):
    """Fenster auf einer +X-Wand bei x."""
    s.box(x + 0.006, y, z, 0.02, w + 0.03, h + 0.03, BEAM)
    s.box(x + 0.012, y, z + 0.015, 0.02, w, h, WINDOW)


def chimney(s, x, y, z0, h, w=0.08, mat=STONE_DARK):
    s.box(x, y, z0, w, w, h, mat)
    s.box(x, y, z0 + h, w + 0.02, w + 0.02, 0.02, mat)


def logpile(s, x, y, rows=3, length=0.16, r=0.034, axis="y", n0=4):
    """Holzstapel; axis = Richtung der Stämme."""
    for row in range(rows):
        n = n0 - row
        for i in range(n):
            off = -((n0 - 1) * r * 2.2) / 2 + i * r * 2.2 + row * r * 1.1
            z = r + row * r * 1.8
            if axis == "y":
                s.cylinder((x + off, y + length / 2, z), (x + off, y - length / 2, z), r, BARK, seg=8, cap_mat=LOG_END)
            else:
                s.cylinder((x - length / 2, y + off, z), (x + length / 2, y + off, z), r, BARK, seg=8, cap_mat=LOG_END)


def boards(s, x, y, n=5, length=0.22, rot=0, mat=None):
    """Bretterstapel."""
    from _palette import PLANKS_LIGHT
    m = mat or PLANKS_LIGHT
    for i in range(n):
        s.box(x, y, i * 0.018, length, 0.07, 0.016, m, rot=rot + (i % 2) * 4)


def barrel(s, x, y, r=0.045, h=0.1, mat=None):
    s.cylinder((x, y, 0), (x, y, h), r, mat or PLANKS, seg=10)
    for z in (0.02, h - 0.025):
        s.cylinder((x, y, z), (x, y, z + 0.012), r + 0.004, IRON, seg=10)


def sack(s, x, y, r=0.045):
    s.blob(x, y, r * 0.9, r, r * 0.9, r * 1.0, SACK, seg=8, rings=5)


def ring(s, x, y, z, r, thick, mat, seg=12, tilt=0, rot=0, gap=0.0):
    """Ring aus kurzen Stücken; tilt = 90 stellt ihn auf. gap = offener Anteil (Armreif)."""
    with s.at(x, y, z, rot=rot, tilt_x=tilt):
        n = int(seg * (1 - gap))
        for i in range(n):
            a0, a1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
            s.cylinder((math.cos(a0) * r, math.sin(a0) * r, 0), (math.cos(a1) * r, math.sin(a1) * r, 0), thick, mat, seg=6)


def coins(s, x, y, n, r=0.03, h=0.012, mat=None, z=0.0):
    """Münzstapel, leicht versetzt."""
    from _palette import GOLD
    for i in range(n):
        dx, dy = ((i * 7) % 3 - 1) * 0.003, ((i * 5) % 3 - 1) * 0.003
        s.cylinder((x + dx, y + dy, z + i * h), (x + dx, y + dy, z + (i + 0.82) * h), r, mat or GOLD, seg=10)


def crate(s, x, y, size=0.08, rot=0):
    s.box(x, y, 0, size, size, size, PLANKS, rot=rot)


def stone_heap(s, x, y, n=6, r=0.05, seed=1, mat=None):
    import random
    rnd = random.Random(seed)
    for i in range(n):
        a = rnd.uniform(0, 2 * math.pi)
        d = rnd.uniform(0, r * 1.4)
        rr = r * rnd.uniform(0.6, 1.0)
        s.blob(x + math.cos(a) * d, y + math.sin(a) * d, rr * 0.6 + (i % 3) * 0.01, rr, rr * 0.9, rr * 0.7,
               mat or STONE, seg=6, rings=4, jitter=0.18, seed=seed + i, smooth=False)


def ore_heap(s, x, y, n, r, seed, mat, nuggets=None):
    """Haufen Brocken, mit nuggets dazwischen kleinere Stücke aus einem zweiten Material (z. B. Gold)."""
    import random
    stone_heap(s, x, y, n=n, r=r, seed=seed, mat=mat)
    if not nuggets:
        return
    rnd = random.Random(seed + 50)
    for i in range(n):
        a = 2 * math.pi * i / n + rnd.uniform(-0.3, 0.3)
        d = r * rnd.uniform(0.5, 1.7)
        rr = r * rnd.uniform(0.38, 0.55)
        s.blob(x + math.cos(a) * d, y + math.sin(a) * d, r * (1.25 - 0.45 * d / r), rr, rr * 0.9, rr * 0.75, nuggets,
               seg=6, rings=3, jitter=0.2, seed=seed + i, smooth=False)


def block(s, x, y, sx=0.1, sy=0.08, sz=0.07, rot=0, mat=None):
    s.box(x, y, 0, sx, sy, sz, mat or ROCK, rot=rot)


def fence(s, pts, h=0.1, post=0.02):
    """Zaun entlang eines Linienzugs [(x, y), …]."""
    for i, (px, py) in enumerate(pts):
        s.box(px, py, 0, post, post, h + 0.02, BEAM)
        if i > 0:
            qx, qy = pts[i - 1]
            for z in (h * 0.45, h * 0.9):
                s.beam((qx, qy, z), (px, py, z), 0.014, PLANKS)


def flag(s, x, y, z, h=0.35, w=0.16):
    """Fahnenmast mit Tuch in Spielerfarbe (zeigt nach +X)."""
    s.cylinder((x, y, z), (x, y, z + h), 0.012, BEAM, seg=6)
    top = z + h
    s.quad((x, y, top), (x + w, y - w * 0.15, top - 0.02), (x + w, y - w * 0.15, top - 0.1), (x, y, top - 0.09), PLAYER)


def sapling(s, x, y, h=0.12):
    s.cylinder((x, y, 0), (x, y, h * 0.4), 0.008, BARK, seg=5, caps=False)
    s.cylinder((x, y, h * 0.25), (x, y, h), h * 0.3, SPRUCE, r1=0, seg=7, smooth=False)


def pig(s, x, y, rot=0, size=1.0):
    from _palette import PIG
    with s.at(x, y, 0, rot=rot, scale=size):
        s.blob(0, 0, 0.05, 0.07, 0.045, 0.04, PIG, seg=8, rings=5)
        s.blob(0.065, 0, 0.06, 0.03, 0.028, 0.026, PIG, seg=7, rings=4)
        for lx in (-0.04, 0.04):
            for ly in (-0.02, 0.02):
                s.cylinder((lx, ly, 0), (lx, ly, 0.03), 0.009, PIG, seg=5, caps=False)


def roof_tilt_box(s, x, y, z, sx, sy, sz, mat, rot=0):
    s.box(x, y, z, sx, sy, sz, mat, rot=rot)
