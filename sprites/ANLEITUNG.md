# Anleitung: Sprites selbst bauen (für Claude)

Diese Anleitung ist für mich, Claude. Mit ihr baue ich die Grafiken für Wikinger-Siedler in jeder neuen Sitzung gleich.
Daniel kann mitlesen und mitbauen.

## 1. Womit ich arbeite

- **Kein Blender.** In meinen Umgebungen gibt es kein Blender, und Pakete lassen sich nicht installieren.
  Ich baue Modelle deshalb in Python aus Grundkörpern und rendere sie mit der eigenen Werkstatt (`sprites/werkstatt/`, nur numpy + Pillow).
- Kamera, Licht und Maße sind **dieselben wie in `blender/render_sprites.py`**. Daniels Blender-Modelle und meine Sprites passen also zusammen,
  und jedes Sprite lässt sich später durch einen Blender-Render mit gleichem Namen ersetzen.
- Ich arbeite in der Linux-Umgebung auf Daniels Rechner (`device_bash`). Das Projekt liegt dort unter `$HOME/mnt/version1`.
  Bilder ansehen: Datei mit `device_stage_files` holen (Windows-Pfad `C:\Users\danielstiefel\dev\privat\spiele\version1\…`) und mit `Read` öffnen.
- **Tests des Spielkerns** laufen hier nicht mit vitest (node_modules sind für Windows installiert). Stattdessen:
  `bash tools/linux-tests/run.sh` (übersetzt `src/core` mit tsc und nutzt einen kleinen vitest-Ersatz). Vor und nach jeder Änderung am Kern laufen lassen.
- **Grafik-Liste** (was es zu bauen gibt, Priorität, Status): Claude-Sheet https://claude.ai/artifact/HMMG3AC12Ad1X9Gmc1gfZH
  (Blatt „Grafiken“, Spalte D = Status: Offen / Modelliert / Gerendert / Im Spiel). Schreiben über die Claude-Docs-Tools (`guide` mit `topic.sheets` zuerst).

## 2. Befehle

```bash
cd $HOME/mnt/version1
python3 sprites/render.py building_woodcutter tree_1    # einzelne Modelle
python3 sprites/render.py building_woodcutter --fast    # schneller, gröbere Kanten (zum Ausprobieren)
python3 sprites/render.py --all                         # alles
```

Ergebnis je Modell:
- `public/sprites/<name>.webp` (verlustfrei) + `<name>.json`: Spritesheet im PixiJS-Format (Anker = Feldmitte, `scale: 2`, Animationen benannt)
  Leere Ränder werden dabei weggeschnitten und die Bilder dicht gepackt (`werkstatt/trim.py`, verlustfrei). Nach einem Render aus Blender
  einmal `python3 sprites/trim.py <name>` ausführen (Blender schreibt PNG, daraus wird dabei WebP). Wer Bilder aus einem Blatt ausschneidet, nimmt `full_frame()` von dort.
  Beim Bauen fasst `vite.config.ts` alle Beschreibungen zu `sprites/pack.json` zusammen (im Dev-Server bei jedem Laden frisch), nur die lädt das Spiel.
- `sprites/preview/<name>.png`: Sprite auf Wiesenfeldern, oben in Render-Größe, darunter in **Spielgröße (1×)**
- `sprites/preview/<name>_zoom.png`: vierfach vergrößert, für Details
- Die Ausgabe meldet eine **WARNUNG**, wenn etwas über den Rand der Leinwand ragt.

## 3. Konventionen (müssen zum Spiel passen)

| Was | Regel |
| --- | --- |
| Einheit | 1 Feld = 1 × 1 Einheit. Die Feldmitte des Objekts liegt im Ursprung, z = 0 ist der Boden. |
| Achsen | Spielspalte +x = +X (im Bild rechts unten), Spielzeile +y = −Y (im Bild links unten). Sichtbar sind die Seiten **+X (vorne rechts)** und **−Y (vorne links)**. |
| Höhe | Eine Höhenstufe des Spiels = 0,204 Einheiten (`HEIGHT_STEP`). |
| Gebäude | Tür bzw. Vorderseite nach **+X**: dort, vorne rechts, steht die Flagge. Wichtiges Beiwerk (Holzstapel, Werkbank) an die −Y-Seite oder davor, damit man es sieht. |
| Große Gebäude | belegen die Felder (−1, 0), (−1, +1), (0, +1) dahinter mit. Die Vorschau färbt sie ocker. |
| Figuren | schauen nach **−Y**. Das Skript dreht sie für die 6 Laufrichtungen (`DIRS = "6"`). |
| Spielerfarbe | Material `PLAYER` (weiß, leuchtet leicht mit `emit=0.35`, damit die Reichsfarbe kräftig bleibt). Es wird mitgerendert und zusätzlich als `_player`-Bild ausgegeben, das das Spiel eingefärbt darüberlegt. |
| Licht | Sonne links oben, Schatten fallen nach rechts unten; Bodenschatten werden automatisch mitgerendert. |

