# Treeboard · Lokale HTTP-API

`npm start -- "Projektstart.json"` öffnet ein Board. „API kopieren“ liefert die Basisadresse inklusive `/api`. Jede Instanz bedient genau eine Datei. Kein Dateipfad im Request. Beispiele für Bash mit `curl`:

```bash
API='http://127.0.0.1:PORT/api' # durch die kopierte Adresse ersetzen
curl -sS "$API/board"
```

## Informationsebenen

Das Lagebild ist nur im Goal Tree aktiv (`treeType:"goalTree"`). Bei älteren Dateien ohne Profil genügt ein Knoten mit `classId:"goal"`, `role:"goal"` oder `id:"GOAL"`. Ein explizites Profil hat Vorrang. Bei anderen Baumtypen bleiben gespeicherte `assessments` erhalten, sind aber nicht änderbar. Menü, Direkteinstieg `/#lagebild` und Druck zeigen dort kein Lagebild.

Für `POST /api/changes` die aktuelle `baseRevision` und beispielsweise folgende `operations` übergeben (technische IDs aus `GET /api/board`):

```json
[
  {"op":"addAssessment","id":"stand-dez","date":"2026-12-15","scale":"schulnoten","note":"Stichprobe","entries":[
    {"targetId":"NC #218","value":4,"checked":"2026-12-12","due":"2027-01-15","evidence":"Retrospektive","note":"Moderation klären"}
  ]},
  {"op":"addNote","id":"notiz-1","kind":"observation","targetId":"NC #218","assessmentId":"stand-dez","text":"Ein Fehler wurde erst im Einzelgespräch angesprochen."},
  {"op":"addFinding","id":"frage-1","targetId":"NC #205 → NC #106","criterion":"Notwendigkeit","severity":"question","question":"Ist Sicherheit zwingend notwendig?","counterexample":"Kritik trotz persönlicher Nachteile","recommendation":"Gegenbeispiel besprechen"}
]
```

- `notes`: `kind` ist `explanation`, `observation` oder `workshop`. `assessmentId` ist optional. Knoten oder Kanten als `targetId`. Notizen und Lagebilder über `update` ändern (`entries` als ganze Liste ersetzen). `remove` löscht nach ID. Verweise müssen am Ende der Transaktion gültig sein.
- `findings`: Externe Prüfer liefern `criterion`, `question` und `severity` (`objection`, `question`, `suggestion`, `pass`), optional `counterexample`, `recommendation`, `proposal` (gestrichelter Vorschlag im Panel). Die geometrische Prüfung erzeugt keine fachlichen Befunde. `pass` startet mit `passed`, sonst `open`. Beispiel für eine Folgeoperation: `{"op":"reviewFinding","id":"frage-1","status":"rejected","reason":"Gegenbeispiel bestätigt"}`. Status: `open`, `clarifying`, `confirmed`, `rejected` (Begründung Pflicht), `fixed`, `recheck`, `passed`. Verlauf unter `history`. Als offen zählen alle außer `rejected`, `fixed` und `passed`. Die Abdeckung zählt jedes geprüfte Element einmal, Pfeile im Ast der Quelle.
- `assessments`: höchstens ein Lagebild je Datei. `date` ist der Stichtag (ISO-Kalendertag). Für einen neuen Stand die Datei kopieren und dort den Stichtag ändern, z. B. `{"op":"update","id":"stand-dez","date":"2027-01-15"}`. Bei Altdaten mit mehreren Ständen je Kopie nur einen Eintrag und die dazugehörigen Notizen behalten. Skalen von gut nach schlecht: `schulnoten` 1–6, `stufen5` 5–1, `stufen10` 10–1, `ampel3` „grün“, „gelb“, „rot“, `grade4` „Ideal“, „1. Abstufung“, „2. Abstufung“, „Voll versaut“. Zahlen sind JSON-Zahlen. Bewertbar sind Blätter der Haupthierarchie und mit `graded:true` gekennzeichnete innere Knoten. Fehlende Werte oder `null` bleiben unbewertet.
- Mangel = Rang ab 0 geteilt durch maximalen Rang, bei `grade4` Gewichte 0, 1, 3, 6 geteilt durch 6. Kritisch ab 0,5. Aus dem mittleren Mangel der bewerteten Bedingungen des gewählten Stichtags folgen Note (1 + 5 × Mittel) und Lageindex (100 × (1 − Mittel)).

