# Treeboard · HTTP-API

`npm start -- "Projektstart.json"` öffnet ein Board. „API kopieren“ liefert die Basisadresse inklusive `/api`. Jede Instanz bedient genau eine Datei. Kein Dateipfad im Request. Beispiele für Bash mit `curl`:

```bash
API='http://127.0.0.1:PORT/api' # durch die kopierte Adresse ersetzen
curl -sS "$API"
curl -sS "$API/openapi.json"
curl -sS "$API/board"
```

`GET /api` und `GET /api/` liefern `apiVersion:"1"`, den Link `documentation` zum OpenAPI-3.1-Vertrag und `links` für die wichtigsten Abfragen. Diese Pfade beginnen am Ursprung der aufgerufenen URL, auch im LAN. `GET /api/docs` liefert diese Anleitung. Für alle GET-Routen funktioniert auch HEAD ohne Inhalt. Der `Host` muss mit der aufgerufenen IP-Adresse samt Port übereinstimmen, `Origin` (falls vorhanden) mit dem HTTP-Ursprung. POST und PUT erwarten `Content-Type: application/json`. Fehler liefern `{error,revision?,issues?}`. Bei HTTP 409 das Board neu lesen und den Entwurf vor dem erneuten Senden abgleichen.

**Grenzen:** 1–1.200 Operationen pro Stapel, höchstens 500 Knoten und 600 Kanten. Pro Anfrage 10 MiB (10.485.760 Byte), pro Laufzeitboard 8 MiB (8.388.608 Byte als kompaktes UTF-8-JSON einschließlich Geometrie, reserviert sind 16 Stellen für die Revision). So kann ein gespeichertes Board auch vollständig an `/api/board` und `/api/review` gesendet werden. Beim Öffnen und vor der Vorschau oder Übernahme gilt dasselbe Board-Limit. HTTP 413: Inhalte kürzen, für PUT und Review kompaktes JSON verwenden. Ein kleiner Stapel kann das Board-Limit überschreiten. Die bisherige Datei bleibt erhalten.

## Knoten, Beschreibungen und Tags

```bash
curl -sS "$API/tags"
curl -sS -G "$API/nodes" --data-urlencode 'q=Begriffe'
curl -sS "$API/nodes?tagId=workshop&tagId=risiko&operator=or"
```

`GET /api/tags` liefert `{revision,tags}`. Jeder Tag enthält `id`, `name`, optional `description` sowie die berechnete `usageCount`. `GET /api/nodes` liefert `{revision,nodes}` mit passenden Laufzeitknoten. Beide lesen den gespeicherten Stand einschließlich eingeklappter Äste, unabhängig von offenen Vorschauen und Filtern im Browser. `q` sucht in ID, Kennung, Aussage und Markdown-Quelltext. `tagId` pro gewünschter ID einmal wiederholen. Standard `operator=and` verlangt alle Tags, `or` mindestens einen. Ohne Auswahl entfällt diese Einschränkung. Text und Tags müssen gemeinsam passen. Unbekannte oder doppelte Tag-IDs und andere Operatoren ergeben HTTP 400. `GET /api/board?label=…` liefert weiter eine Liste mit exakter Kennung.

Beispiel für die Vorschau auf einem leeren Board:

```json
{
  "baseRevision":0,
  "mode":"preview",
  "operations":[
    {"op":"setTreeType","treeType":"goalTree"},
    {"op":"addTag","id":"risiko","name":"Risiko","description":"**Offen** bis zur Klärung."},
    {"op":"addNode","id":"ziel","classId":"goal","text":"Abrechnung stimmt"},
    {"op":"addChild","id":"team","parentId":"ziel","edgeId":"team-ziel","text":"Teams verwenden dieselben Begriffe","description":"## Prüfung\n\n- Glossar vergleichen","tagIds":["risiko"]},
    {"op":"addSibling","id":"daten","siblingId":"team","edgeId":"daten-ziel","text":"Daten sind vollständig"}
  ]
}
```

- `tags` am Board und `description` sowie `tagIds` am Knoten sind optional. `addNode`, `addChild`, `addSibling` und `update` akzeptieren die Knotenfelder. Fehlende Felder bei `update` bleiben erhalten. `description:""` und `tagIds:[]` leeren sie. Beschreibungen sind Markdown-Quelltext. Einrückungen und Zeilenumbrüche bleiben erhalten. Die Oberfläche lädt keine externen Inhalte und erlaubt ausschließlich HTTP(S)-Links.
- `addTag` verlangt eine eindeutige ID und einen Namen. Außen stehende Leerzeichen werden entfernt. Leere und doppelte Namen werden abgewiesen, auch bei unterschiedlicher Großschreibung. `{"op":"update","id":"risiko","name":"Offenes Risiko"}` ändert den Namen und erhält die Zuordnungen. Die IDs in `tagIds` müssen je Knoten eindeutig sein und am Stapelende existieren.
- `removeTag` benötigt `id`. Bei Verwendung **zuerst** `/api/tags` lesen und die Anzahl bestätigen lassen. Beispiel bei 18 Zuordnungen und Revision 7: `{"baseRevision":7,"operations":[{"op":"removeTag","id":"risiko","confirmUsage":18}]}`. Auch bei einer Vorschau ist diese Bestätigung erforderlich. Bei 409 die Anzahl neu lesen und erneut bestätigen lassen. Alle Knoten bleiben erhalten. Bei einem vollständigen PUT die Bestätigung als zusätzliches Feld `"confirmTagRemovals":[{"id":"risiko","usageCount":18}]` übergeben und den Tag samt Zuordnungen aus den Daten entfernen. Dieses Feld wird nicht gespeichert.