**Auflösung:** Die Werkstatt rendert in **4×** (`RES = 4`, `SS = 2` in `werkstatt/iso.py`), damit Sprites auch beim Hineinzoomen und auf
hochauflösenden Bildschirmen scharf bleiben (Daniel, 2026-12-07: Dächer „matschig“). Das JSON trägt `scale: 4`, das Spiel rechnet das selbst um
und erzeugt Mipmaps (`sprites.ts`), damit nichts beim Herauszoomen flimmert. Die Presets bleiben in 2×-Pixeln angegeben; `canvas(preset)`
skaliert sie. Das Blender-Skript rendert weiter in 2× – beides funktioniert, weil das Spiel `meta.scale` liest.

**Presets** (Leinwand in Pixeln bei 2×; Platz über der Feldmitte ≈ `h − anchor_y`):

| Preset | Leinwand | Wofür | Größe als Anhalt |
| --- | --- | --- | --- |
| `object` | 192 × 224 | Baum, Felsen, Setzling, Feld | Baum ca. 1,0 hoch |
| `small` | 192 × 224 | kleine Gebäude | Grundfläche ca. 0,6 × 0,5, Firsthöhe ca. 0,6 |
| `medium` | 256 × 288 | mittlere Gebäude | Grundfläche bis 0,9 × 0,8 |
| `large` | 384 × 384 | große Gebäude | Feld + 3 Felder dahinter |
| `mine` | 256 × 256 | Minen am Berg | |
| `flag` | 64 × 96 | Flagge | Mast ca. 0,6 hoch |
| `settler` | 96 × 88 | Siedler (breit genug für Werkzeug beim Arbeiten) | ca. 0,5 hoch, Kopf ca. 0,07 Radius |
| `ware` | 32 × 32 | Waren an der Flagge / über dem Kopf | ca. 0,15 groß |
| `icon` | 128 × 128 | füllt das Bild automatisch (`ICON = True`) | |
| `texture` | 256 × 256 | Geländetextur von oben, 1 Feld | |

## 4. Ein Modell schreiben

Datei `sprites/models/<name>.py`. Der Name ist derselbe wie in der Grafik-Liste bzw. im Blender-Skript
(`building_<typ>`, `settler_<job>`, `ware_<ware>`, `tree_1`, `rock_1`, `terrain_<gelände>` …).

```python
"""Holzfäller – kleines Blockhaus mit Strohdach. Tür im Giebel nach +X."""
from _palette import LOGS, STONE, THATCH, PLANKS

PRESET = "small"          # siehe Tabelle
DIRS = "1"                # "6" für Figuren
ANIMS = {"": 1}           # Name → Bildanzahl, z. B. {"walk": 8, "work": 12}
ICON = False              # True: zusätzlich <name>_icon

def build(s, anim, t):    # t läuft von 0 bis <1 über die Animation
    s.box(0, 0, 0, 0.6, 0.46, 0.05, STONE)
    s.box(0, 0, 0.05, 0.54, 0.4, 0.26, LOGS)
    s.gable_roof(0, 0, 0.31, 0.54, 0.4, 0.24, THATCH, gable=LOGS)
```

**Grundkörper** (`s` ist eine `Scene`, Maße in Feldeinheiten, Winkel in Grad):

| Aufruf | Ergebnis |
| --- | --- |
| `s.box(x, y, z, sx, sy, sz, mat, top=None, rot=0)` | Quader, Mitte (x, y), Unterkante z |
| `s.prism([(x, y), …], z0, z1, mat, top=None)` | senkrechtes Prisma aus konvexem Grundriss |
| `s.gable_roof(x, y, z, länge, breite, höhe, mat, gable=None, overhang=0.06, rot=0, thick=0.025)` | Satteldach, First entlang X; `gable` = Material der Giebeldreiecke |
| `s.hip_roof(x, y, z, länge, breite, höhe, mat, ridge=0.5)` | Walmdach (`ridge=0` = Zeltdach) |
| `s.cylinder(p0, p1, r, mat, r1=None, seg=10, caps=True, smooth=True, cap_mat=None)` | Zylinder/Kegelstumpf zwischen zwei Punkten (Stämme, Pfosten, Fässer) |
| `s.cone(x, y, z, r, h, mat)` | Kegel |
| `s.blob(x, y, z, rx, ry, rz, mat, jitter=0, seed=0, smooth=True)` | Ellipsoid; mit `jitter` unregelmäßig (Baumkronen, Felsen, Köpfe) |
| `s.beam(p0, p1, dicke, mat)` | Vierkantbalken zwischen zwei Punkten (Stiele, Streben) |
| `s.quad(a, b, c, d, mat)`, `s.tri(…)`, `s.poly([…], mat)` | einzelne Flächen (Fahnentuch, Giebel) |
| `with s.at(x, y, z, rot=0, scale=1, tilt_x=0, tilt_y=0): …` | Gruppe verschieben, drehen, kippen, skalieren |

