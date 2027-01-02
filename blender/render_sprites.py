"""
Sprite-Renderer für Wikinger-Siedler  (Blender 4.2 oder neuer, auch 5.x)

Was das Skript macht
--------------------
1. "setup":     legt Kamera, Sonne, Feldraster und Schattenfänger an (Collection "SPR_Setup").
                Die Kamera schaut genau so auf die Szene wie das Spiel: isometrisch 2:1, Licht von links oben.
2. "templates": wie setup, und dazu eine leere Collection für jedes Objekt der Grafik-Liste
                (sprite_building_woodcutter, sprite_settler_carrier, sprite_ware_log …) mit passenden Einstellungen.
3. "render":    rendert jede nicht leere Collection "sprite_<name>" und baut daraus ein Spritesheet:
                <name>.png + <name>.json im PixiJS-Format (frames, animations, anchor, scale = 2).
                Danach "python3 sprites/trim.py <name>" ausführen: schneidet leere Ränder weg und macht WebP daraus.

Aufruf
------
Im Blender-Texteditor:  Skript öffnen, MODE_DEFAULT unten einstellen, "Run Script".
Auf der Kommandozeile (Windows, Pfade anpassen):
    blender -b sprites.blend -P render_sprites.py -- --mode render --out ..\\public\\sprites
    blender -b sprites.blend -P render_sprites.py -- --mode render --only building_woodcutter,settler_carrier
    blender sprites.blend -P render_sprites.py -- --mode templates        (mit Oberfläche)
Weitere Optionen: --engine cycles|eevee (Standard cycles), --samples 64

Regeln fürs Modellieren
-----------------------
- 1 Kartenfeld = 1 × 1 Blender-Einheit. Das Feld des Objekts liegt mit seiner Mitte im Ursprung (0, 0, 0).
  Das graue Raster aus "setup" zeigt die Felder (wird nicht gerendert).
- Spielkoordinaten → Blender: Spalte +x = Blender +X (im Bild nach rechts unten),
  Zeile +y = Blender −Y (im Bild nach links unten). Eine Höhenstufe des Spiels = 0,204 Einheiten.
- Gebäude: Tür und Vorderseite zeigen nach +X (dort, vorne rechts, steht die Flagge).
  Große Gebäude belegen zusätzlich die 3 Felder dahinter: (−1, 0), (−1, +1) und (0, +1) in Blender-Feldern.
- Figuren schauen nach −Y (zur "Front"-Ansicht, Ziffernblock 1). Das Skript dreht für jede Richtung die Kamera samt Sonne.
- Größen als Anhalt: Siedler ca. 0,5 hoch, kleines Haus ca. 0,7 breit, Baum ca. 1,0 hoch, Ware ca. 0,15.
- Teile in Spielerfarbe (Fahnentuch, Flagge, Grenzpfahl): weiß modellieren und "_player" in den Objektnamen schreiben.
  Sie werden in einem eigenen Durchgang gerendert (Frames mit "_player"); das Spiel legt sie eingefärbt darüber.
- Animationen: in der Collection die Eigenschaft "anims" setzen, z. B. "walk:1-8, work:21-32" oder "spin:1-16:2"
  (Name:Start-Ende[:Schritt]). Ohne "anims" wird nur das aktuelle Bild gerendert.
  Baustellen-Stufen gehen genauso: Sichtbarkeit pro Bild keyframen, dann "stage:1-4".

Eigenschaften einer sprite_-Collection (Collection-Eigenschaften → Custom Properties, alle optional)
- preset: texture | object | small | medium | large | mine | flag | settler | ware | icon   (Standard: object)
- dirs:   "1" (eine Ansicht), "6" (Laufrichtungen des Spiels) oder "8"
- anims:  siehe oben
- icon:   1 = zusätzlich ein großes, bildfüllendes Icon rendern (<name>_icon.png), z. B. für das Lager-Fenster

Alles, was nicht in "SPR_Setup" oder der gerade gerenderten sprite_-Collection liegt, wird beim Rendern ausgeblendet
(außer Objekten direkt in der "Scene Collection": die bitte in eine eigene Collection legen).
"""

import argparse
import json
import math
import os
import sys

import bpy
import numpy as np
from mathutils import Euler, Vector

MODE_DEFAULT = "setup"  # beim Start aus dem Texteditor: "setup", "templates" oder "render"