## Bearbeitungsaktionen

| Aktion im Browser | Operation oder Stapel für `/api/changes` |
|---|---|
| Erste Aussage, Form, Freitext | `addNode` mit eigener `id`, optional Klasse, Form und Gestaltung |
| Kind oder neue Lösung | `addChild` mit `parentId`, neuer Knoten-ID `id`, neuer Pfeil-ID `edgeId` und `text`. Für eine Lösung `classId:"solution"` setzen. |
| Nachbar | `addSibling` mit `siblingId` statt `parentId`. Direkt hinter dem genannten Knoten; ein eindeutiger Elternknoten ist erforderlich. |
| Layer anlegen | Bei vorhandenen Nachfolgern `moveBranchToLayer` mit der `id` der Wurzel. Bei einem Blatt den ersten Inhalt mit `layerParentId` anlegen. |
| Knoten zuordnen, Layer auflösen | `addChild`, `addNode` oder `update` mit `layerParentId`; zum Auflösen `dissolveLayer` mit der `id` der Wurzel |
| Ast löschen | `removeBranch` mit `id`. Erfasst gefaltete Nachfolger, bereinigt Verweise und erhält geteilte Ursachen und anderweitig benötigte Ergänzungen. |
| Knoten bearbeiten, Breite, Farbe, Kennung | `update` mit `id` und geänderten Feldern |
| Verbindung, bestehende Lösung | `addEdge` mit `from` und `to`, bei zusätzlichem Lösungsbezug `role:"reference"` |
| Rolle, Rückkopplung, Beschriftung | `update` am Pfeil, z. B. `role:"feedback"` |
| Reihenfolge, Gruppen | `orderChildren`, `group`, `update` des Gruppenlabels, `ungroup` |
| Profil, Vorlage, Klassen, Nummernkreise | `setTreeType`, `insertTemplate`, `setClass`, `setNumberRange` |
| Anordnen | `setSpacing` und `relayout` im selben Stapel |
| UND/ODER, Spannungsgruppe, Stift und Linie | `addLogicGroup`, `addTensionGroup`, `addStroke`; danach `update` oder `remove` |
| Fußnote, Anmerkung | `addFootnote` und `addAnnotation` mit `footnoteId`, danach `update` oder `remove` |
| Notizen, Befunde | `addNote`, `addFinding`, `reviewFinding`; entfernen mit `remove` |
| Prüfstatus und Prüfhinweis | ein `setCheck` je Knoten |
| Lagebild anlegen, Stichtag ändern, alle Noten zurücksetzen | `addAssessment`, `update` mit `date` bzw. `update` mit `date`, `entries:[]`, `note:""` |
| Einzel- oder Mehrfachbewertung | ein `setAssessmentEntry` je Knoten im selben Stapel |
| Tags verwalten, zuordnen | `addTag`, `update`, `removeTag`; `update` mit `tagIds` am Knoten |
| Rückgängig, Wiederholen | Vorherigen bzw. folgenden Stand mit aktueller `revision` per `PUT /api/board` speichern; zuvor fremde Änderungen prüfen. |

`addChild` und `addSibling` wählen Klasse, Form, Nummer und Verbindung nach den Regeln des Knotendialogs. Optional `classId`, `numberRangeId`, `number` und `suffix` angeben. Ohne Nummer gilt Automatik. Die eigene Note des bisherigen Blatts bleibt erhalten. Zoom, Fokus, Faltung und aktive Filter sind lokale Ansichtsoptionen.

## Layer

`nodes[].layerParentId` ist die ID eines Knotens in derselben Datei. Ohne Zuordnung gehört der Knoten zur Übersicht. Der Layer `X` zeigt genau die Wurzel `id === X` und die Mitglieder mit `layerParentId === X`, vor der lokalen Faltung. Die Wurzel behält ihre eigene Zuordnung zum äußeren Layer. Mit dem ersten Mitglied entsteht ein Layer. Fehlende Ziele, Selbstverweise und Kreise ergeben HTTP 400.

Beispiel für `POST /api/changes` auf einem leeren Board:

```json
{
  "baseRevision": 0,
  "operations": [
    {"op":"setTreeType","treeType":"goalTree"},
    {"op":"addNode","id":"ziel","classId":"goal","text":"Pünktlich liefern"},
    {"op":"addChild","id":"lieferung","parentId":"ziel","edgeId":"lz","text":"Lieferfähigkeit"},
    {"op":"addChild","id":"transport","parentId":"lieferung","layerParentId":"lieferung","edgeId":"tl","text":"Transport"},
    {"op":"addChild","id":"spedition","parentId":"transport","edgeId":"st","text":"Spedition"},
    {"op":"addChild","id":"bestand","parentId":"lieferung","layerParentId":"lieferung","edgeId":"bl","text":"Bestand"},
    {"op":"addChild","id":"menge","parentId":"bestand","layerParentId":"bestand","edgeId":"mb","text":"Verfügbare Menge"}
  ]
}
```