Flächen sind zweiseitig, auf die Reihenfolge der Ecken muss ich nicht achten.

**Materialien:** immer aus `models/_palette.py`, damit alles zusammenpasst. Fehlt eine Farbe, trage ich sie dort ein.
`Mat(farbe, muster, scale=1, var=None, color2=None, player=False)`, Muster: `plain`, `planks`, `logs`, `thatch`, `shingles`,
`stone`, `bark`, `leaves`, `grass`, `dirt`, `metal`, `net`, `turf` (Grasdach aus unregelmäßigen Soden-Lagen mit Halmen).

## 5. Stil

- **Wikinger, warm, gut lesbar**, angelehnt an Siedler 2: Blockbohlen und Bretter in Braun, Stroh- und Grasdächer,
  Steinsockel, Holzschnitzerei nur angedeutet. Keine reinen Schwarz- oder Weißflächen, keine grellen Farben außer der Spielerfarbe.
- **Silhouette zuerst:** Jedes Gebäude muss sich in **Spielgröße (1×)** an der Form erkennen lassen.
  Merkmal groß und an die sichtbare Seite: Mühle = Flügel, Sägewerk = Stammlager und Sägebock, Fischer = Netz und Boot am Steg, Bäckerei = Ofen mit Schornstein.
- Details unter ca. 0,03 Einheiten verschwinden in 1× (weniger als 1,5 Pixel). Lieber wenige, kräftige Details.
- Dunkles neben Dunklem vermeiden (Tür aus `PLANKS` auf `LOGS`, nicht `DOOR`).
- Größen untereinander stimmig halten: Vorschau mit `tree_1` vergleichen. Kleine Häuser füllen etwa 60–70 % der Feldbreite.
- **Dächer gemischt je Gebäude** (Daniel, 2026-12-07): Langhaus und Wohn-/Wachhäuser Grasdach (`TURF`),
  einfache Hütten und Werkstätten Stroh (`THATCH`), Gebäude mit Feuer (Bäckerei, Schmelze, Werkzeugmacher) Holzschindeln (`SHINGLES`) mit Schornstein.
- **Boden ruhig halten** (Daniel, 2026-12-07: Gras lenkte von den Bauten ab): Wiese und Waldboden mit wenig Kontrast, wenige weiche Halme
  (Deckkraft ~0,5), kaum Blumen; zufällige Helligkeit je Feld nur ±1,5 % (`terrainTexture`). Gebäude, Wege und Figuren sollen sich klar abheben.
- Detailgrad und Proportionen der Probe (`tree_1`, `building_woodcutter`) sind abgenommen: daran messen.

## 6. Arbeitsablauf je Sprite

1. In der Grafik-Liste die Zeile lesen (Name, Größe, Varianten, Animation, Hinweise).
2. Modell schreiben, `python3 sprites/render.py <name> --fast`.
3. `preview/<name>.png` und `preview/<name>_zoom.png` stagen und ansehen.
4. Gegen die Checkliste prüfen und nachbessern, bis alles passt (meist 2–3 Runden).
5. Ohne `--fast` final rendern.
6. Im Spiel prüfen: **Sprite-Testseite** http://localhost:5173/sprite-test.html (Daniel muss `npm run dev` laufen haben;
   im Browser-Fenster der Desktop-App öffnen). Sie setzt jedes Gebäude fertig ums Langhaus und zeichnet mit den echten Renderern.
   `window.spriteTest` gibt Zugriff auf Welt und Kamera. Code: `src/dev/spriteTest.ts`, Seite: `sprite-test.html` (nur Dev-Server).
7. In der Grafik-Liste den Status setzen (Gerendert / Im Spiel) und Daniel die Vorschau zeigen.
   Neue Stilentscheidungen hier in Abschnitt 5 oder 8 nachtragen.

**Checkliste**
- [ ] keine Randwarnung; Objekt steht auf der Feldmitte (Vorschau-Raster)
- [ ] Tür/Vorderseite nach +X, Merkmal sichtbar
- [ ] nichts sticht durch (Pfosten durchs Dach, Balken durch Wände): Pfosten unter der Traufe enden lassen
- [ ] in 1× noch erkennbar und von ähnlichen Gebäuden unterscheidbar
- [ ] Schatten fällt nach rechts unten, keine schwebenden Teile (alles berührt z = 0 oder ein anderes Teil)
- [ ] Farben aus der Palette, Kontrast an Tür und Fenstern
- [ ] Animation: erstes und letztes Bild schließen nahtlos an (t läuft 0 bis <1)

