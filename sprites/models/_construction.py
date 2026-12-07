"""Baustelle in 4 Stufen: 0 abgesteckt + Material, 1 Fundament + Boden, 2 Wände halb + Gerüst, 3 Wände + Dachstuhl."""
from _palette import BEAM, DIRT, LOGS, PLANKS, STONE
from _parts import boards, stone_heap


def site(s, stage, cx, cy, sx, sy, wall_h, roof_h, mat_at=(0.3, -0.3)):
    hx, hy = sx / 2, sy / 2
    s.box(cx, cy, 0, sx + 0.16, sy + 0.16, 0.006, DIRT)
    corners = [(cx - hx, cy - hy), (cx + hx, cy - hy), (cx + hx, cy + hy), (cx - hx, cy + hy)]
    mx, my = mat_at
    if stage == 0:
        # Abgesteckt: Pflöcke mit Schnur, Material liegt bereit
        for px, py in corners:
            s.box(px, py, 0, 0.022, 0.022, 0.08, BEAM)
        for i in range(4):
            (ax, ay), (bx, by) = corners[i], corners[(i + 1) % 4]
            s.beam((ax, ay, 0.07), (bx, by, 0.07), 0.006, BEAM)
        boards(s, mx, my, n=6, length=0.24, rot=-45)
        stone_heap(s, mx - 0.18, my - 0.04, n=5, r=0.045, seed=7)
        return
    # Fundament und Bretterboden
    s.box(cx, cy, 0, sx + 0.04, sy + 0.04, 0.05, STONE)
    s.box(cx, cy, 0.05, sx, sy, 0.012, PLANKS)
    if stage == 1:
        boards(s, mx, my, n=4, length=0.24, rot=-45)
        stone_heap(s, mx - 0.18, my - 0.04, n=3, r=0.04, seed=8)
        return
    z0 = 0.062
    for px, py in corners:
        s.box(px, py, z0, 0.045, 0.045, wall_h, BEAM)
    h = wall_h * (0.5 if stage == 2 else 1.0)
    # Wände nur hinten und links (−X, +Y, −Y-Hälfte), vorne offen: man sieht ins Innere
    s.box(cx - hx + 0.02, cy, z0, 0.04, sy, h, LOGS)
    s.box(cx, cy + hy - 0.02, z0, sx, 0.04, h, LOGS)
    s.box(cx - hx / 2, cy - hy + 0.02, z0, sx / 2, 0.04, h * (0.6 if stage == 2 else 1.0), LOGS)
    if stage == 2:
        # Gerüst vorne rechts
        for gx in (cx + hx + 0.07,):
            for gy in (cy - hy + 0.05, cy + hy - 0.05):
                s.box(gx, gy, 0, 0.02, 0.02, wall_h + 0.08, BEAM)
            s.beam((gx, cy - hy + 0.05, wall_h * 0.6), (gx, cy + hy - 0.05, wall_h * 0.6), 0.03, PLANKS)
        boards(s, mx, my, n=3, length=0.22, rot=-45)
        return
    # Stufe 3: Dachstuhl (Sparren und First), noch ohne Deckung
    top = z0 + wall_h
    s.beam((cx - hx, cy, top + roof_h), (cx + hx, cy, top + roof_h), 0.03, BEAM)
    n = max(3, int(sx / 0.14))
    for i in range(n + 1):
        x = cx - hx + sx * i / n
        for sgn in (-1, 1):
            s.beam((x, cy + sgn * (hy + 0.03), top), (x, cy, top + roof_h), 0.022, BEAM)
    s.beam((cx + hx + 0.1, cy - hy + 0.02, 0), (cx + hx + 0.02, cy - hy + 0.02, top + 0.05), 0.015, BEAM)
    s.beam((cx + hx + 0.1, cy - hy + 0.1, 0), (cx + hx + 0.02, cy - hy + 0.1, top + 0.05), 0.015, BEAM)