`parentId` bestimmt das Ziel des fachlichen Pfeils. `layerParentId` bestimmt die Ansicht. Im Beispiel erbt `spedition` den Layer `lieferung` von `transport`. `bestand` gehört zum Layer `lieferung` und ist zugleich Wurzel des Layers für `menge`.

- `addChild` übernimmt ohne Angabe den Layer seines Elternknotens, `addSibling` den des Geschwisters. Beim ersten Kind **innerhalb** einer Layer-Wurzel deren ID als `parentId` und `layerParentId` senden. `addNode`, `insertTemplate` und `addStroke` verwenden ohne Angabe die Übersicht.
- `{"op":"update","id":"spedition","layerParentId":"bestand"}` ändert allein die Zugehörigkeit. `null` legt den Knoten zurück in die Übersicht. Ohne das Feld bleibt die Zuordnung erhalten. Linien und Stiftstriche verwenden `strokes[].layerParentId`.
- `{"op":"moveBranchToLayer","id":"transport"}` verschiebt alle eigenen Nachfolger aus demselben Layer einschließlich eingeklappter Äste in den Layer von `transport`. Eingebettete Layer behalten ihre Zuordnungen. Ohne eigene Nachfolger öffnet **Layer anlegen** im Browser zunächst nur die Wurzel und sendet keine Änderung.
- `{"op":"dissolveLayer","id":"bestand"}` setzt alle direkten Mitglieder einschließlich Stiftstrichen in den äußeren Layer. Die Wurzel bleibt erhalten.
- `remove` und `removeBranch` schützen belegte Layer-Wurzeln. `removeBranch` bricht auch ab, wenn der Ast Knoten eines anderen Layers löschen würde. Zum Entfernen einer belegten Wurzel zuerst den Layer auflösen.
- Fehlt beim vollständigen `PUT /api/board` eine bisher belegte Wurzel oder fehlen alle ihre bisherigen direkten Mitglieder, ist eine Bestätigung erforderlich. Beispiel für das Zurücknehmen der letzten beiden Knoten im Beispiel oben: `"confirmLayerRemovals":[{"id":"bestand","memberCount":1}]`. Die Anzahl zählt direkte Knoten und Stiftstriche der aktuellen Revision. Die Bestätigung wird nicht gespeichert. Beim reinen Auflösen bleiben alle Mitglieder in der Datei, dadurch entfällt die Bestätigung.
- `GET /api/board`, `/api/nodes`, Vorschau, Speicherung und Ereignisstrom arbeiten mit allen Layern. Die Grenzen für Knoten, Kanten und Größe gelten pro Datei. Nur die vollständigen Board-Daten an `PUT /api/board` senden. Der aktive Layer gehört zum jeweiligen Browser-Tab.
- `POST /api/print-layout` erhält optional `layerParentId`, etwa `{"layerParentId":"lieferung","mode":"keep"}`. Ohne Angabe oder mit `null` wird die Übersicht gedruckt. Der Browser berücksichtigt zusätzlich die lokale Faltung. Pfeile zwischen Layern bleiben in der Datei; in einer Zeichnung erscheinen nur Pfeile mit zwei sichtbaren Endpunkten.

## LAN-Freigabe

Auf `127.0.0.1` lässt sich eine Freigabe pro Sitzung starten. Danach steht die API zur Board-Bearbeitung auch über die freigegebene Adresse zur Verfügung:

```bash
curl -sS "$API/lan"
curl -sS -X PUT "$API/lan" --json '{"address":"192.168.178.65"}'
curl -sS -X PUT "$API/lan" --json '{"address":null}'
```

`GET` zeigt den Stand, `PUT` mit einer angebotenen Adresse startet die Freigabe, `null` beendet sie samt Live-Verbindungen. Beide liefern `{url,interfaces}`: `url` ist der LAN-Link oder `null`, `interfaces` enthält die verfügbaren privaten IPv4-Adressen als `{name,address}`. Ein Wechsel erfordert vorheriges Beenden. HTTP 400: ungeeignete Adresse. HTTP 409: laufende Freigabe, laufender Wechsel oder belegter LAN-Port.

Beide Adressen nutzen dieselbe Datei, Revision und Vorschau. `GET /api/board` meldet auf beiden `X-Board-Access: write`. Über `/api/events` erscheinen Änderungen und Vorschauen auf allen verbundenen Geräten. Browseranfragen müssen von der jeweils aufgerufenen Adresse stammen. Die Freigabe selbst ändert weder Board-Datei noch Revision. Auch über die LAN-Adresse lässt sie sich beenden.

## Sitzung beenden

`POST /api/shutdown` mit JSON `{}` beendet die Anwendung. Nur die lokale Adresse (`127.0.0.1`) ist zugelassen; dort liefert `GET /api/board` den zusätzlichen Header `X-Board-Local: true`. Über die LAN-Adresse antwortet der Server mit HTTP 403. Bei Erfolg liefert er `{revision}` mit dem letzten gespeicherten Stand, beendet die Ereignisströme und schließt beide Adressen. Das Beenden selbst erhöht die Revision nicht.

Treeboard-Browser verwenden `GET /api/events?browser`. Beim Ereignis `closing` speichern sie offene Änderungen und quittieren über `POST /api/shutdown/ready` mit `{"token":"Kennung aus dem Ereignis","ready":true}` bzw. `false`. Bei einem Fehler, Verbindungsabbruch vor der Quittung oder einer fehlenden Antwort nach zehn Sekunden erhalten die Browser `resume`. Der lokale Aufruf liefert HTTP 409, das Board bleibt geöffnet. API-Clients verwenden `GET /api/events` ohne Quittung und erhalten wie die Browser bei Erfolg das abschließende Ereignis `shutdown`.

