# Treeboard: Implementierungsplan für API, Markdown und Tags

**Stand: 18.12.2026 · Status: umgesetzt** · [Aktuelle HTTP-API](API.md) · [Bedienung](../README.md)

Eine KI soll mit der kopierten API-Adresse allein ein Board verstehen, gezielt ändern und die Änderung zur Prüfung vorlegen können. Im Browser bleibt die Aussage eines Knotens kurz. Seine ausführliche Begründung steht im Bearbeitungsdialog. Tags heben zusammengehörige Knoten hervor, während der gesamte sichtbare Baum als Kontext erhalten bleibt.

## Fachliche Entscheidungen

- **API-Umfang:** Alle fachlichen Bearbeitungsaktionen des Browsers stehen über die API zur Verfügung. Zoom, Fokus, Faltung und aktive Filter bleiben in der jeweiligen Ansicht.
- **Beschreibungen:** Jeder Knoten hat einen großen Markdown-Bereich. Beim Öffnen ist die formatierte Beschreibung schreibgeschützt. Erst der Stift gibt den Markdown-Quelltext zum Bearbeiten frei. Auch Tags können eine ausführliche Markdown-Beschreibung haben.
- **Tagkombinationen:** Standard ist **UND** (alle ausgewählten Tags). **ODER** (mindestens eines) ist wählbar. Knoten ohne Treffer erscheinen mit 50 % Deckkraft.
- **Verwendete Tags löschen:** Vor dem Löschen die Zahl der betroffenen Knoten anzeigen. Nach Bestätigung den Tag und alle Zuordnungen in einem rückgängig machbaren Schritt entfernen. Alle Knoten bleiben erhalten.

## Ausgangslage

Zum Stand `9280ef0` bedient der [HTTP-Server](../server/http.mjs) 15 Kombinationen aus HTTP-Methode und Pfad auf 13 Pfaden, ohne `HEAD` und Abfragevarianten separat zu zählen. Die [API-Dokumentation](API.md) nennt alle 23 unterstützten Änderungsoperationen. Für eine eigenständige Nutzung durch KI-Clients fehlen folgende Bausteine:

| Bereich | Befund |
|---|---|
| Einstieg | „API-Adresse kopieren“ liefert `/api`. Sowohl `/api` als auch `/api/` antworten mit HTTP 404. `/api/docs` liefert Markdown als Klartext. |
| Vertrag | Ein maschinenlesbares Verzeichnis mit allen Feldern, Grenzen, Fehlern und Beispielen fehlt. |
| Bearbeitung | Der Browser berechnet die Einzelschritte für Kind, Nachbar und Astlöschung. Für eine einzelne Note ersetzt er die gesamte Liste der Bewertungen. |
| Suche | `GET /api/board?label=…` findet eine exakte Kennung. Die Suche nach ID, Kennung oder Text ist im Browser umfangreicher. |
| Metadaten | `update` weist `description` und `tagIds` ab. Beim vollständigen Laden eines Boards können diese Felder dagegen ungeprüft erhalten bleiben. |

## Technische Empfehlungen

| Entscheidung | Empfehlung und Grund | Alternative 2 | Alternative 3 |
|---|---|---|---|
| JSON-Dokumentation | **OpenAPI 3.1** beschreibt Anfragen und Antworten in einem standardisierten, prüfbaren Format. | Eigenes JSON-Format: kompakt, erfordert eigene Werkzeuge. | Aus Markdown ableiten: empfindlich gegenüber redaktionellen Änderungen. |
| Tag-Datenmodell | **Eine Liste je Board, Verweise über stabile IDs.** Umbenennen ändert nur den Listeneintrag. | Namen am Knoten: einfach zu lesen, aufwendig umzubenennen. | Separate Zuordnungstabelle: flexibel, zusätzlicher Abgleich beim Löschen. |
| Markdown | **Lokaler Parser mit kontrollierter Ausgabe.** Ein gemeinsamer Renderer für Knoten und Tags funktioniert offline. | Eigener Parser: kleine Abhängigkeiten, hoher Pflegeaufwand. | Externer Dienst: benötigt Netz und erhält Board-Inhalte. |

## Umsetzung in sechs Schritten