# ---------------------------------------------------------------- Maße (müssen zu src/core/constants.ts passen)
TILE_W = 64  # Feldbreite im Spiel, logische Pixel
RESOLUTION = 2  # gerendert wird in doppelter Auflösung
PX_PER_BU = TILE_W * RESOLUTION / math.sqrt(2)  # ≈ 90,5 gerenderte Pixel je Blender-Einheit (waagerecht)
HEIGHT_STEP_BU = 8 / (TILE_W / math.sqrt(2) * math.cos(math.radians(30)))  # ≈ 0,204: eine Höhenstufe im Spiel
SUN_ELEVATION = 50  # Grad über dem Horizont, Sonne steht im Bild links oben

PREFIX = "sprite_"
SETUP_COLL = "SPR_Setup"
SPRITES_COLL = "Sprites"

# Leinwand in gerenderten Pixeln (2×). anchor_y = Abstand des Fußpunkts (Feldmitte) vom unteren Bildrand.
PRESETS = {
    "texture": {"w": 256, "h": 256, "topdown": True, "tiles": 1.0},
    "object": {"w": 192, "h": 224, "anchor_y": 40},
    "small": {"w": 192, "h": 224, "anchor_y": 48},
    "medium": {"w": 256, "h": 288, "anchor_y": 56},
    "large": {"w": 384, "h": 384, "anchor_y": 72},
    "mine": {"w": 256, "h": 256, "anchor_y": 56},
    "flag": {"w": 96, "h": 112, "anchor_y": 30},
    "settler": {"w": 96, "h": 88, "anchor_y": 12, "dirs": "6"},
    "ware": {"w": 32, "h": 32, "anchor_y": 6},
    "icon": {"w": 128, "h": 128, "fit": True},
}

# Richtung im Bild → Blickrichtung in Blender (x, y). Spielfelder: Kanten = Blender-Achsen, waagerecht = Diagonale.
DIRS6 = [("E", (1, 1)), ("SE", (1, 0)), ("SW", (0, -1)), ("W", (-1, -1)), ("NW", (-1, 0)), ("NE", (0, 1))]
DIRS8 = [("E", (1, 1)), ("SE", (1, 0)), ("S", (1, -1)), ("SW", (0, -1)),
         ("W", (-1, -1)), ("NW", (-1, 0)), ("N", (-1, 1)), ("NE", (0, 1))]
DIRECTIONS = {"1": [("", None)], "6": DIRS6, "8": DIRS8}

# ---------------------------------------------------------------- Vorlagen aus der Grafik-Liste
SMALL = ["outpost", "woodcutter", "forester", "quarry", "fisher", "hunter", "well", "beekeeper"]
MEDIUM = ["storehouse", "sawmill", "mill", "bakery", "slaughterhouse", "smelter", "toolsmith",
          "brewery", "goldsmelter", "mint", "goldsmith"]
LARGE = ["hq", "farm", "pigfarm"]
MINES = ["coalmine", "ironmine", "granitemine", "goldmine"]
WORKERS_OUTSIDE = ["builder", "leveler", "woodcutter", "forester", "stonemason", "fisher", "hunter", "farmer", "beekeeper"]
WORKERS_INSIDE = ["carrier", "guard", "sawyer", "wellkeeper", "miller", "baker", "pigbreeder", "butcher",
                  "miner", "smelter", "toolsmith", "brewer", "minter", "goldsmith"]
WARES = ["log", "board", "stone", "fish", "meat", "grain", "flour", "water", "bread", "pig", "coal", "ironore",
         "iron", "goldore", "goldbar", "coin", "jewelry", "honey", "mead", "axe", "saw", "hammer", "pickaxe", "shovel", "rod", "bow", "scythe", "cleaver", "rollingpin", "tongs"]
TERRAIN = ["water", "sand", "meadow", "forest", "swamp", "mountain", "snow"]


