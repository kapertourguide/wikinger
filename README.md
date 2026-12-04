# Wikinger-Siedler – Phase 3 (Wirtschaft)

Aufbau-Browsergame im Stil von Siedler 2, mit TypeScript, PixiJS und Vite.

## Starten

Voraussetzung: Node.js 20 oder neuer.

```bash
npm install
npm run dev
```

Dann die angezeigte Adresse im Browser öffnen (meist http://localhost:5173).
Durch `--host` erscheint auch eine Netzwerk-Adresse: Damit lässt sich das Spiel auf einem Tablet im selben WLAN testen.

Weitere Befehle:

| Befehl | Was er tut |
| --- | --- |
| `npm test` | Tests des Simulationskerns (Isometrie, Kartengenerator, Straßen, Wirtschaftskette) |
| `npm run typecheck` | TypeScript-Prüfung |
| `npm run build` | Fertige Version in `dist/` |

## So spielst du

1. Das **Langhaus** steht schon. Es hat Bretter, Steine und Werkzeug im Lager (Anzeige unten links).
2. Ein freies Feld antippen. Im Infofeld erscheinen die möglichen Gebäude: **Holzfäller** (nahe am Wald) oder **Sägewerk**.
3. Nach dem Setzen startet automatisch der **Straßenbau** an der Flagge des Gebäudes. Eine Flagge oder ein freies Feld antippen: Die Straße wird gebaut.
   Endet sie auf einem freien Feld, entsteht dort eine neue Flagge, und du baust von dort direkt weiter. `Esc` oder „Abbrechen“ beendet den Straßenbau.
   Auf Handy und Tablet zeigt das erste Antippen nur die Vorschau; nochmal antippen oder „Bauen“ baut die Straße.
4. Aus dem Langhaus kommen **Träger** für jeden Straßenabschnitt, ein **Bauarbeiter** und die Baustoffe. Danach zieht der Arbeiter ein (dafür braucht es Axt bzw. Säge im Lager).
5. Der Holzfäller fällt Bäume, Träger bringen die Stämme zum Sägewerk, die Bretter gehen ins Langhaus.

Tipps:

- Eine **Flagge auf einer langen Straße** teilt sie: Ein zweiter Träger kommt dazu, der Durchsatz steigt.
- Straßen können nicht durch Bäume, Wasser, Sumpf oder Gebäude führen.
- „Bauplätze“ zeigt alle möglichen Plätze: großes gelbes Häuschen = groß, orange = mittel, hell = klein, Strich = nur Flagge.

## Gebäude (Version 1: Bau und Nahrung)

| Gebäude | Größe | Kosten | Arbeit |
| --- | --- | --- | --- |
| Holzfäller | klein | 2 Bretter | fällt Bäume im Umkreis von 6 Feldern → Baumstamm |
| Förster | klein | 2 Bretter | pflanzt Setzlinge, nach 2,5 Minuten sind es Bäume |
| Steinbruch | klein | 2 Bretter | haut Steine aus Felsen (4 Steine pro Felsen) |
| Sägewerk | mittel | 2 Bretter, 2 Steine | Baumstamm → Brett |
| Fischer | klein | 2 Bretter | angelt am Ufer → Fisch |
| Jäger | klein | 2 Bretter | jagt → Fleisch |
| Brunnen | klein | 2 Bretter | → Wasser |
| Bauernhof | groß | 3 Bretter, 3 Steine | sät bis zu 6 Felder, erntet nach 1,5 Minuten → Getreide |
| Mühle | mittel | 2 Bretter, 2 Steine | Getreide → Mehl |
| Bäckerei | mittel | 2 Bretter, 2 Steine | Mehl + Wasser → Brot |
| Schweinezucht | groß | 3 Bretter, 3 Steine | Getreide + Wasser → Schwein |
| Schlachter | mittel | 2 Bretter, 2 Steine | Schwein → Fleisch |

**Bauplätze:** Die Größe hängt vom Feld selbst und von seiner Umgebung ab (`siteSize` in `World.ts`):

| Größe | Neigung des Felds höchstens | Umgebung | Planierer |
| --- | --- | --- | --- |
| groß | 2 | alle 8 Nachbarfelder frei (außer der eigenen Flagge vorne rechts), kein Nachbarfeld steiler als 3, auf den 3 Feldern dahinter keine Straße oder Flagge | ja, wenn nicht eben |
| mittel | 3 | die 3 Felder dahinter (im Bild oben links, oben, oben rechts) frei | ja, wenn nicht eben |
| klein | 4 | – | nein |

„Frei“ heißt: kein Wasser, Sumpf, Baum, Felsen, Setzling, Feld, Gebäude oder Platz eines großen Gebäudes.
**Große Gebäude belegen zusätzlich die 3 Felder dahinter**: Dort sind keine Gebäude, Flaggen, Straßen, Felder oder Setzlinge möglich.
Auf offener Wiese sind etwa 20 % der Felder groß, 7 % mittel, 10 % klein; am Waldrand, am Ufer und zwischen Gebäuden werden die Plätze kleiner.
Der Debugmodus nennt bei jedem Feld die genauen Gründe, z. B. „groß: Nachbarfeld 47/41: Baum“.

Bei mittleren und großen Gebäuden auf unebenem Boden kommt zuerst ein **Planierer** (braucht eine Schaufel).
Er gleicht die vier Ecken Schritt für Schritt an (3 s pro Höhenstufe, `levelStepTime` in `defs.ts`), das Gelände verändert sich sichtbar.
Erst wenn er fertig ist, kommt der Bauarbeiter aus dem Lager; Baumaterial wird schon vorher angeliefert. Ecken, die Wasser berühren, bleiben fest.

Jeder Arbeiter braucht sein Werkzeug aus dem Langhaus (Axt, Schaufel, Spitzhacke, Säge, Angel, Bogen, Sense, Nudelholz, Beil).
Werkzeuge lassen sich in Version 1 noch nicht herstellen: Das Startlager bestimmt, wie viele Betriebe einer Art möglich sind.

**Lagerziel:** Braucht kein Betrieb eine Ware und liegt im Langhaus schon genug davon, pausiert der Erzeuger
(Pausenzeichen über dem Dach, „pausiert: Lager voll“ im Infofeld). Die Ziele stehen in `STOCK_TARGET` in `src/core/world/defs.ts`.
Nahrung sammelt sich in Version 1 im Lager; gebraucht wird sie später von den Minen.

## Steuerung

| Aktion | Maus / Tastatur | Tablet |
| --- | --- | --- |
| Karte verschieben | Linke Maustaste ziehen, Pfeiltasten oder WASD | Ein Finger ziehen |
| Zoomen | Mausrad, `+` / `-` | Zwei Finger |
| Feld auswählen | Klick | Tippen |
| Straße bauen | Flagge/Gebäude auswählen, `R` oder Button | Button „Straße bauen“ |
| Abbrechen / Auswahl aufheben | `Esc` | Button „Abbrechen“ |
| Bauplätze anzeigen | `B` | Button „Bauplätze“ |
| Raster ein/aus | `G` | Button „Raster“ |
| Geschwindigkeit 1× / 2× / 4× | Button | Button |
| Pause | Leertaste | – |
| Neue Karte | `N` | Button „Neue Karte“ |
| Debugmodus ein/aus | `I` | Adresse mit `?debug=1` |

## Debugmodus

Einschalten mit Taste `I` oder über die Adresse mit `?debug=1` (z. B. `http://localhost:5173/?seed=42&debug=1`, so auch auf dem Handy).
Im Infofeld erscheint dann ein blauer Bereich „Debug“:

| Ausgewählt | Zusatzinformationen | Einstellungen / Befehle |
| --- | --- | --- |
| nichts | Spielzeit, Siedler je Beruf, Waren an Flaggen und unterwegs, volle Flaggen, Baustellen, Waren mit erreichtem Lagerziel, alles Hergestellte | Lager auffüllen, alle Baustellen fertig |
| freies Feld | Eckhöhen; für Flagge, klein, mittel, groß: möglich oder alle Gründe dagegen; Wachstum, Steine im Felsen, Reservierung | – |
| Gebäude | ID, Felder, Arbeiter mit Zustand, Timer und Ziel, Lager, Ausgabe, Waren unterwegs hierher, Rezept bzw. Arbeit draußen mit Zeiten, ob die Ware gebraucht wird | Zeit ×½ / ×2 / ×1, Radius −1 / +1, Lagerziel ignorieren, +2 Zutaten |
| Baustelle | geliefert, verbaut, Bauarbeiter, Waren unterwegs | sofort fertigbauen, +1 Baustoff |
| Langhaus | komplettes Lager | Lager auffüllen |
| Flagge | jede Ware mit Ziel, nächstem Abschnitt und Reservierung | – |
| Straße | Abschnitt, Flaggen, Träger mit Zustand und Position | – |

Außerdem: Der Arbeitsradius des ausgewählten Gebäudes wird blau auf der Karte eingefärbt, die Geschwindigkeit geht bis 16×,
und die obere Statuszeile zeigt Siedler, Waren und Simulationsschritte pro Bild.

Die Einstellungen gehören zum Gebäude (`Building.settings` in `World.ts`) und wirken direkt auf die Simulation.
„Produktion anhalten“ gibt es auch ohne Debugmodus als normale Spielfunktion.
Die Bau-Gründe kommen aus denselben Prüffunktionen wie das Spiel (`canPlaceFlag`, `canPlaceBuilding`), können also nicht abweichen.

Die Karte wird über einen Seed erzeugt, der in der Adresse steht (`?seed=12345`). Gleicher Seed = gleiche Karte.

## Aufbau

```
src/
  core/          Simulationskern ohne Grafik: Karte, Generator, Isometrie, Bauplätze
  core/world/    Spielwelt: Flaggen, Straßen, Gebäude, Siedler, Waren (World.ts), Spielwerte (defs.ts)
  render/        PixiJS-Darstellung: Gelände-Chunks, Straßen, Gebäude, Figuren, Kamera
  game/          GameController: Eingaben → Spielaktionen, Infofeld
  input/         Maus, Touch und Tastatur
  ui/            HTML-Oberfläche über dem Spielfeld
  main.ts        Startpunkt und Spielschleife
```

Wichtige Regeln:

- `core/` importiert nie etwas aus `render/`, `game/`, `input/` oder `ui/`. So bleiben Speichern, KI und Tests unabhängig von der Grafik.
- Die Simulation läuft in festen Schritten von 50 ms (`World.tick()`); die Darstellung interpoliert dazwischen.
- Alle Spielwerte (Laufgeschwindigkeit, Bauzeiten, Kosten, Startlager) stehen in `src/core/world/defs.ts`.

## Wie die Logistik funktioniert

- Jeder **Straßenabschnitt** verbindet zwei Flaggen und hat genau einen Träger.
- An einer **Flagge** liegen höchstens 8 Waren. Ist die nächste Flagge voll, wartet der Träger.
- Jede **Ware** kennt ihr Zielgebäude und berechnet an jeder Flagge den nächsten Abschnitt (kürzester Weg im Flaggen-Netz).
- Träger nehmen zuerst Waren an ihrem Standort, dann Waren für Betriebe vor Waren fürs Lager, dann nach Vorrang (Baustoffe zuerst).
- Ist die Zielflagge voll, **tauscht** der Träger seine Ware gegen eine, die in die Gegenrichtung will. Das verhindert Verklemmen.
- Alle 0,5 Sekunden verteilt die **Wirtschaft** Arbeit: Träger und Arbeiter anstellen, Bedarf von Baustellen und Sägewerk erst aus freien Waren, dann aus dem Langhaus decken. Was niemand braucht, geht ins Langhaus.

## Maße (passend zum Blender-Render-Setup)

- 1 Feld = 64 × 32 Pixel (Raute 2:1), gerendert wird in doppelter Auflösung
- Höhen liegen auf den Eckpunkten der Felder, 0 bis 10, je Stufe 8 Pixel nach oben
- Licht kommt von links oben

Platzhalter-Grafik, bis die eigenen Sprites aus Blender da sind:
`src/render/terrainStyle.ts` (Gelände), `src/render/objectShapes.ts` (Bäume, Felsen), `src/render/worldShapes.ts` (Gebäude, Flaggen, Siedler, Waren).

## Stand

- Phase 1 (Fundament): fertig. 128 × 128 Felder mit 60 FPS.
- Phase 2 (Logistik): fertig, inklusive Planierer. Test: „Holzfäller beliefert Sägewerk über drei Flaggen“.
- Phase 3 (Wirtschaft), Schritt 1: alle Produktionsketten für Bau und Nahrung. Test: alle 13 Gebäude an einer Straße, 30 Minuten ohne Stau.
  Als Nächstes: Lagerhaus und Prioritäten, danach Speichern und Laden.
