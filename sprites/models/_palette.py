"""Gemeinsame Materialien: damit alle Sprites zusammenpassen. Neue Farben zuerst hier eintragen."""
from werkstatt.iso import Mat

LOGS = Mat("#6b4a2e", "logs")  # Blockbohlen-Wände
PLANKS = Mat("#8a6440", "planks")  # Bretter, Türen, Zäune
PLANKS_LIGHT = Mat("#b08a5a", "planks", seed=2)  # frisches Holz, Bretter-Ware
BEAM = Mat("#4e3520", "plain", var=0.08)  # Balken, Pfosten
DOOR = Mat("#3e2a1a", "planks", scale=0.7, seed=5)
THATCH = Mat("#b39a5b", "thatch")  # Strohdach
TURF = Mat("#5f7a34", "turf", color2="#86884a")  # Grasdach (Soden-Lagen)
SHINGLES = Mat("#6e5a48", "shingles")  # Holzschindeln
STONE = Mat("#8d877c", "stone")  # Mauerwerk, Sockel
STONE_DARK = Mat("#6d675e", "stone", seed=4)
ROCK = Mat("#8f8b84", "plain", var=0.16)  # Felsen
IRON = Mat("#5a5c60", "metal")
BARK = Mat("#5a3d22", "bark")
LOG_END = Mat("#c49a62", "plain", var=0.1)  # Schnittfläche
SPRUCE = Mat("#2f5a2c", "leaves", color2="#3c6a30", var=0.35)
LEAVES = Mat("#4a7a2e", "leaves", color2="#6a8f34")
DIRT = Mat("#7a5f40", "dirt")
WINDOW = Mat("#2a2520", "plain", var=0.05)
PLAYER = Mat("#ffffff", player=True, emit=0.35)  # Fahnen, Flaggen: im Spiel eingefärbt (leuchtet etwas, damit die Reichsfarbe kräftig bleibt)
CLOTH = Mat("#c8b890", "plain", var=0.05)
PIG = Mat("#e3a6a0", "plain", var=0.08)
HAY = Mat("#d8bd5e", "thatch", var=0.3, seed=7)
FUR = Mat("#8a6a4a", "plain", var=0.2)
WATER = Mat("#3f7fb0", "plain", var=0.08)
SAIL = Mat("#e0d6bc", "plain", var=0.06)
COAL = Mat("#2f2d2c", "plain", var=0.25)
ORE = Mat("#8a5646", "plain", var=0.25)
GOLD = Mat("#e0a82c", "plain", var=0.18, emit=0.12)  # Goldadern
HONEY = Mat("#d9942a", "plain", var=0.1, emit=0.1)
COPPER = Mat("#b0683a", "metal", var=0.08)
GEM = Mat("#b02a3a", "plain", var=0.1, emit=0.15)
FLOWER_BLUE = Mat("#6a7ac8", "plain", var=0.1)
EMBER = Mat("#ff8a30", "plain", var=0.2, emit=1.2)
BREAD = Mat("#c0843c", "plain", var=0.1)
NET = Mat("#d6cba8", "net")
BONE = Mat("#e0d4b8", "plain", var=0.06)
MEAT = Mat("#a8443a", "plain", var=0.12)
CLAY = Mat("#a8745a", "stone", scale=0.7, seed=8)
SACK = Mat("#cbb68a", "plain", var=0.1)
PAINT_RED = Mat("#9a3a2a", "plain", var=0.06)
FUR_LIGHT = Mat("#b08a5e", "plain", var=0.18)
WHITE = Mat("#e8e2d2", "plain", var=0.04)
FISH = Mat("#ece4d0", "plain", var=0.06)
ROCK_LIGHT = Mat("#a29c92", "plain", var=0.14, seed=3)
ROCK_DARK = Mat("#77726a", "plain", var=0.16, seed=6)
MOSS = Mat("#5f7a3a", "grass", var=0.3)
BIRCH_BARK = Mat("#e6e1d6", "bark", var=0.35, seed=4)
BIRCH_LEAVES = Mat("#5f8f34", "leaves", color2="#7fa842", var=0.38, seed=2)
PINE_BARK = Mat("#8a5a36", "bark", var=0.3, seed=5)
PINE = Mat("#355e2e", "leaves", color2="#466e36", var=0.35, seed=3)
WHEAT = Mat("#d9b84f", "thatch", var=0.25, seed=9)
SPROUT = Mat("#7fae4a", "plain", var=0.15)
SOIL = Mat("#6e5234", "dirt", var=0.25)
SKIN = Mat("#e2b48c", "plain", var=0.05)
HAIR = Mat("#8a5a2c", "plain", var=0.12)
TROUSERS = Mat("#6a5a44", "plain", var=0.08)
BOOTS = Mat("#3e2c1c", "plain", var=0.08)
BELT = Mat("#4a3220", "plain", var=0.06)
FLOUR = Mat("#efe8d8", "plain", var=0.05)
SILVER = Mat("#b8c4cc", "plain", var=0.08)
STEEL = Mat("#9aa2a8", "metal", var=0.06)
STRAW_HAT = Mat("#d8bf6a", "thatch", var=0.2, seed=11)
CAP_GREY = Mat("#7a7670", "plain", var=0.08)
CAP_LEATHER = Mat("#7a4e2c", "plain", var=0.1)
HOOD_GREEN = Mat("#4a6a34", "plain", var=0.1)
HOOD_RED = Mat("#8a3a2a", "plain", var=0.1)
HOOD_BLUE = Mat("#3a5a7a", "plain", var=0.1)
FEATHER = Mat("#e8e2d2", "plain", var=0.05)
DEER = Mat("#9a6a40", "plain", var=0.1)
DEER_LIGHT = Mat("#d8c4a0", "plain", var=0.06)
DEER_DARK = Mat("#4a3420", "plain", var=0.06)
HELMET = Mat("#8e959a", "metal", var=0.06)  # Wächterhelm
APRON_LEATHER = Mat("#6a4428", "plain", var=0.1)  # Schmiede-Schürze
HOOD_DARK = Mat("#3e3833", "plain", var=0.1)  # Bergmann
WOOL = Mat("#ece6d6", "dirt", var=0.12, seed=12)  # Schafwolle (leicht wolkig)
SHEEP_FACE = Mat("#3a3230", "plain", var=0.08)