Jeder Schritt beginnt mit einem Akzeptanztest und ergänzt den API-Vertrag zusammen mit dem Verhalten. Die Beispiele zeigen den geplanten Endstand. Der Einstieg verlinkt bei jedem Zwischenstand nur verfügbare Endpunkte.

### 1. API über die kopierte Adresse erschließen

`GET /api` und `GET /api/` liefern HTTP 200 und `application/json`. Die Pfade beziehen sich auf den aufgerufenen Server und funktionieren damit lokal und über die LAN-Freigabe.

```json
{
  "name": "Treeboard",
  "apiVersion": "1",
  "documentation": "/api/openapi.json",
  "links": {
    "board": "/api/board",
    "changes": "/api/changes",
    "tags": "/api/tags",
    "nodes": "/api/nodes"
  }
}
```

`GET /api/openapi.json` beschreibt die gesamte HTTP-API. Der bestehende Menülink auf `/api/docs` bleibt erhalten. Die JSON-Dokumentation enthält:

- Methoden, Pfade, Parameter, Antwortformate und Header einschließlich LAN-Regeln, Ereignisstrom und lokalem Beenden.
- Schemata für Board-Datei, Laufzeitboard und jede Variante von `operations`, unterschieden über `op`. Pflichtfelder, erlaubte Werte, Standardwerte und Größenlimits sind angegeben. Dazu gehören die heutigen Grenzen von 1 bis 1.200 Operationen je Stapel, 500 Knoten und 600 Kanten.
- Beispiele für Lesen, Vorschau, Übernehmen, Verwerfen und den Umgang mit Fehlern, insbesondere einer veralteten `baseRevision` (HTTP 409).

**Abnahme:** Ein Test startet mit der kopierten Adresse, folgt dem Dokumentationslink, liest eine Revision und führt eine Vorschau mit anschließendem Verwerfen oder Übernehmen aus. Ein Abgleich mit den tatsächlich registrierten Routen und Operationen erkennt fehlende und veraltete Einträge.

### 2. Fachliche Bearbeitungsaktionen anbieten

Für jede fachliche Browseraktion die zugehörige API-Operation oder den dokumentierten Stapel angeben. `POST /api/changes` um die folgenden Aktionen ergänzen. Die Regeln aus [Astbearbeitung](../board/ast.mjs) und [Bewertungen](../board/ebenen.mjs) in Browser und Server gemeinsam nutzen.

| Operation | Erwartetes Ergebnis |
|---|---|
| `addChild` | Kind mit passender Klasse, Nummer und Verbindung anlegen. Die eigene Note des bisherigen Blatts bleibt erhalten. |
| `addSibling` | Nachbarn direkt hinter dem gewählten Knoten einfügen. Bei uneindeutigem Elternknoten die Änderung ablehnen. |
| `removeBranch` | Auch eingeklappte Nachfolger berücksichtigen. Geteilte Ursachen und anderweitig benötigte Ergänzungen erhalten. Abhängige Verweise bereinigen. |
| `setAssessmentEntry` | Eine einzelne Bewertung setzen, ändern oder zurücksetzen. Andere Einträge und unveränderte Begründungen bleiben erhalten. |

**Abnahme:** Dieselbe Aktion ergibt über Browser und API denselben fachlichen Stand. Eine Vorschau verändert die Datei nicht. Das Übernehmen schreibt den gesamten Stapel mit genau einer neuen Revision. Ein Fehler lässt den bisherigen Stand vollständig erhalten.

### 3. Markdown im Knotendialog lesen und bearbeiten

Den [Knotendialog](../ui/index.html) und seine [Bedienlogik](../ui/edit.mjs) für alle fünf Baumtypen erweitern, einschließlich Lösungen und Annotationen. So sieht der Dialog nach Ergänzung der Tags aus:

```text
Knoten bearbeiten · NC 01

Text
[Das Team nutzt gemeinsame Fachbegriffe.              ]

Knotentyp           Nummernkreis          Nummer
[Bedingung ▾]       [NC ▾]                [1]

Tags
[Workshop ×] [Risiko ×] [+ Hinzufügen]

Beschreibung                                [✎ Bearbeiten]
┌────────────────────────────────────────────────────────┐
│ Begründung                                             │
│                                                        │
│ Bei einer Erstattung müssen beide Teams dieselben      │
│ Buchungsschritte meinen.                               │
│                                                        │
│ • Begriffe anhand eines Beispiels klären               │
│ • Definitionen ins Glossar übernehmen                  │
└────────────────────────────────────────────────────────┘

                               [Abbrechen] [Speichern]
```