Für `schulnoten`, `stufen5` und `stufen10` sind Zehntelschritte innerhalb der Skala erlaubt (JSON: `"value":2.3`). Ampel und `grade4` bleiben diskrete Textstufen.

## Änderungen

`GET /api/board` liefert den gespeicherten Stand. Vor jeder Änderung `revision` lesen und als `baseRevision` verwenden. Beispiel für ein neues Board:

```bash
curl -sS "$API/changes" --json '{
  "baseRevision": 0,
  "mode": "preview",
  "layout": "bottom-up",
  "operations": [
    {"op":"addNode","id":"ziel","text":"Projekt startklar","shape":"roundRect"},
    {"op":"addNode","id":"team","text":"Team steht"},
    {"op":"addNode","id":"plan","text":"Plan steht"},
    {"op":"addEdge","id":"e1","from":"team","to":"ziel"},
    {"op":"addEdge","id":"e2","from":"plan","to":"ziel"}
  ]
}'
```

`preview` liefert `{previewId,baseRevision,board}`. Die Vorschau erscheint gestrichelt im Browser. Übernehmen oder Verwerfen geht dort oder per `POST /api/changes`:

```json
{"mode":"apply","previewId":"ID aus der Antwort","baseRevision":0}
```

```json
{"mode":"discard","previewId":"ID aus der Antwort"}
```

Pro Instanz ist eine Vorschau offen. Jede gespeicherte Änderung macht sie ungültig. `mode:"apply"` (Standard) mit `operations` schreibt direkt. Erfolg liefert das gesamte Board mit genau einer neuen Revision. HTTP 400: Eingabe oder Überdeckung korrigieren. HTTP 409: aktuelle Revision und Konfliktgrund lesen, neu abgleichen. Ungültige Stapel schreiben nichts. Bei externer Dateiänderung zuerst die Browserfunktion „Datei neu laden“ verwenden.

## Operationen

IDs sind eindeutige Zeichenketten. Knoten vor referenzierenden Pfeilen und Gruppen anlegen.

- `addNode`: `id`, optional `text`, `classId`, `shape` (`rect`, `roundRect`, `squareRect`, `hexagon`, `octagon`, `ellipse`, `diamond`, `text`), `fill`, `stroke` (je `#rrggbb`), `maxWidth` (60–2000), `fixed`. `x` und `y` zusammen setzen (linke obere Ecke) oder beide weglassen. Ohne Koordinaten sucht das Board freien Platz, mit 5 px Nachbarabstand und 38 px Ebenenabstand als Ausgangspunkt.
- `addEdge`: `id`, `from`, `to`; optional `text`, `stroke`, `type:"arrow"`, `role` (`primary`, `secondary`, `feedback`), `via` (Liste von `{x,y}`). Ohne Wegpunkte berechnet das Board den Verlauf.
- `update`: `id` und zu ändernde Felder. `remove`: `id` eines Knotens oder Pfeils. Das Löschen eines Knotens entfernt seine Pfeile und verkleinert oder löst seine Gruppe auf.
- `group`: `id`, `nodeIds` (mindestens zwei verschiedene, noch freie Knoten desselben Bereichs), optional `label` für einen gestrichelten Rahmen. `update` mit `id` und `label` benennt ihn um. Ohne Beschriftung bleibt die Gruppe unsichtbar. `moveGroup`: `id`, `dx`, `dy`. `ungroup`: `id`. Im Editor mit Umschalt + Klick auswählen, „Gruppieren“ drücken und den Gruppennamen eingeben.
- `relayout`: ordnet freie, nicht fixierte Knoten neu an. Feste Gruppen bleiben stehen. `columns:true` setzt das Ziel links, sonst oben. Bei frei beweglichen Zielbäumen stehen Geschwister standardmäßig nebeneinander, Eltern mittig zwischen den äußeren Kindern. Auch `role:"secondary"` kann die Quelle samt Teilbaum unter die Zielunterkante verschieben. Das hat Vorrang vor bündigen Ebenen. Bei Kreisen hat die Haupthierarchie Vorrang.

