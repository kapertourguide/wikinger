# Wikinger-Siedler – Version 1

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

0. Beim Start öffnet sich **„Neue Partie“**: 0–3 KI-Gegner, ihre Stärke (leicht, mittel, schwer), die Kartengröße (96 bis 192) und
   auf Wunsch ein Startwert für dieselbe Karte. Gibt es ein gespeichertes Spiel, lässt es sich dort auch fortsetzen.
   Mit `?seed=123` in der Adresse startet das Spiel ohne Fenster sofort (zum Entwickeln).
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
- Straßen führen von Feld zu Feld über die Kanten und zusätzlich **im Bild waagerecht über die Ecke** (links/rechts).
  Senkrecht über die Ecke geht es nicht; so können sich zwei Straßen nie an einer Ecke kreuzen.
  Ein waagerechter Schritt ist im Bild etwa 1,8-mal so lang wie ein Schritt über die Kante, Träger brauchen entsprechend länger.
- „Bauplätze“ zeigt alle möglichen Plätze: großes gelbes Häuschen = groß, orange = mittel, hell = klein, Strich = nur Flagge.

## Gebäude (Version 1: Bau, Nahrung, Metall)

| Gebäude | Größe | Kosten | Arbeit |
| --- | --- | --- | --- |
| Außenposten | klein | 2 Bretter, 1 Stein | beansprucht Land, wenn er Nahrung bekommt (siehe „Gebiet“) |
| Lagerhaus | mittel | 4 Bretter, 3 Steine | zusätzliches Lager: Waren, Siedler und Werkzeug kommen vom nächstgelegenen Lager |
| Holzfäller | klein | 2 Bretter | fällt Bäume im Umkreis von 6 Feldern → Baumstamm |
| Förster | klein | 2 Bretter | pflanzt Setzlinge, nach 2,5 Minuten sind es Bäume |
| Steinbruch | klein | 2 Bretter | haut Steine aus Felsen (6 Steine pro Felsen) |
| Sägewerk | mittel | 2 Bretter, 2 Steine | Baumstamm → Brett |
| Fischer | klein | 2 Bretter | angelt am Ufer → Fisch |
| Jäger | klein | 2 Bretter | jagt → Fleisch |
| Brunnen | klein | 2 Bretter | → Wasser |
| Bauernhof | groß | 3 Bretter, 3 Steine | sät bis zu 6 Felder, erntet nach 1,5 Minuten → Getreide |
| Mühle | mittel | 2 Bretter, 2 Steine | Getreide → Mehl |
| Bäckerei | mittel | 2 Bretter, 2 Steine | Mehl + Wasser → Brot |
| Schweinezucht | groß | 3 Bretter, 3 Steine | Getreide + Wasser → Schwein |
| Schlachter | mittel | 2 Bretter, 2 Steine | Schwein → Fleisch |
| Kohlemine | Mine (Berg) | 4 Bretter | 1 Nahrung (Fisch, Fleisch oder Brot) → Kohle, aus dem Berg im Umkreis von 2 Feldern |
| Eisenmine | Mine (Berg) | 4 Bretter | 1 Nahrung → Eisenerz, aus dem Berg im Umkreis von 2 Feldern |
| Granitmine | Mine (Berg) | 4 Bretter | 1 Nahrung → 2 Steine, aus dem Berg im Umkreis von 2 Feldern |
| Goldmine | Mine (Berg) | 4 Bretter, 2 Steine | 1 Nahrung → Golderz, aus dem Berg im Umkreis von 2 Feldern |
| Imker | klein | 2 Bretter | sammelt Honig im Umkreis von 6 Feldern (siehe unten) |
| Met-Brauerei | mittel | 3 Bretter, 2 Steine | Honig + Wasser + Getreide → Met |
| Goldschmelze | mittel | 2 Bretter, 3 Steine | Golderz + Kohle → Goldbarren |
| Münzprägerei | mittel | 3 Bretter, 3 Steine | Goldbarren + Kohle → 2 Münzen |
| Goldschmied | mittel | 3 Bretter, 2 Steine | Goldbarren + Kohle → Schmuck |
| Eisenschmelze | mittel | 2 Bretter, 2 Steine | Eisenerz + Kohle → Eisen |
| Werkzeugmacher | mittel | 2 Bretter, 2 Steine | Eisen + Brett → Werkzeug (wählt selbst, welches) |

