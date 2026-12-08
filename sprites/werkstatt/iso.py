"""
Kleine Software-3D-Werkstatt für die isometrischen Sprites (nur numpy).
Kamera, Licht und Maße sind dieselben wie in blender/render_sprites.py:
1 Feld = 1 × 1 Einheit, Feldmitte im Ursprung, Raute 128 × 64 px (doppelte Auflösung), Licht von links oben.
"""
import math
from contextlib import contextmanager

import numpy as np

TILE_W = 64
RES = 4  # Sprites liegen in vierfacher Auflösung vor (scharf auch beim Hineinzoomen und auf hochauflösenden Bildschirmen)
SS = 2  # Supersampling (Kantenglättung); zusammen mit RES = 4 wie früher 4 × 4 Abtastungen je Spielpixel
PPU = TILE_W * RES / math.sqrt(2)  # ≈ 90,5 px je Einheit waagerecht
HEIGHT_STEP = 8 / (TILE_W / math.sqrt(2) * math.cos(math.radians(30)))  # ≈ 0,204: eine Höhenstufe im Spiel


def rot_z(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1.0]])


def rot_x(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[1.0, 0, 0], [0, c, -s], [0, s, c]])


CAM = rot_z(math.radians(45)) @ rot_x(math.radians(60))
RIGHT, UP, BACK = CAM[:, 0].copy(), CAM[:, 1].copy(), CAM[:, 2].copy()
SUN_ELEVATION = 50
SUN = np.array([math.cos(math.radians(SUN_ELEVATION)), 0.0, -math.sin(math.radians(SUN_ELEVATION))])  # Lichtrichtung
TO_SUN = -SUN

# Leinwände in Pixeln bei 2× (wie im Blender-Skript); gerendert wird in RES, siehe canvas().
# anchor_y = Abstand der Feldmitte vom unteren Rand
PRESETS = {
    "texture": {"w": 256, "h": 256, "topdown": True},
    "object": {"w": 192, "h": 224, "anchor_y": 40},
    "small": {"w": 192, "h": 224, "anchor_y": 48},
    "medium": {"w": 256, "h": 288, "anchor_y": 56},
    "large": {"w": 384, "h": 384, "anchor_y": 72},
    "mine": {"w": 256, "h": 256, "anchor_y": 56},
    "flag": {"w": 96, "h": 112, "anchor_y": 30},
    "settler": {"w": 96, "h": 88, "anchor_y": 12},
    "ware": {"w": 32, "h": 32, "anchor_y": 6},
    "icon": {"w": 128, "h": 128, "fit": True},
}

# Bildrichtung → Blickrichtung (x, y) in Feldkoordinaten
DIRS6 = [("E", (1, 1)), ("SE", (1, 0)), ("SW", (0, -1)), ("W", (-1, -1)), ("NW", (-1, 0)), ("NE", (0, 1))]
DIRS8 = [("E", (1, 1)), ("SE", (1, 0)), ("S", (1, -1)), ("SW", (0, -1)),
         ("W", (-1, -1)), ("NW", (-1, 0)), ("N", (-1, 1)), ("NE", (0, 1))]
DIRECTIONS = {"1": [("", None)], "6": DIRS6, "8": DIRS8}


def canvas(preset):
    """Leinwandgröße (Breite, Höhe, Anker von unten) in gerenderten Pixeln bei RES."""
    k = RES / 2
    w, h = int(round(preset["w"] * k)), int(round(preset["h"] * k))
    return w, h, preset.get("anchor_y", preset["h"] / 2) * k


def screen_offset(p):
    """Punkt (Feldeinheiten, Feldmitte = Ursprung) → Versatz im Spiel in logischen Pixeln vom Fußpunkt (x nach rechts, y nach unten)."""
    p = np.asarray(p, dtype=float)
    k = TILE_W / math.sqrt(2)
    return [round(float(p @ RIGHT) * k, 1), round(-float(p @ UP) * k, 1)]


def facing_angle(vec):
    """Drehung um Z, damit ein Modell, das nach −Y schaut, in Richtung vec schaut."""
    return 0.0 if vec is None else math.atan2(vec[1], vec[0]) + math.pi / 2