def templates():
    t = []
    for name in TERRAIN:
        t.append(("Gelände", f"terrain_{name}", "texture", {}))
    for name in ["tree_1", "tree_2", "tree_3", "sapling", "rock_1", "rock_2", "rock_3", "field", "field_ripe"]:
        t.append(("Kartenobjekte", name, "object", {}))
    t.append(("Flaggen", "flag", "flag", {"anims": "wave:1-6"}))
    for group, preset in ((SMALL, "small"), (MEDIUM, "medium"), (LARGE, "large"), (MINES, "mine")):
        for name in group:
            t.append(("Gebäude", f"building_{name}", preset, {}))
    t.append(("Gebäude", "building_mill_sails", "medium", {"anims": "spin:1-16"}))
    for size in ("small", "medium", "large", "mine"):
        t.append(("Baustellen", f"construction_{size}", size, {"anims": "stage:1-4"}))
    for job in WORKERS_OUTSIDE:
        t.append(("Siedler", f"settler_{job}", "settler", {"anims": "walk:1-8, carry:11-18, work:21-32"}))
    for job in WORKERS_INSIDE:
        t.append(("Siedler", f"settler_{job}", "settler", {"anims": "walk:1-8, carry:11-18"}))
    for name in WARES:
        t.append(("Waren", f"ware_{name}", "ware", {"icon": 1}))
    return t


# ---------------------------------------------------------------- Hilfen
def log(*args):
    print("[sprites]", *args)
    sys.stdout.flush()


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    p = argparse.ArgumentParser(prog="render_sprites.py")
    p.add_argument("--mode", choices=["setup", "templates", "render"])
    p.add_argument("--out", help="Zielordner, Standard: Ordner 'sprites' neben der .blend-Datei")
    p.add_argument("--only", help="kommagetrennte Namen ohne 'sprite_', z. B. building_woodcutter,ware_log")
    p.add_argument("--engine", choices=["cycles", "eevee"], default="cycles")
    p.add_argument("--samples", type=int, default=64)
    a = p.parse_args(argv)
    if a.mode is None:
        a.mode = "render" if bpy.app.background else MODE_DEFAULT
    return a


def get_or_create_collection(name, parent):
    c = bpy.data.collections.get(name)
    if c is None:
        c = bpy.data.collections.new(name)
        parent.children.link(c)
    return c


def get_or_create_object(name, data, coll):
    o = bpy.data.objects.get(name)
    if o is None:
        o = bpy.data.objects.new(name, data)
        coll.objects.link(o)
    return o


def parent_to(child, parent):
    child.parent = parent
    child.matrix_parent_inverse.identity()


# ---------------------------------------------------------------- Szene einrichten
def ensure_setup(scene):
    setup = get_or_create_collection(SETUP_COLL, scene.collection)

    rig = get_or_create_object("SPR_Rig", None, setup)
    rig.empty_display_size = 0.3
    rig.location = (0, 0, 0)
    rig.rotation_euler = (0, 0, 0)

    cam = get_or_create_object("SPR_Camera", bpy.data.cameras.new("SPR_Camera"), setup)
    cam.data.type = "ORTHO"
    cam.data.clip_start = 0.1
    cam.data.clip_end = 200
    parent_to(cam, rig)
    rot = Euler((math.radians(60), 0, math.radians(45)))  # 30° von oben = Raute 2:1
    cam.rotation_euler = rot
    cam.location = -(rot.to_matrix() @ Vector((0, 0, -1))) * 40

    sun = get_or_create_object("SPR_Sun", bpy.data.lights.new("SPR_Sun", "SUN"), setup)
    parent_to(sun, rig)
    el = math.radians(SUN_ELEVATION)
    # Links oben im Bild = Blender −X: das Licht läuft nach +X und nach unten.
    sun.rotation_euler = Vector((math.cos(el), 0, -math.sin(el))).to_track_quat("-Z", "Y").to_euler()
    sun.location = (0, 0, 10)
    sun.data.energy = 4.0
    sun.data.angle = math.radians(3)

    top = get_or_create_object("SPR_CameraTop", bpy.data.cameras.new("SPR_CameraTop"), setup)
    top.data.type = "ORTHO"
    top.data.ortho_scale = 1.0
    top.location = (0, 0, 40)
    top.rotation_euler = (0, 0, 0)
    top.data.clip_end = 200

    if bpy.data.objects.get("SPR_TileGrid") is None:
        verts, edges = [], []
        n = 3
        for k in range(-n, n + 2):
            v = k - 0.5
            for a, b in (((v, -n - 0.5), (v, n + 0.5)), ((-n - 0.5, v), (n + 0.5, v))):
                verts += [(a[0], a[1], 0.001), (b[0], b[1], 0.001)]
                edges.append((len(verts) - 2, len(verts) - 1))
        mesh = bpy.data.meshes.new("SPR_TileGrid")
        mesh.from_pydata(verts, edges, [])
        grid = get_or_create_object("SPR_TileGrid", mesh, setup)
        grid.display_type = "WIRE"
        grid.hide_render = True
        grid.hide_select = True

    if bpy.data.objects.get("SPR_ShadowCatcher") is None:
        s = 5
        mesh = bpy.data.meshes.new("SPR_ShadowCatcher")
        mesh.from_pydata([(-s, -s, 0), (s, -s, 0), (s, s, 0), (-s, s, 0)], [], [(0, 1, 2, 3)])
        catcher = get_or_create_object("SPR_ShadowCatcher", mesh, setup)
        catcher.is_shadow_catcher = True  # wirkt nur in Cycles
        catcher.hide_select = True
        catcher.display_type = "WIRE"

    if scene.world is None:
        world = bpy.data.worlds.new("SPR_World")
        world.use_nodes = True
        bg = world.node_tree.nodes.get("Background")
        if bg:
            bg.inputs[0].default_value = (0.62, 0.68, 0.78, 1)
            bg.inputs[1].default_value = 0.35
        scene.world = world

    scene.camera = cam
    return rig, cam, top