## Ergänzungsbereich und Gruppen

`solution` (Lösung, L) und `annotation` (Annotation, A) sind eigene Knotenklassen. Sie werden bei allen Diagrammtypen unter einer gestrichelten Trennlinie platziert. Jeder Bezug führt von der Ergänzung zu einem Knoten im Hauptdiagramm. Das Board setzt `role:"reference"` automatisch. `type:"arrow"` ist der Standard, `type:"line"` lässt die Pfeilspitze weg. Die gepunkteten Bezüge gehören weder zur Haupthierarchie noch zu den abschaltbaren Querverbindungen.

Beispiel für `Demos/GoalTree.json` mit einer weiteren Gruppe:

```json
[
  {"op":"addNode","id":"s2","classId":"solution","text":"Fachbegriffe gemeinsam prüfen"},
  {"op":"addNode","id":"a2","classId":"annotation","text":"Wer pflegt das Glossar?"},
  {"op":"addEdge","id":"s2-nc1","from":"s2","to":"team:condition1"},
  {"op":"addEdge","id":"a2-nc1","from":"a2","to":"team:condition1","type":"line"},
  {"op":"group","id":"sprache","nodeIds":["s2","a2"],"label":"Gemeinsame Sprache"}
]
```

Dieses Array als `operations` mit aktueller `baseRevision` an `/api/changes` senden. Der Ergänzungsbereich richtet Gruppen und einzelne Boxen automatisch an den Bezugsknoten aus. Im Hauptdiagramm reserviert ein beschrifteter Rahmen Platz um die Mitglieder und weicht bei Platzkonflikten als Einheit aus. Fixierte Mitglieder werden nicht verschoben; bei unlösbarem Konflikt scheitert die Änderung.

## Darstellungsprofile

`GET /api/rules` liefert `treeType`, Anordnung (`arrangement`), Pfeilrichtung (`direction`), Layout, Klassen mit Standardformen und Kopffarben, Nummernkreise und Verbindungszeichen des gespeicherten Profils. Bestehende Dateien ohne Profil melden `treeType:null` und behalten ihre bisherige Darstellung.

`{"op":"setTreeType","treeType":"transitionTree"}` wählt ein Profil ohne Knoten einzufügen. Klassen und Nummernkreise werden ergänzt. Vorhandene Knoten behalten ihre Klasse und Position. Beim Zuweisen einer neuen Klasse wird deren Standardform verwendet, ein explizites `shape` in derselben Operation hat Vorrang. Nach dem Aufbau mit `addNode` und `addEdge` den Stapel mit `{"op":"relayout"}` abschließen.

| `treeType` | `classId` | Darstellung |
|---|---|---|
| `goalTree` | `goal`, `factor`, `condition` | Hierarchie mit optionalen Querverbindungen |
| `currentRealityTree` | `rootCause`, `reality`, `intermediate`, `undesirableEffect` | Mehrere Wirkungen oben, gemeinsame Ursachen unten |
| `futureRealityTree` | `injection`, `reality`, `intermediate`, `desirableEffect`, `negativeEffect`, `countermeasure` | Eingriff und Gegenmaßnahme als Sechsecke |
| `prerequisiteTree` | `target`, `objective`, `obstacle` | `type:"line"` vom Hindernis zum Zwischenziel: Achteck neben Rechteck |
| `transitionTree` | `need`, `reality`, `action`, `result` | Bedarf links, Realität bzw. Ergebnis mittig, Aktion rechts. Das Ergebnis als Quelle des nächsten Schritts wiederverwenden. |

Bei CRT, FRT, PRT und TT hat die Profilanordnung Vorrang vor Zielbaumoptionen wie `columns` oder `compactWidth`. Reguläre Pfeile zu mehreren Zielen bleiben gleichwertig. `role:"feedback"` führt einen Rückweg außen herum, ohne die Ebenen zu bestimmen. Ohne ausdrückliche Markierung übernimmt der kreisschließende Pfeil in Eingabereihenfolge diese Funktion. `secondary` bleibt für optionale Querverbindungen reserviert. Beim Einklappen bleiben alle von offenen Endpunkten erreichbaren Vorgänger erhalten. Unvollständige UND-/ODER-Bündel werden als Ganzes ausgeblendet. Die Profile bewerten keine Aussagen.

