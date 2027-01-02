"""
Siedler-Figur (Wikinger), schaut nach −Y. Kittel in Material PLAYER: das Spiel färbt ihn in der Berufsfarbe.

figure(s, t, pose, tool, hat)
  pose: "walk" | "carry" | "work"
  tool: None | "axe" | "pickaxe" | "hammer" | "shovel" | "scythe" | "rod" | "bow" | "smoker"
  hat:  None | "hood_red" | "hood_green" | "hood_blue" | "hood_dark" | "hood_brown" | "cap_grey" | "cap_leather"
        | "cap_blue" | "cap_white" | "baker" | "straw" | "hat_green" | "hat_brown" | "helmet"
  Innenberufe (nur Laufen): zusätzlich apron = Material der Schürze, carry_item = "sack" (Schulter) | "bucket"
  (linke Hand), Werkzeuge über der Schulter auch "spear" | "saw" | "cleaver" | "staff" | "tongs".
Arbeitsbewegung je Werkzeug: Axt/Spitzhacke beidhändig von oben, Hammer einhändig, Schaufel graben (vorgebeugt),
Sense mähen (Schwung zur Seite), Angel (Rute wippt), Bogen (spannen).
"""
import math

from _palette import (APRON_LEATHER, BEAM, BELT, BOOTS, CAP_GREY, CAP_LEATHER, FEATHER, FLOUR, HAIR, HELMET, HOOD_BLUE,
                      HOOD_DARK, HOOD_GREEN, HOOD_RED, IRON, NET, PLANKS, PLAYER, SACK, SKIN, STEEL, STRAW_HAT,
                      TROUSERS)

HIP = 0.2
LEG = 0.2
SHOULDER = 0.155  # Schulterhöhe über der Hüfte
ARM = 0.155
WALK_TOOLS = {"axe", "pickaxe", "hammer", "shovel", "scythe", "rod", "bow", "spear", "saw", "cleaver", "staff", "smoker", "tongs"}


def _pulse(t, down=0.35):
    """0 → 1 schnell (Schlag), dann langsam zurück: für Hiebe."""
    if t < down:
        x = t / down
        return x * x * (3 - 2 * x)
    x = (t - down) / (1 - down)
    return 1 - x * x * (3 - 2 * x)


def _tool_geom(s, tool, length_base):
    """Werkzeug in Hand-Koordinaten: Griff bei z = −length_base (Hand), Stiel weiter nach −z."""
    z = -length_base
    if tool in ("axe", "pickaxe", "hammer"):
        L = 0.2 if tool != "hammer" else 0.13
        s.cylinder((0, 0, z + 0.03), (0, 0, z - L), 0.011, PLANKS, seg=6)
        if tool == "axe":
            s.box(0, -0.028, z - L + 0.005, 0.012, 0.06, 0.045, STEEL)
        elif tool == "pickaxe":
            s.beam((0, -0.07, z - L + 0.02), (0, 0.07, z - L - 0.01), 0.013, STEEL)
        else:
            s.box(0, 0, z - L - 0.005, 0.022, 0.05, 0.026, STEEL)
    elif tool == "bucket":
        s.beam((0, 0, z), (0, 0, z - 0.03), 0.005, IRON)
        s.cylinder((0, 0, z - 0.11), (0, 0, z - 0.03), 0.042, PLANKS, r1=0.05, seg=10)
        s.cylinder((0, 0, z - 0.04), (0, 0, z - 0.03), 0.051, IRON, seg=10)
    elif tool == "tongs":
        # Lange Schmiedezange: zwei Griffe, Gelenk, Maul nach unten
        for sg in (-1, 1):
            s.beam((0, sg * 0.022, z + 0.05), (0, 0, z - 0.1), 0.012, IRON)
            s.beam((0, 0, z - 0.1), (0, -sg * 0.026, z - 0.15), 0.014, STEEL)
            s.beam((0, -sg * 0.026, z - 0.15), (0, -sg * 0.006, z - 0.2), 0.014, STEEL)
    elif tool == "smoker":
        # Rauchkännchen des Imkers
        s.cylinder((0, 0, z - 0.075), (0, 0, z - 0.01), 0.032, STEEL, seg=8)
        s.cylinder((0, 0, z - 0.01), (0, -0.045, z + 0.02), 0.022, STEEL, r1=0.01, seg=7)
    elif tool == "cleaver":
        s.cylinder((0, 0, z + 0.02), (0, 0, z - 0.06), 0.011, PLANKS, seg=6)
        s.box(0, -0.03, z - 0.13, 0.01, 0.07, 0.075, STEEL)
    elif tool == "shovel":
        s.cylinder((0, 0, z + 0.04), (0, 0, z - 0.2), 0.01, PLANKS, seg=6)
        s.poly([(-0.035, 0, z - 0.2), (0.035, 0, z - 0.2), (0.03, 0, z - 0.27), (0, 0, z - 0.29), (-0.03, 0, z - 0.27)], STEEL)


