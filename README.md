# treeboardA

Treeboard ist ein lokales Werkzeug für Bäume des Logical Thinking Process. Ein Node.js-Prozess öffnet eine JSON-Datei, zeigt den Baum im Browser und stellt eine HTTP-API für die Bearbeitung bereit. Änderungen und Vorschauen erscheinen live im Browser.

## Start

Node.js ab 20.10 und npm werden benötigt. Im Projektverzeichnis:

```sh
npm ci
npm start -- MeinBoard.json
```

Eine fehlende Datei wird angelegt. Der Server lauscht auf `127.0.0.1` und gibt die Adresse aus. Mit `node bin/treeboard.mjs MeinBoard.json --no-browser` startet er ohne Browserfenster. `TREEBOARD_PORT` legt optional den Port fest.

**Nach einem Update:** Wenn sich `package-lock.json` geändert hat, Treeboard beenden, im Projektordner erneut `npm ci` ausführen und Treeboard mit derselben Board-Datei starten. Fehlt `markdown-it`, kann der Browser beim Laden von `/markdown-it.min.js` einen MIME-Typ-Fehler melden. Beschreibungen lassen sich dann weiterhin als Quelltext lesen und bearbeiten.

**Hauptmenü → Sitzung → Beenden** ist über die lokale Adresse verfügbar. Alle verbundenen Treeboard-Browser speichern ausstehende Änderungen. Bei einem Fehler, einem offenen Bearbeitungsdialog oder einer fehlenden Rückmeldung bleibt die Sitzung offen. Nach erfolgreichem Speichern beendet Treeboard die LAN-Freigabe und den Server. Lässt der Browser das Schließen des Tabs nicht zu, erscheint „Treeboard beendet“. `Strg+C` im Terminal stoppt den Prozess direkt.

## Im LAN freigeben

1. Auf dem Rechner, auf dem Treeboard läuft, unter **Hauptmenü → Ausgabe & Freigabe → LAN-Freigabe** das Netzwerk auswählen und **Freigeben** anklicken. Im Editor öffnet das Teilen-Symbol denselben Dialog.
2. **Link kopieren** und auf dem zweiten Rechner öffnen. Alle Geräte im gewählten IPv4-Subnetz können das Board bearbeiten. Änderungen und Vorschauen erscheinen auf beiden Rechnern live.
3. **Freigabe beenden** trennt die LAN-Verbindungen. Das geht von beiden Rechnern aus. Die lokale Sitzung läuft weiter.

Im Hauptmenü schaltet **Bearbeiten-Modus** die direkte Bearbeitung des Baums ein. Im Goal Tree öffnet der **Stift neben Lagebild** den Dialog für den Stichtag. Die Datei liegt weiterhin auf dem Rechner, auf dem Treeboard läuft.

Die Freigabe gilt für den laufenden Prozess. Für einen Neustart mit derselben Adresse die private IPv4-Adresse des Rechners und den Port angeben, zum Beispiel:

```sh
TREEBOARD_PORT=53931 npm start -- MeinBoard.json --lan 192.168.178.65 --no-browser
```