**Bauplätze:** Die Größe hängt vom Feld selbst und von seiner Umgebung ab (`siteSize` in `placement.ts`):

| Größe | Neigung des Felds höchstens | Umgebung | Planierer |
| --- | --- | --- | --- |
| groß | 2 | alle 8 Nachbarfelder frei (außer der eigenen Flagge vorne rechts), kein Nachbarfeld steiler als 3, auf den 3 Feldern dahinter keine Straße oder Flagge | ja, wenn nicht eben |
| mittel | 3 | die 3 Felder dahinter (im Bild oben links, oben, oben rechts) frei | ja, wenn nicht eben |
| klein | 4 | – | nein |
| Mine | 2 | nur auf Berg (Stolleneingang auf der Karte, Farbe je Rohstoff) | nein |

„Frei“ heißt: kein Wasser, Sumpf, Baum, Felsen, Setzling, Feld, Gebäude oder Platz eines großen Gebäudes.
**Große Gebäude belegen zusätzlich die 3 Felder dahinter**: Dort sind keine Gebäude, Flaggen, Straßen, Felder oder Setzlinge möglich.
Auf offener Wiese sind etwa 20 % der Felder groß, 7 % mittel, 10 % klein; am Waldrand, am Ufer und zwischen Gebäuden werden die Plätze kleiner.
Der Debugmodus nennt bei jedem Feld die genauen Gründe mit Richtung im Bild, z. B. „Flaggenplatz 69/54 (rechts unten): Flagge zu nah (70/53, direkt rechts, Ecke an Ecke)“,
und färbt auf der Karte den Flaggenplatz des Gebäudes orange und alle störenden Felder rot.
Wichtig: Flaggen dürfen auch nicht Ecke an Ecke stehen (im Bild direkt links/rechts oder direkt über/unter einer anderen Flagge).

Bei mittleren und großen Gebäuden auf unebenem Boden kommt zuerst ein **Planierer** (braucht eine Schaufel).
Er gleicht die vier Ecken Schritt für Schritt an (3 s pro Höhenstufe, `levelStepTime` in `defs.ts`), das Gelände verändert sich sichtbar.
Erst wenn er fertig ist, kommt der Bauarbeiter aus dem Lager; Baumaterial wird schon vorher angeliefert. Ecken, die Wasser berühren, bleiben fest.

Jeder Arbeiter braucht sein Werkzeug aus einem Lager (Axt, Schaufel, Spitzhacke, Säge, Hammer, Angel, Bogen, Sense, Nudelholz, Beil, Zange).
Für Eisen- und Goldschmelze braucht es je eine Zange; 2 liegen am Anfang im Langhaus (auch ältere Spielstände bekommen sie beim Laden).

**Metall-Kette und Werkzeug:** Kohlemine und Eisenmine → Eisenschmelze → Werkzeugmacher.
- Jedes Bergfeld mit Kohle, Eisen, Granit oder Gold hat 8 Einheiten (`resourcePerTile`). Ist es leer, verschwindet der Rohstoff; gibt es im Umkreis nichts mehr, steht im Infofeld „erschöpft“.
  Tippst du ein Bergfeld an, siehst du, was eine Mine dort im Umkreis abbauen könnte; im Baumenü stehen nur Minen, die dort etwas finden.
  „Bauplätze“ färbt Minenplätze nach dem häufigsten Rohstoff: dunkel = Kohle, rotbraun = Eisen, hell = Granit, gelb = Gold.
- Minen halten 2 Nahrung vorrätig und brauchen pro Arbeitsgang 1 davon.
- Der Werkzeugmacher baut zuerst ein Werkzeug, auf das ein Gebäude oder eine Baustelle gerade wartet,
  sonst das seltenste unter dem Ziel von 3 je Werkzeug (`TOOL_TARGET`). Liegen von jedem 3, pausiert er.