def _hat(s, hat, hz):
    if hat is None:
        return
    if hat.startswith("hood"):
        mat = {"hood_red": HOOD_RED, "hood_green": HOOD_GREEN, "hood_blue": HOOD_BLUE, "hood_dark": HOOD_DARK,
               "hood_brown": CAP_LEATHER}[hat]
        s.blob(0, 0.01, hz + 0.012, 0.058, 0.058, 0.058, mat, seg=9, rings=6)
        s.cylinder((0, 0.02, hz + 0.04), (0, 0.06, hz - 0.01), 0.03, mat, r1=0.01, seg=6)
    elif hat.startswith("cap"):
        mat = {"cap_grey": CAP_GREY, "cap_blue": HOOD_BLUE, "cap_white": FLOUR}.get(hat, CAP_LEATHER)
        s.blob(0, 0.005, hz + 0.03, 0.054, 0.054, 0.035, mat, seg=9, rings=5)
    elif hat == "baker":
        s.cylinder((0, 0, hz + 0.02), (0, 0, hz + 0.075), 0.052, FLOUR, r1=0.06, seg=10)
        s.blob(0, 0, hz + 0.078, 0.062, 0.062, 0.025, FLOUR, seg=10, rings=4)
    elif hat == "helmet":
        s.cylinder((0, 0, hz + 0.0), (0, 0, hz + 0.1), 0.057, HELMET, r1=0.008, seg=10)
        s.box(0, -0.055, hz - 0.035, 0.012, 0.01, 0.05, HELMET)  # Nasenschutz
    elif hat == "hat_brown":
        s.cylinder((0, 0, hz + 0.03), (0, 0, hz + 0.036), 0.08, CAP_LEATHER, seg=10)
        s.cylinder((0, 0, hz + 0.034), (0, 0, hz + 0.08), 0.045, CAP_LEATHER, r1=0.04, seg=8)
    elif hat == "straw":
        s.cylinder((0, 0, hz + 0.03), (0, 0, hz + 0.036), 0.1, STRAW_HAT, seg=12)
        s.cylinder((0, 0, hz + 0.034), (0, 0, hz + 0.08), 0.05, STRAW_HAT, r1=0.03, seg=10)
    elif hat == "hat_green":
        s.cylinder((0, 0, hz + 0.03), (0, 0, hz + 0.036), 0.075, HOOD_GREEN, seg=10)
        s.cylinder((0, 0, hz + 0.034), (0, 0, hz + 0.085), 0.045, HOOD_GREEN, r1=0.035, seg=8)
        s.beam((0.03, 0.02, hz + 0.06), (0.06, 0.05, hz + 0.12), 0.008, FEATHER)


def _arm(s, side, angle, spread, tool=None):
    """Arm an der Schulter (side −1 links, +1 rechts), nach vorn/hinten (angle) und seitlich (spread) gedreht."""
    with s.at(side * 0.078, 0, SHOULDER - 0.01, tilt_x=angle, tilt_y=side * spread):
        s.cylinder((0, 0, 0), (0, 0, -ARM), 0.018, PLAYER, r1=0.016, seg=6)
        s.blob(0, 0, -ARM - 0.008, 0.016, 0.016, 0.016, SKIN, seg=6, rings=4)
        if tool:
            _tool_geom(s, tool, ARM)