- Die formatierte Ansicht bietet eine gut lesbare Zeilenbreite und Platz für längere Texte. Auch auf kleinen Bildschirmen sind der gesamte Text und die Schaltflächen über Scrollen erreichbar.
- Der Stift ist per Tastatur bedienbar und setzt den Fokus in das mehrzeilige Eingabefeld. Dort fügt `Enter` eine neue Zeile ein. Im bisherigen Feld „Text“ bleibt `Enter` der Speicherbefehl.
- `Strg+Enter` bzw. `Cmd+Enter` speichert den gesamten Dialog. `Esc` verwirft den Entwurf. Beim nächsten Öffnen erscheint wieder die schreibgeschützte Ansicht.
- Den Markdown-Quelltext einschließlich Einrückungen und Zeilenumbrüchen speichern. Überschriften, Absätze, Listen, Hervorhebungen, Links und Code lokal darstellen. Rohes HTML und unsichere Linkziele sperren, externe Inhalte nicht automatisch laden. Den Parser vor der Auswahl mit gültigen und schädlichen Eingaben prüfen.

**Abnahme:** Eine lange Beschreibung lässt sich anlegen, ändern, abbrechen, speichern und nach einem Neustart wieder lesen. Die Aussage und die Maße des Knotens bleiben bei einer reinen Beschreibungsänderung gleich.

### 4. Tags verwalten und Knoten zuordnen

**Hauptmenü → Tags verwalten** zeigt Name und Verwendungsanzahl je Tag. Hier lassen sich Tags anlegen, umbenennen, beschreiben und löschen. Für die optionale Beschreibung denselben Markdown-Bereich wie beim Knoten verwenden. Im Knotendialog lassen sich mehrere Tags aus der Liste auswählen und einzeln entfernen.

Vorgeschlagener Ausschnitt aus der Board-Datei:

```json
{
  "tags": [
    {"id": "tag-workshop", "name": "Workshop"},
    {"id": "tag-risiko", "name": "Risiko", "description": "## Bedeutung\n\nOffenes Projektrisiko."}
  ],
  "nodes": [
    {
      "id": "team:condition1",
      "text": "Das Team nutzt gemeinsame Fachbegriffe",
      "description": "## Begründung\n\nBegriffe anhand eines Beispiels klären.",
      "tagIds": ["tag-workshop", "tag-risiko"]
    }
  ]
}
```

- `tags`, `tagIds` und `description` sind optional. Bestehende Boards der Version 1 öffnen sich ohne Umschreiben. Bei `update` bleiben ausgelassene Felder erhalten. `description: ""` und `tagIds: []` leeren die jeweiligen Inhalte.
- `addNode`, `addChild`, `addSibling` und `update` unterstützen die neuen Knotenfelder. Über `addTag`, `update` und `removeTag` lässt sich die Tag-Liste pflegen.
- Leere und doppelte Tag-Namen, doppelte IDs, falsche Feldtypen sowie unbekannte oder doppelte Zuordnungen abweisen. Nach einem Stapel müssen alle Verweise gültig sein.
- Löschbeispiel: „Risiko ist 18 Knoten zugeordnet. Tag und 18 Zuordnungen löschen?“ Abbrechen lässt den Stand unverändert. Auch die API verlangt bei Verwendung eine ausdrückliche Bestätigung zur aktuellen Revision. Hat sich die Revision inzwischen geändert, die Anzahl neu ermitteln und die Löschung erneut bestätigen lassen.

**Abnahme:** Umbenennen erhält alle Zuordnungen. Nach bestätigtem Löschen stellt einmaliges Rückgängigmachen den Tag einschließlich Beschreibung und aller 18 Zuordnungen wieder her. Wiederholen entfernt sie erneut.

### 5. Tag-Filter aktivieren