Treeboard gibt die lokale Adresse und den LAN-Link aus. Ohne `--lan` startet es nur lokal. [Schnittstelle zur LAN-Freigabe](Dokumentation/API.md#lan-freigabe)

## Beispiele

Die Beispiele sind bearbeitbar. Für eigene Änderungen am besten zuerst die gewünschte JSON-Datei kopieren.

```sh
npm start -- Demos/GoalTree.json
npm start -- Demos/Layer.json
npm start -- Demos/CurrentRealityTree.json
npm start -- Demos/FutureRealityTree.json
npm start -- Demos/PrerequisiteTree.json
npm start -- Demos/TransitionTree.json
```

Im Editor (`/#editor`) erstellt **Board → Vorlagen** ein bearbeitbares Beispiel. **Board → Darstellungsprofil** wählt den Baumtyp und ordnet die vorhandenen Knoten automatisch an. Über „Klasse und Nummer“ lassen sich die Rollen zuweisen.

| Beispiel | Darstellung |
|---|---|
| Goal Tree | Software sicher ändern: Lagebild, Prüfhinweise und zwei Unterlösungen im Workshop |
| Layer | Lieferfähigkeit und Bestand: drei verschachtelte Ansichten in einer Datei |
| Current Reality Tree | Zwei unerwünschte Wirkungen, eine gemeinsame Ursache und eine Rückkopplung |
| Future Reality Tree | Stufenweise Softwareauslieferung mit Negativast und eigener Wirkung der Gegenmaßnahme |
| Prerequisite Tree | Pilotbetrieb mit zwei Zwischenzielen und einem achteckigen Hindernis |
| Transition Tree | Raumreservierung und Einladung als zwei aufeinanderfolgende Schritte |

**In der Goal-Tree-Demo ausprobieren:**

1. Klicke auf **L 01 – Gemeinsamer Workshop**, um die beiden Unterlösungen ein- und auszuklappen.
2. Schalte im Hauptmenü **Lagebild** ein. Markiere **NC 01 – Fachbegriffe** und **NC 02 – Beispiele** mit `Umschalt`+Klick. Drücke `3`: Beide Noten ändern sich, die unterschiedlichen Begründungen bleiben erhalten.
3. Wechsle zum **Prüfmodus**. Die beiden gelben Knoten stellen Fragen zu Fristende und Erstattung. `GET /api/checks?status=discuss` liefert genau diese Fragen mit den zugehörigen Aussagen.
4. Schalte bei Bedarf die **Minimap** im Hauptmenü ein. Klicke darin auf eine Unterlösung, um sie zu zentrieren. Mit **Beenden** schließt du die lokale Sitzung.

Der [LTP-Praxistest](reports/Treeboard%20im%20LTP%20Praxistest.md) dokumentiert den Ausgangsstand vor der Einführung der Darstellungsprofile.

## Automatische Anordnung

Treeboard speichert den Baum mit Texten, Reihenfolge, Verbindungen und Gestaltungsvorgaben. Der Layouter berechnet daraus Positionen, Abmessungen und Pfeilwege für Editor, Anzeige, Lagebild und Druck. Die gleiche Auswahl an sichtbaren Ästen, Querverbindungen und Begründungen ergibt bei gleichen Vorgaben wieder dieselbe Zeichnung.

- **Bearbeiten:** Nach jeder Änderung ordnet sich der Baum neu an. Die Textbreite lässt sich am Griff oder im Eingabefeld ändern. Knoten und Gruppen haben keine manuell verschiebbaren oder fixierbaren Positionen.
- **Board → Anordnen:** Abstände, Ausrichtung und Staffelung einstellen. Beim Ein- und Ausklappen berechnet Treeboard den sichtbaren Teilbaum neu.
- **Drucken:** „Anordnung beibehalten“ verwendet die Vorgaben der aktuellen Ansicht. „Für Seite anordnen“ vergleicht Anordnungen für das Papier. Beides funktioniert ein- und mehrseitig.
- **Ältere Dateien:** Treeboard ignoriert gespeicherte Positionen und Wegpunkte beim Öffnen. Erst beim nächsten Speichern entfallen diese Felder. Linien und Freihandstriche behalten ihre gezeichneten Punkte.

## Zielbaum aus Markdown

Ein Goal Tree, dessen Markdown-Datei einen Übersichtsbaum als eingerückte Liste führt (Abschnitt „Der Baum auf einen Blick“, „Der Baum“ oder „Der Tree“), wird ohne laufenden Server in eine Board-Datei übernommen:

```sh
node bin/zielbaum.mjs "Goal Tree Thema _v_final.md" "Treeboard Thema.json"
node bin/zielbaum.mjs "Goal Tree Thema _v_final.md" "Treeboard Thema.json" --pruefen
```

Der erste Aufruf baut ein leeres Board auf. Weitere Aufrufe gleichen Knoten, Texte, Pfeile und die Reihenfolge der Geschwister ab. Gestaltung, Ergänzungen, Notizen und Feststellungen bleiben erhalten. `--pruefen` schreibt nichts und endet mit Exit-Code 1, wenn Board und Markdown voneinander abweichen. `--anordnen` aktiviert die kompakte Anordnung mit Ziel oben. Einzelheiten stehen in der [API-Dokumentation](Dokumentation/API.md#zielbaum-aus-markdown).

Auch `#102a` und `#102b` sind vollständige Bedingungen. Bei älteren Importen steht die Kennung noch im Text. Der nächste Abgleich übernimmt sie in die Kopfzeile desselben Knotens. Die technischen IDs und damit auch Pfeile, Prüfhinweise und Bewertungen bleiben erhalten.

## Bedienung

Unter **Hauptmenü → Arbeitsmodus** wählst du einen der vier Modi. Mit den Tastenkürzeln wechselst du direkt am Knoten. Fokus, Zoom, Ausschnitt und eingeklappte Äste bleiben dabei erhalten.

| Modus | Kürzel | Linksklick auf einen Knoten |
|---|---|---|
| Ansicht | `Alt+A` | Ast ein- oder ausklappen, wenn der Knoten Kinder hat |
| Bearbeiten-Modus | `Alt+B` | Knoten zum Bearbeiten auswählen |
| Prüfmodus | `Alt+P` | Prüfstatus und Hinweis öffnen |
| Lagebild | `Alt+Z` (Zustand) | Note und Begründung öffnen |

**Beschreibung lesen:** Ein kleines ⓘ unten rechts im Knoten zeigt an, dass eine Beschreibung vorhanden ist. Halte den Mauszeiger kurz über das Symbol, um die formatierte Beschreibung zu lesen. Für längere Texte kannst du den Mauszeiger in den Tooltip bewegen und dort scrollen. Mit `Esc` oder beim Verlassen schließt er sich. Das funktioniert in allen Modi, im Editor und in der Änderungs- und Druckvorschau. Auf dem Ausdruck und in der Minimap entfällt das Symbol.

**Rechtsklick** auf einen Elternknoten öffnet in jedem Modus das Knotenmenü. Lass die Maustaste los und wähle unter **Ansicht** den Eintrag **Ast einklappen** oder **Ast ausklappen**. Im Bearbeiten-Modus gibt es auch für Blätter ein Menü mit Bearbeitungsaktionen. Mit `↑` und `↓` wählst du einen Eintrag, mit `Enter` führst du ihn aus. `Esc` bringt den Fokus zum Knoten zurück. Ein Klick außerhalb schließt das Menü.

- **Navigation:** Ziehen oder Scrollen verschiebt den Ausschnitt, Strg+Mausrad zoomt. Im Hauptmenü findest du unter **Navigation** die Suche und den Zoom, unter **Darstellung** die Minimap und Querverbindungen und unter **Baumstruktur** das schrittweise Aufdecken.
- **Minimap:** Ist die Zeichnung bei 100 % größer als das Fenster, erscheint unten rechts eine Übersicht. Klicke darin auf das gewünschte Ziel oder ziehe den violetten Ausschnitt. Der Zoom bleibt erhalten. Die Karte folgt Faltungen, Änderungen und Ebenenfarben. Im Menü kannst du sie für diese Ansicht ein- oder ausschalten.
- **Knoten suchen:** Strg+F (Mac: Cmd+F) öffnet die Suche. Sie ist auch im Hauptmenü und im Editor über die Lupe erreichbar. ID, Kennung oder Text aus Aussage oder Beschreibung eingeben, etwa `NC #205`, `nc205` oder `psychologische Sicherheit`. Treffer anklicken oder mit den Pfeiltasten auswählen und mit Enter bestätigen. Treeboard öffnet bei Bedarf den Layer und den Ast und zentriert den Knoten. Esc bricht die Suche ab.
- **Lagebild (nur Goal Tree):** Mit dem Stift neben „Lagebild“ den Stichtag anlegen. Danach ist der Modus verfügbar. `1` bis `6` speichern die Schulnote sofort, `0` setzt sie zurück. Beim Wechsel zu einem anderen Baumtyp bleiben die Bewertungen gespeichert und werden ausgeblendet.
- **Prüfmodus:** In allen Baumtypen im Hauptmenü oder über `/#pruefmodus` öffnen. `1` markiert einen Knoten als geprüft, `2` zur Klärung mit der KI und `0` oder `3` als ungeprüft.
- **Zeichenwerkzeuge:** `/#editor` an die Serveradresse anhängen. Mehrere Knoten mit Umschalt+Klick auswählen, gruppieren und den Gruppennamen eingeben.
- **Automatisieren:** Unter **Schnittstelle** die API-Adresse kopieren. Ein GET auf diese Adresse liefert die Links zum Board und zur OpenAPI-Beschreibung. Die [API-Dokumentation](Dokumentation/API.md) zeigt Beispiele. Bei Vorschlägen für Tags und Beschreibungen zeigt **Details** den bisherigen Inhalt neben dem Änderungsvorschlag.

### Im Baum navigieren

In allen vier Modi gilt dieselbe Steuerung. Mit `Pos1` beginnst du an der Wurzel. Bei jedem Fokuswechsel per Tastatur gleitet der Knoten bei gleichem Zoom in die Fenstermitte. Drückst du gleich weiter, steuert die Ansicht direkt das neue Ziel an. Bei aktivierter Einstellung „Bewegung reduzieren“ erscheint der Knoten sofort in der Mitte.

| Bedienung | Wirkung |
|---|---|
| `←` / `→` | Zum vorherigen oder nächsten Geschwister. Am Rand der Geschwisterreihe bleibt der Fokus stehen. |
| `↑` | Zum direkten Elternknoten. In einem Wirkungsnetz führt der Rückweg über die zuletzt besuchte Wirkung. |
| `↓` | Zum ersten Kind. Ein geschlossener Ast öffnet sich dabei. Auf einem Blatt bleibt der Fokus stehen. |
| `Ende` | Zur rechten Wurzel im Ergänzungsbereich, sonst zum letzten sichtbaren Knoten der Datei. |
| Mittelklick | Nur den Fokus setzen. Ziehen mit der Mitteltaste verschiebt den Ausschnitt. |
| Rechtsklick | Fokus setzen und das Knotenmenü öffnen, wenn Aktionen verfügbar sind. |

Geschwister folgen ihrer sichtbaren Reihenfolge von links nach rechts, auch wenn sie in der Höhe versetzt sind. Bei „Ziel links“ zählt im Hauptbaum die Reihenfolge von oben nach unten. Querverbindungen ändern die Zugehörigkeit zum Ast nicht. Die Wurzeln der Ergänzungsbäume bilden eine eigene Reihe.

### Mit Ziffern bewerten

Im **Lagebild** und im **Prüfmodus** kannst du den Mauszeiger auf einen Knoten oder seine Bewertungsmarke bewegen und direkt eine Ziffer drücken. So kannst du ohne Klick von Knoten zu Knoten gehen. Der Bildausschnitt bleibt dabei stehen.

Die Ziffer gilt zuerst für alle markierten Knoten. Ohne Markierung hat der Knoten mit Tastaturfokus Vorrang. Erst wenn auch kein Knoten den Fokus hat, zählt der Knoten unter dem Mauszeiger. Über einer freien Stelle oder einem Pfeil hat die Ziffer dann keine Wirkung.

### Mehrere Knoten auswählen

Im **Lagebild** und im **Prüfmodus** schaltet `Strg`+Klick (Mac: `⌘`+Klick) oder `Umschalt`+Klick einzelne Knoten zur Auswahl hinzu oder wieder heraus. Violette Rahmen und ein Zähler zeigen die Auswahl. Eine Ziffer gilt für alle markierten Knoten zusammen und speichert sie in einer Revision. Die Auswahl bleibt bestehen. `Esc` oder ein Klick auf eine freie Stelle hebt sie auf. Ein normaler Klick öffnet die Details eines einzelnen Knotens.

### Knoten im Lagebild bewerten

| Taste | Aktion |
|---|---|
| `1` bis `6` (auch Ziffernblock) | Note direkt setzen, vorhandene Begründung behalten |
| `0` (auch Ziffernblock) | Eigene Note zurücksetzen: Elternknoten wieder automatisch bewerten, Blätter auf „Unbewertet“ setzen. Die Begründung bleibt erhalten. |
| `Enter`, Leertaste oder Klick | Note und Begründung bearbeiten, auch mit Zehntelnoten wie `2,3` |
| `Strg+Enter` im Dialog | Speichern und zum Knoten zurückkehren |
| `Strg+Pfeiltaste` im Dialog | Speichern und nach denselben Baumregeln den nächsten Knoten öffnen. Ohne Ziel kehrt der Fokus zum bisherigen Knoten zurück. |
| `Esc` im Dialog | Eingabe verwerfen |

Am Knoten und im Druck steht `2,3` für eine direkt zugewiesene Note, `Ø 2,3` für den Durchschnitt aus den bewerteten Unterknoten und `–` für „Unbewertet“. Im Bewertungsdialog und beim Zeigen auf die Note siehst du die Herkunft auch in Worten.

**Blau bedeutet: Es fehlen noch Noten.** Hat ein bewerteter Knoten mehrere direkte Kinder und fehlt mindestens einem davon die Note, wird seine Fläche blau. Das Blau setzt sich bis zur Wurzel durch, auch über Knoten mit nur einem Kind oder einer eigenen Note. Die Notenmarke behält ihre Ampelfarbe. Knoten ohne Note sind grau.

Beispiel: Bei `3,0` und `–` sind der Elternknoten und alle übergeordneten Knoten blau. Ein daraus abgeleiteter Durchschnitt `Ø 3,0` steht auf einer gelben Marke. Erhält auch das zweite Kind `3,0`, wird die Fläche bei `Ø 3,0` wieder gelb, sofern im übrigen Ast keine Note fehlt.

Eine eigene Note am Elternknoten ersetzt dort den Durchschnitt. Mit `0` oder durch Leeren und Speichern des Notenfelds zeigst du wieder den Durchschnitt an. Die Begründung bleibt erhalten.

### Knoten prüfen und mit der KI hinterfragen

| Taste | Farbe | Bedeutung |
|---|---|---|
| `1` | Grün | Geprüft |
| `2` | Gelb | Mit der KI klären |
| `0` oder `3` | Rot | Nicht geprüft (Ausgangszustand) |

Klick oder `Enter` öffnet den Prüfhinweis. `Strg+Enter` speichert ihn. Die Zifferntasten ändern nur den Status. Jeder Knoten hat einen eigenen Prüfstand, auch Eltern und Ergänzungen. Die Fortschrittsanzeige zählt den gesamten Baum einschließlich eingeklappter Äste. Prüfhinweise erscheinen nur im Prüfmodus und in dessen Druckansicht.

Für eine Besprechung markierst du die Knoten gelb und gibst der KI über **API-Adresse kopieren** die Adresse. Beispielauftrag: „Lies `GET /api/checks?status=discuss` und hinterfrage mit mir die markierten Aussagen anhand der Prüfhinweise. Stelle jeweils eine Frage.“ Die [Prüfabfrage](Dokumentation/API.md#manueller-prüfmodus) liefert auch die direkten Beziehungen. Du entscheidest, wann ein Punkt geklärt ist.

### Layer im Goal Tree

Ein Layer zeigt einen Knoten als Wurzel und alle Knoten, die ihn als **Layer-Parent** haben. Die Übersicht enthält die Knoten ohne Layer-Parent. Die Wurzel bleibt derselbe Knoten: Änderst du innen ihren Text, siehst du die Änderung auch außen.

Öffne zum Ausprobieren [Demos/Layer.json](Demos/Layer.json). Klicke links an **CSF 01 – Lieferfähigkeit** auf das violette Stapelsymbol und dann auf das gleiche Symbol an **NC 101 – Bestand**. Der Pfeil oben links bringt dich zur vorherigen Ansicht zurück. Über den Pfad daneben kannst du direkt zur Übersicht oder zu einem übergeordneten Layer springen. Zoom, Bildausschnitt und Faltung bleiben pro Layer in diesem Tab erhalten.

Im **Bearbeiten-Modus** (`Alt+B`) findest du per Rechtsklick folgende Aktionen:

- **Layer anlegen** öffnet den gewählten Knoten als Wurzel und nimmt alle seine Kinder und deren Nachfolger aus dem aktuellen Layer mit, auch eingeklappte Äste. Bereits verschachtelte Layer bleiben erhalten. Geteilte Lösungen mit weiteren Bezügen bleiben von außen erreichbar.
  Hat der Knoten keine eigenen Nachfolger im aktuellen Layer, siehst du zunächst nur die Wurzel. Mit `C` legst du das erste Kind an. Gehst du vorher zurück, bleibt die Datei unverändert.
- **Bearbeiten → Layer-Parent** verschiebt einen einzelnen Knoten. Die Auswahl **Übersicht** entfernt seine Zuordnung. Seine fachlichen Pfeile bleiben erhalten. Im Beispiel ist die Spedition ein Kind von Transport. Beide gehören zum Layer Lieferfähigkeit.
- **Layer auflösen** verschiebt die direkten Mitglieder eine Stufe nach außen. Alle Knoten bleiben erhalten. Vor dem Löschen einer belegten Layer-Wurzel musst du ihren Layer auflösen.

Neue Kinder, Nachbarn und Lösungen gehören zum geöffneten Layer. Das gilt im Editor (`/#editor`) auch für neue Formen, Vorlagen und Stiftstriche. Dort kannst du den **Layer-Parent** einer Form oder eines Strichs in der Seitenleiste ändern. Das türkisfarbene Pfeilsymbol rechts am Knoten öffnet eine Liste der Verbindungen in andere Layer. Klicke auf einen Eintrag, um zum anderen Knoten zu springen.

**Drucken** verwendet den offenen Layer mit den gerade sichtbaren Ästen. Die Minimap folgt dieser Ansicht. Nummern, Tags, Prüfstände, Lagebild, Verlauf und Revision gelten für die gesamte JSON-Datei. Andere Tabs können gleichzeitig einen anderen Layer anzeigen. [Layer über die API bearbeiten](Dokumentation/API.md#layer)

### Knoten im Bearbeiten-Modus

Knoten anklicken oder mit den Pfeiltasten auswählen. Rechtsklick öffnet das Knotenmenü.

| Bedienung | Taste | Aktion |
|---|---|---|
| Stift oben links | `E` | Text, Knotentyp, Nummernkreis, Nummer, Tags und Beschreibung bearbeiten |
| Plus unten | `C` | Kind mit Verbindung zum gewählten Knoten anlegen |
| Rechtsklick → Nachbarn hinzufügen | `N` | Direkt hinter der Auswahl einen Knoten mit demselben Elternknoten einfügen |
| Kreuz oben rechts | `Entf` | Den Ast einschließlich eingeklappter Nachfolger löschen. Anderweitig verknüpfte Schritte bleiben erhalten. |

`Strg+Enter` speichert aus jedem Feld, im Textfeld genügt `Enter`. `Umschalt+Enter` fügt eine neue Zeile ein, `Esc` bricht ab. Nach jeder Änderung ordnet sich der Baum neu an. Der bearbeitete oder neue Knoten rückt bei gleichem Zoom in die Mitte, nach dem Löschen der Elternknoten. `Strg+Z` macht den gesamten Schritt rückgängig, `Strg+Y` wiederholt ihn.

**Beschreibung:** Im Dialog siehst du die formatierte Beschreibung. Der Stift neben „Beschreibung“ öffnet den Markdown-Quelltext. Hier fügt `Enter` eine Zeile ein, **Vorschau** zeigt die Formatierung. `Strg+Enter` bzw. `Cmd+Enter` speichert den ganzen Dialog. Treeboard verarbeitet Markdown lokal. HTML bleibt Text, Bilder werden nicht geladen, Links öffnen nur HTTP- oder HTTPS-Adressen. Die Beschreibung ändert die Größe der Knoten nicht. Bei einem Konflikt bleibt der Entwurf offen. Kopiere ihn, bevor du den Dialog erneut öffnest.

**Tags:** Unter **Hauptmenü → Tags verwalten** kannst du Tags anlegen, beschreiben, umbenennen und löschen. Die Zahl neben jedem Tag zählt auch eingeklappte Knoten. Nach dem Speichern bist du im Bearbeiten-Modus. Im Knotendialog wählst du über **+ Hinzufügen** mehrere Tags aus. Ein Klick auf das × entfernt die Zuordnung. Das Löschen in der Verwaltung entfernt den Tag von allen Knoten. Prüfe die Anzahl vor dem Bestätigen. Nach dem Schließen der Verwaltung stellt `Strg+Z` den Tag samt Beschreibung und Zuordnungen wieder her.

**Tag-Filter:** Unter **Hauptmenü → Darstellung → Tag-Filter** wählst du die Tags für diesen Tab aus. Bei **UND** müssen alle gewählten Tags passen, bei **ODER** genügt einer. Andere Knoten bleiben mit 50 % Deckkraft bedienbar, auch die Minimap und die Druckansicht zeigen die Hervorhebung. Der Zähler umfasst das ganze Board. Klicke unten links auf den Zähler, um den Filter zu ändern oder zurückzusetzen. Der Filter wird weder gespeichert noch an andere Browser übertragen.

**Nummerierung:** Nur wenn Elternknoten und Kind denselben Knotentyp haben, übernimmt das Kind den Nummernkreis des Elternknotens und erhält die erste freie Nummer oberhalb der Elternnummer. Sind `NC #314` und `NC #315` belegt, schlägt Treeboard unter `NC #313` also `NC #316` vor. Bei anderem Typ gilt der eigene Nummernkreis des Kindes. Für Nachbarn zählt der gemeinsame Elternknoten. Die Aktion steht nur bei einem eindeutigen Elternknoten zur Verfügung.

Du kannst den Vorschlag überschreiben oder das Nummernfeld für die automatische Vergabe leeren. Neue NC-Nummern beginnen bei 100. Ältere kleinere Kennungen bleiben beim Bearbeiten erhalten.

**Nummern mit Buchstaben:** Gib im Feld „Nummer“ beispielsweise `102a` ein. Auf die Zahl darf ein Kleinbuchstabe von `a` bis `z` folgen. `102`, `102a` und `102b` können im selben Nummernkreis je einmal vorkommen, auch über eingeklappte Äste hinweg. Die Automatik vergibt nur reine Zahlen: Ist nur `102a` belegt, bleibt `102` frei. Welche Knoten zusammengehören, bestimmen die Pfeile.

Im Goal Tree erzeugt das Plus am Ziel einen Erfolgsfaktor, darunter eine Bedingung. **Rechtsklick → Lösung hinzufügen** öffnet ein Untermenü mit zwei Möglichkeiten:

- **Neue Lösung** legt eine Lösung unter der gestrichelten Linie an. Im Hauptbaum entsteht ein gepunkteter Bezug zum angeklickten Knoten, unter der Linie eine Unterlösung.
- **Bestehende Lösung** zeigt alle Lösungen des Boards an, auch Schritte in eingeklappten Ästen. Suche nach Text, Kennung oder ID. Ein Klick oder `↑`/`↓` und `Enter` verknüpft den Treffer über einen gepunkteten Bezug mit dem angeklickten Knoten. Bereits verknüpfte Lösungen sind gekennzeichnet. `Esc` bricht ab, `Strg+Z` macht eine Verknüpfung rückgängig.

Beispiel: Der Workshop gehört zur Bedingung „Gemeinsame Fachbegriffe“. Sein Schritt „Erstattung testen“ betrifft außerdem die Bedingung „Beispiele sind geprüft“. Öffne an der zweiten Bedingung **Bestehende Lösung** und wähle den Schritt aus. Er behält seine Kennung, seine Bewertung und seinen Platz im Workshop. Wenn du den Workshop einklappst oder löschst, bleibt der Schritt mit seinen Kindern über die zweite Bedingung erreichbar.

Auch Lösungen und Annotationen können Ziel eines solchen Bezugs sein. Bezüge zählen bei der Bewertung nicht als Kinder. Unter der Linie erzeugt **Plus** oder `C` ein Kind derselben Klasse. Du kannst im Dialog zwischen Lösung und Annotation wechseln. `Entf` löscht den gewählten Knoten und alle ausschließlich von ihm abhängigen Schritte. `Strg+Z` stellt den Ast wieder her.

## Tests

```sh
npm test
npm run test:browser
npm run test:abnahme
```

Die Browserläufe verwenden Playwright mit installiertem Google Chrome. Ein separater Build ist nicht erforderlich. Der zusätzliche Test `npm run test:lan -- 192.168.178.65` gibt ein temporäres Testboard auf einem freien Port frei. Die Beispieladresse durch die private IPv4-Adresse des Testrechners ersetzen.