## Manueller Prüfmodus

Der Prüfmodus (`/#pruefmodus`) steht für alle Baumtypen zur Verfügung. Die optionale Sammlung `checks` enthält pro Knoten höchstens einen Eintrag mit `targetId`, `status` und optionalem Prüfhinweis `note`. Ohne Eintrag gilt `unchecked`. Eltern übernehmen keinen Status von ihren Kindern. `checks` ist unabhängig von `assessments`, `findings` und der geometrischen Prüfung `/api/review`.

```bash
curl -sS "$API/checks"                # alle Knoten mit ihrem Prüfstand
curl -sS "$API/checks?status=discuss" # nur die gelben Knoten für die KI
```

Die Antwort `{revision,checks,edges}` bezieht sich auf den gespeicherten Stand, einschließlich eingeklappter Knoten. `checks` enthält zusätzlich die aktuelle Aussage `text` und, soweit vorhanden, die Kennung `label`. `edges` enthält alle direkten Verbindungen zu oder von den Treffern mit `id`, `from`, `to`, `type`, `text` und gegebenenfalls `role`. Über `GET /api/board` lassen sich die Aussagen der Nachbarn anhand ihrer IDs nachlesen.

Zulässige Statuswerte: `checked` (grün, geprüft), `discuss` (gelb, mit der KI klären) und `unchecked` (rot, nicht geprüft). Beispiel für `POST /api/changes` mit der `revision` aus der Abfrage als `baseRevision`:

```json
{
  "baseRevision": 7,
  "operations": [
    {"op":"setCheck","targetId":"NC #205","status":"discuss","note":"Gibt es ein Gegenbeispiel?"},
    {"op":"setCheck","targetId":"NC #218","status":"checked"}
  ]
}
```

Ohne `note` bleibt der vorhandene Hinweis erhalten. `note:""` leert ihn. Die Mehrfachauswahl sendet einen Stapel mit einer Operation pro Knoten. Unbekannte Knoten und ungültige Statuswerte führen zu HTTP 400, veraltete Revisionen zu HTTP 409. Beim Löschen des Knotens entfällt sein Prüfstand.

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
- `assessments`: höchstens ein Lagebild je Datei. `date` ist der Stichtag (ISO-Kalendertag). Für einen neuen Stand die Datei kopieren und dort den Stichtag ändern, z. B. `{"op":"update","id":"stand-dez","date":"2027-01-15"}`. Bei Altdaten mit mehreren Ständen je Kopie nur einen Eintrag und die dazugehörigen Notizen behalten.
- **Schulnoten:** `scale` muss `"schulnoten"` sein. Andere Skalen werden auch beim Öffnen einer Datei abgewiesen. `value` ist eine JSON-Zahl von 1 (beste Note) bis 6 (schlechteste Note) in Zehntelschritten, z. B. `"value":2.3`. Fehlende Werte oder `null` bleiben unbewertet. Bewertbar sind Blätter und mit `graded:true` gekennzeichnete innere Knoten. Die Berechnung erfolgt für Hauptbaum und Ergänzungsbäume getrennt.
- **Auswertung:** Die Note eines Astes ist der auf eine Nachkommastelle gerundete Durchschnitt der bewerteten Bedingungen. Der Lageindex ist `20 × (6 − ungerundeter Durchschnitt)`, auf ganze Punkte gerundet. Ab Note 3,5 ist eine Bewertung kritisch. Eine eigene Note am Elternknoten bestimmt dessen angezeigte Note und Lageindex.
- **Einzel- und Mehrfachauswahl:** `{"op":"setAssessmentEntry","targetId":"NC #218","value":2.3,"note":"Begründung"}` setzt eine einzelne Note im vorhandenen Lagebild. `checked` wird der Stichtag. Fehlende `note` erhält die Begründung. `value:null` entspricht der Taste `0`, entfernt die eigene Note und beendet bei Eltern die manuelle Bewertung. Für eine Mehrfachauswahl eine Operation je Knoten im selben Stapel senden. Belege und Wiedervorlagen bleiben erhalten.

## Datei und Laufzeitboard

In der JSON-Datei stehen die Inhalte und Gestaltungsvorgaben: insbesondere die Reihenfolge von `nodes` und `edges`, Rollen, Texte, Formen, Farben, `maxWidth`, Abstände und Layoutoptionen. Der Layouter berechnet die Zeichnung nach jedem Änderungsstapel und beim Öffnen neu. Bei gleicher Eingabe und gleichen Ansichtsoptionen ist sie reproduzierbar.

| Feld | Behandlung |
|---|---|
| `nodes[].x`, `y`, `width`, `height`, `fixed`, `astabstand`, `lesespur` | Beim Öffnen und bei `PUT /api/board` ignoriert. Der nächste Speichervorgang lässt sie weg. |
| `edges[].via`, `d`, `tangente`, `fixed` | Pfeilwege werden für die sichtbaren Knoten berechnet. |
| `groups` | Mitglieder und Beschriftung bleiben erhalten. Der Rahmen ergibt sich aus den Knoten. |
| `strokes[].points` | Gezeichneter Inhalt der Linien und Freihandstriche, bleibt erhalten. |