## Vorlagen und Kennungen

`GET /api/templates` liefert Schlüssel, Rollen und Verbindungen. `insertTemplate` unterstützt die fünf `treeType`-Schlüssel und setzt das passende Profil. Bei einem anderen aktiven Profil zuerst `setTreeType` verwenden. Optionale Felder: `id` als Präfix, `x`, `y` als Ursprung und `texts` als Aussagen nach Rolle. Beispiel für einen Stapel auf einem **leeren** Board:

```json
{
  "baseRevision":0,
  "mode":"preview",
  "operations":[
    {"op":"insertTemplate","template":"goalTree","id":"swe","texts":{"goal":"Qualitativ hochwertige Softwareentwicklung als Basis für hohen Durchsatz","factor1":"Die gelieferte Software ist änderbar.","factor2":"Die gelieferte Software ist nachhaltig."}},
    {"op":"addLogicGroup","id":"beide","operator":"and","edgeIds":["swe:edge0","swe:edge1"]},
    {"op":"addFootnote","id":"quelle","text":"ZB00005 · Ausschnitt aus dem Zielbaum Softwarequalität"},
    {"op":"addAnnotation","id":"beleg","targetId":"swe:goal","footnoteId":"quelle","anchor":"top"}
  ]
}
```

`addNode` und `update` akzeptieren `classId` (`goal`, `factor`, `condition`), `numberRangeId` (`goal`, `csf`, `nc`) und `number` (Zahl oder `"auto"`). Beim Anlegen mit Klasse ist Automatik voreingestellt. `GET /api/board?label=NC%2001` sucht die formatierte Kennung. Beispieloperationen:

```json
[
  {"op":"setNumberRange","id":"rule","prefix":"REG","digits":3,"step":10,"start":10,"separator":"-"},
  {"op":"setClass","id":"regel","name":"Regel","numberRangeId":"rule","color":"#b3dfcf","symbol":"","showHeader":true},
  {"op":"addNode","id":"r","text":"Regel dokumentiert","classId":"regel","number":42}
]
```

## Anordnung und Ergänzungen

`{"op":"relayout","compactWidth":1314,"upwardSecondary":true}` bevorzugt für Querverbindungen Wege ohne Abwärtsabschnitte. Die Option gilt auch ohne `compactWidth`. Bei Bedarf rückt der Layouter die Quelle mit abhängigen Knoten tiefer. Bei Kreisen, manuellen Wegen oder fixierten Knoten können Rückläufe bleiben. Die Einstellung bleibt bei weiteren Neuanordnungen aktiv, bis `upwardSecondary:false` sie ausschaltet. Im Browser wird das Aufwärtslayout automatisch mit den Querverbindungen ein- und ausgeschaltet. Die Ansicht speichert dabei nichts.

`{"op":"relayout"}` prüft bei der normalen Anordnung frei beweglicher Bäume für Gruppen von 4–16 Blättern mit gemeinsamem Elternknoten auch zwei versetzte Reihen. Das gilt unabhängig von Klasse, Vorlage und ID. Interne Querverbindungen verlaufen möglichst von der unteren zur oberen Reihe. `setSpacing` mit `align:true` schaltet die freiwillige Staffelung aus.

`maxWidth` ist die gewünschte Textbreite. Ein längeres unteilbares Wort verbreitert die Box. Der Umbruch ist nach vorhandenen Bindestrichen möglich; manuelle Zeilenumbrüche bleiben erhalten.

Automatische Anschlüsse verteilen sich pro Seite für Ein- und Ausgänge nach derselben Regel: mittig und mit `min(105, max(0, Seitenlänge − 26) / Anzahl)` Board-Pixeln Abstand. Die Verteilung wird aus den sichtbaren Pfeilen berechnet und nicht als Wegpunkte gespeichert.

