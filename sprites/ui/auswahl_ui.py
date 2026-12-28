#!/usr/bin/env python3
"""Baut sprites/ui_out/oberflaeche_auswahl.html: drei Stilrichtungen der Oberfläche (alle Bilder eingebettet)."""
import base64
import io
import os
import re

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(ROOT, "sprites", "ui_out")
SPR = os.path.join(ROOT, "public", "sprites")

KNOTEN = """<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 48 12'><g fill='none' stroke-linecap='round'>
<path d='M0 6 C6 0 12 0 18 6 S30 12 36 6 S42 0 48 6' stroke='#1a1816' stroke-width='4'/>
<path d='M0 6 C6 12 12 12 18 6 S30 0 36 6 S42 12 48 6' stroke='#1a1816' stroke-width='4'/>
<path d='M0 6 C6 0 12 0 18 6 S30 12 36 6 S42 0 48 6' stroke='#c2a866' stroke-width='2'/>
<path d='M0 6 C6 12 12 12 18 6' stroke='#c2a866' stroke-width='2'/><path d='M30 0 C33 2 34 4 36 6 S42 12 48 6' stroke='#c2a866' stroke-width='2'/>
<path d='M18 6 C22 2 26 0 30 0' stroke='#1a1816' stroke-width='4'/><path d='M18 6 C22 2 26 0 30 0' stroke='#c2a866' stroke-width='2'/>
</g></svg>"""

ICONS = {  # einfache Platzhalter (Linienzeichnungen), stroke kommt aus dem Stil
    "menu": "<path d='M5 5h12a2 2 0 0 1 2 2v12H7a2 2 0 0 1-2-2zM5 5a2 2 0 0 0-2 2v1h4M9 10h7M9 14h7'/>",
    "eco": "<path d='M12 4v16M6 20h12M4 8h16M4 8l-2 6a3 3 0 0 0 4 0zM20 8l-2 6a3 3 0 0 0 4 0z'/>",
    "zin": "<circle cx='10' cy='10' r='6'/><path d='M14.5 14.5L20 20M7 10h6M10 7v6'/>",
    "zout": "<circle cx='10' cy='10' r='6'/><path d='M14.5 14.5L20 20M7 10h6'/>",
    "spots": "<path d='M12 3v14M8 7l4-4 4 4M5 20c2-2 12-2 14 0'/>",
    "grid": "<path d='M3 12l9-6 9 6-9 6zM7.5 9l9 6M16.5 9l-9 6'/>",
    "new": "<path d='M4 16c3-1 5-6 8-10 2 3 4 4 8 4-2 2-3 5-8 6-3 .5-6 1-8 0z M12 6v12'/>",
    "pause": "<path d='M9 6v12M15 6v12'/>",
    "demolish": "<path d='M5 19L15 9M13 5l6 6-3 3-6-6zM4 20h6'/>",
    "area": "<circle cx='12' cy='12' r='8' stroke-dasharray='3 3'/><circle cx='12' cy='12' r='2'/>",
}


def svg(name):
    return f"<svg viewBox='0 0 24 24' fill='none' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'>{ICONS[name]}</svg>"


def data_uri(name):
    if name == "knoten.svg":
        return "data:image/svg+xml;base64," + base64.b64encode(KNOTEN.encode()).decode()
    path = os.path.join(OUT, name) if os.path.exists(os.path.join(OUT, name)) else os.path.join(SPR, name)
    im = Image.open(path)
    buf = io.BytesIO()
    if name.endswith(".jpg"):
        im.convert("RGB").save(buf, "JPEG", quality=86)
        mime = "image/jpeg"
    else:
        if "_icon" in name:
            im = im.resize((96, 96), Image.LANCZOS)
        im.save(buf, "PNG", optimize=True)
        mime = "image/png"
    return f"data:{mime};base64," + base64.b64encode(buf.getvalue()).decode()


_cache = {}


def img(name):
    if name not in _cache:
        _cache[name] = data_uri(name)
    return _cache[name]


CARDS = [("woodcutter", "Holzfäller", {"board": 2}), ("forester", "Förster", {"board": 2}), ("quarry", "Steinbruch", {"board": 2}),
         ("sawmill", "Sägewerk", {"board": 2, "stone": 2}), ("storehouse", "Lagerhaus", {"board": 4, "stone": 3}),
         ("well", "Brunnen", {"board": 1, "stone": 1})]