## 7. Animationen und Figuren

- `ANIMS = {"walk": 8, "carry": 8, "work": 12}`; `build(s, anim, t)` baut je Bild die Pose. Bewegungen mit `math.sin(2 * math.pi * t)`, damit die Schleife nahtlos ist.
- Figuren: `PRESET = "settler"`, `DIRS = "6"`; Modell schaut nach −Y. Glieder als `cylinder`/`blob`, Pose über `s.at(…, tilt_x=…)` um Schulter und Hüfte.
- Waren über dem Kopf trägt das Spiel als eigenes Sprite: Die Trage-Pose zeigt nur die erhobenen Arme.
- Mühlenflügel, Rauch, Fahnen: eigenes Modell mit Animation (`building_mill_sails`), das das Spiel über das Gebäude legt.

## 8. Varianten vorschlagen

- Varianten heißen `models/v_<gebäude>_<a|b|c>.py` (werden von `--all` übersprungen).
- Rendern: `python3 sprites/render.py --fast --no-preview --out sprites/varianten_out v_…`
- Vergleichsbild je Gebäude: `python3 sprites/vorschlaege.py <gebäude> …` → `preview/vorschlag_<gebäude>.png`
- Auswahlseite: `python3 sprites/auswahlseite.py` → `preview/auswahl.html` (Vorlage `auswahl_vorlage.html`), als Artifact veröffentlichen.
- Nach der Wahl: Variante nach `models/building_<typ>.py` kopieren (Docstring anpassen), Wünsche einarbeiten, final rendern.
- Teile-Baukasten: `models/_parts.py` (hut, door_at, window_x/y, chimney, logpile, boards, barrel, sack, crate, stone_heap, block, fence, flag, sapling, pig).

## 9. Gelände (Bodentexturen)

- `python3 sprites/terrain.py [boden …]` erzeugt `public/sprites/terrain_<boden>@2x.webp` (meadow, forest, sand, water, mountain, snow, swamp)
  und trägt sie unter `textures` in `index.json` ein. Vorschau mit Feldraster: `sprites/preview/terrain_<boden>.png`.
- Eine Textur deckt 4 × 4 Felder ab (512 × 256 px bei 2×) und ist nahtlos. Muster am Boden kommen aus periodischem Rauschen über den
  Feldkoordinaten (liegen flach), Halme, Wellen und Schilf werden im Bild gezeichnet (stehen senkrecht bzw. waagerecht).
- Die Texturen sind um `TINT_FLAT = 0.78` heller als die Grundfarbe; das Spiel tönt jedes Feld nach Hangneigung ab
  (`terrainTexture` in `src/render/terrainStyle.ts`, gleiche Formel wie die Platzhalterfarben). Schnee ab mittlerer Eckhöhe 9,5.
- Im Renderer: `fill({ texture, color: tönung, textureSpace: "global" })` je Feld in `TerrainRenderer.drawGround`.
- **Wege:** Textur `terrain_road` (Erdweg, `road()` in `terrain.py`). `roadShapes` in `worldShapes.ts` zeichnet je Straße vier Linien:
  weicher dunkler Rand (13 px, 22 %), Rand (10 px, 35 %), Weg mit Textur (8 px, Tönung 0,78), hellere ausgetretene Mitte (3,5 px, 35 %).
  Die Lagen werden **über alle Straßen hinweg** gezeichnet (erst alle Ränder, dann alle Wegflächen, dann alle Mitten), sonst legt sich an Kreuzungen
  der halbtransparente Rand einer Straße wie ein Schatten über die andere (Daniel, 2026-12-07).
  `drawCommands` füllt eine Linie mit `texture` per `stroke({ texture, textureSpace: "global" })`.
  Die Sprite-Testseite verbindet alle Gebäudeflaggen mit Straßen (`connectRoads`).
- **Übergänge** (`drawTransitions` in `TerrainRenderer.ts`, Werte in `terrainStyle.ts`): Grenzt ein Feld an eine Bodenart mit höherem Vorrang
  (Wasser < Sand < Fels < Sumpf < Wiese < Wald < Schnee), franst diese mit gewellter Kante ins Feld aus: zwei Lagen (außen 50 %, innen deckend),
  Tiefe `FRINGE_DEPTH` 0,42, Wellen aus `fringeDepth` (hängen nur von der Kante ab). In Einbuchtungen (zwei Kanten mit demselben Boden)
  reicht der Rand an der gemeinsamen Ecke tiefer und gleichmäßig, damit die Rautenspitzen rund werden. Enden laufen per smoothstep über 40 % der Kante aus.
  Am Wasser: äußere Lage nur 30 % (wirkt wie seichtes Wasser) und ein weicher heller Schimmer (3 px, 12 %). Keine harte Schaumkontur:
  eine 1,2-px-Linie mit 35 % wirkte wie ein weißer Rand mit Spitzen (Daniel, 2026-12-07).
