#!/usr/bin/env python3
"""Baut sprites/preview/auswahl.html: alle Varianten zum Auswählen (Bilder eingebettet)."""
import base64
import html
import io
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from vorschlaege import cell  # noqa: E402

ORDER = [
    ("hq", "Langhaus", "groß · Hauptquartier und Lager · Grasdach, Fahne in Reichsfarbe"),
    ("storehouse", "Lagerhaus", "mittel · zusätzliches Lager"),
    ("outpost", "Außenposten", "klein · beansprucht Land · Fahne in Reichsfarbe"),
    ("forester", "Förster", "klein · pflanzt Bäume"),
    ("quarry", "Steinbruch", "klein · haut Steine aus Felsen"),
    ("sawmill", "Sägewerk", "mittel · Baumstamm → Brett"),
    ("fisher", "Fischer", "klein · angelt am Ufer"),
    ("hunter", "Jäger", "klein · jagt Wild"),
    ("well", "Brunnen", "klein · schöpft Wasser"),
    ("farm", "Bauernhof", "groß · sät und erntet Getreide"),
    ("mill", "Mühle", "mittel · Getreide → Mehl · Flügel drehen sich später"),
    ("bakery", "Bäckerei", "mittel · Mehl + Wasser → Brot"),
    ("pigfarm", "Schweinezucht", "groß · Getreide + Wasser → Schwein"),
    ("slaughterhouse", "Schlachter", "mittel · Schwein → Fleisch"),
    ("coalmine", "Minen (Kohle und Eisen)", "Mine am Berg · gilt für beide; Eisenmine mit rötlichem Erz statt Kohle"),
    ("smelter", "Eisenschmelze", "mittel · Eisenerz + Kohle → Eisen"),
    ("toolsmith", "Werkzeugmacher", "mittel · Eisen + Brett → Werkzeug"),
]


def doc(name):
    src = open(os.path.join(HERE, "models", name + ".py"), encoding="utf-8").read()
    m = re.match(r'"""(.*?)"""', src, re.S)
    text = m.group(1).strip() if m else name
    return text.split("–", 1)[-1].strip()


def b64(img):
    buf = io.BytesIO()
    img.save(buf, "PNG", optimize=True)
    return "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()


data = []
src_dir = os.path.join(HERE, "varianten_out")
for key, title, sub in ORDER:
    names = sorted(f[:-5] for f in os.listdir(src_dir) if f.startswith(f"v_{key}_") and f.endswith(".json"))
    vs = []
    for n in names:
        im = cell(n)
        vs.append({"id": n.split("_")[-1].upper(), "img": b64(im), "w": im.width, "h": im.height, "text": doc(n)})
    data.append({"key": key, "title": title, "sub": sub, "variants": vs})

tpl = open(os.path.join(HERE, "auswahl_vorlage.html"), encoding="utf-8").read()
out = tpl.replace("/*DATA*/[]", json.dumps(data, ensure_ascii=False))
path = os.path.join(HERE, "preview", "auswahl.html")
open(path, "w", encoding="utf-8").write(out)
print(path, len(out) // 1024, "KB,", sum(len(d["variants"]) for d in data), "Varianten")