def stage(v):
    res = "".join(f"<span class='res'><img class='ico' src='{img(f'ware_{w}_icon.webp')}'><b>{n}</b></span>"
                  for w, n in (("log", 24), ("board", 16), ("stone", 12), ("fish", 5), ("bread", 3), ("axe", 2)))
    cards = ""
    for i, (b, name, cost) in enumerate(CARDS):
        c = "".join(f"<span><img src='{img(f'ware_{w}_icon.webp')}'>{n}</span>" for w, n in cost.items())
        cards += f"<div class='card{' off' if b == 'storehouse' else ''}'><img class='b' src='{img(f'building_{b}_icon.webp')}'><div class='n'>{name}</div><div class='cost'>{c}</div></div>"
    tools = [("menu", "M"), ("eco", "P"), ("zin", "+"), ("zout", "−"), ("spots", "B"), ("grid", "G"), ("new", "N")]
    tb = "".join(f"<div class='tool{' on' if k == 'spots' else ''}'>{svg(k)}<span class='key'>{key}</span></div>" for k, key in tools[:6])
    tb += "<div class='speed'>1×</div>" + f"<div class='tool'>{svg('new')}<span class='key'>N</span></div>"
    return f"""
<div class='stage-wrap'><div class='stage {v}'>
  <div class='resbar pnl'>{res}<span class='sep'></span><span class='realm'><span class='dot' style='background:#2f6fd6'></span><b>Gebiet 4 %</b></span>
    <span class='realm'><span class='dot' style='background:#d04a3a'></span>3 %<span class='dot' style='background:#e0b030'></span>2 %</span></div>
  <div class='info pnl'>
    <div class='head'><img src='{img('building_woodcutter_icon.webp')}'><div><h3>Holzfällerhütte</h3><small>fällt Bäume im Umkreis von 6 Feldern</small></div></div>
    <div class='row'><span>Arbeiter</span><span><img class='ico' src='{img('ware_axe_icon.webp')}'> Holzfäller</span></div>
    <div class='row'><span>Fällt gerade einen Baum</span><span>62 %</span></div>
    <div class='bar'><i></i></div>
    <div class='row'><span>Bereit zum Abholen</span><span>2 / 6</span></div>
    <div class='slots'>{''.join(f"<div class='slot'>{'<img src=' + chr(39) + img('ware_log_icon.webp') + chr(39) + '>' if i < 2 else ''}</div>" for i in range(6))}</div>
    <div class='actions'><span class='btn'>{svg('pause')}Anhalten</span><span class='btn'>{svg('area')}Bereich</span><span class='btn'>{svg('demolish')}Abreißen</span></div>
  </div>
  <div class='build pnl'>
    <h3>Bauen</h3>
    <div class='tabrow'><span class='on'>Grundstoffe</span><span>Nahrung</span><span>Metall</span><span>Militär</span></div>
    <div class='cards'>{cards}</div>
  </div>
  <div class='tip'>Bauplätze anzeigen (B)</div>
  <div class='toolbar pnl'>{tb}</div>
</div></div>"""


VARIANTS = [
    ("A", "A · Holz &amp; Eisen", "Dunkle Bohlen mit Eisenrahmen und Nieten, Knöpfe aus hellem Holz mit Eisenkante. Kräftig, handfest, passt zu den Blockhäusern. Am meisten „Spiel“-Gefühl, nimmt sich aber auch am meisten Raum."),
    ("B", "B · Pergament &amp; Leder", "Helles Pergament mit Lederrand und Ziernaht, dunkle Schrift, Knöpfe aus Leder. Wirkt wie eine Chronik oder ein Lagerbuch: am besten lesbar, ruhig, hebt sich deutlich von der grünen Karte ab."),
    ("C", "C · Runen &amp; Stein", "Dunkle Steintafeln mit eingeritztem Knotenband, Knöpfe als behauene Steine, Akzente in deiner Reichsfarbe. Am „wikingischsten“ und kühlsten; Text hell auf dunkel."),
]


def main():
    tpl = open(os.path.join(HERE, "vorlage.html"), encoding="utf-8").read()
    body = ""
    for v, title, desc in VARIANTS:
        body += f"<section class='variant' id='{v}'><h2>{title}</h2><p class='desc'>{desc}</p>{stage(v)}</section>\n"
    html = tpl.replace("{{VARIANTS}}", body)
    html = re.sub(r"\{\{IMG:([^}]+)\}\}", lambda m: img(m.group(1)), html)
    path = os.path.join(OUT, "oberflaeche_auswahl.html")
    open(path, "w", encoding="utf-8").write(html)
    print(path, round(len(html) / 1024), "KB")


if __name__ == "__main__":
    main()