**Hauptmenü → Darstellung → Tag-Filter** bietet eine Mehrfachauswahl, die Umschaltung zwischen UND und ODER, die Trefferzahl und „Filter zurücksetzen“. Der aktive Filter ist auch bei geschlossenem Menü erkennbar.

Beispiel mit den ausgewählten Tags **Workshop** und **Risiko**:

```text
Tag-Filter                              aktiv

☑ Workshop     ☑ Risiko     ☐ Architektur

◉ Alle ausgewählten Tags (UND)
○ Mindestens ein ausgewählter Tag (ODER)

7 von 58 Knoten passen    [Filter zurücksetzen]
```

| Tags des Knotens | Deckkraft bei UND | Deckkraft bei ODER |
|---|---:|---:|
| Workshop, Risiko | 100 % | 100 % |
| Workshop, Risiko, Architektur | 100 % | 100 % |
| Workshop | 50 % | 100 % |
| Risiko | 50 % | 100 % |
| Architektur | 50 % | 50 % |
| Keine | 50 % | 50 % |

Ohne Auswahl ist der Filter aus. Alle sichtbaren Knoten bleiben bedienbar. Die [Zeichnung](../ui/zeichnung.mjs) passt nur die Deckkraft an, einschließlich separat gezeichneter Kopfzeilen, Bewertungsmarken und Knotenaktionen. Pfeile, Positionen, Faltungen, Bewertungen und Navigationswege bleiben unverändert.

**Empfehlung:** Den Filter je Browser-Tab halten und auf [Minimap](../ui/minimap.mjs) und [Browserdruck](../ui/druck.mjs) übertragen. Die Trefferzahl wie bei der API über das gesamte Board ermitteln, einschließlich eingeklappter Äste. Nach Live-Änderungen die Treffer neu bestimmen. Gelöschte Tags aus der Auswahl entfernen. Entfällt der letzte ausgewählte Tag, erlischt der Filter.

**Abnahme:** Die Tabelle gilt auch nach Moduswechsel, Falten und Aufklappen. Ein zweiter Browser kann dasselbe Board ungefiltert betrachten. Filtern erzeugt weder einen Schreibzugriff noch eine Revision oder einen Eintrag im Änderungsverlauf.

### 6. Knoten und Tags gezielt über die API lesen

| Abfrage | Ergebnis |
|---|---|
| `GET /api/tags` | Tag-Liste mit Beschreibungen und Verwendungsanzahl |
| `GET /api/nodes?q=Begriffe` | Suche in ID, Kennung, Aussage und Beschreibung |
| `GET /api/nodes?tagId=tag-risiko` | Alle Knoten mit dem Tag „Risiko“ |
| `GET /api/nodes?tagId=tag-workshop&tagId=tag-risiko&operator=and` | Knoten mit beiden Tags |
| `GET /api/nodes?tagId=tag-workshop&tagId=tag-risiko&operator=or` | Knoten mit mindestens einem der beiden Tags |

Die Antworten enthalten die Revision des gespeicherten Stands. Die Suche berücksichtigt auch eingeklappte Knoten. `q` und Tag-Auswahl sind kombinierbar. Der Standardoperator ist `and`. Die API gibt nur Treffer zurück. Im Browser bestimmt dieselbe Regel, welche Knoten volle Deckkraft behalten.

**Abnahme:** Die Treffer-IDs stimmen bei gleichem Board-Stand mit der Filterregel im Browser überein. Eine noch offene Vorschau beeinflusst die Abfragen nicht. Die bisherige Suche über `GET /api/board?label=…` bleibt kompatibel.

## Speicherung, Größenlimit und Zusammenarbeit

**Vor Freigabe der Langtexte klären:** Die aktuelle Grenze von 2.000.000 Byte pro Anfrage kann die weitere Bearbeitung verhindern. In einer Probe mit 58 Knoten und je 33.012 Zeichen Beschreibung benötigte der kompakte Speicherstand 2.070.401 Byte. Eine kleine Änderungsvorschau gelang. `PUT /api/board` und `POST /api/review` scheiterten mit HTTP 413.

