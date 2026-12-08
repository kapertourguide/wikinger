"""Schweine im Gehege der Schweinezucht: laufen gemächlich, wühlen, schauen sich um.
Liegt im Spiel über building_pigfarm (gleiches Preset und gleicher Anker); Stall und Zaun sind hier
unsichtbare Verdecker."""
import math

from werkstatt.iso import Mat
from _palette import PIG
from building_pigfarm import pen

PRESET = "large"
ANIMS = {"idle": 24}
TRIM = True  # nur den Gehege-Ausschnitt ins Blatt

PIG_DARK = Mat("#c98a84", "plain", var=0.08)


def pig_pose(s, x, y, rot, step=0.0, head=0.0, turn=0.0, size=1.0):
    """Schwein; step = Laufphase (Beine), head = Kopf senken 0..1, turn = Kopf seitlich (Grad)."""
    with s.at(x, y, 0, rot=rot, scale=size):
        bob = abs(math.sin(step * 2 * math.pi)) * 0.004
        s.blob(0, 0, 0.05 + bob, 0.07, 0.045, 0.04, PIG, seg=8, rings=5)
        with s.at(0.055, 0, 0.06 + bob, rot=turn, tilt_y=head * 35):
            s.blob(0.012, 0, 0, 0.03, 0.028, 0.026, PIG, seg=7, rings=4)
            s.cylinder((0.035, 0, -0.004), (0.05, 0, -0.006), 0.012, PIG_DARK, seg=6)  # Rüssel
            for ey in (-0.016, 0.016):
                s.tri((0.0, ey, 0.02), (0.012, ey * 1.6, 0.035), (0.016, ey, 0.018), PIG_DARK)  # Ohren
        s.beam((-0.07, 0, 0.06 + bob), (-0.085, 0, 0.075 + bob), 0.006, PIG_DARK)  # Ringelschwanz
        for i, (lx, ly) in enumerate(((-0.04, -0.02), (-0.04, 0.02), (0.04, -0.02), (0.04, 0.02))):
            sw = math.sin(step * 2 * math.pi + (0 if i in (0, 3) else math.pi)) * 20 if step else 0
            with s.at(lx, ly, 0.03, tilt_y=sw):
                s.cylinder((0, 0, 0), (0, 0, -0.03), 0.009, PIG, seg=5, caps=False)


def build(s, anim, t):
    pen(s)
    # Stall, Zaun und Trog nur als Verdecker
    for i, m in enumerate(s.mats):
        s.mats[i] = Mat("#000000", occlude=True)
    a = 2 * math.pi * t
    # 1: dreht gemächlich eine Runde
    r = 0.07
    pig_pose(s, -0.55 + r * math.cos(a), 0.0 + r * math.sin(a), math.degrees(a) + 90, step=t * 6)
    # 2: wühlt im Boden, schaut dazwischen auf
    pig_pose(s, -0.35, -0.12, -40, head=max(0.0, math.sin(a * 3)), turn=8 * math.sin(a))
    # 3: läuft am Trog entlang hin und her (Wende per Drehung am Ende)
    u = 0.5 - 0.5 * math.cos(a)
    facing = 0 if math.sin(a) >= 0 else 180
    pig_pose(s, -0.2 + 0.18 * u, 0.06, facing + 15 * math.cos(a), step=t * 5 if abs(math.sin(a)) > 0.15 else 0.0)
    # 4: steht und schaut sich um
    pig_pose(s, 0.05, -0.15, 10 * math.sin(a), turn=30 * math.sin(a * 2), head=0.3 * max(0.0, -math.sin(a)))