`GET /api/board`, der Ereignisstrom und Antworten auf Änderungen liefern das Laufzeitboard einschließlich berechneter Knotenpositionen und Maße. `PUT /api/board` akzeptiert auch die reine Dateiform mit aktueller `revision`. Beim Laden einer älteren Datei bleiben Datei und Revision unangetastet.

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

- `addNode`: `id`, optional `text`, `classId`, `shape` (`rect`, `roundRect`, `squareRect`, `hexagon`, `octagon`, `ellipse`, `diamond`, `text`), `fill`, `stroke` (je `#rrggbb`), `maxWidth` (60–2000). Ein altes Zahlenpaar `x`, `y` und `fixed` werden beim Anlegen ignoriert.
- `addEdge`: `id`, `from`, `to`; optional `text`, `stroke`, `type` (`arrow`, `line`, `conflict`) und `role` (`primary`, `secondary`, `reference`, `feedback`). Wegpunkte gibt der Layouter vor.
- Bei `addNode` und `addEdge` fügt das optionale `afterId` den neuen Eintrag direkt hinter dem genannten Knoten bzw. Pfeil ein. Ohne `afterId` wird er angehängt. Eine unbekannte Einfügeposition bricht den Stapel ab.
- `orderChildren`: `id` des Elternknotens und `nodeIds` in der gewünschten Reihenfolge. Mindestens zwei verschiedene Kinder mit je einem `primary`-Pfeil zum Elternknoten. Die Pfeile tauschen ihre Plätze in `edges` und behalten IDs, Gestaltung und Verweise.
- `update`: `id` und zu ändernde Felder. `remove`: `id` eines Knotens oder Pfeils. Das Löschen eines Knotens entfernt seine Pfeile und verkleinert oder löst seine Gruppe auf. Manuelle Positionsänderungen (`x`, `y`, `fixed`, `via`, `moveGroup`) werden mit HTTP 400 abgelehnt.
- `group`: `id`, `nodeIds` (mindestens zwei verschiedene, noch freie Knoten desselben Bereichs), optional `label` für einen gestrichelten Rahmen. `update` mit `id` und `label` benennt ihn um. Ohne Beschriftung bleibt die Gruppe unsichtbar. `ungroup`: `id`. Im Editor mit Umschalt + Klick auswählen, „Gruppieren“ drücken und den Gruppennamen eingeben.
- `relayout`: setzt Layoutoptionen. `columns:true` setzt das Ziel links, sonst oben. Geschwister stehen standardmäßig nebeneinander, Eltern mittig zwischen den äußeren Kindern. Auch `role:"secondary"` kann die Quelle samt Teilbaum unter die Zielunterkante verschieben. Das hat Vorrang vor bündigen Ebenen. Bei Kreisen hat die Haupthierarchie Vorrang.

## Ergänzungsbereich und Gruppen

`solution` (Lösung, L) und `annotation` (Annotation, A) sind eigene Knotenklassen. Sie werden bei allen Diagrammtypen unter einer gestrichelten Trennlinie platziert. Für Pfeile von einer Ergänzung zum Hauptdiagramm setzt das Board `role:"reference"` automatisch. `type:"arrow"` ist der Standard, `type:"line"` lässt die Pfeilspitze weg. Die gepunkteten Bezüge gehören weder zur Hierarchie noch zu den abschaltbaren Querverbindungen.

Zwischen zwei Ergänzungen führt `addEdge` standardmäßig vom Kind (`from`) zum Elternknoten (`to`). Das Board setzt `role:"primary"` und ordnet die Kinder unter ihren Eltern in Pfeilreihenfolge an. Der Elternpfad muss eindeutig und kreisfrei sein. Pfeile aus dem Hauptdiagramm zu einer Ergänzung sind unzulässig.

Für einen zusätzlichen Bezug einer bestehenden Lösung gib `role:"reference"` an. `from` bezeichnet die Lösung oder Unterlösung selbst, `to` einen Knoten im Hauptdiagramm, eine Lösung oder eine Annotation. Der Elternpfeil bleibt erhalten. Selbstbezüge und doppelte Verbindungen zum selben Ziel sind unzulässig. Eine Annotation kann nur als Wurzel auf das Hauptdiagramm verweisen.

Beispiel für `Demos/GoalTree.json` mit einer weiteren Gruppe:

```json
[
  {"op":"addNode","id":"s2","classId":"solution","text":"Fachbegriffe gemeinsam prüfen"},
  {"op":"addNode","id":"a2","classId":"annotation","text":"Wer pflegt das Glossar?"},
  {"op":"addEdge","id":"s2-nc1","from":"s2","to":"team:condition1"},
  {"op":"addEdge","id":"a2-nc1","from":"a2","to":"team:condition1","type":"line"},
  {"op":"addNode","id":"s3","classId":"solution","text":"Glossar im Team anlegen"},
  {"op":"addEdge","id":"s3-s2","from":"s3","to":"s2"},
  {"op":"addEdge","id":"s3-nc2","from":"s3","to":"team:condition2","role":"reference"},
  {"op":"addEdge","id":"s3-a2","from":"s3","to":"a2","role":"reference"},
  {"op":"group","id":"sprache","nodeIds":["s2","a2"],"label":"Gemeinsame Sprache"}
]
```