# ---------------------------------------------------------------- Farben
def rgb(c):
    if isinstance(c, str):
        c = c.lstrip("#")
        return np.array([int(c[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.asarray(c, dtype=float)


def to_lin(c):
    c = np.asarray(c, dtype=float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)


# ---------------------------------------------------------------- Rauschen
def _hash(ix, iy, iz, seed=0.0):
    h = np.sin(ix * 127.1 + iy * 311.7 + iz * 74.7 + seed * 19.19) * 43758.5453
    return h - np.floor(h)


def vnoise(p, seed=0.0):
    """Wertrauschen 0..1 für Punkte p (k, 3)."""
    i = np.floor(p)
    f = p - i
    u = f * f * (3 - 2 * f)
    out = 0.0
    for dx in (0, 1):
        for dy in (0, 1):
            for dz in (0, 1):
                w = (u[:, 0] if dx else 1 - u[:, 0]) * (u[:, 1] if dy else 1 - u[:, 1]) * (u[:, 2] if dz else 1 - u[:, 2])
                out = out + w * _hash(i[:, 0] + dx, i[:, 1] + dy, i[:, 2] + dz, seed)
    return out


def fbm(p, octaves=3, seed=0.0):
    tot, amp, norm = 0.0, 1.0, 0.0
    for o in range(octaves):
        tot = tot + amp * vnoise(p * (2 ** o), seed + o * 7.3)
        norm += amp
        amp *= 0.5
    return tot / norm


# ---------------------------------------------------------------- Materialien
class Mat:
    """
    Material: Grundfarbe (sRGB, '#rrggbb') und ein prozedurales Muster.
    pattern: plain | planks | logs | thatch | shingles | stone | bark | leaves | grass | dirt | metal
    scale: Mustergröße (1 = Standard), var: Stärke der Unruhe, color2: zweite Farbe für Mischungen,
    player: True = Teil in Spielerfarbe (wird weiß gerendert und zusätzlich als Maske ausgegeben).
    occlude: True = unsichtbarer Verdecker (verdeckt, wirft keinen Bodenschatten, erscheint nicht im Bild) –
    für Überlagerungen, die genau über einem anderen Sprite liegen (Schweine im Gehege).
    """

    def __init__(self, color, pattern="plain", scale=1.0, var=None, color2=None, player=False, seed=0.0, emit=0.0,
                 occlude=False):
        self.occlude = occlude
        self.color = rgb(color)
        self.color2 = rgb(color2) if color2 is not None else None
        self.pattern = pattern
        self.scale = scale
        self.var = var
        self.player = player
        self.seed = seed
        self.emit = emit


def _tangent(n):
    t = np.cross(n, np.array([0.0, 0.0, 1.0]))
    ln = np.linalg.norm(t, axis=1, keepdims=True)
    flat = ln[:, 0] < 0.2
    t = np.where(flat[:, None], np.array([1.0, 0.0, 0.0]), t / np.maximum(ln, 1e-9))
    return t, flat


def _rows(p, n, row_h, col_w, offset=0.5):
    """Reihen und Spalten für Bretter, Steine und Schindeln. Gibt (Zeile, Spalte, frac_z, frac_u) zurück."""
    t, flat = _tangent(n)
    u = (p * t).sum(1)
    v = np.where(flat, p[:, 1], p[:, 2])
    row = np.floor(v / row_h)
    fz = v / row_h - row
    uu = u / col_w + offset * (row % 2)
    col = np.floor(uu)
    fu = uu - col
    return row, col, fz, fu, u, v


def albedo(mat, p, n):
    """Grundfarbe (sRGB) je Pixel. p: Szenenkoordinaten (k, 3), n: Normalen (k, 3)."""
    k = len(p)
    s = mat.scale
    sd = mat.seed
    v = np.ones(k)
    mix = None
    pat = mat.pattern
    if pat == "plain" or pat == "metal":
        var = 0.06 if mat.var is None else mat.var
        v = 1 + var * (fbm(p * 7 / s, 2, sd) - 0.5) * 2
    elif pat in ("planks", "logs"):
        var = 0.12 if mat.var is None else mat.var
        row, col, fz, fu, u, vv = _rows(p, n, 0.075 * s, 0.6 * s, 0.37)
        v = 1 + var * (_hash(row, col, 1, sd) - 0.5) * 2
        grain = fbm(np.stack([u * 2 / s, vv * 30 / s, row], 1), 3, sd + 3)
        v *= 0.9 + 0.2 * grain
        if pat == "logs":
            v *= 0.62 + 0.45 * np.sin(np.pi * np.clip(fz, 0, 1)) ** 0.6
        else:
            v *= np.where(fz < 0.12, 0.55, 1.0)
            v *= np.where(fu < 0.025, 0.7, 1.0)
    elif pat == "thatch":
        var = 0.28 if mat.var is None else mat.var
        t, flat = _tangent(n)
        u = (p * t).sum(1)
        q = np.stack([u * 70 / s, p[:, 2] * 6 / s, np.zeros(k)], 1)
        streak = fbm(q, 2, sd)
        v = 1 + var * (streak - 0.5) * 2
        v *= 0.92 + 0.16 * fbm(p * 9 / s, 2, sd + 4)
        band = (p[:, 2] / (0.09 * s)) % 1
        v *= 0.86 + 0.14 * np.clip(band * 3, 0, 1)  # Lagen: Unterkante jeder Lage dunkler
    elif pat == "shingles":
        var = 0.14 if mat.var is None else mat.var
        row, col, fz, fu, u, vv = _rows(p, n, 0.07 * s, 0.1 * s)
        v = 1 + var * (_hash(row, col, 2, sd) - 0.5) * 2
        v *= 0.8 + 0.25 * fz  # Unterkante jeder Reihe dunkler
        v *= np.where(fu < 0.08, 0.75, 1.0)
    elif pat == "stone":
        var = 0.18 if mat.var is None else mat.var
        row, col, fz, fu, u, vv = _rows(p, n, 0.085 * s, 0.14 * s)
        v = 1 + var * (_hash(row, col, 3, sd) - 0.5) * 2
        v *= 0.9 + 0.2 * fbm(p * 25 / s, 2, sd)
        edge = np.minimum(np.minimum(fz, 1 - fz) * 0.085, np.minimum(fu, 1 - fu) * 0.14) / s
        v *= np.where(edge < 0.008, 0.6, 1.0)
    elif pat == "bark":
        var = 0.25 if mat.var is None else mat.var
        t, flat = _tangent(n)
        u = (p * t).sum(1)
        v = 1 + var * (fbm(np.stack([u * 30 / s, p[:, 2] * 4 / s, p[:, 0] * 0], 1), 3, sd) - 0.5) * 2
    elif pat == "leaves":
        var = 0.45 if mat.var is None else mat.var
        f = fbm(p * 11 / s, 3, sd)
        v = 1 + var * (f - 0.5) * 2
        if mat.color2 is not None:
            mix = np.clip((fbm(p * 4 / s, 2, sd + 9) - 0.35) * 2.5, 0, 1)
    elif pat == "turf":
        # Grassoden-Dach: unregelmäßige Lagen mit weichen Fugen, senkrechte Halme, trockene Flecken
        var = 0.14 if mat.var is None else mat.var
        t, flat = _tangent(n)
        u = (p * t).sum(1)
        row_h = 0.055 * s
        wobble = (fbm(np.stack([u * 9 / s, p[:, 2] * 3 / s, np.zeros(k)], 1), 2, sd + 5) - 0.5) * 0.9
        rz = p[:, 2] / row_h + wobble
        row = np.floor(rz)
        fz = rz - row
        v = 1 + var * (_hash(row, np.floor(u / (0.2 * s) + 0.5 * row), 4, sd) - 0.5) * 2
        blades = fbm(np.stack([u * 110 / s, p[:, 2] * 16 / s, row], 1), 2, sd + 2)
        v *= 0.84 + 0.32 * blades
        v *= 0.86 + 0.14 * np.clip(fz * 4, 0, 1)  # weiche, dunklere Unterkante jeder Lage
        if mat.color2 is not None:
            mix = np.clip((fbm(p * 5 / s, 2, sd + 7) - 0.55) * 3, 0, 1)
    elif pat == "net":
        var = 0.1 if mat.var is None else mat.var
        t, flat = _tangent(n)
        u = (p * t).sum(1)
        gu = (u * 28 / s) % 1
        gz = (p[:, 2] * 28 / s) % 1
        knot = (gu < 0.22) | (gz < 0.22)
        v = np.where(knot, 1.0, 0.55) * (1 + var * (fbm(p * 20, 2, sd) - 0.5))
    elif pat in ("grass", "dirt"):
        var = (0.25 if pat == "grass" else 0.3) if mat.var is None else mat.var
        v = 1 + var * (fbm(p * 18 / s, 3, sd) - 0.5) * 2
        if mat.color2 is not None:
            mix = np.clip((fbm(p * 3 / s, 2, sd + 5) - 0.4) * 3, 0, 1)
    else:
        raise ValueError(f"unbekanntes Muster {pat}")
    col = np.tile(mat.color, (k, 1))
    if mix is not None:
        col = col * (1 - mix[:, None]) + mat.color2 * mix[:, None]
    return np.clip(col * v[:, None], 0, 1)


# ---------------------------------------------------------------- Szene und Grundkörper
class Scene:
    """Sammelt Dreiecke. Koordinaten in Feldeinheiten, z nach oben, Feldmitte = (0, 0, 0)."""

    def __init__(self):
        self.P, self.N, self.M = [], [], []
        self.mats = []
        self.openings = []  # Löcher im Boden: Vielecke (z = 0); Unterirdisches nur darin sichtbar
        self.shadow_only = []  # Dreiecke, die nur Schatten werfen (Boden um ein Loch)
        self._mid = {}
        self._stack = [np.eye(4)]

    # Transformationen
    @contextmanager
    def at(self, x=0.0, y=0.0, z=0.0, rot=0.0, scale=1.0, tilt_x=0.0, tilt_y=0.0):
        """Verschieben, dann um Z drehen (Grad), kippen um X/Y (Grad), gleichmäßig skalieren."""
        m = np.eye(4)
        r = rot_z(math.radians(rot)) @ rot_x(math.radians(tilt_x)) @ _rot_y(math.radians(tilt_y))
        m[:3, :3] = r * scale
        m[:3, 3] = (x, y, z)
        self._stack.append(self._stack[-1] @ m)
        try:
            yield self
        finally:
            self._stack.pop()

    def _xf(self, pts):
        m = self._stack[-1]
        pts = np.asarray(pts, dtype=float)
        return pts @ m[:3, :3].T + m[:3, 3]

    def _xn(self, ns):
        m = self._stack[-1][:3, :3]
        ns = np.asarray(ns, dtype=float) @ m.T
        return ns / np.maximum(np.linalg.norm(ns, axis=-1, keepdims=True), 1e-12)

    def _mat(self, mat):
        key = id(mat)
        if key not in self._mid:
            self._mid[key] = len(self.mats)
            self.mats.append(mat)
        return self._mid[key]

    # Dreiecke und Flächen
    def tri(self, a, b, c, mat, normals=None):
        pts = self._xf([a, b, c])
        if normals is None:
            n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
            ln = np.linalg.norm(n)
            if ln < 1e-12:
                return
            ns = np.tile(n / ln, (3, 1))
        else:
            ns = self._xn(normals)
        self.P.append(pts)
        self.N.append(ns)
        self.M.append(self._mat(mat))

    def quad(self, a, b, c, d, mat):
        self.tri(a, b, c, mat)
        self.tri(a, c, d, mat)

    def poly(self, pts, mat):
        """Konvexes Vieleck (Liste von 3D-Punkten) als Fächer."""
        for i in range(1, len(pts) - 1):
            self.tri(pts[0], pts[i], pts[i + 1], mat)

    def hole(self, pts_xy, rim=0.6):
        """Öffnung im Boden (konvexes Vieleck in xy). Alles unter z = 0 ist nur durch sie sichtbar;
        der Boden rundherum wirft Schatten hinein."""
        pts = self._xf([(x, y, 0.0) for x, y in pts_xy])
        self.openings.append(pts)
        c = pts.mean(0)
        n = len(pts)
        for i in range(n):
            a, b = pts[i], pts[(i + 1) % n]
            ao = c + (a - c) * (1 + rim / max(np.linalg.norm(a - c), 1e-6))
            bo = c + (b - c) * (1 + rim / max(np.linalg.norm(b - c), 1e-6))
            for q in ((a, b, bo), (a, bo, ao)):
                self.shadow_only.append(np.array(q) - [0, 0, 0.004])

    def box(self, x, y, z, sx, sy, sz, mat, top=None, rot=0.0):
        """Quader: Mitte (x, y), Unterkante z, Größe sx × sy × sz."""
        with self.at(x, y, z, rot=rot):
            hx, hy = sx / 2, sy / 2
            c = [(-hx, -hy, 0), (hx, -hy, 0), (hx, hy, 0), (-hx, hy, 0)]
            t = [(px, py, sz) for px, py, _ in c]
            for i in range(4):
                j = (i + 1) % 4
                self.quad(c[i], c[j], t[j], t[i], mat)
            self.quad(t[0], t[1], t[2], t[3], top or mat)

    def prism(self, poly_xy, z0, z1, mat, top=None, cap=True):
        """Senkrechtes Prisma aus einem konvexen Grundriss (Liste (x, y))."""
        n = len(poly_xy)
        for i in range(n):
            (ax, ay), (bx, by) = poly_xy[i], poly_xy[(i + 1) % n]
            self.quad((ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1), mat)
        if cap:
            self.poly([(x, y, z1) for x, y in poly_xy], top or mat)

    def gable_roof(self, x, y, z, length, width, height, mat, gable=None, overhang=0.06, rot=0.0, thick=0.025):
        """Satteldach, First entlang der lokalen X-Achse. Giebeldreiecke in Material gable (sonst wie Dach)."""
        with self.at(x, y, z, rot=rot):
            L, W = length / 2 + overhang, width / 2 + overhang
            hw = width / 2
            slope = height / hw
            zo = -overhang * slope  # Traufe etwas unter der Wandkrone
            ridge = [(-L, 0, height), (L, 0, height)]
            for sgn in (-1, 1):
                e0, e1 = (-L, sgn * W, zo), (L, sgn * W, zo)
                self.quad(e0, e1, ridge[1], ridge[0], mat)
                # Dachkante (Dicke)
                self.quad(e0, e1, (L, sgn * W, zo - thick), (-L, sgn * W, zo - thick), mat)
            g = gable or mat
            for sx in (-1, 1):
                gx = sx * length / 2
                self.tri((gx, -hw, 0), (gx, hw, 0), (gx, 0, height), g)
                # Stirnseite der Dachfläche
                for sgn in (-1, 1):
                    self.quad((sx * L, 0, height), (sx * L, sgn * W, zo), (sx * L, sgn * W, zo - thick),
                              (sx * L, 0, height - thick), mat)

    def hip_roof(self, x, y, z, length, width, height, mat, ridge=0.5, overhang=0.06, rot=0.0):
        """Walmdach (ridge = Anteil der Firstlänge an der Länge, 0 = Zeltdach)."""
        with self.at(x, y, z, rot=rot):
            L, W = length / 2 + overhang, width / 2 + overhang
            r = length / 2 * ridge
            zo = -overhang * height / (width / 2)
            a, b, c, d = (-L, -W, zo), (L, -W, zo), (L, W, zo), (-L, W, zo)
            r0, r1 = (-r, 0, height), (r, 0, height)
            self.quad(a, b, r1, r0, mat)
            self.quad(c, d, r0, r1, mat)
            self.tri(b, c, r1, mat)
            self.tri(d, a, r0, mat)

    def cylinder(self, p0, p1, r0, mat, r1=None, seg=10, caps=True, smooth=True, cap_mat=None):
        """Zylinder oder Kegel(stumpf) zwischen zwei Punkten."""
        r1 = r0 if r1 is None else r1
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        ax = p1 - p0
        h = np.linalg.norm(ax)
        if h < 1e-9:
            return
        ax /= h
        ref = np.array([0, 0, 1.0]) if abs(ax[2]) < 0.9 else np.array([1.0, 0, 0])
        e1 = np.cross(ax, ref)
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(ax, e1)
        ang = [2 * math.pi * i / seg for i in range(seg + 1)]
        dirs = [math.cos(a) * e1 + math.sin(a) * e2 for a in ang]
        slope = (r0 - r1) / h
        for i in range(seg):
            d0, d1 = dirs[i], dirs[i + 1]
            a0, a1 = p0 + d0 * r0, p0 + d1 * r0
            b0, b1 = p1 + d0 * r1, p1 + d1 * r1
            if smooth:
                n0 = d0 + ax * slope
                n1 = d1 + ax * slope
                if r1 > 1e-6:
                    self.tri(a0, a1, b1, mat, [n0, n1, n1])
                    self.tri(a0, b1, b0, mat, [n0, n1, n0])
                else:
                    self.tri(a0, a1, p1, mat, [n0, n1, (n0 + n1) / 2])
            else:
                self.tri(a0, a1, b1, mat)
                if r1 > 1e-6:
                    self.tri(a0, b1, b0, mat)
        if caps:
            cm = cap_mat or mat
            for i in range(seg):
                d0, d1 = dirs[i], dirs[i + 1]
                if r1 > 1e-6:
                    self.tri(p1, p1 + d0 * r1, p1 + d1 * r1, cm)
                self.tri(p0, p0 + d1 * r0, p0 + d0 * r0, cm)

    def cone(self, x, y, z, r, h, mat, seg=10, smooth=True):
        self.cylinder((x, y, z), (x, y, z + h), r, mat, r1=0.0, seg=seg, caps=True, smooth=smooth)

    def blob(self, x, y, z, rx, ry, rz, mat, seg=9, rings=6, jitter=0.0, seed=0, smooth=True):
        """Ellipsoid, auf Wunsch unregelmäßig (jitter = Anteil des Radius). Für Baumkronen, Felsen, Köpfe."""
        rng = np.random.default_rng(seed)
        verts = {}
        for j in range(rings + 1):
            th = math.pi * j / rings
            for i in range(seg):
                ph = 2 * math.pi * i / seg + (0.5 * (j % 2)) * (2 * math.pi / seg)
                d = np.array([math.sin(th) * math.cos(ph), math.sin(th) * math.sin(ph), math.cos(th)])
                k = 1 + (rng.uniform(-jitter, jitter) if 0 < j < rings else 0)
                verts[(j, i)] = (d * k, d)
        def V(j, i):
            if j == 0 or j == rings:
                d = np.array([0, 0, 1.0 if j == 0 else -1.0])
                return np.array([x, y, z]) + d * [rx, ry, rz], d
            p, d = verts[(j, i % seg)]
            return np.array([x, y, z]) + p * [rx, ry, rz], d / np.array([rx, ry, rz])
        for j in range(rings):
            for i in range(seg):
                a, na = V(j, i)
                b, nb = V(j, i + 1)
                c, nc = V(j + 1, i + 1)
                d, nd = V(j + 1, i)
                ns = (lambda *q: list(q)) if smooth else (lambda *q: None)
                if j > 0:
                    self.tri(a, b, c, mat, ns(na, nb, nc) if smooth else None)
                if j < rings - 1 or True:
                    self.tri(a, c, d, mat, ns(na, nc, nd) if smooth else None)

    def beam(self, p0, p1, t, mat):
        """Vierkantbalken mit Querschnitt t × t zwischen zwei Punkten."""
        p0, p1 = np.asarray(p0, float), np.asarray(p1, float)
        ax = p1 - p0
        ax /= np.linalg.norm(ax)
        ref = np.array([0, 0, 1.0]) if abs(ax[2]) < 0.9 else np.array([1.0, 0, 0])
        e1 = np.cross(ax, ref)
        e1 /= np.linalg.norm(e1)
        e2 = np.cross(ax, e1)
        h = t / 2
        cs = [(e1 + e2) * h, (e1 - e2) * h, (-e1 - e2) * h, (-e1 + e2) * h]
        for i in range(4):
            j = (i + 1) % 4
            self.quad(p0 + cs[i], p0 + cs[j], p1 + cs[j], p1 + cs[i], mat)
        self.poly([p1 + c for c in cs], mat)
        self.poly([p0 + c for c in reversed(cs)], mat)


def _rot_y(a):
    c, s = math.cos(a), math.sin(a)
    return np.array([[c, 0, s], [0, 1.0, 0], [-s, 0, c]])


# ---------------------------------------------------------------- Rasterisierer
def raster(scr, w, h, bary=True, under=None, allow=None):
    """scr (N, 3, 3): Bildschirm-x, -y, Tiefe. Gibt Tiefe, Dreieck-Nr. und Baryzentren je Pixel zurück.
    under (N,) bool + allow (h, w) bool: markierte Dreiecke nur dort zeichnen, wo allow gilt."""
    zb = np.full((h, w), np.inf, np.float32)
    ids = np.full((h, w), -1, np.int32)
    bb = np.zeros((h, w, 3), np.float32) if bary else None
    for t in range(len(scr)):
        (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = scr[t]
        area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(area) < 1e-9:
            continue
        minx = max(int(math.floor(min(x0, x1, x2))), 0)
        maxx = min(int(math.ceil(max(x0, x1, x2))), w - 1)
        miny = max(int(math.floor(min(y0, y1, y2))), 0)
        maxy = min(int(math.ceil(max(y0, y1, y2))), h - 1)
        if minx > maxx or miny > maxy:
            continue
        X, Y = np.meshgrid(np.arange(minx, maxx + 1) + 0.5, np.arange(miny, maxy + 1) + 0.5)
        w0 = ((x1 - X) * (y2 - Y) - (x2 - X) * (y1 - Y)) / area
        w1 = ((x2 - X) * (y0 - Y) - (x0 - X) * (y2 - Y)) / area
        w2 = 1 - w0 - w1
        inside = (w0 >= -1e-5) & (w1 >= -1e-5) & (w2 >= -1e-5)
        if under is not None and under[t]:
            inside &= allow[miny:maxy + 1, minx:maxx + 1]
        if not inside.any():
            continue
        Z = w0 * z0 + w1 * z1 + w2 * z2
        sub = zb[miny:maxy + 1, minx:maxx + 1]
        m = inside & (Z < sub)
        sub[m] = Z[m]
        ids[miny:maxy + 1, minx:maxx + 1][m] = t
        if bary:
            bb[miny:maxy + 1, minx:maxx + 1][m] = np.stack([w0, w1, w2], -1)[m]
    return zb, ids, bb


class ShadowMap:
    def __init__(self, P, res=1400):
        self.lu = np.cross(SUN, [0, 0, 1.0])
        self.lu /= np.linalg.norm(self.lu)
        self.lv = np.cross(self.lu, SUN)
        flat = P.reshape(-1, 3)
        u, v = flat @ self.lu, flat @ self.lv
        pad = 0.05
        self.u0, self.v0 = u.min() - pad, v.min() - pad
        ext = max(u.max() - self.u0, v.max() - self.v0) + pad
        self.k = res / ext
        self.res = res
        scr = np.stack([(P @ self.lu - self.u0) * self.k, (P @ self.lv - self.v0) * self.k, P @ SUN], -1)
        self.z, _, _ = raster(scr, res, res, bary=False)
        self.texel = 1 / self.k

    def lit(self, pts, bias=0.012, soft=1.5):
        """Anteil Licht 0..1 je Punkt (k, 3), mit weicher Kante (PCF)."""
        u = (pts @ self.lu - self.u0) * self.k
        v = (pts @ self.lv - self.v0) * self.k
        d = pts @ SUN
        acc = np.zeros(len(pts))
        offs = [-soft, 0, soft]
        for ou in offs:
            for ov in offs:
                iu = np.clip((u + ou).astype(int), 0, self.res - 1)
                iv = np.clip((v + ov).astype(int), 0, self.res - 1)
                acc += (d <= self.z[iv, iu] + bias + self.texel * 2)
        return acc / 9


# ---------------------------------------------------------------- Rendern
AMBIENT = 0.40
SKY = 0.14
SUN_K = 0.95
GROUND_SHADOW = 0.38


def render(scene, preset, phi=0.0, shadow=True):
    """Rendert die Szene. Gibt (Hauptbild, Spielerfarben-Maske oder None, Warnungen) als RGBA-uint8 zurück."""
    W, H, anchor_px = canvas(preset)
    if not scene.P:
        return np.zeros((H, W, 4), np.uint8), None, ["leer"]
    P = np.array(scene.P)
    N = np.array(scene.N)
    M = np.array(scene.M)
    R = rot_z(phi)
    Pr, Nr = P @ R.T, N @ R.T
    w, h = W * SS, H * SS
    topdown = preset.get("topdown", False)
    if topdown:
        right, up, back = np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])
        ppu = w / preset.get("tiles", 1.0)
        cx, cy = w / 2, h / 2
    else:
        right, up, back = RIGHT, UP, BACK
        ppu = PPU * SS
        cx, cy = w / 2, h - anchor_px * SS
        if preset.get("fit"):
            xs, ys = Pr @ right, Pr @ up
            ext = max(xs.max() - xs.min(), ys.max() - ys.min()) * 1.12
            ppu = min(w, h) / max(ext, 1e-6)
            cx = w / 2 - (xs.max() + xs.min()) / 2 * ppu
            cy = h / 2 + (ys.max() + ys.min()) / 2 * ppu
    proj = lambda Q: np.stack([cx + (Q @ right) * ppu, cy - (Q @ up) * ppu, -(Q @ back)], -1)
    scr = proj(Pr)
    under, allow = None, None
    if scene.openings:
        under = Pr[:, :, 2].min(1) < -0.003
        allow = np.zeros((h, w), bool)
        for op in scene.openings:
            o = proj(op @ R.T)
            tris = np.array([[o[0], o[i], o[i + 1]] for i in range(1, len(o) - 1)])
            _, oid, _ = raster(tris, w, h, bary=False)
            allow |= oid >= 0
    zb, ids, bb = raster(scr, w, h, under=under, allow=allow)

    shadow_P = Pr if not scene.shadow_only else np.concatenate([Pr, np.array(scene.shadow_only) @ R.T])
    sm = ShadowMap(shadow_P) if shadow else None
    occ_ids = [i for i, m in enumerate(scene.mats) if m.occlude]
    sm_ground = sm
    if sm is not None and occ_ids:
        keep = ~np.isin(M, occ_ids)
        gp = Pr[keep] if not scene.shadow_only else np.concatenate([Pr[keep], np.array(scene.shadow_only) @ R.T])
        sm_ground = ShadowMap(gp)
    rgba = np.zeros((h, w, 4), np.float32)
    mask = ids >= 0
    player_px = np.zeros((h, w), bool)
    if mask.any():
        tid = ids[mask]
        b = bb[mask][:, :, None]
        ppos = (Pr[tid] * b).sum(1)
        spos = (P[tid] * b).sum(1)
        nrm = (Nr[tid] * b).sum(1)
        nrm /= np.maximum(np.linalg.norm(nrm, axis=1, keepdims=True), 1e-9)
        nrm = np.where(((nrm @ back) < 0)[:, None], -nrm, nrm)  # zweiseitig
        nscene = nrm @ R  # Normale in Szenenkoordinaten (für Muster)
        mids = M[tid]
        alb = np.zeros((len(tid), 3))
        emit = np.zeros(len(tid))
        isplayer = np.zeros(len(tid), bool)
        for mi, mat in enumerate(scene.mats):
            sel = mids == mi
            if not sel.any():
                continue
            if mat.player:
                alb[sel] = 0.92
                isplayer[sel] = True
            else:
                alb[sel] = albedo(mat, spos[sel], nscene[sel])
            emit[sel] = mat.emit
        lam = np.clip(nrm @ TO_SUN, 0, 1)
        lit = sm.lit(ppos + nrm * 0.01) if sm is not None else np.ones(len(tid))
        amb = AMBIENT + SKY * nrm[:, 2]
        ao = 0.7 + 0.3 * np.clip(ppos[:, 2] / 0.18, 0, 1)
        light = amb * ao + SUN_K * lam * lit
        light *= np.clip(1 + np.minimum(ppos[:, 2], 0) * 5.0, 0.12, 1)  # unter der Erde wird es dunkel
        col = to_lin(alb) * light[:, None] + to_lin(alb) * emit[:, None]
        rgba[mask, :3] = col
        rgba[mask, 3] = np.where(np.isin(mids, occ_ids), 0.0, 1.0) if occ_ids else 1
        player_px[mask] = isplayer

    if sm is not None and not topdown:
        # Schatten auf dem Boden (z = 0), nur wo kein Objekt ist
        X, Y = np.meshgrid(np.arange(w) + 0.5, np.arange(h) + 0.5)
        xc, yc = (X - cx) / ppu, (cy - Y) / ppu
        Q = xc[..., None] * right + yc[..., None] * up
        t = Q[..., 2] / back[2]
        G = Q - t[..., None] * back
        free = ~mask
        gl = sm_ground.lit(G[free], bias=0.0)
        rgba[free, 3] = GROUND_SHADOW * (1 - gl)
        rgba[free, :3] = 0

    def down(img):
        pm = img[..., :3] * img[..., 3:4]
        pm = pm.reshape(H, SS, W, SS, 3).mean((1, 3))
        a = img[..., 3].reshape(H, SS, W, SS).mean((1, 3))
        col = pm / np.maximum(a[..., None], 1e-6)
        out = np.concatenate([to_srgb(col), a[..., None]], -1)
        return (np.clip(out, 0, 1) * 255 + 0.5).astype(np.uint8)

    main = down(rgba)
    player = None
    if player_px.any():
        pl = rgba.copy()
        pl[~player_px] = 0
        player = down(pl)

    warnings = []
    solid = main[..., 3] > 128
    if not topdown and (solid[0].any() or solid[:, 0].any() or solid[:, -1].any() or solid[-1].any()):
        warnings.append("ragt über den Rand der Leinwand (größeres Preset nehmen oder kleiner bauen)")
    return main, player, warnings
