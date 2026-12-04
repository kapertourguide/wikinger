# Wikinger-Siedler – Phase 2 (Logistik)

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
4. Aus dem Langhaus kommen **Träger** für jeden Straßenabschnitt, ein **Bauarbeiter** und die Baustoffe. Danach zieht der Arbeiter ein (dafür braucht es Axt bzw. Säge im Lager).
5. Der Holzfäller fällt Bäume, Träger bringen die Stämme zum Sägewerk, die Bretter gehen ins Langhaus.

Tipps:

- Eine **Flagge auf einer langen Straße** teilt sie: Ein zweiter Träger kommt dazu, der Durchsatz steigt.
- Straßen können nicht durch Bäume, Wasser, Sumpf oder Gebäude führen.
- „Bauplätze“ zeigt alle möglichen Plätze: großes gelbes Häuschen = groß, orange = mittel, hell = klein, Strich = nur Flagge.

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
- Alle 0,5 Sekunden verteilt die **Wirtschaft** Arbeit: Träger und Arbeiter anstellen, Bedarf von Baustellen und Sägewerk erst aus freien Waren, dann aus dem Langhaus decken. Was niemand braucht, geht ins Langhaus.

## Maße (passend zum Blender-Render-Setup)

- 1 Feld = 64 × 32 Pixel (Raute 2:1), gerendert wird in doppelter Auflösung
- Höhen liegen auf den Eckpunkten der Felder, 0 bis 10, je Stufe 8 Pixel nach oben
- Licht kommt von links oben

Platzhalter-Grafik, bis die eigenen Sprites aus Blender da sind:
`src/render/terrainStyle.ts` (Gelände), `src/render/objectShapes.ts` (Bäume, Felsen), `src/render/worldShapes.ts` (Gebäude, Flaggen, Siedler, Waren).

## Stand

- Phase 1 (Fundament): fertig. 128 × 128 Felder mit 60 FPS.
- Phase 2 (Logistik): Ziel „Ein Holzfäller beliefert ein Sägewerk über drei Flaggen“ ist im Test `src/core/world/world.test.ts` abgedeckt.
  Noch offen aus Phase 2: Planierer (Gelände ebnen für große Gebäude).