Dieses Array als `operations` mit aktueller `baseRevision` an `/api/changes` senden. Der Ergänzungsbereich richtet Gruppen und einzelne Boxen automatisch an den Bezugsknoten aus. Im Hauptdiagramm reserviert ein beschrifteter Rahmen Platz um die Mitglieder und weicht bei Platzkonflikten als Einheit aus. Bei unlösbarem Konflikt scheitert die Änderung.

## Darstellungsprofile

`GET /api/rules` liefert `treeType`, Anordnung (`arrangement`), Pfeilrichtung (`direction`), Layout, Klassen mit Standardformen und Kopffarben, Nummernkreise und Verbindungszeichen des gespeicherten Profils. Bestehende Dateien ohne Profil melden `treeType:null` und nutzen die automatische Baumanordnung.

`{"op":"setTreeType","treeType":"transitionTree"}` wählt ein Profil ohne Knoten einzufügen. Klassen und Nummernkreise werden ergänzt. Vorhandene Knoten behalten ihre Klasse und werden nach dem Profil angeordnet. Beim Zuweisen einer neuen Klasse wird deren Standardform verwendet, ein explizites `shape` in derselben Operation hat Vorrang.

| `treeType` | `classId` | Darstellung |
|---|---|---|
| `goalTree` | `goal`, `factor`, `condition` | Hierarchie mit optionalen Querverbindungen |
| `currentRealityTree` | `rootCause`, `reality`, `intermediate`, `undesirableEffect` | Mehrere Wirkungen oben, gemeinsame Ursachen unten |
| `futureRealityTree` | `injection`, `reality`, `intermediate`, `desirableEffect`, `negativeEffect`, `countermeasure` | Eingriff und Gegenmaßnahme als Sechsecke |
| `prerequisiteTree` | `target`, `objective`, `obstacle` | `type:"line"` vom Hindernis zum Zwischenziel: Achteck neben Rechteck |
| `transitionTree` | `need`, `reality`, `action`, `result` | Bedarf links, Realität bzw. Ergebnis mittig, Aktion rechts. Das Ergebnis als Quelle des nächsten Schritts wiederverwenden. |

Bei CRT, FRT, PRT und TT hat die Profilanordnung Vorrang vor Zielbaumoptionen wie `columns` oder `compactWidth`. Reguläre Pfeile zu mehreren Zielen bleiben gleichwertig. `role:"feedback"` führt einen Rückweg außen herum, ohne die Ebenen zu bestimmen. Ohne ausdrückliche Markierung übernimmt der kreisschließende Pfeil in Eingabereihenfolge diese Funktion. `secondary` bleibt für optionale Querverbindungen reserviert. Beim Einklappen bleiben alle von offenen Endpunkten erreichbaren Vorgänger erhalten. Unvollständige UND-/ODER-Bündel werden als Ganzes ausgeblendet. Die Profile bewerten keine Aussagen.

## Vorlagen und Kennungen

`GET /api/templates` liefert Schlüssel, Rollen und Verbindungen. `insertTemplate` unterstützt die fünf `treeType`-Schlüssel und setzt das passende Profil. Bei einem anderen aktiven Profil zuerst `setTreeType` verwenden. Optionale Felder: `id` als Präfix und `texts` als Aussagen nach Rolle. Beispiel für einen Stapel auf einem **leeren** Board:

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

`addNode` und `update` akzeptieren `classId` (`goal`, `factor`, `condition`), `numberRangeId` (`goal`, `csf`, `nc`), `number` (nichtnegative ganze Zahl oder `"auto"`) und optional `suffix` (ein Kleinbuchstabe von `a` bis `z`). Beim Anlegen mit Klasse ist Automatik voreingestellt. Im Goal Tree beginnt der Standardkreis `nc` bei 100. Explizite Nummern etwa aus Importen bleiben erhalten.

- `{"op":"addNode","id":"fortschritt","classId":"condition","number":102,"suffix":"a","text":"Fortschritt sichtbar"}` erzeugt im importierten Zielbaum `NC #102a`. `GET /api/board?label=NC%20%23102a` sucht die formatierte Kennung.
- Eindeutig ist die Kombination aus Nummernkreis, Zahl und Suffix. `102a` und `102b` lassen `102` frei. Die Automatik vergibt nur reine Zahlen und lässt sich nicht mit einem Buchstaben kombinieren.
- `update` mit `suffix:"b"` ändert nur den Buchstaben einer vorhandenen Nummer, `suffix:""` entfernt ihn. Wer `number` explizit angibt, setzt die ganze Nummer neu, ohne `suffix` also eine reine Zahl. Eine reine Textänderung behält die Kennung bei.

Beispiel für einen eigenen Nummernkreis:

```json
[
  {"op":"setNumberRange","id":"rule","prefix":"REG","digits":3,"step":10,"start":10,"separator":"-"},
  {"op":"setClass","id":"regel","name":"Regel","numberRangeId":"rule","color":"#b3dfcf","symbol":"","showHeader":true},
  {"op":"addNode","id":"r","text":"Regel dokumentiert","classId":"regel","number":42}
]
```

## Anordnung und Ergänzungen

`{"op":"relayout","compactWidth":1314,"upwardSecondary":true}` bevorzugt für Querverbindungen Wege ohne Abwärtsabschnitte. Die Option gilt auch ohne `compactWidth`. Bei Bedarf rückt der Layouter die Quelle mit abhängigen Knoten tiefer. Bei Kreisen und gruppierten Knoten können Rückläufe bleiben. Die Einstellung bleibt bei weiteren Neuanordnungen aktiv, bis `upwardSecondary:false` sie ausschaltet. Im Browser wird das Aufwärtslayout automatisch mit den Querverbindungen ein- und ausgeschaltet. Die Ansicht speichert dabei nichts.