def figure(s, t, pose="walk", tool=None, hat=None, apron=None, carry_item=None):
    ph = 2 * math.pi * t
    moving = pose in ("walk", "carry")
    swing = math.sin(ph) * 30 if moving else 0.0
    bob = (abs(math.cos(ph)) * 0.012) if moving else 0.0
    hip = HIP + bob
    # Beine mit Stiefeln (beim Arbeiten breitbeinig)
    for side, sg in ((-1, 1), (1, -1)):
        x = side * (0.036 if moving else 0.048)
        a = math.radians(sg * swing)
        with s.at(x, 0, hip, tilt_x=sg * swing, tilt_y=0 if moving else side * 6):
            s.cylinder((0, 0, 0), (0, 0, -(LEG - 0.02)), 0.024, TROUSERS, r1=0.02, seg=6)
        fy = (LEG - 0.02) * math.sin(a)
        fz = hip - (LEG - 0.02) * math.cos(a)
        s.box(x + (0 if moving else side * 0.012), fy - 0.012, max(0.0, fz - 0.025), 0.04, 0.065, 0.03, BOOTS)

    # Oberkörper (beim Graben vorgebeugt)
    lean = 0.0
    if pose == "work" and tool == "shovel":
        lean = -18 - 8 * math.sin(ph)
    elif pose == "work" and tool in ("axe", "pickaxe"):
        lean = -14 * _pulse(t)
    with s.at(0, 0, hip, tilt_x=lean):
        s.cylinder((0, 0, -0.04), (0, 0, SHOULDER), 0.068, PLAYER, r1=0.058, seg=10)
        s.cylinder((0, 0, 0.01), (0, 0, 0.03), 0.07, BELT, seg=10, caps=False)
        s.blob(0, 0, SHOULDER + 0.01, 0.07, 0.05, 0.025, PLAYER, seg=8, rings=4)
        hz = SHOULDER + 0.085
        s.cylinder((0, 0, SHOULDER), (0, 0, hz - 0.03), 0.02, SKIN, seg=6, caps=False)
        s.blob(0, 0, hz, 0.05, 0.05, 0.056, SKIN, seg=9, rings=6)
        if hat is None or not hat.startswith("hood"):
            s.blob(0, 0.012, hz + 0.018, 0.053, 0.05, 0.045, HAIR, seg=9, rings=5)
        s.blob(0, -0.036, hz - 0.032, 0.034, 0.022, 0.036, HAIR, seg=7, rings=4)
        _hat(s, hat, hz)
        if apron is not None:
            # Schürze vorn (−Y): vom Brustbein bis über die Knie, mit Latz
            s.quad((-0.055, -0.071, 0.02), (0.055, -0.071, 0.02), (0.06, -0.075, -0.12), (-0.06, -0.075, -0.12), apron)
            s.quad((-0.035, -0.066, 0.13), (0.035, -0.066, 0.13), (0.045, -0.071, 0.02), (-0.045, -0.071, 0.02), apron)
        if carry_item == "sack":
            s.blob(0.05, 0.035, SHOULDER + 0.045, 0.06, 0.045, 0.045, SACK, seg=8, rings=5)
        _arms(s, t, ph, pose, tool, swing, carry_item)