def create_templates(scene):
    parent = get_or_create_collection(SPRITES_COLL, scene.collection)
    made = 0
    for group, name, preset, extra in templates():
        full = PREFIX + name
        if bpy.data.collections.get(full):
            continue
        sub = get_or_create_collection(f"Sprites – {group}", parent)
        c = bpy.data.collections.new(full)
        sub.children.link(c)
        c["preset"] = preset
        for k, v in extra.items():
            c[k] = v
        made += 1
    log(f"{made} Vorlagen angelegt")


# ---------------------------------------------------------------- Render-Einstellungen
def apply_render_settings(scene, args):
    r = scene.render
    if args.engine == "cycles":
        r.engine = "CYCLES"
        scene.cycles.samples = args.samples
        scene.cycles.use_denoising = True
        if hasattr(scene.cycles, "filter_width"):
            scene.cycles.filter_width = 1.0
    else:
        for engine in ("BLENDER_EEVEE_NEXT", "BLENDER_EEVEE"):
            try:
                r.engine = engine
                break
            except TypeError:
                continue
        log("Hinweis: EEVEE kennt keinen Schattenfänger, Bodenschatten fehlen.")
    r.film_transparent = True
    r.resolution_percentage = 100
    r.image_settings.file_format = "PNG"
    r.image_settings.color_mode = "RGBA"
    r.image_settings.color_depth = "8"
    try:
        scene.view_settings.view_transform = "Standard"  # Farben wie modelliert, ohne Filmic/AgX
        scene.view_settings.look = "None"
    except TypeError:
        pass


def find_layer(lc, coll):
    if lc.collection == coll:
        return lc
    for ch in lc.children:
        found = find_layer(ch, coll)
        if found:
            return found
    return None


def contains(coll, target):
    return coll == target or any(contains(ch, target) for ch in coll.children)


def isolate(view_layer, target):
    """Blendet alles aus außer SPR_Setup und der Ziel-Collection. Gibt den alten Zustand zurück."""
    saved = {}

    def walk(lc):
        for ch in lc.children:
            saved[ch.name] = ch.exclude
            c = ch.collection
            if c.name == SETUP_COLL or c == target:
                ch.exclude = False
            elif contains(c, target):
                ch.exclude = False
                walk(ch)
            else:
                ch.exclude = True

    walk(view_layer.layer_collection)
    return saved


def restore_layers(view_layer, saved):
    def walk(lc):
        for ch in lc.children:
            if ch.name in saved:
                ch.exclude = saved[ch.name]
            walk(ch)

    walk(view_layer.layer_collection)


def parse_anims(text, scene):
    if not text:
        return [("", scene.frame_current, scene.frame_current, 1)]
    anims = []
    for part in str(text).split(","):
        part = part.strip()
        if not part:
            continue
        name, rng = part.split(":", 1)
        bits = rng.split(":")
        a, b = bits[0].split("-") if "-" in bits[0] else (bits[0], bits[0])
        step = int(bits[1]) if len(bits) > 1 else 1
        anims.append((name.strip(), int(a), int(b), step))
    return anims


