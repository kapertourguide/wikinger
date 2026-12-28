"""
Spritesheets zuschneiden: leere Ränder je Bild entfernen und die Bilder dicht packen (spart Grafikspeicher).

Verlustfrei: `sourceSize`, `anchor` und `opaque` beziehen sich weiter auf das volle Bild, `spriteSourceSize` sagt,
wo der Ausschnitt darin liegt. PixiJS setzt das Bild daraus wieder richtig zusammen (`trimmed`).
"""
import json
import os

from PIL import Image

from .webp import save_webp

# Durchsichtiger Rand um den sichtbaren Inhalt und Abstand zwischen den Bildern (Texturpixel).
# Nötig, weil das Spiel Mipmaps nutzt: Ohne Abstand scheinen beim Herauszoomen Nachbarbilder durch.
MARGIN = 4
GAP = 8
MAX_SIZE = 4096


def full_frame(sheet, entry):
    """Ein Bild in voller Größe (mit leerem Rand), egal ob das Blatt zugeschnitten ist."""
    f, s, size = entry["frame"], entry["spriteSourceSize"], entry["sourceSize"]
    im = Image.new("RGBA", (size["w"], size["h"]), (0, 0, 0, 0))
    im.paste(sheet.crop((f["x"], f["y"], f["x"] + f["w"], f["y"] + f["h"])), (s["x"], s["y"]))
    return im


def _pack(sizes, width):
    """Regal-Packen, hohe Bilder zuerst. Gibt Positionen und Blattgröße zurück."""
    pos = [None] * len(sizes)
    x = y = shelf = used = 0
    for i in sorted(range(len(sizes)), key=lambda i: (-sizes[i][1], -sizes[i][0], i)):
        w, h = sizes[i]
        if x > 0 and x + w > width:
            x, y, shelf = 0, y + shelf + GAP, 0
        pos[i] = (x, y)
        used = max(used, x + w)
        x += w + GAP
        shelf = max(shelf, h)
    return pos, used, y + shelf


def _load(out_dir, name):
    """Beschreibung und Bild eines Blatts (Blender liefert PNG, die Werkstatt WebP; der Name steht in meta.image)."""
    with open(os.path.join(out_dir, name + ".json"), encoding="utf-8") as f:
        data = json.load(f)
    with Image.open(os.path.join(out_dir, data["meta"]["image"])) as im:
        return data, im.convert("RGBA")


def _save(out_dir, name, data, sheet):
    """Speichert als WebP und räumt ein ersetztes PNG weg."""
    old, new = data["meta"]["image"], name + ".webp"
    save_webp(sheet, os.path.join(out_dir, new))
    data["meta"]["image"] = new
    with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1)
    if old != new:
        os.remove(os.path.join(out_dir, old))


def convert_sheet(out_dir, name):
    """Nur nach WebP umwandeln, ohne Zuschnitt (Icons)."""
    data, sheet = _load(out_dir, name)
    if data["meta"]["image"] != name + ".webp":
        _save(out_dir, name, data, sheet)


def trim_sheet(out_dir, name):
    """Schneidet ein Blatt zu und speichert es als WebP. Mehrfach aufrufen schadet nicht. Gibt (Pixel vorher, Pixel nachher) zurück."""
    data, sheet = _load(out_dir, name)

    rects, crops, index, slot = [], [], {}, []
    for entry in data["frames"].values():
        im = full_frame(sheet, entry)
        bb = im.getchannel("A").getbbox() or (0, 0, 1, 1)
        x0, y0 = max(0, bb[0] - MARGIN), max(0, bb[1] - MARGIN)
        x1, y1 = min(im.width, bb[2] + MARGIN), min(im.height, bb[3] + MARGIN)
        crop = im.crop((x0, y0, x1, y1))
        rects.append((x0, y0))
        key = (crop.size, crop.tobytes())
        if key not in index:  # gleiche Bilder nur einmal ablegen
            index[key] = len(crops)
            crops.append(crop)
        slot.append(index[key])

    sizes = [c.size for c in crops]
    best = None
    for width in range(max(w for w, _ in sizes), MAX_SIZE + 1, 32):
        pos, w, h = _pack(sizes, width)
        if h <= MAX_SIZE and (best is None or (w * h, max(w, h)) < (best[1] * best[2], max(best[1], best[2]))):
            best = (pos, w, h)
    if best is None:
        raise RuntimeError(f"{name}: passt nicht auf ein Blatt mit {MAX_SIZE} Pixeln")
    pos, W, H = best

    out = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    for c, p in zip(crops, pos):
        out.paste(c, p)
    for entry, (x0, y0), k in zip(data["frames"].values(), rects, slot):
        w, h = sizes[k]
        size = entry["sourceSize"]
        entry["frame"] = {"x": pos[k][0], "y": pos[k][1], "w": w, "h": h}
        entry["trimmed"] = (w, h) != (size["w"], size["h"])
        entry["spriteSourceSize"] = {"x": x0, "y": y0, "w": w, "h": h}
    data["meta"]["size"] = {"w": W, "h": H}
    before = sheet.width * sheet.height
    _save(out_dir, name, data, out)
    return before, W * H