`{"op":"relayout","compactWidth":1314}` staffelt bei einem breiten Zielbaum ganze Teilbäume in der Höhe. `compactWidth` ist die verfügbare Fensterbreite als Orientierung für den Umbruch, keine harte Grenze (320–4000 px, nicht mit `columns:true` kombinieren). Das Board merkt sich den Wert: Jedes weitere `relayout` ohne Angabe staffelt wieder mit dieser Breite, bis `compactWidth:false` die Staffelung ausschaltet. `columns:true` setzt sie nur für diesen Lauf aus. Die Staffelung ersetzt die globale Ausrichtung `align`. Die Demo nutzt `levelGap:46` und `x:{"sameGroup":10,"betweenGroups":24,"betweenBranches":64}`. Bearbeiten und Nur lesen verwenden dieselben gespeicherten Koordinaten. API-Änderungen und Vorschauen erscheinen über `/api/events` in beiden Modi, ohne den Modus zu wechseln.

- `setSpacing`: `x` und `y` jeweils mit `sameGroup`, `betweenGroups`, `betweenBranches` (Standard 5, 16, 36). Direkte Felder gelten für beide Achsen. `levelGap` mindestens 16, Standard 38. `align:true` richtet Ebenen bündig aus. Für eine sofortige Neuanordnung `relayout` anhängen.
- `addTensionGroup`: `id`, `nodeIds`, optional `edgeIds`, `strength` (`weak`, `medium`, `strong`). `addLogicGroup`: `id`, `operator` (`and`, `or`) und mindestens zwei verschiedene `edgeIds` zum selben Ziel.
- Freitext: `addNode` mit `shape:"text"`. Linien und Stift: `addStroke` mit `id`, `stroke` (Hexfarbe) und `points` mit mindestens zwei `{x,y}`.
- `addAnnotation`: `id`, `targetId` eines Knotens oder Pfeils, `type` (`text`, `symbol`, `traffic`), `text` oder `value` (`check`, `question`, `warning` bzw. `red`, `yellow`, `green`). Optional `anchor` (`top`, `right`, `bottom`, `left`), `position` auf dem Pfeil (0 bis 1), `dx`, `dy` und `footnoteId`. `addFootnote` mit `id` und `text`. Über `update` und `remove` ändern oder entfernen.
- `POST /api/print-layout` erhält z. B. `{"format":"A4","orientation":"auto","margin":10,"mode":"layout","multiPage":true}`. Formate A0–A5, `portrait`, `landscape` oder `auto`, Rand in mm, `keep` oder `layout`. Die Antwort enthält die abgeleitete Zeichnung mit Wegpunkten, Seiten mit Ausschnitten, `references`, `notes`, `fontPt`, `splitGroups`, `oversized` und `issues`. Das Dokument bleibt unverändert.

## Zielbaum aus Markdown

`node bin/zielbaum.mjs "<Baum>.md" "<Board>.json" [--pruefen] [--anordnen]` arbeitet direkt auf der Board-Datei. Das Markdown ist die Quelle, das Board folgt ihm. Läuft für die Datei bereits ein Server, danach `curl -sS "$API/reload" --json '{}'` aufrufen.

**Gelesen wird** der Übersichtsbaum unter einer Überschrift mit „Der Baum auf einen Blick“, „Der Baum“ oder „Der Tree“. Ein ASCII-Baum wird nicht gelesen.

| Zeile im Markdown | Board |
|---|---|
| `**ZIEL: …**` als Listenpunkt oder `**Ziel: …**` als Absatz | Knoten `GOAL`, Klasse `goal` |
| `**CSF #2 — Name:** Aussage`, ein Zusatz ab „Leitsatz:“ entfällt | Knoten `CSF #2`, Klasse `factor`, Pfeil zum Ziel |
| `NC #107 Text` oder `#107 Text`, eingerückt unter dem Elternknoten | Knoten `NC #107`, Klasse `condition`, Hauptpfeil (`primary`) zum Elternknoten |
| `#10a Text` (Kennung mit Buchstabe) | Knoten `NC #10a` ohne Klasse, die Kennung steht im Text |
| `` `→ #300` ``, `` `* → CSF #1` ``, `*(→ 2, 4)*` (Zahl ohne `#` = CSF) | Querpfeil (`secondary`) vom Knoten zum genannten Ziel |
| `` `* → CSF #1 (#110, #102)` `` | Querpfeile zu den Knoten in der Klammer statt zum CSF |
| `` `← #400` `` | Querpfeil vom genannten Knoten hierher |
| `#201 (aus CSF #2)` (Zweitnennung) | Querpfeil vom Knoten zum Elternknoten dieser Zeile, kein zweiter Knoten |
| `*(→ eigener Zielbaum)*` | Zusatz „(→ eigener Zielbaum)“ am Knotentext |
| `` `⇄ ZB00014#103` ``, `` `[Einflussbereich]` ``, Zeilen ohne Kennung | nicht übernommen |