- **Wasser bewegt sich** (`buildWater`/`animate` in `TerrainRenderer.ts`): eigene Ebene unter dem Land aus zwei Kachel-Sprites über die ganze Karte,
  zugeschnitten auf die Wasserfelder (Maske). `terrain_water` treibt langsam (3 px/s), `terrain_water_waves` (durchsichtige Wellenlichter,
  `water_waves()` in `terrain.py`) zieht schräg dagegen (−7/1,5 px/s) und atmet in der Deckkraft (0,26–0,5). Wasserfelder werden im Boden
  nicht mehr gefüllt; Sandsaum und Schaumlinie liegen darüber. `terrain.animate(dt)` läuft in der Spielschleife (`main.ts`) und auf der Testseite.

## 10. Entscheidungen und Stand

- 2026-12-07: Werkstatt gebaut, Probe-Sprites `tree_1` (Fichte) und `building_woodcutter` (Blockhaus, Strohdach, Giebel mit Tür nach +X).
- 2026-12-07: Sprites sind im Spiel eingebaut. `src/render/sprites.ts` lädt beim Start alle Sheets aus `public/sprites/index.json`
  (schreibt `render.py` nach jedem Lauf). Was es als Sprite gibt, ersetzt den Platzhalter, alles andere bleibt Platzhalter:
  - Gebäude `building_<typ>` (+ `_player` eingefärbt), Mühlenflügel `building_mill_sails` (Animation `spin`),
    Baustellen `construction_<small|medium|large|mine>` (Animation `stage`, Bild nach Baufortschritt)
  - Kartenobjekte `tree_1..3`, `rock_1..3`, `sapling`, `field`, `field_ripe` (Variante, Größe 0,85–1,15 und Versatz je Feld; nie spiegeln wegen Licht)
  - noch Platzhalter: Siedler, Flaggen, Waren, Straßen, Gelände (Einbau folgt, wenn die ersten Sprites dafür da sind)
- Wichtig fürs Spiel: Jedes Bild hat im JSON `opaque` (sichtbarer Bereich). Daraus berechnet das Spiel die Dachoberkante für Pausenzeichen und Fahne.
- Prüfen im Spiel: Daniel startet `npm run dev` unter Windows. Vite und vitest laufen in meiner Linux-Umgebung nicht (Windows-node_modules); `npx tsc --noEmit -p .` geht.
- 2026-12-07: 51 Varianten für 17 Gebäude gebaut (Minen gemeinsam), Auswahlseite https://claude.ai/artifact/Er1a3Kvi4EGeunc2PCktiZ
- 2026-12-07: Daniels Auswahl umgesetzt, alle 19 Gebäude + Mühlenflügel (`building_mill_sails`, 8 Bilder, 70 ms) im Spiel.
  Wünsche: Langhaus füllt alle 4 Felder; Lagerhaus 1,2×; Sägewerk höher; Fischer helle Fische + Angel; Jäger mit Zielscheibe;
  Brunnen Strohdach; Bauernhof mit Heuhaufen auf den hinteren Feldern; Bäckerei Ofen links, Brotauslage vorne;
  Werkzeugmacher ohne Vordach, offene vordere Ecke mit Esse und Amboss.
- Lehre Werkzeugmacher: Bei 30° Blickwinkel sieht man kaum unter eine Traufe. Was innen sichtbar sein soll, an die offene Ecke vorne (+X/−Y) stellen,
  Wände höher, Dachüberstand klein.
- Offen: Baustellen (`construction_*`), Flaggen, Siedler, Waren, Straßen, Gelände.
- 2026-12-07: Bodentexturen für alle 7 Böden im Spiel (Daniel: „Gras und anderen Boden machen“).
- 2026-12-07: Wege als texturierter Erdweg im Spiel.
- 2026-12-07: Flagge (`models/flag.py`, Preset `flag` jetzt 96 × 112, Anker 30): Holzpfahl auf Steinchen, Tuch in Reichsfarbe weht in 6 Bildern
  (120 ms, je Flagge versetzt um id × 137 ms). Weiche Übergänge zwischen den Bodenarten im Spiel.
