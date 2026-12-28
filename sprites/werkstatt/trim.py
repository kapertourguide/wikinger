"""
Spritesheets zuschneiden: leere Ränder je Bild entfernen und die Bilder dicht packen (spart Grafikspeicher).

Verlustfrei: `sourceSize`, `anchor` und `opaque` beziehen sich weiter auf das volle Bild, `spriteSourceSize` sagt,
wo der Ausschnitt darin liegt. PixiJS setzt das Bild daraus wieder richtig zusammen (`trimmed`).
"""
import json
import os

from PIL import Image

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


def trim_sheet(out_dir, name):
    """Schneidet <name>.png/.json zu. Mehrfach aufrufen schadet nicht. Gibt (Pixel vorher, Pixel nachher) zurück."""
    png, js = os.path.join(out_dir, name + ".png"), os.path.join(out_dir, name + ".json")
    with Image.open(png) as im:
        sheet = im.convert("RGBA")
    with open(js, encoding="utf-8") as f:
        data = json.load(f)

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
    out.save(png, optimize=True)
    with open(js, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, indent=1)
    return before, W * H