- Werkzeuge werden von Trägern ins Lager gebracht, und zwar vor allen anderen Waren.

**Met und Gold** (Reiter „Luxus“): Die Waren werden bisher nur gelagert; Verwendung bekommen sie mit der geplanten Festhalle. Die KI baut sie noch nicht.
- Der **Imker** findet umso öfter Honig, je mehr im Umkreis blüht: Getreidefelder zählen am meisten, dann Bäume, dann freie Wiese
  (`honeyChance` in `outdoor.ts`). Verbauter Grund, Berg und Wasser bringen nichts. Das Infofeld zeigt den Ertrag in Prozent.
- Münzer und Goldschmied brauchen einen Hammer; Schmelzer eine Zange; Imker und Brauer arbeiten ohne Werkzeug.

**Lagerziel:** Braucht kein Betrieb eine Ware und liegt im Langhaus schon genug davon, pausiert der Erzeuger
(Pausenzeichen über dem Dach, „pausiert: Lager voll“ im Infofeld). Die Ziele stehen in `STOCK_TARGET` in `src/core/world/defs.ts`.
Nahrung brauchen Außenposten und Minen.

## Gebiet und Sieg (Version 1 ohne Militär)

- Jedes Feld gehört höchstens einem Reich. Gebäude, Flaggen und Straßen gibt es nur im eigenen Gebiet, und Holzfäller, Förster, Bauern usw. arbeiten nur dort.
  Die Grenze wird in der Farbe des Reichs gezeichnet (du: blau).
- Das Langhaus beansprucht einen Radius von 9 Feldern. Mehr Land gibt es nur über **Außenposten**:
  Der Wächter isst alle 2 Minuten eine Nahrung (Fisch, Fleisch oder Brot, Vorrat bis 4). Nach der ersten Mahlzeit beansprucht der Posten einen Radius von 5,
  alle 2 Mahlzeiten wächst er um 1, höchstens auf 9. Minen werden vor den Außenposten mit Nahrung beliefert.
- **Hunger:** Ist der Vorrat leer, schrumpft der Radius nach 90 Sekunden um 1, danach alle weiteren 90 Sekunden wieder (bis 0).
  Felder mit eigenen Gebäuden (samt Platz großer Gebäude), Flaggen und Straßen bleiben immer erhalten, ebenso Land, das das Langhaus oder ein anderer
  versorgter Außenposten abdeckt. Freies Land geht an ein fremdes Reich, wenn dessen Langhaus oder Außenposten es abdeckt, sonst an niemanden.
  Wieder versorgt wächst der Posten erneut (alle 2 Mahlzeiten +1). Ein abgerissener Außenposten gibt sein Land nach derselben Regel frei.
- Wer zuerst **50 % des Landes** (alle Felder außer Wasser) besitzt, gewinnt. Die Rangliste oben rechts (auf dem Handy oben) zeigt alle Reiche.
- **Stillstand:** Mit mehreren Gegnern kommt oft keiner auf 50 %. Sind höchstens 30 % des Landes noch frei und ändert sich 10 Minuten lang
  an keinem Gebiet etwas (frühestens nach 30 Minuten Spielzeit), gewinnt das größte Reich. Die Rangliste kündigt das 5 Minuten vorher an.
- Am Ende zeigt der **Siegbildschirm** alle Reiche mit Gebiet, Gebäuden, Außenposten und hergestellten Waren. „Weiterspielen“ ist möglich.
- Richtwerte aus KI-gegen-KI-Partien: Eine Partie dauert bei 1× etwa 2 bis 3 Stunden (mit 4× entsprechend kürzer), auf der kleinen Karte schneller.

## Neue Partie und KI-Gegner

- **Startplätze:** weit auseinander und möglichst gleich gut: Bäume, Felsen, Bauland, Platz zum Wachsen und ein Minenplatz im Startgebiet.
  Am Minenplatz liegen immer Kohle und Eisen, damit jedes Reich Werkzeug herstellen kann. Wer welchen Platz bekommt, ist Zufall.
