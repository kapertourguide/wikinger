#!/usr/bin/env python3
"""Materialtexturen für die Oberfläche (nahtlos kachelbar): Holz, Pergament, Leder, Stein."""
import os

import numpy as np
from PIL import Image

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "ui_out"))
rng = np.random.default_rng(7)


def pnoise(w, h, fx, fy, seed=0):
    """Periodische Wertrauschen-Ebene (fx × fy Gitterzellen über die Fläche)."""
    g = np.random.default_rng(seed).random((fy, fx))
    x = np.arange(w) / w * fx
    y = np.arange(h) / h * fy
    x0, y0 = np.floor(x).astype(int), np.floor(y).astype(int)
    tx, ty = x - x0, y - y0
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    x1, y1 = (x0 + 1) % fx, (y0 + 1) % fy
    a = g[np.ix_(y0, x0)]
    b = g[np.ix_(y0, x1)]
    c = g[np.ix_(y1, x0)]
    d = g[np.ix_(y1, x1)]
    top = a + (b - a) * tx[None, :]
    bot = c + (d - c) * tx[None, :]
    return top + (bot - top) * ty[:, None]


def fbm(w, h, fx, fy, octaves=4, seed=0):
    out = np.zeros((h, w))
    amp, tot = 1.0, 0.0
    for o in range(octaves):
        out += amp * pnoise(w, h, fx * 2 ** o, fy * 2 ** o, seed + o * 11)
        tot += amp
        amp *= 0.5
    return out / tot


def save(name, rgb):
    Image.fromarray((np.clip(rgb, 0, 1) * 255).astype(np.uint8), "RGB").save(os.path.join(OUT, name))


def col(hexs):
    return np.array([int(hexs[i:i + 2], 16) / 255 for i in (1, 3, 5)])


def wood(name, base, w=512, h=256, planks=4):
    """Waagerechte Bohlen mit Maserung, Fugen und Astlöchern."""
    y = np.arange(h)[:, None] * np.ones((1, w))
    ph = h / planks
    idx = (y // ph).astype(int)
    grain = fbm(w, h, 2, 48, 4, 1)  # lang gezogen
    streak = np.sin((y + grain * 40) * 0.9) * 0.5 + 0.5
    v = 0.82 + 0.18 * streak * 0.6 + 0.25 * (fbm(w, h, 6, 6, 3, 2) - 0.5)
    shade = np.array([0.94, 1.04, 0.9, 1.0, 0.97, 1.06])[idx % 6]
    v = v * shade
    fy = (y % ph)
    v *= np.where(fy < 2, 0.45, np.where(fy < 4, 0.8, 1.0))  # Fuge
    v *= np.where(fy > ph - 2, 1.12, 1.0)  # Lichtkante
    # Stoßfugen versetzt je Bohle
    x = np.arange(w)[None, :] * np.ones((h, 1))
    off = (idx * 197) % w
    v *= np.where(((x + off) % w) < 2, 0.5, 1.0)
    # Astlöcher
    for k in range(5):
        cx, cy = rng.integers(0, w), rng.integers(0, h)
        dx = (x - cx + w / 2) % w - w / 2
        dy = (y - cy + h / 2) % h - h / 2
        r = np.hypot(dx / 1.8, dy)
        v *= 1 - 0.35 * np.exp(-(r / 4) ** 2) - 0.1 * (np.sin(r * 1.2) * np.exp(-(r / 12) ** 2))
    save(name, col(base)[None, None, :] * v[..., None])


def parchment(name, base="#e6d3a8", w=512, h=512):
    v = 0.93 + 0.1 * (fbm(w, h, 3, 3, 5, 21) - 0.5) * 2
    spots = fbm(w, h, 8, 8, 3, 22)
    stain = np.clip((spots - 0.6) * 4, 0, 1) * 0.6
    fib = fbm(w, h, 64, 64, 2, 23)
    v *= 0.97 + 0.05 * fib
    rgb = col(base)[None, None, :] * v[..., None]
    rgb = rgb * (1 - 0.18 * stain[..., None]) + col("#b88a4a")[None, None, :] * 0.18 * stain[..., None]  # vergilbte Flecken
    save(name, rgb)


def leather(name, base="#6a3f24", w=256, h=256):
    cells = fbm(w, h, 24, 24, 2, 31)
    v = 0.86 + 0.16 * fbm(w, h, 3, 3, 4, 32) + 0.08 * np.abs(np.sin(cells * 18))
    save(name, col(base)[None, None, :] * v[..., None])


def stone(name, base="#77736c", w=512, h=512):
    v = 0.88 + 0.16 * (fbm(w, h, 4, 4, 5, 41) - 0.5) * 2
    speck = np.random.default_rng(42).random((h, w))
    v *= np.where(speck > 0.985, 1.18, np.where(speck < 0.01, 0.8, 1.0))
    crack = np.abs(fbm(w, h, 5, 5, 4, 43) - 0.5)
    v *= np.where(crack < 0.005, 0.8, 1.0)
    rgb = col(base)[None, None, :] * v[..., None]
    moss = np.clip((fbm(w, h, 6, 6, 3, 44) - 0.66) * 5, 0, 1)
    rgb = rgb * (1 - 0.25 * moss[..., None]) + col("#5f6e3a")[None, None, :] * 0.25 * moss[..., None]
    save(name, rgb)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    wood("holz_dunkel.png", "#4a3220")
    wood("holz_hell.png", "#8a6440", planks=3)
    parchment("pergament.png")
    leather("leder.png")
    stone("stein.png")
    stone("stein_dunkel.png", "#4f4c48")
    print(sorted(os.listdir(OUT)))