RENDERABLE = {"MESH", "CURVE", "SURFACE", "META", "FONT", "CURVES", "POINTCLOUD", "VOLUME", "GPENCIL", "GREASEPENCIL"}


def fit_camera(cam, objs, w, h, margin=1.12):
    bpy.context.view_layer.update()
    inv = cam.matrix_world.inverted()
    xs, ys = [], []
    for o in objs:
        if o.type not in RENDERABLE or o.hide_render:
            continue
        for corner in o.bound_box:
            p = inv @ (o.matrix_world @ Vector(corner))
            xs.append(p.x)
            ys.append(p.y)
    if not xs:
        return
    dx, dy = max(xs) - min(xs), max(ys) - min(ys)
    aspect = w / h
    scale = max(dx, dy * aspect) if w >= h else max(dy, dx / aspect)
    scale = max(scale * margin, 0.01)
    cam.data.ortho_scale = scale
    cam.data.shift_x = (max(xs) + min(xs)) / 2 / scale
    cam.data.shift_y = (max(ys) + min(ys)) / 2 / scale


def load_rgba(path, w, h):
    img = bpy.data.images.load(path, check_existing=False)
    if tuple(img.size) != (w, h):
        raise RuntimeError(f"{path}: Größe {tuple(img.size)} statt {(w, h)}")
    arr = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(arr)
    bpy.data.images.remove(img)
    return arr.reshape(h, w, 4)  # Zeilen von unten nach oben