- **KI** (`src/core/ai/AiPlayer.ts`): Sie nutzt dieselben Befehle wie du (Gebäude setzen, Straßen bauen, Flaggen setzen), mit denselben Startwaren
  und Regeln. Sie schummelt nicht. Ablauf: Holz, Steine, Bretter → Nahrung → Außenposten (nur so viele, wie die Nahrung trägt) →
  Metall-Kette, sobald Werkzeug fehlt → Brot- und Fleischkette → Lagerhaus, wenn das Reich groß wird. Fehlt im Gebiet ein Rohstoff
  (Kohle, Eisen, Felsen, Bäume, Ufer), setzt sie Außenposten in diese Richtung. Reichen die Steinbrüche nicht,
  baut sie eine Granitmine und hält sie an, sobald genug Steine da sind. Gold baut sie noch nicht ab. Lange Straßen teilt sie mit Flaggen.
- **Stufen:** leicht (denkt alle 8 s, 1 Baustelle, teilt keine Straßen, baut vorsichtig), mittel (4 s, 2 Baustellen), schwer (2,5 s, 2 Baustellen,
  sucht gründlicher nach Bauplätzen und rechnet knapper mit Nahrung). In Probepartien gewinnt mittel deutlich gegen leicht und schwer knapp gegen mittel;
  der Startplatz macht oft mehr aus als die Stufe.
- Fremde Gebäude, Flaggen und Straßen lassen sich antippen und ansehen, aber nicht verändern. Im Debugmodus zeigt die Rangliste beim Darüberfahren,
  was eine KI gerade vorhat.
- Alle Werte stehen in `TERRITORY` in `src/core/world/defs.ts`.

## Lager und Prioritäten

- **Lagerhaus:** Waren, die niemand braucht, gehen ins nächstgelegene Lager (über Straßen gerechnet). Betriebe werden aus dem nächsten Lager mit Bestand beliefert,
  Träger und Arbeiter kommen aus dem nächsten Lager (Arbeiter aus dem nächsten, das ihr Werkzeug hat) und kehren ins nächste Lager zurück.
  Die Lageranzeige unten links zeigt die Summe aller Lager; das Lagerziel gilt für alle Lager zusammen. Beim Abriss geht der Bestand eines Lagerhauses verloren.
- **Fenster „Wirtschaft“** (Button oder Taste `P`):
  - Bestand je Ware, bei mehreren Lagern auch je Lager, mit Lagerziel (✓ = erreicht)
  - **Transport-Reihenfolge:** Träger nehmen Waren weiter oben zuerst mit (Waren für Betriebe gehen immer vor Waren fürs Lager)
  - **Verteilung knapper Waren:** Getreide (Mühle / Schweinezucht / Met-Brauerei), Wasser (Bäckerei / Schweinezucht / Met-Brauerei),
    Kohle (Eisenschmelze / Goldschmelze / Münzprägerei / Goldschmied) und Goldbarren (Münzprägerei / Goldschmied). Ist zu wenig da, wird der Betrieb weiter oben zuerst beliefert; Baustellen haben immer Vorrang
- Beide Einstellungen werden im Spielstand gespeichert.

## Spielstände

Button **„Menü“** (oder Taste `M`) öffnet die Spielstände; das Spiel ist pausiert, solange das Menü offen ist.

- **Speichern:** Namen eingeben, „Speichern“. Bis zu 12 Spielstände im Browser (ein Spielstand hat je nach Karte und Spieldauer etwa 100 bis 700 KB).
- **Laden, Löschen:** in der Liste. Geht beim Laden etwas schief, läuft das bisherige Spiel weiter.
- **Export:** lädt den Spielstand als `.json`-Datei herunter, z. B. zum Sichern oder um einen Fehlerzustand weiterzugeben.
- **Datei laden …:** importiert eine exportierte Datei (auch von einem anderen Gerät).
- **Automatisch:** alle 2 Minuten und beim Schließen oder Wechseln der Seite als „Letztes Spiel“. „Neue Partie“ speichert vorher automatisch.