- 2026-12-07: Wasser mit leichter Bewegung (treibende Textur + Wellenlichter).
- 2026-12-07: Felsen `rock_1` (Findling mit Begleitsteinen), `rock_2` (Granitnadel), `rock_3` (Steinplatten), je `ANIMS = {"stage": 3}`
  (Teile in `models/_rocks.py`: boulder, chips, moss, stage_of). Das Spiel wählt die Stufe nach `world.stonesLeft` (6 → Bild 0, 1 → Bild 2):
  `objectSprite(…, stones)` in `objectShapes.ts`, `TerrainRenderer.build(map, stonesAt)`. Spielkern meldet jetzt jeden Abbau in
  `changedTiles` (vorher nur, wenn der Fels verschwand), damit der Fels sofort kleiner gezeichnet wird.
- 2026-12-07: Reichsgrenzen als zusammenhängende Linienzüge (`borderSegments` in `worldShapes.ts`): Grenzkanten gerichtet (Gebiet rechts),
  zu Ringen verkettet, an jedem Eckpunkt gemeinsam 3 px nach innen versetzt (Gehrung), je Reich ein Strich mit runden Ecken.
  Vorher wurde jedes Kantenstück zur eigenen Feldmitte versetzt: an Ecken Kreuze und Lücken (Daniel).
- 2026-12-07: Alle Sprites in 4× neu gerendert (2 MB gesamt), Grasdach mit Muster `turf`, Mipmaps im Spiel.
- 2026-12-07: Baustellen `construction_small|medium|large|mine` (je `stage: 4`, Teile in `models/_construction.py`: abgesteckt + Material,
  Fundament + Boden, halbe Wände + Gerüst, Wände + Dachstuhl; Front offen). Neue Natur: `tree_2` (Birke), `tree_3` (Kiefer), `sapling`
  (Fichte am Stützpfahl), `field` (Furchen mit Keimlingen), `field_ripe` (Ährenbüschel). Bäume, Felsen und Setzlinge werden jetzt im
  WorldRenderer je Bild für den sichtbaren Ausschnitt nach Tiefe (c + r + 1) mit Gebäuden, Flaggen und Siedlern sortiert (`collectObjects`);
  Felder bleiben flach im Gelände. Kosten gemessen: 0,66 ms je Bild für alle 1278 Objekte einer 96er-Karte.
  Die Sprite-Testseite stellt zusätzlich Baustellen aller Größen mit 0/30/60/90 % Fortschritt auf (`placeSites`).
- 2026-12-07: **Waren** `ware_<typ>` (23, mit `ICON = True` → `ware_<typ>_icon`) an Flaggen und über dem Kopf (`warePart` in `worldShapes.ts`).
  **Träger** `settler_carrier` (Figur in `models/_figure.py`, Wikinger mit Bart): `walk` und `carry` je 8 Bilder × 6 Richtungen, Kittel in `PLAYER`
  → das Spiel färbt ihn in der Berufsfarbe (`JOB_COLORS`). Alle Berufe ohne eigenes Sprite nutzen vorerst diese Figur in ihrer Farbe.
  `settlerShape`: Richtung aus der Bewegung (Spielzeile +y = Blender −Y), letzte Richtung je Siedler gemerkt, Bild alle 90 ms (versetzt je id),
  stehend Bild 0; Ware auf den erhobenen Händen (`top` des Bilds). Eigenes Berufs-Sprite: `settler_<job>` mit `walk_<Richtung>` (sonst Träger).
  Die Sprite-Testseite lässt die Welt jetzt laufen (`?still` hält sie an): Träger und Arbeiter laufen, Baustellen werden beliefert.
- 2026-12-07: **Berufsfiguren** `settler_woodcutter|stonemason|builder|leveler|forester|farmer|fisher|hunter` mit `walk`, `carry`, `work`
  (je 8 Bilder × 6 Richtungen, 288 Bilder mit Kittel-Maske, ~25 s je Beruf). `_figure.figure(s, t, pose, tool, hat)`: Werkzeuge axe, pickaxe,
  hammer, shovel, scythe, rod, bow; Hüte hood_red/green/blue, cap_grey/leather, straw, hat_green; Oberkörper neigbar beim Graben und Hacken.
  Im Spiel: beim Arbeiten (`gathering`, `building`, `leveling`) `work`-Bilder, Blick zum Ziel (s.target, sonst zum Gebäude).
  Settler-Leinwand auf 96 × 88 verbreitert (Werkzeug ragte sonst über den Rand). Rendern aller Berufe dauert länger als ein einzelner
  Befehl darf (180 s): in Gruppen zu zwei bis drei Berufen rendern.
