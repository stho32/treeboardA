# treeboardA

Treeboard ist ein lokales Werkzeug für Bäume des Logical Thinking Process. Ein Node.js-Prozess öffnet eine JSON-Datei, zeigt den Baum im Browser und stellt eine HTTP-API für die Bearbeitung bereit. Änderungen und Vorschauen erscheinen live im Browser.

## Start

Node.js ab 20.10 und npm werden benötigt. Im Projektverzeichnis:

```sh
npm ci
npm start -- MeinBoard.json
```

Eine fehlende Datei wird angelegt. Der Server lauscht auf `127.0.0.1` und gibt die Adresse aus. Mit `node bin/treeboard.mjs MeinBoard.json --no-browser` startet er ohne Browserfenster. `TREEBOARD_PORT` legt optional den Port fest. `Strg+C` beendet den Server.

## Beispiele

Die Beispiele sind bearbeitbar. Für eigene Änderungen am besten zuerst die gewünschte JSON-Datei kopieren.

```sh
npm start -- Demos/GoalTree.json
npm start -- Demos/CurrentRealityTree.json
npm start -- Demos/FutureRealityTree.json
npm start -- Demos/PrerequisiteTree.json
npm start -- Demos/TransitionTree.json
```

Im Editor (`/#editor`) erstellt **Board → Vorlagen** ein bearbeitbares Beispiel. **Board → Darstellungsprofil** wählt den Baumtyp ohne neue Knoten. Danach lassen sich über „Klasse und Nummer“ die Rollen zuweisen. **Board → Anordnen** wendet das Profil auf die Zeichnung an.

| Beispiel | Darstellung |
|---|---|
| Goal Tree | Ziel oben, Erfolgsfaktoren und Bedingungen darunter, Ergänzungsbereich mit Gruppenrahmen |
| Current Reality Tree | Zwei unerwünschte Wirkungen, eine gemeinsame Ursache und eine Rückkopplung |
| Future Reality Tree | Stufenweise Softwareauslieferung mit Negativast und eigener Wirkung der Gegenmaßnahme |
| Prerequisite Tree | Pilotbetrieb mit zwei Zwischenzielen und einem achteckigen Hindernis |
| Transition Tree | Raumreservierung und Einladung als zwei aufeinanderfolgende Schritte |

Der [LTP-Praxistest](reports/Treeboard%20im%20LTP%20Praxistest.md) dokumentiert den Ausgangsstand vor der Einführung der Darstellungsprofile.

## Zielbaum aus Markdown

Ein Goal Tree, dessen Markdown-Datei einen Übersichtsbaum als eingerückte Liste führt (Abschnitt „Der Baum auf einen Blick“, „Der Baum“ oder „Der Tree“), wird ohne laufenden Server in eine Board-Datei übernommen:

```sh
node bin/zielbaum.mjs "Goal Tree Thema _v_final.md" "Treeboard Thema.json"
node bin/zielbaum.mjs "Goal Tree Thema _v_final.md" "Treeboard Thema.json" --pruefen
```

Der erste Aufruf baut ein leeres Board auf und ordnet es an. Jeder weitere gleicht nur ab: neue Knoten und Pfeile kommen hinzu, geänderte Texte werden übernommen, entfallene Knoten entfernt. Positionen, Ergänzungen, Notizen und Feststellungen bleiben stehen. `--pruefen` schreibt nichts und endet mit Exit-Code 1, wenn Board und Markdown voneinander abweichen. `--anordnen` ordnet nach dem Abgleich neu an. Einzelheiten stehen in der [API-Dokumentation](Dokumentation/API.md#zielbaum-aus-markdown).

## Bedienung

- **Betrachten:** Ziehen verschiebt den Ausschnitt, das Mausrad zoomt. Ein Klick auf eine Elternbox klappt den Ast um. Das Menü rechts oben enthält Zoom, Einpassen, Querverbindungen, schrittweises Aufdecken und Druck.
- **Lagebild (nur Goal Tree):** Mit dem Stift im Menü einen Stichtag und eine Skala festlegen. Bei aktivierter Checkbox öffnen Klick oder Enter die Bewertung. Pfeiltasten bewegen den Fokus, Strg+Pfeiltaste speichert und öffnet die nächste Box in dieser Richtung. Beim Wechsel zu einem anderen Baumtyp bleiben die Bewertungen gespeichert und werden ausgeblendet.
- **Bearbeiten:** `/#editor` an die Serveradresse anhängen. Mehrere Knoten mit Umschalt+Klick auswählen, gruppieren und den Gruppennamen eingeben.
- **Automatisieren:** Im Menü die API-Adresse kopieren. Die [API-Dokumentation](Dokumentation/API.md) beschreibt Änderungen, Vorschau, Konflikterkennung und geometrische Prüfung.

## Tests

```sh
npm test
npm run test:browser
npm run test:abnahme
```

Die beiden Browserläufe verwenden Playwright mit installiertem Google Chrome. Ein separater Build ist nicht erforderlich.