1. Mit langen Knoten- und Tag-Beschreibungen die Größe des gespeicherten Boards und des Laufzeitboards einschließlich Geometrie messen. Vorschau, Ereignisstrom und Rückgängig-Verlauf in den Lasttest einbeziehen. Daraus die neue Grenze ableiten und in der API dokumentieren.
2. Auch bei kleinen Änderungsstapeln die Größe des resultierenden Boards prüfen. Jeder akzeptierte Stand muss sich vollständig speichern und prüfen lassen. Eine Überschreitung vor der Übernahme melden und den Entwurf erhalten.
3. Für [Änderungsoperationen](../board/operationen.mjs), vollständiges Speichern und [Dateiprüfung](../server/datei.mjs) dieselben Inhaltsregeln verwenden. Beim [Markdown-Abgleich](../import/zielbaum.mjs) bleiben Beschreibungen und Tags fortbestehender Knoten erhalten.
4. Bei einer konkurrierenden Änderung den offenen Text erhalten und den Konflikt anzeigen. Offene Bearbeitungsdialoge beim [Beenden der Sitzung](../server/sitzung.mjs) berücksichtigen. Vorschau, Übernahme und Verwerfen auch bei reinen Änderungen an Beschreibungen oder Tags sichtbar machen.

### Messergebnisse und Entscheidung

Der Lastfall verwendet den Softwarequalitätsbaum mit 58 Knoten, zehn Tags und 18 Zuordnungen. Alle Knoten und Tags erhalten je 33.012 Zeichen Markdown (`## Gründe`, Leerzeile und 33.001 Wiederholungen eines Zeichens). Die Vorschau ergänzt am Ziel ein Ausrufezeichen. Größen in Byte:

| Zeichen | Datei | Laufzeitboard | Ereignis mit Vorschau | Stände je 32 MiB |
|---|---:|---:|---:|---:|
| `A` | 2.284.954 | 2.274.505 | 4.549.118 | 14 |
| `Ä` | 4.529.022 | 4.518.573 | 9.037.254 | 7 |

8 MiB für das kompakte Laufzeitboard lassen auch beim zweiten Fall Platz für weitere Texte und Geometrie. 10 MiB pro Anfrage lassen Spielraum für die JSON-Hülle und Prüfparameter. Das Ereignis mit Vorschau überträgt zwei Stände als Antwort. Rückgängig und Wiederholen halten je höchstens 100 Stände und begrenzen ihre summierte JSON-Größe auf 32 MiB. Das ist eine Abschätzung für den Verlauf, keine Obergrenze für den Arbeitsspeicher des Browsers.

Die [HTTP-Tests](../tests/vertrag.test.mjs) prüfen auch mehrbyteige Texte, das vollständige Ereignis, Überschreitungen und einen Neustart. Die [Browserabnahme](../tests/metadaten.mjs) prüft den Verlauf mit 58 Langtexten, das Wiederherstellen der 18 Zuordnungen und den Erhalt eines zu großen Entwurfs.

## Gemeinsame Abnahme

- [x] Die kopierte Adresse genügt, um die vollständige JSON-Dokumentation und alle fachlichen Aktionen zu finden.
- [x] Browser und API liefern bei denselben Eingaben übereinstimmende Ergebnisse für Äste, Nummern, Bewertungen und Tags.
- [x] Knoten- und Tag-Beschreibungen sind zunächst schreibgeschützt. Lange Texte, Sonderzeichen und Markdown überstehen Speichern und Neustart. Unsichere Inhalte bleiben wirkungslos.
- [x] Tag-Pflege, Zuordnung, bestätigtes Löschen, Rückgängigmachen und Wiederholen funktionieren zusammen.
- [x] UND, ODER, leere Auswahl und Zurücksetzen ergeben die erwartete Deckkraft und Trefferzahl. Die Board-Datei bleibt beim Filtern unverändert.
- [x] Alte Boards, Markdown-Abgleich, Größenüberschreitungen, ungültige Stapel und konkurrierende Änderungen sind mit Datei- und HTTP-Tests abgedeckt.
- [x] Vorschau und Live-Änderungen funktionieren in zwei Browsern. Alle fünf Baumtypen bestehen die Abnahme.

**Testläufe:** `npm test` für Fachlogik, Dateien und HTTP, `npm run test:browser` und `npm run test:abnahme` für die Bedienung. Die Freigabe mit `npm run test:lan -- <private IPv4-Adresse>` auf einem temporären Testboard prüfen.