Bei der normalen Baumanordnung prüft der Layouter für Gruppen von 4–16 Blättern mit gemeinsamem Elternknoten auch zwei versetzte Reihen. Das gilt unabhängig von Klasse, Vorlage und ID. Interne Querverbindungen verlaufen möglichst von der unteren zur oberen Reihe. `setSpacing` mit `align:true` schaltet die freiwillige Staffelung aus.

`maxWidth` ist die gewünschte Textbreite. Ein längeres unteilbares Wort verbreitert die Box. Der Umbruch ist nach vorhandenen Bindestrichen möglich; manuelle Zeilenumbrüche bleiben erhalten.

Automatische Anschlüsse verteilen sich pro Seite für Ein- und Ausgänge nach derselben Regel: mittig und mit `min(105, max(0, Seitenlänge − 26) / Anzahl)` Board-Pixeln Abstand. Die Verteilung wird aus den sichtbaren Pfeilen berechnet und nicht als Wegpunkte gespeichert.

`{"op":"relayout","compactWidth":1314}` staffelt bei breiten Bäumen ganze Teilbäume in der Höhe. `compactWidth` ist eine Orientierung (320–4000 px), keine Breitenbegrenzung. Die individuellen Textbreiten bleiben erhalten. `compactWidth:false` schaltet die Staffelung aus. Mit `columns:true` pausiert sie, die gemerkte Breite bleibt erhalten. Deshalb bei `columns:true` keine neue Staffelbreite mitgeben. Die kompakte Staffelung hat Vorrang vor `align`, ohne die Vorgabe zu löschen.

- `setSpacing`: `x` und `y` jeweils mit `sameGroup`, `betweenGroups`, `betweenBranches` (Standard 5, 16, 36). Direkte Felder gelten für beide Achsen. `levelGap` mindestens 16, Standard 38. `align:true` richtet Ebenen bündig aus. Die Änderung wirkt sofort.
- `addTensionGroup`: `id`, `nodeIds`, optional `edgeIds`, `strength` (`weak`, `medium`, `strong`). `addLogicGroup`: `id`, `operator` (`and`, `or`) und mindestens zwei verschiedene `edgeIds` zum selben Ziel.
- Freitext: `addNode` mit `shape:"text"`. Linien und Stift: `addStroke` mit `id`, `stroke` (Hexfarbe) und `points` mit mindestens zwei `{x,y}`.
- `addAnnotation`: `id`, `targetId` eines Knotens oder Pfeils, `type` (`text`, `symbol`, `traffic`), `text` oder `value` (`check`, `question`, `warning` bzw. `red`, `yellow`, `green`). Optional `anchor` (`top`, `right`, `bottom`, `left`), `position` auf dem Pfeil (0 bis 1), `dx`, `dy` und `footnoteId`. `addFootnote` mit `id` und `text`. Über `update` und `remove` ändern oder entfernen.
- `POST /api/print-layout` erhält z. B. `{"format":"A4","orientation":"auto","margin":10,"mode":"layout","multiPage":true}`. Formate A0–A5, `portrait`, `landscape` oder `auto`, Rand in mm. `keep` berechnet die Zeichnung mit den Vorgaben des Boards, `layout` vergleicht normale und kompakte Anordnung für das Papier. Die Antwort enthält die Zeichnung mit Wegpunkten, Seiten mit Ausschnitten, `references`, `notes`, `fontPt`, `splitGroups`, `oversized` und `issues`. Der Druck im Browser berücksichtigt zusätzlich die sichtbaren Äste, Faltungen und die aktive Ebene (Lagebild oder Prüfmodus). Minimap und Auswahlrahmen erscheinen nicht im Druck. Die Datei bleibt unverändert.

## Zielbaum aus Markdown

`node bin/zielbaum.mjs "<Baum>.md" "<Board>.json" [--pruefen] [--anordnen]` arbeitet direkt auf der Board-Datei. Das Markdown ist die Quelle, das Board folgt ihm. Läuft für die Datei bereits ein Server, danach `curl -sS "$API/reload" --json '{}'` aufrufen.

**Gelesen wird** der Übersichtsbaum unter einer Überschrift mit „Der Baum auf einen Blick“, „Der Baum“ oder „Der Tree“. Ein ASCII-Baum wird nicht gelesen.