- 2026-12-07: **Icons in der Oberfläche** (`src/ui/icons.ts`: `iconUrl`, `iconImg`, `wareIcon`, `buildingIcon`; URL = `sprites/<name>_icon.webp`).
  Lageranzeige als Kacheln (6 Spalten, Icon + Anzahl, Name als Tooltip), Wirtschaftsfenster mit Icon je Ware, Baumenü als Raster mit
  Gebäudebild, Name und Kosten-Icons (`PanelAction.icon/name/cost`). Alle `building_*` haben `ICON = True`; ein Modell kann mit
  `build_icon(s, anim, t)` eine eigene Icon-Fassung bauen (Mühle mit Flügeln). `ICON_ROTATE = 35` stellt lange, flache Icons schräg
  (Werkzeuge, Baumstamm), damit sie die Kachel füllen.

### 2026-12-07 – Leben auf der Karte
- **Rauch:** Modelle können `SMOKE = [(x, y, z), …]` (Schornstein-Punkte in Kachel-Einheiten) setzen; render.py schreibt sie als `meta.smoke`. Im Spiel steigen 6 Rauchkreise auf, solange das Gebäude besetzt und nicht pausiert ist (Bäckerei, Eisenschmelze, Werkzeugmacher).
- **Fallender Baum:** In den letzten 0,9 s des Fällens kippt der Baum-Sprite um seinen Fußpunkt vom Holzfäller weg (SpritePart `rotation`, beschleunigt bis ~83°).
- **Baumstumpf** (`models/stump.py`, Objekt-Preset): Er wird nur dargestellt und bleibt 60 s stehen. In den letzten 10 s blendet er aus (SpritePart `alpha`) und verschwindet, sobald auf dem Feld wieder etwas wächst. Der Spielkern bleibt unverändert.
- **Wild** (`models/deer.py`, Settler-Preset, 6 Richtungen, `graze` mit 8 Frames): Es wird nur dargestellt. Solange ein Jäger jagt, grast der Hirsch etwa 1,6 Felder hinter dem Ziel und schaut vom Jäger weg.

### 2026-12-07 – Minen als Loch im Boden
- Neu in iso.py: `s.hole([(x, y), …])` legt eine Öffnung im Boden an (konvexes Vieleck bei z = 0). Geometrie unter z = 0 ist nur innerhalb dieser Öffnung sichtbar. Der Boden ringsum wirft Schatten hinein (nur Schatten, kein Bild), und mit der Tiefe wird es dunkler (Faktor 5 je Einheit, mindestens 12 %).
- `models/_mine.py` enthält die gemeinsamen Teile: Schacht (Bretterverschalung, unten dunkle Sohle), Balkenkranz, Eckpflöcke, flacher Aushub, Seilwinde mit Eimer im Schacht, Schienen und Lore.
- Alle Minen sind derselbe Schacht, nur mit anderer Ladung (Kohle, Erz, heller Granit, dunkles Gestein mit Goldbrocken über `nuggets=GOLD`). Die Baustelle hat 4 Stufen: ausgehobene Erdgrube mit Pflöcken → halb verschalt mit Balkenkranz → Windenpfosten → Winde und Schienen.

### 2026-12-07 – Innenberufe und Schweine
- **Innenberufe** (`settler_guard|sawyer|wellkeeper|miller|baker|pigbreeder|butcher|miner|smelter|toolsmith`): nur `walk` (8 Bilder × 6 Richtungen), Kittel in Berufsfarbe. `figure()` kann jetzt zusätzlich `apron=` (Schürze) und `carry_item="sack"|"bucket"`, neue Hüte (helmet, baker, cap_white, cap_blue, hood_dark, hood_brown, hat_brown) und neue Werkzeuge über der Schulter (spear, saw, cleaver, staff).
  Wächter Helm+Speer · Säger Kapuze+Säge · Brunnenbauer blaue Kappe+Eimer · Müller weiße Kappe, Schürze, Mehlsack · Bäcker Bäckermütze+Schürze · Schweinezüchter Hut+Stock · Schlachter weiße Schürze+Hackbeil · Bergmann dunkle Kapuze+Spitzhacke · Schmelzer graue Kappe, Lederschürze, Schaufel · Werkzeugmacher Lederschürze+Hammer.
- **Schweine:** `building_pigfarm` ohne Schweine (das Icon zeigt sie über `build_icon`), darüber die Bildfolge `building_pigfarm_pigs` (`idle`, 24 Bilder, 150 ms): Ein Schwein dreht Runden, eines wühlt, eines läuft am Trog hin und her, eines schaut sich um.
- Neu in iso.py: `Mat(..., occlude=True)`, ein unsichtbarer Verdecker. Er verdeckt im Bild, erscheint aber nicht und wirft keinen Bodenschatten. Damit sind die Schweine hinter Zaun und Stall korrekt verdeckt.
- Neu in sheet.py/render.py: `TRIM = True` schneidet alle Bilder eines Blatts auf den gemeinsamen sichtbaren Bereich zu und führt den Anker mit. Die Schweine brauchen so 2976×90 statt 3840×3840 Pixel.