Gespeichert wird die komplette Spielwelt samt Kamera-Ansicht, Gebäude-Einstellungen und dem Gedächtnis der KI-Gegner. Ein geladenes Spiel läuft exakt so weiter wie das Original
(Tests in `src/core/save.test.ts` und `src/core/ai/ai.test.ts`). Das Format hat eine Versionsnummer (`SAVE_VERSION` in `src/core/save.ts`), damit ältere Spielstände später umgewandelt werden können.
Gespeicherte Stände liegen in IndexedDB, der automatische im `localStorage` (`src/game/saveSlots.ts`). Ist der Speicher voll, meldet das Spiel es.
Die Spielstände liegen im Browser je Adresse getrennt: `localhost` und die Netzwerk-Adresse fürs Handy haben eigene Listen.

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
| Neue Partie | `N` | Button „Neue Partie“ |
| Spielstände | `M` | Button „Menü“ |
| Bestände und Prioritäten | `P` | Button „Wirtschaft“ |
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

Die Einstellungen gehören zum Gebäude (`Building.settings` in `model.ts`) und wirken direkt auf die Simulation.
„Produktion anhalten“ gibt es auch ohne Debugmodus als normale Spielfunktion.
Die Bau-Gründe kommen aus denselben Prüffunktionen wie das Spiel (`canPlaceFlag`, `canPlaceBuilding`), können also nicht abweichen.

Die Karte wird über einen Seed erzeugt, der in der Adresse steht (`?seed=12345`). Gleicher Seed = gleiche Karte.

## Aufbau

```
src/
  core/          Simulationskern ohne Grafik: Karte, Generator, Isometrie, Bauplätze
  core/world/    Spielwelt, Spielwerte in defs.ts (Aufteilung siehe unten)
  render/        PixiJS-Darstellung: Gelände-Chunks, Straßen, Gebäude, Figuren, Kamera
  game/          GameController: Eingaben → Spielaktionen, Infofeld
  input/         Maus, Touch und Tastatur
  core/save.ts   Spielstand schreiben und lesen (JSON mit Version)
  core/match.ts  Neue Partie: Karte, faire Startplätze, Langhäuser aller Reiche
  core/ai/       KI-Gegner (regelbasierter Planer)
  ui/            HTML-Oberfläche über dem Spielfeld, Menü für Spielstände, Neue Partie, Siegbildschirm
  main.ts        Startpunkt und Spielschleife
```

Wichtige Regeln:

- `core/` importiert nie etwas aus `render/`, `game/`, `input/` oder `ui/`. So bleiben Speichern, KI und Tests unabhängig von der Grafik.
- Die Simulation läuft in festen Schritten von 50 ms (`World.tick()`); die Darstellung interpoliert dazwischen.
- Alle Spielwerte (Laufgeschwindigkeit, Bauzeiten, Kosten, Startlager) stehen in `src/core/world/defs.ts`.

Die Spielwelt (`src/core/world/`):

| Datei | Inhalt |
|---|---|
| `World.ts` | Zustand der Welt, Bauen und Abreißen, Waren und Siedler anlegen, `tick()`. Einziger Zugang von außen. |
| `model.ts` | Datentypen: Flagge, Abschnitt, Gebäude, Ware, Siedler, Reich, Spielstand |
| `defs.ts` | alle Spielwerte |
| `placement.ts` | Bauregeln für Flaggen, Straßen und Gebäude, samt Begründungen |
| `territory.ts` | Gebiet, Außenposten, Sieg |
| `economy.ts` | Bedarf und Waren zuordnen, Träger und Arbeiter anstellen |
| `production.ts` | Werkzeugwahl, Rohstoffe der Minen |
| `settlers.ts` | Siedler bewegen, dann je nach Beruf: `carriers.ts`, `leveling.ts` (Planierer), `workers.ts` (Bauarbeiter, Betriebe) |
| `outdoor.ts`, `walking.ts` | Arbeit draußen, Wege zu Fuß |
| `routes.ts`, `pathfinding.ts` | Wege im Straßennetz, Wegsuche für neue Straßen |
| `worldSave.ts` | Welt sichern und wiederherstellen, auch aus alten Spielständen |