| Zeile im Markdown | Board |
|---|---|
| `**ZIEL: …**` als Listenpunkt oder `**Ziel: …**` als Absatz | Knoten `GOAL`, Klasse `goal` |
| `**CSF #2 — Name:** Aussage`, ein Zusatz ab „Leitsatz:“ entfällt | Knoten `CSF #2`, Klasse `factor`, Pfeil zum Ziel |
| `NC #107 Text` oder `#107 Text`, eingerückt unter dem Elternknoten | Knoten `NC #107`, Klasse `condition`, Hauptpfeil (`primary`) zum Elternknoten |
| `#10a Text` oder `NC #10a Text` | Knoten `NC #10a`, Klasse `condition`, `number:10`, `suffix:"a"`; die Einrückung bestimmt den Elternknoten |
| `` `→ #300` ``, `` `* → CSF #1` ``, `*(→ 2, 4)*` (Zahl ohne `#` = CSF) | Querpfeil (`secondary`) vom Knoten zum genannten Ziel |
| `` `* → CSF #1 (#110, #102)` `` | Querpfeile zu den Knoten in der Klammer statt zum CSF |
| `` `← #400` `` | Querpfeil vom genannten Knoten hierher |
| `#201 (aus CSF #2)` (Zweitnennung) | Querpfeil vom Knoten zum Elternknoten dieser Zeile, kein zweiter Knoten |
| `*(→ eigener Zielbaum)*` | Zusatz „(→ eigener Zielbaum)“ am Knotentext |
| `` `⇄ ZB00014#103` ``, `` `[Einflussbereich]` ``, Zeilen ohne Kennung | nicht übernommen |

**Abgleich.** Zum Baum gehören die Knoten `GOAL`, `CSF #…` und `NC #…` sowie die Pfeile zwischen ihnen. Die Reihenfolge der Geschwister folgt dem Markdown. Dabei behalten vorhandene Pfeile ihre IDs und Notizen. Ergänzungen mit ihren Bezügen, Gruppen, Notizen, Feststellungen und Lagebild bleiben erhalten. Fortbestehende Knoten behalten ihre Beschreibungen und Tag-Zuordnungen. Die Tag-Liste bleibt unverändert.

Bei älteren Importen erkennt `--pruefen` klassenlose Bedingungen mit Buchstabenkennung. Der Abgleich ohne `--pruefen` ergänzt die Klasse und die Nummer am vorhandenen Knoten und übernimmt aus dem Markdown nur die Aussage als Text. Ein bereits vor dem Update laufender Server benötigt einen Neustart, um die neuen Kennungen zu verarbeiten.

Ein ungültiges Suffix am Knoten (z. B. `#102aa`) bricht den Import vor dem Schreiben ab. Ein Querverweis auf `#102aa` wird als fehlendes Ziel gemeldet und führt nicht versehentlich zu `#102a`.

Ein neues Board erhält das Profil `goalTree`, Kennungen in der Schreibweise des Baums (`CSF #1`, `NC #100`), `levelGap:46`, die horizontalen Abstände `10/24/64` und `compactWidth:1314`. Neue Knoten und Pfeile tragen den Hausstil: Textbreite 406 für das Ziel, 290 für einen CSF, 146 für eine Bedingung; Boxen weiß mit Rand `#617291`; Hauptpfeile `#506078` durchgezogen, Querpfeile `#a55420` gestrichelt. Ein späterer Abgleich behält individuelle Gestaltung und Abstände bei. `--anordnen` aktiviert die kompakte Anordnung mit Ziel oben und der gemerkten Breite oder 1314 px. Ein unbekanntes Pfeilziel erzeugt eine Warnung und entfällt.

**Exit-Codes:** 0 synchron oder geschrieben, 1 Abweichungen bei `--pruefen` (eine Zeile pro Abweichung, auch bei geänderter Reihenfolge), 2 Fehler. Verweist eine Notiz, eine Feststellung oder ein Lagebild auf einen entfallenen Knoten, scheitert der Abgleich; der Verweis ist vorher im Board zu lösen.

## Layout prüfen

`POST /api/review` mit einem vollständigen Board (Datei oder Laufzeitboard) ordnet den Baum neu an und berechnet die Pfeilwege. `suggestions` bleibt leer, da das Board keine manuellen Positionskorrekturen annimmt. Alternativ reine Geometrie ohne `version` senden: `nodes` mit `id,x,y,width,height`, optional `edges` mit `id,from,to,via`, `groups` mit `id,nodeIds`. Nur diese Prüfung liefert bei Bedarf Positionsvorschläge. Ohne `via` sind reine Geometriekanten direkt. Beispiel:

```bash
curl -sS "$API/board" | curl -sS "$API/review" --json @-
```

Optional auf oberster Ebene: `"search":{"width":120,"height":60,"anchor":{"x":200,"y":100},"bounds":{"x":0,"y":0,"width":800,"height":600}}`. Anker und Suchbereich beziehen sich auf die linke obere Ecke. `freeRects` enthält bis zu 20 freie Kandidaten nach Abstand zum Anker. Die Suche berücksichtigt Knoten, Strichgrenzen und berechnete Markierungen.

`nodeGaps` und `groupGaps` messen die euklidischen Abstände der jeweiligen Außenrechtecke. Bei Berührung und Überdeckung ist `gap` null. `issues` enthält bei Überdeckung `overlapX` und `overlapY`. `suggestions` einzeln anwenden und neu prüfen. `unresolved` nennt ungelöste Fälle. Prüfung und Suche schreiben nichts. `crossings` nennt pro Schnittpunkt beide Kanten, `point`, `bridgeEdge` und `bridge`. Bei `bridge:false` reicht der Platz für einen lesbaren Bogen nicht. Die Prüfung verwendet die Strecken zwischen den Wegpunkten; abgerundete Ecken und parallele Überlagerungen werden nicht exakt erfasst.

`GET /api/events` liefert als Server-Sent Events den Anfangsstand und folgende Änderungen mit `{board,preview}`. Der Browser verwendet für eigene vollständige Speicherstände `PUT /api/board` mit der aktuellen `revision`. Für gezielte Ergänzungen `POST /api/changes` verwenden.