### 2026-12-08 – Arbeit im Haus und Tiere
- **Arbeitseffekte:** Modelle können `FX = [("glow"|"embers"|"sparks"|"sawdust"|"flour", (x, y, z)), …]` setzen. render.py schreibt sie als `meta.fx`. Das Spiel zeichnet sie (`workFxCmds` in worldShapes.ts) nur bei besetztem, nicht pausiertem Gebäude.
  - **Glut:** glimmt, solange jemand da ist, und wird beim Arbeiten heller. Sie sitzt im Bäckerofen, in der Schmelze und in der Esse.
  - **Nur während der Herstellung** (Arbeiter im Zustand `working`):
    - aufsteigende Funken an der Schmelze,
    - Funken im Hammertakt am Amboss,
    - Sägespäne am Sägebock,
    - Mehlstaub an der Mühlentür.
- **Tiere** (`src/render/animals.ts`): reine Darstellung, alles folgt aus Kartenseed, Feld und Zeit. Nichts wird gespeichert, und das Spiel bleibt unverändert.
  - **Schafe** (`models/sheep.py`, `graze`/`walk` × 6 Richtungen): Herden zu dritt auf freien Wiesenfeldern (0,6 % der Felder). Sie grasen und trotten ein Stück hin und zurück. Wird dort gebaut, verschwinden sie.
  - **Vögel:** Schwärme aus 4 Vögeln kreisen über Waldfeldern (1,2 % der Baumfelder). Sie werden als Striche mit Flügelschlag und Schatten über allem gezeichnet.
  - **Fische:** springen gelegentlich aus Wasserfeldern (2,5 %) und hinterlassen Ringe.

### 2026-12-08 – Oberfläche „Pergament & Leder“
- **Texturen:** `sprites/ui/texturen.py` erzeugt nahtlose Materialien nach `sprites/ui_out/`. Pergament und Leder liegen als WebP in `src/ui/assets/`; Vite bündelt sie aus `style.css`.
- **Auswahlseite:** `sprites/ui/szene.py` (Dorfszene aus Spiel-Sprites) und `sprites/ui/auswahl_ui.py` (Vorlage `vorlage.html`) bauen die Seite mit den drei Stilrichtungen. Gewählt ist B, Pergament & Leder.
- **Stil:**
  - Panels sind Pergament mit echtem Lederrand. Hintergrund `padding-box` und `border-box`, die Naht ist eine nach innen versetzte `outline`, der Innenschatten ein `inset`-Schatten. Es gibt keine ::before/::after mehr, sonst laufen scrollbare Panels über.
  - Knöpfe sind aus Leder. Der aktive Zustand hat eine goldene Naht, Gefahr ist rot und Bestätigen grün getönt.
  - Baukarten sind helles Pergament, die Symbole der Werkzeugleiste SVG-Symbole in `index.html`.
- **Mobil:**
  - **Hochkant (≤ 700 px):** Reiche-Leiste oben, darunter das eingeklappte Lager. Die Werkzeugleiste geht unten über die ganze Breite, das Infofeld liegt als Blatt darüber (max. 46 dvh). Beim Straßenbau tritt die Hinweisleiste an die Stelle des Infofelds. Dialoge sind fast bildschirmfüllend, mit fester Fußleiste und dem Hauptknopf vorn.
  - **Quer (Höhe ≤ 500 px):** Infofeld links (320 px), Werkzeugleiste unten rechts, Lager oben rechts eingeklappt.
- **Test:** `ui-test.html?v=portrait,landscape,desktop,small&s=0.6` zeigt das Spiel in festen Größen. Im Entwicklungsmodus steht `window.__game` bereit (controller, camera, getWorld).

### 2027-01-02 – Met und Gold
- Neue Gebäude `building_beekeeper|brewery|goldsmelter|mint|goldsmith`, Waren `ware_goldore|goldbar|coin|jewelry|honey|mead`, Figuren `settler_beekeeper|brewer|minter|goldsmith`.
- Merkmale: Imker = drei Bienenkörbe · Brauerei = Kupferkessel und Fässer · Goldschmelze = runder Lehmofen · Prägerei = Steinhaus mit Münzschild · Goldschmied = rotes Tuchdach und Ringschild.
- Neu in `_parts.py`: `ring()` (auch stehend, mit Lücke), `coins()` (Münzstapel), `ore_heap()` (Haufen mit Goldbrocken). Neues Werkzeug `smoker` (Rauchkännchen) in `_figure.py`.
- Schilder am Giebel müssen vor den Dachüberstand (x ≈ Wand + 0,09), sonst verdeckt sie das Dach.
- Zange: `ware_tongs`, Werkzeug `tongs` in `_figure.py`; der Schmelzer trägt sie statt der Schaufel.
