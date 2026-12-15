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
npm start -- Demos/FutureRealityTree.json
```

Der Goal Tree zeigt eine Lösung für zwei Bedingungen und eine Annotation im beschrifteten Gruppenrahmen. Der Future Reality Tree ist ein erstes Beispiel für die Wirkung einer stufenweisen Softwareauslieferung.

Der [LTP-Praxistest](reports/Treeboard%20im%20LTP%20Praxistest.md) vergleicht CRT, FRT, PRT und TT mit Fachbeispielen. Bei gemeinsam genutzten Ursachen vor dem Drucken alle Äste öffnen und Querverbindungen einblenden. Die FRT-Demo zeigt die Gegenmaßnahme derzeit fälschlich als Ursache der Nebenwirkung.

## Bedienung

- **Betrachten:** Ziehen verschiebt den Ausschnitt, das Mausrad zoomt. Ein Klick auf eine Elternbox klappt den Ast um. Das Menü rechts oben enthält Zoom, Einpassen, Querverbindungen, schrittweises Aufdecken und Druck.
- **Lagebild:** Mit dem Stift im Menü einen Stichtag und eine Skala festlegen. Bei aktivierter Checkbox öffnen Klick oder Enter die Bewertung. Pfeiltasten bewegen den Fokus, Strg+Pfeiltaste speichert und öffnet die nächste Box in dieser Richtung.
- **Bearbeiten:** `/#editor` an die Serveradresse anhängen. Mehrere Knoten mit Umschalt+Klick auswählen, gruppieren und den Gruppennamen eingeben.
- **Automatisieren:** Im Menü die API-Adresse kopieren. Die [API-Dokumentation](Dokumentation/API.md) beschreibt Änderungen, Vorschau, Konflikterkennung und geometrische Prüfung.

## Tests

```sh
npm test
npm run test:browser
npm run test:abnahme
```

Die beiden Browserläufe verwenden Playwright mit installiertem Google Chrome. Ein separater Build ist nicht erforderlich.
