"""Bilder fürs Spiel als verlustfreies WebP speichern (gut ein Drittel kleiner als PNG)."""


def save_webp(im, path):
    """Farben unter ganz durchsichtigen Pixeln gehen dabei verloren, sichtbar ist das nicht."""
    im.save(path, "WEBP", lossless=True, quality=100, method=6)
