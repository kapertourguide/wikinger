"""Gemeinsame Teile der Minen: Schacht als Loch im Boden, Holzrahmen, Seilwinde, Lore."""
from _palette import BEAM, IRON, PLANKS, ROCK_DARK, SOIL, WINDOW, DIRT, BARK
from _parts import ore_heap, stone_heap

SX, SY = -0.04, 0.06  # Schachtmitte
HALF = 0.2           # halbe Kantenlänge der Öffnung


def shaft(s, depth=0.5, lined=1.0, wall=PLANKS, earth=SOIL):
    """Senkrechter Schacht. lined = Anteil der Tiefe mit Bretterverschalung (Rest: Erde)."""
    h = HALF
    corners = [(SX - h, SY - h), (SX + h, SY - h), (SX + h, SY + h), (SX - h, SY + h)]
    s.hole(corners)
    zl = -depth * lined
    for i in range(4):
        (ax, ay), (bx, by) = corners[i], corners[(i + 1) % 4]
        if lined > 0:
            s.quad((ax, ay, 0), (bx, by, 0), (bx, by, zl), (ax, ay, zl), wall)
        if lined < 1:
            s.quad((ax, ay, zl), (bx, by, zl), (bx, by, -depth), (ax, ay, -depth), earth)
    s.poly([(x, y, -depth) for x, y in corners], WINDOW)


def rim(s):
    """Balkenkranz um die Öffnung."""
    h, t = HALF + 0.025, 0.05
    s.box(SX, SY - h, 0, 2 * h + t, t, 0.045, BEAM)
    s.box(SX, SY + h, 0, 2 * h + t, t, 0.045, BEAM)
    s.box(SX - h, SY, 0, t, 2 * h - t, 0.045, BEAM)
    s.box(SX + h, SY, 0, t, 2 * h - t, 0.045, BEAM)


def stakes(s):
    """Abgesteckte Ecken (Baubeginn)."""
    h = HALF + 0.06
    for dx in (-h, h):
        for dy in (-h, h):
            s.box(SX + dx, SY + dy, 0, 0.025, 0.025, 0.09, BEAM)


def spoil(s, size=1.0):
    """Ausgehobene Erde hinter dem Schacht – flach, kein Hügel."""
    s.blob(SX - 0.34, SY + 0.32, -0.02, 0.17 * size, 0.13 * size, 0.07 * size, DIRT, seg=9, rings=5,
           jitter=0.15, seed=3, smooth=False)
    stone_heap(s, SX - 0.36, SY + 0.12, n=5, r=0.04, seed=2, mat=ROCK_DARK)


def windlass_posts(s):
    y0, y1 = SY - HALF - 0.05, SY + HALF + 0.05
    for y in (y0, y1):
        s.box(SX, y, 0, 0.045, 0.045, 0.22, BEAM)
        s.beam((SX - 0.08, y, 0.0), (SX, y, 0.15), 0.02, BEAM)  # Strebe


def windlass(s, bucket_z=-0.16):
    y0, y1 = SY - HALF - 0.05, SY + HALF + 0.05
    s.cylinder((SX, y0, 0.2), (SX, y1, 0.2), 0.03, BARK, seg=10)
    s.beam((SX, y0 - 0.01, 0.2), (SX, y0 - 0.06, 0.2), 0.012, BEAM)  # Kurbel
    s.beam((SX, y0 - 0.06, 0.2), (SX + 0.07, y0 - 0.06, 0.2), 0.012, BEAM)
    s.beam((SX, SY, 0.18), (SX, SY, bucket_z + 0.07), 0.006, IRON)  # Seil
    s.cylinder((SX, SY, bucket_z), (SX, SY, bucket_z + 0.07), 0.04, PLANKS, r1=0.045, seg=10)


def rails(s, x1=0.55):
    for dy in (-0.05, 0.05):
        s.beam((SX + HALF + 0.03, SY + dy, 0.01), (x1, SY + dy, 0.01), 0.012, IRON)
    for i in range(4):
        x = SX + HALF + 0.08 + i * 0.1
        if x < x1:
            s.box(x, SY, 0, 0.035, 0.15, 0.012, BEAM)


def cart(s, load, nuggets=None):
    with s.at(0.4, SY, 0.02):
        s.box(0, 0, 0.03, 0.14, 0.1, 0.07, PLANKS)
        s.blob(0, 0, 0.1, 0.06, 0.045, 0.03, load, seg=7, rings=4)
        if nuggets:
            for i, (x, y) in enumerate([(-0.03, -0.02), (0.02, 0.015), (0.03, -0.025), (-0.01, 0.02)]):
                s.blob(x, y, 0.125, 0.02, 0.018, 0.014, nuggets, seg=6, rings=3, jitter=0.2, seed=i, smooth=False)


def finished(s, load, nuggets=None):
    """Fertige Mine. nuggets = zweites Material zwischen den Brocken (Goldadern)."""
    spoil(s)
    shaft(s, depth=0.5)
    rim(s)
    windlass_posts(s)
    windlass(s)
    rails(s)
    cart(s, load, nuggets)
    ore_heap(s, 0.3, -0.28, n=8, r=0.07, seed=5, mat=load, nuggets=nuggets)