Die Module bekommen die Welt als ersten Wert. Was in `World.ts` mit `@internal` markiert ist, dürfen nur sie benutzen.

## Wie die Logistik funktioniert

- Jeder **Straßenabschnitt** verbindet zwei Flaggen und hat genau einen Träger.
- An einer **Flagge** liegen höchstens 8 Waren. Ist die nächste Flagge voll, wartet der Träger.
- Jede **Ware** kennt ihr Zielgebäude und berechnet an jeder Flagge den nächsten Abschnitt (kürzester Weg im Flaggen-Netz).
- Träger nehmen zuerst Waren an ihrem Standort, dann Waren für Betriebe vor Waren fürs Lager, dann nach Vorrang (Baustoffe zuerst).
- Ist die Zielflagge voll, **tauscht** der Träger seine Ware gegen eine, die in die Gegenrichtung will. Das verhindert Verklemmen.
- **Arbeiter zu Fuß:** Wer zur Arbeit nach draußen geht (Holzfäller, Förster, Steinmetz, Fischer, Jäger, Bauer), verlässt das Haus über die Flagge
  und läuft von dort um Gebäude, Bäume, Felsen und Wasser herum zum Ziel (`walkPath` in `walking.ts`); zurück geht es ebenso über die Flagge ins Haus.
  Wegpunkte sind freie Feldmitten und Feldecken: Bäume und Felsen stehen in der Feldmitte, auf den Kanten dazwischen ist Platz,
  so geht es auch durch dichten Wald. Kanten und Ecken an Gebäuden sind gesperrt.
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
  Speichern und Laden: fertig (Menü, Autosave, Export/Import).
  Lagerhaus und Prioritäten: fertig. Damit ist Phase 3 abgeschlossen.
- Phase 4 (Militär): entfällt in Version 1.
- Phase 5 (KI-Gegner), Schritt 1: Reiche als Konzept im Kern, Gebiet mit Grenzen, Außenposten mit Nahrung, Sieg bei 50 % Land. Spielstand-Version 2 (alte Spielstände werden umgewandelt).
  Metall-Kette: Kohle- und Eisenmine, Eisenschmelze, Werkzeugmacher. Rohstoffe im Berg gehen zur Neige. Ältere Spielstände bekommen die neuen Waren beim Laden.
  Schritt 2–4: mehrere Reiche mit fairen Startplätzen, Dialog „Neue Partie“, KI-Gegner in drei Stufen, Stillstand-Regel, Siegbildschirm, Rangliste.
  Abgestimmt mit KI-gegen-KI-Partien (Außenposten größer und genügsamer, Felsen ergiebiger, Wege im Straßennetz zwischengespeichert: Simulation etwa 3× schneller).
  **Damit ist Version 1 fertig.**

## Veröffentlichen (GitHub Pages)

Bei jedem `git push` auf `master` testet und baut GitHub das Spiel und stellt es online (`.github/workflows/deploy.yml`).

Einmalig einrichten:
1. Auf github.com ein neues, **öffentliches** Repository anlegen (z. B. `wikinger-siedler`), ohne README.
2. Im Projektordner:
   ```
   git add .
   git commit -m "Version 1 mit Metall-Kette und GitHub Pages"
   git remote add origin https://github.com/<dein-name>/wikinger-siedler.git
   git push -u origin master
   ```
3. Auf GitHub im Repository: **Settings → Pages → Source: „GitHub Actions“** wählen.
4. Unter **Actions** den Lauf „Auf GitHub Pages veröffentlichen“ abwarten (beim ersten Mal ggf. „Re-run“).
   Danach ist das Spiel unter `https://<dein-name>.github.io/wikinger-siedler/` erreichbar.