def _arms(s, t, ph, pose, tool, swing, carry_item=None):
    if pose == "carry":
        for side, sg in ((-1, -1), (1, 1)):
            _arm(s, side, -165 + sg * 4, 12)
        return
    if pose == "walk":
        # Werkzeug über der rechten Schulter (Stiel schräg nach hinten), linker Arm schwingt
        if carry_item == "bucket":
            _arm(s, -1, -swing * 0.3, 22, "bucket")
        else:
            _arm(s, -1, -swing * 0.9, 8)
        if carry_item == "sack":
            _arm(s, 1, -165, 6)  # hält den Sack auf der Schulter
        elif tool == "spear":
            # Speer aufrecht in der rechten Hand, Spitze nach oben
            _arm(s, 1, -25, 10)
            hx, hy, hz = 0.1, -0.07, SHOULDER - 0.13
            s.cylinder((hx, hy, hz - 0.2), (hx, hy, hz + 0.32), 0.009, PLANKS, seg=6)
            s.cylinder((hx, hy, hz + 0.32), (hx, hy, hz + 0.39), 0.016, STEEL, r1=0.001, seg=6)
        elif tool == "staff":
            _arm(s, 1, -20 + swing * 0.3, 10)
            hx, hy, hz = 0.1, -0.06, SHOULDER - 0.14
            s.cylinder((hx, hy - 0.03, -HIP), (hx, hy, hz + 0.15), 0.011, PLANKS, seg=6)
        elif tool == "saw":
            _arm(s, 1, -35, 8)
            with s.at(0.075, 0.02, SHOULDER + 0.02, tilt_x=135):
                s.cylinder((0, 0, 0.04), (0, 0, -0.02), 0.012, PLANKS, seg=6)
                s.poly([(0, -0.005, -0.02), (0, 0.035, -0.02), (0, 0.022, -0.26), (0, -0.005, -0.26)], STEEL)
        elif tool == "cleaver":
            _arm(s, 1, swing * 0.6, 8, "cleaver")
        elif tool == "tongs":
            _arm(s, 1, swing * 0.5, 10, "tongs")
        elif tool == "smoker":
            _arm(s, 1, swing * 0.5, 10, "smoker")
        elif tool in WALK_TOOLS:
            _arm(s, 1, -35, 8)
            with s.at(0.075, 0.02, SHOULDER + 0.02, tilt_x=135):
                _tool_geom(s, tool if tool not in ("rod", "bow", "scythe") else "shovel_stick", 0.0) if tool in ("axe", "pickaxe", "hammer", "shovel") else None
                if tool in ("rod", "scythe"):
                    s.cylinder((0, 0, 0.05), (0, 0, -0.26), 0.009, PLANKS, seg=6)
                    if tool == "scythe":
                        s.poly([(0, 0, -0.26), (0, -0.14, -0.24), (0, -0.16, -0.2), (0, -0.02, -0.235)], STEEL)
            if tool == "bow":
                for k in range(6):
                    a0, a1 = math.pi * k / 6, math.pi * (k + 1) / 6
                    s.beam((-0.07, 0.05 + 0.03 * math.sin(a0), SHOULDER - 0.1 + 0.22 * k / 6),
                           (-0.07, 0.05 + 0.03 * math.sin(a1), SHOULDER - 0.1 + 0.22 * (k + 1) / 6), 0.01, PLANKS)
        else:
            _arm(s, 1, swing * 0.9, 8)
        return
    # Arbeiten
    if tool in ("axe", "pickaxe"):
        a = -165 + 125 * _pulse(t)
        _arm(s, -1, a, -14)
        _arm(s, 1, a, -14, tool)
    elif tool == "hammer":
        _arm(s, 1, -135 + 100 * _pulse(t, 0.3), 6, "hammer")
        _arm(s, -1, -45, 4)
    elif tool == "shovel":
        # Arme nach vorn unten, Schaufel steil in den Boden (Stiel steiler als die Arme)
        a = -42 + 16 * math.sin(ph)
        _arm(s, -1, a, -12)
        _arm(s, 1, a + 4, -12)
        hy = -ARM * math.sin(math.radians(-a))
        hz = SHOULDER - 0.01 - ARM * math.cos(math.radians(a))
        with s.at(0, hy, hz, tilt_x=a + 28):
            _tool_geom(s, "shovel", 0.0)
    elif tool == "scythe":
        sweep = 55 * math.sin(ph)
        with s.at(0, 0, 0, rot=sweep):
            _arm(s, -1, -55, -12)
            _arm(s, 1, -55, -12)
            with s.at(0, -0.12, SHOULDER - 0.1):
                s.beam((0.0, 0.04, 0.08), (0.0, -0.12, -0.18), 0.011, PLANKS)
                s.poly([(0.0, -0.12, -0.18), (0.16, -0.08, -0.2), (0.18, -0.04, -0.19), (0.02, -0.1, -0.17)], STEEL)
    elif tool == "rod":
        bobk = math.sin(ph) * 4
        _arm(s, -1, -70 + bobk, -10)
        _arm(s, 1, -70 + bobk, -10)
        with s.at(0, -0.11, SHOULDER - 0.06, tilt_x=-62 + bobk):
            s.cylinder((0, 0, 0.03), (0, 0, -0.26), 0.008, PLANKS, seg=5)
        tip = (0, -0.11 - 0.26 * math.sin(math.radians(62 - bobk)), SHOULDER - 0.06 + 0.26 * math.cos(math.radians(62 - bobk)))
        s.beam(tip, (0, tip[1] - 0.015, -0.12), 0.004, NET)
    elif tool == "bow":
        pull = 0.5 - 0.5 * math.cos(ph)
        _arm(s, -1, -88, 2)
        _arm(s, 1, -75 + 15 * pull, -22)
        bx, by, bz = -0.07, -0.16, SHOULDER - 0.02
        pts = [(bx, by - 0.05 * math.sin(math.pi * k / 8), bz - 0.17 + 0.34 * k / 8) for k in range(9)]
        for a0, a1 in zip(pts, pts[1:]):
            s.beam(a0, a1, 0.016, BEAM)
        sx = (bx, by + 0.02 + 0.07 * pull, bz)
        s.beam(pts[0], sx, 0.003, NET)
        s.beam(sx, pts[-1], 0.003, NET)
    elif tool == "smoker":
        # Rauch geben: rechter Arm schwenkt das Kännchen, linker greift zu den Blüten
        _arm(s, 1, -60 + 18 * math.sin(ph), 4, "smoker")
        _arm(s, -1, -50 - 18 * math.sin(ph), 2)
    else:
        _arm(s, -1, -30, 8)
        _arm(s, 1, -30, 8)