**Abgleich.** Zum Baum gehören die Knoten `GOAL`, `CSF #…` und `NC #…` sowie die Pfeile zwischen ihnen. Alles andere im Board bleibt unberührt: Ergänzungen mit ihren Bezügen, Gruppen, Notizen, Feststellungen, Lagebild. Ein neues Board erhält das Profil `goalTree` und Kennungen in der Schreibweise des Baums (`CSF #1`, `NC #100`). Neue Knoten und Pfeile tragen den Hausstil: Textbreite 406 für das Ziel, 290 für einen CSF, 146 für eine Bedingung; Boxen weiß mit Rand `#617291`; Hauptpfeile `#506078` durchgezogen, Querpfeile `#a55420` gestrichelt. Beim ersten Aufbau und bei `--anordnen` gelten `levelGap:46`, die Abstände `10/24/64` und die Staffelung `compactWidth:1314` bzw. die im Board gemerkte Breite. Ein späterer Abgleich ändert Stil und Abstände vorhandener Elemente nicht. Ein Pfeilziel, das im Übersichtsbaum fehlt, wird als Warnung ausgegeben und nicht gezeichnet.

**Exit-Codes:** 0 synchron oder geschrieben, 1 Abweichungen bei `--pruefen` (je Zeile eine: „Fehlt im Board“, „Überzählig im Board“, „Text weicht ab“, „Pfeil fehlt“, „Pfeil überzählig“, „Pfeilrolle weicht ab“), 2 Fehler. Verlängert ein neuer Text eine Box bis in ihren Nachbarn, schreibt der Abgleich nichts und verlangt `--anordnen`. Verweist eine Notiz, eine Feststellung oder ein Lagebild auf einen entfallenen Knoten, scheitert der Abgleich ebenfalls; der Verweis ist vorher im Board zu lösen.

## Layout prüfen

`POST /api/review` mit einem vollständigen Board (z. B. `board` einer Vorschau) vermisst den Text und berechnet die Pfeilwege wie im Browser. Alternativ reine Geometrie ohne `version` senden: `nodes` mit `id,x,y,width,height`, optional `edges` mit `id,from,to,via`, `groups` mit `id,nodeIds`. Ohne `via` sind reine Geometriekanten direkt. Beispiel:

```bash
curl -sS "$API/board" | curl -sS "$API/review" --json @-
```

Optional auf oberster Ebene: `"search":{"width":120,"height":60,"anchor":{"x":200,"y":100},"bounds":{"x":0,"y":0,"width":800,"height":600}}`. Anker und Suchbereich beziehen sich auf die linke obere Ecke. `freeRects` enthält bis zu 20 freie Kandidaten nach Abstand zum Anker. Die Suche berücksichtigt Knoten, Strichgrenzen und berechnete Markierungen.

`nodeGaps` und `groupGaps` messen die euklidischen Abstände der jeweiligen Außenrechtecke. Bei Berührung und Überdeckung ist `gap` null. `issues` enthält bei Überdeckung `overlapX` und `overlapY`. `suggestions` einzeln anwenden und neu prüfen. `unresolved` nennt ungelöste Fälle. Prüfung und Suche schreiben nichts. `crossings` nennt pro Schnittpunkt beide Kanten, `point`, `bridgeEdge` und `bridge`. Bei `bridge:false` reicht der Platz für einen lesbaren Bogen nicht. Die Prüfung verwendet die Strecken zwischen den Wegpunkten; abgerundete Ecken und parallele Überlagerungen werden nicht exakt erfasst.

`GET /api/events` liefert als Server-Sent Events den Anfangsstand und folgende Änderungen mit `{board,preview}`. Der Browser verwendet für eigene vollständige Speicherstände `PUT /api/board` mit der aktuellen `revision`. Für gezielte Ergänzungen `POST /api/changes` verwenden.