def build_sheet(name, frames, preset, animations, out_dir):
    w, h = preset["w"], preset["h"]
    n = len(frames)
    cols = max(1, min(n, 4096 // w))
    rows = math.ceil(n / cols)
    W, H = cols * w, rows * h
    sheet = np.zeros((H, W, 4), dtype=np.float32)
    ax = 0.5
    ay = round(1 - preset["anchor_y"] / h, 4) if "anchor_y" in preset else 0.5
    meta_frames = {}
    for k, (fname, path) in enumerate(frames):
        c, r = k % cols, k // cols
        y0 = H - (r + 1) * h
        sheet[y0:y0 + h, c * w:(c + 1) * w] = load_rgba(path, w, h)
        meta_frames[fname] = {
            "frame": {"x": c * w, "y": r * h, "w": w, "h": h},
            "rotated": False,
            "trimmed": False,
            "spriteSourceSize": {"x": 0, "y": 0, "w": w, "h": h},
            "sourceSize": {"w": w, "h": h},
            "anchor": {"x": ax, "y": ay},
        }
    img = bpy.data.images.new(name, W, H, alpha=True)
    img.pixels.foreach_set(sheet.ravel())
    img.filepath_raw = os.path.join(out_dir, name + ".png")
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)

    data = {"frames": meta_frames}
    if animations:
        data["animations"] = animations
    data["meta"] = {"app": "render_sprites.py", "image": name + ".png", "format": "RGBA8888",
                    "size": {"w": W, "h": H}, "scale": str(RESOLUTION)}
    with open(os.path.join(out_dir, name + ".json"), "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1)

    for _, path in frames:
        try:
            os.remove(path)
        except OSError:
            pass
    log(f"{name}: {n} Bilder → {name}.png ({W}×{H})")


# ---------------------------------------------------------------- Rendern
def render_sprite(scene, rig, cam, top, coll, out_dir, icon=False):
    base = coll.name[len(PREFIX):]
    name = base + ("_icon" if icon else "")
    preset = dict(PRESETS["icon" if icon else str(coll.get("preset", "object"))])
    objs = list(coll.all_objects)
    if not any(o.type in RENDERABLE for o in objs):
        return False

    anims = parse_anims(coll.get("anims", ""), scene)
    if icon or preset.get("topdown"):
        dirs = DIRECTIONS["1"]
        anims = [("", anims[0][1], anims[0][1], 1)]
    else:
        dirs = DIRECTIONS[str(coll.get("dirs", preset.get("dirs", "1")))]

    player = [o for o in objs if "_player" in o.name.lower()]
    passes = [""] + (["player"] if player and not icon and not preset.get("topdown") else [])

    catcher = bpy.data.objects.get("SPR_ShadowCatcher")
    saved_hide = {o.name: o.hide_render for o in objs}
    saved_catcher = catcher.hide_render if catcher else None
    r = scene.render
    r.resolution_x, r.resolution_y = preset["w"], preset["h"]

    if preset.get("topdown"):
        scene.camera = top
        top.data.ortho_scale = preset.get("tiles", 1.0)
    else:
        scene.camera = cam
        m = max(preset["w"], preset["h"])
        cam.data.ortho_scale = m / PX_PER_BU
        cam.data.shift_x = 0
        cam.data.shift_y = (preset["h"] / 2 - preset.get("anchor_y", preset["h"] / 2)) / m

    tmp_dir = os.path.join(out_dir, "_frames", name)
    os.makedirs(tmp_dir, exist_ok=True)
    frames, animations = [], {}
    try:
        for pas in passes:
            for o in objs:
                is_player = o in player
                o.hide_render = saved_hide[o.name] or (is_player if pas == "" else not is_player)
            if catcher:
                catcher.hide_render = pas == "player" or icon or bool(preset.get("topdown"))
            for dir_name, vec in dirs:
                rig.rotation_euler.z = -(math.atan2(vec[1], vec[0]) + math.pi / 2) if vec else 0.0
                if preset.get("fit"):
                    fit_camera(cam, objs, preset["w"], preset["h"])
                for anim, a, b, step in anims:
                    keys = []
                    multi = b > a
                    for i, f in enumerate(range(a, b + 1, step)):
                        scene.frame_set(f)
                        label = "_".join(x for x in (anim, dir_name, pas) if x)
                        fname = name + (f"_{label}" if label else "") + (f"_{i:02d}" if multi else "")
                        path = os.path.join(tmp_dir, fname + ".png")
                        r.filepath = path
                        bpy.ops.render.render(write_still=True)
                        frames.append((fname, path))
                        keys.append(fname)
                    if multi:
                        animations["_".join(x for x in (anim, dir_name, pas) if x) or "default"] = keys
    finally:
        for o in objs:
            o.hide_render = saved_hide[o.name]
        if catcher:
            catcher.hide_render = saved_catcher
        rig.rotation_euler.z = 0.0
        scene.camera = cam

    build_sheet(name, frames, preset, animations, out_dir)
    try:
        os.rmdir(tmp_dir)
    except OSError:
        pass
    return True


def render_all(scene, rig, cam, top, args):
    out_dir = args.out or bpy.path.abspath("//sprites")
    if not out_dir or out_dir.startswith("//"):
        out_dir = os.path.join(os.path.expanduser("~"), "sprites")
    out_dir = os.path.abspath(out_dir)
    os.makedirs(out_dir, exist_ok=True)
    only = {s.strip() for s in args.only.split(",")} if args.only else None

    apply_render_settings(scene, args)
    view_layer = bpy.context.view_layer
    frame_before = scene.frame_current
    done, empty = 0, 0
    for coll in sorted((c for c in bpy.data.collections if c.name.startswith(PREFIX)), key=lambda c: c.name):
        base = coll.name[len(PREFIX):]
        if only and base not in only:
            continue
        if find_layer(view_layer.layer_collection, coll) is None:
            log(f"{base}: nicht in dieser Szene, übersprungen")
            continue
        saved = isolate(view_layer, coll)
        try:
            if render_sprite(scene, rig, cam, top, coll, out_dir):
                done += 1
                if int(coll.get("icon", 0)):
                    render_sprite(scene, rig, cam, top, coll, out_dir, icon=True)
            else:
                empty += 1
        finally:
            restore_layers(view_layer, saved)
    scene.frame_set(frame_before)
    try:
        os.rmdir(os.path.join(out_dir, "_frames"))
    except OSError:
        pass
    log(f"fertig: {done} Sprites gerendert, {empty} leere Vorlagen übersprungen → {out_dir}")


def main():
    args = parse_args()
    scene = bpy.context.scene
    rig, cam, top = ensure_setup(scene)
    if args.mode == "templates":
        create_templates(scene)
    if args.mode == "render":
        render_all(scene, rig, cam, top, args)
    else:
        log("Szene eingerichtet. Kameraansicht: Ziffernblock 0. Modelle mit der Feldmitte in den Ursprung setzen.")


main()
