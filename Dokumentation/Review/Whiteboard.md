# Treeboard – Spezifikation und Aufgabenliste

**Umsetzungsstand** · 15.12.2026 · [API](../API.md) · [Interaktiver Entwurf](Zielbaum.html) · [Softwarequalität](Softwarequalitaet.png) · [Projektstart](Zielbaum.png)

**Demos:** [Fünf bearbeitbare Beispiele](../../Demos/) liegen im Repository. `npm start -- Demos/GoalTree.json` öffnet den Goal Tree mit Ergänzungsbereich. `/#aufwaerts` zeigt die Übersicht mit Querverbindungen, `/#hierarchie` die Übersicht ohne sie. Die Bearbeitung erfolgt über die API oder `/#editor`.

**Abnahme:** `npm test`, `npm run test:browser` und `npm run test:abnahme` prüfen Rechenbeispiele, echte Dateien, HTTP, Browser und den Ablauf bis zum Neustart. Im Softwarequalitätsbaum kreuzen sich die 57 Hauptpfeile nicht. Mit den zwölf Querverbindungen misst die aufwärts ausgerichtete Ansicht 39 Kreuzungen, davon 6 ohne Brücke. Die Abnahme verwendet eigene Textbreiten und zusätzlich einen Graphen mit 100 Knoten und 120 Kanten.

**Testdaten:** Der [Softwarequalitätsbaum](Softwarequalitaet.daten.js) enthält die Aussagen aus dem Zielbaum ZB00005, Abschnitt „Der Tree“ vom 06.10.2026. Die Tests erzeugen daraus ein eigenes Board mit 58 Knoten und 69 Pfeilen.

**Bearbeitbares Board · Stufe 1:** Ab Node.js 20.10 einmal `npm ci`, dann `npm start -- "Projektstart.json"` im Projektordner. `--no-browser` unterdrückt den Browserstart. Form wählen, auf die Fläche klicken und Text eingeben. Für einen Pfeil Start und Ziel anklicken. Die maximale Textbreite lässt sich rechts an der Form ziehen. Das Board speichert automatisch. `npm test` prüft Modell, CLI und Geometrie, `npm run test:browser` die Bedienung mit lokalem Google Chrome.

**Separater Layoutprototyp:** `node review.mjs` im Projektordner starten und die ausgegebene lokale URL öffnen. „Gesamter Baum“ und unten „Bildschirm“ wählen. „Layout prüfen“ zeigt die Befunde und bietet den Geometriestand als `layout.json` zum Download an. Die Bedienelemente für die sonstige Board-Bearbeitung sind hier noch Attrappen. Änderungen im Entwurf sind flüchtig.

**API im Prototyp:** `curl -H 'Content-Type: application/json' --data-binary @layout.json "$URL/api/review"` mit der ausgegebenen URL ohne abschließenden Schrägstrich. Eingabe: `nodes` mit `id,x,y,width,height` und optional `level,group,branch,fixed`; `edges` mit `id,from,to`, optional `role` und `via` (Liste von `{x,y}`). `columns:true` prüft Abstände vertikal, `align:false` lässt versetzte Fluchten zu. `spacing` enthält die drei Sollwerte der gerade aktiven Achse. `valid` bedeutet keine Boxüberdeckung und kein Pfeil durch eine fremde Box. `warnings` zählt Abstands-, Flucht- und Kreuzungshinweise separat. Der Prüfer untersucht angenäherte Kurvenzüge, meldet den ersten echten Schnitt pro Kantenpaar und begrenzt die Zahl der Korrekturversuche. Parallele Überlagerungen und die tatsächliche Ausführbarkeit eines Brückenbogens prüft er noch nicht.

**Layoutprobe mit Echtdaten:** Der Entwurf startet mit zwölf Knoten aus `ZB00005` (Softwarequalität, `Tree`, v_final vom 06.10.2026). NC #109 und #110 liegen 5 px auseinander, #106 und #109 gehören zu verschiedenen Minigruppen (16 px), #110 und #201 zu verschiedenen CSF-Zweigen (36 px). Die Maßlinien zeigen den erreichten Abstand. Knoten anklicken und oben den Text kürzen oder verlängern: Der Entwurf berechnet Breite, Höhe und Anordnung neu. Änderungen sind nur für diese Ansicht und werden nicht in die Quelle geschrieben.

Die Auswahl bietet auch alle drei Teilbäume und die vollständige Hierarchie (1 Ziel, 3 CSFs, 54 NCs). In der Spaltenansicht sind die zwölf zusätzlichen Querverbindungen violett gestrichelt. „Projektstart“ demonstriert separat Brückenbogen, UND-Ellipse, Fußnote und KI-Vorschlag.

**Erster gemeinsamer Arbeitsablauf:** Ich starte `treeboard "Projektstart.json"`. Eine KI legt aus kurzen Aussagen einen Zielbaum an. Ich verschiebe einen Ast und ändere einen Text. Die KI ergänzt unter diesem Ast eine Bedingung, ohne meine Anordnung zu verlieren. Nach einem Neustart sehe ich denselben Stand.

**Vorschlag für das Review:** Die KI darf freie Plätze nutzen, aber vorhandene Elemente nur auf ausdrücklichen Auftrag verschieben. Wo das nicht geht, zeigt das Board den Konflikt vor dem Speichern. Der Entwurf zeigt diesen Schritt mit einer gestrichelten Vorschau. Die KI ist ein externer API-Client; das Board braucht weder Modellzugang noch Internet.

## Bedienung

Die Standardansicht bündelt Dateiname, Druck, API-Zugang, Lagebild, Zoom, Einpassen, Klappfunktionen und Querverbindungen im Hamburger-Menü. Ziehen oder Scrollen verschiebt den Ausschnitt. Die früheren Bedienhinweise zum Zeichnen gelten für `/#editor`.

Im Beispiel zeigt die KI einen neuen Knoten zunächst als Vorschlag. **Übernehmen** schreibt die gesamte Änderung als einen Schritt, **Verwerfen** entfernt nur die Vorschau. Direkte API-Änderungen bleiben möglich. Ohne Vorschlag entfällt die Leiste unten in der Mitte.

## User Stories und Reihenfolge der Entwicklung

Die Häkchen sind die Aufgabenliste. Von oben nach unten umsetzen, pro Story zuerst die beschriebenen Fälle testen. Abhaken erst nach erfolgreicher Prüfung einschließlich erneutem Laden bei gespeicherten Änderungen. Die Nummern dienen auch als Bezug für Review-Kommentare und Tests.

### 1 · Vom Dateipfad zur ersten bearbeitbaren Zeichnung

- [x] **S01 · Datei starten.** Als Nutzer möchte ich einen Pfad übergeben, damit ich meine Boards neben meinen Notizen ablegen kann.
  - **Gegeben** ein vorhandener Ordner und ein neuer Dateiname mit Leerzeichen, **wenn** ich den Befehl starte, **dann** entsteht ein leeres Board, das Terminal zeigt die lokale URL und der Browser öffnet sie. `--no-browser` unterdrückt das Öffnen.
  - **Gegeben** eine existierende Datei, **wenn** ich sie öffne, **dann** lädt ihr Inhalt. Bei ungültigem Format, unbekannter Version oder fehlenden Rechten endet der Start mit verständlicher Fehlermeldung und unveränderter Datei.
- [x] **S02 · Inhalte zeichnen.** Als Moderator möchte ich Aussagen skizzieren und verbinden, damit die Diskussion direkt auf der Fläche stattfindet.
  - **Gegeben** zwei Aussagen, **wenn** ich Rechteck, Ellipse oder Raute wähle, Text mit Umlauten eingebe, Füllung und Kontur ändere und beide mit einem beschrifteten Pfeil verbinde, **dann** sind Formen, Umbrüche, Farben, Richtung und Beschriftung nach dem Neustart erhalten.
  - **Gegeben** eine neue Textbox, **wenn** ich Text eingebe, ersetze oder kürze, **dann** wachsen und schrumpfen Breite und Höhe automatisch mit den gemessenen Schriftmaßen und dem Innenabstand. Kurze Texte bleiben einzeilig. Ab der konfigurierbaren Maximalbreite (Vorschlag: 280 Board-Einheiten) bricht der Text an Wortgrenzen um; auch lange Einzelwörter bleiben innerhalb der Box. Manuelle Zeilenumbrüche bleiben erhalten.
  - **Gegeben** dieselbe Aussage über UI oder API, **wenn** die Größe berechnet wird, **dann** passen alle Zeilen samt Symbolen in die jeweilige Form, auch bei Ellipse und Raute. Beim Skalieren legt der Nutzer die maximale Breite fest; die Höhe folgt weiterhin dem Text. Änderungen aktualisieren Kanten, Annotationen und Platzprüfung. Bestehende Nachbarn bleiben stehen; neue Überschneidungen werden angezeigt.
- [x] **S03 · Anordnen.** Als Moderator möchte ich Knoten verschieben und die Ansicht wechseln, damit auch größere Bäume bearbeitbar bleiben.
  - **Gegeben** zwei verbundene Knoten, **wenn** ich einen verschiebe oder skaliere, **dann** bleiben die Linien an den jeweiligen Formrändern. Mausrad zoomt am Zeiger, Leertaste plus Ziehen verschiebt die Ansicht, Einpassen zeigt das ganze Diagramm. Die Ansicht ändert keine Dokumentkoordinaten.
  - **Gegeben** zwei verbundene Knoten und ein freier Umweg, **wenn** ich eine dritte Box in den Pfeilverlauf schiebe, **dann** weicht der Pfeil der Box samt Text in einer fließenden Kurve ohne Knicke aus. Die Pfeilspitze folgt der Kurvenrichtung. Entferne ich die Box, verkürzt sich die Verbindung wieder.
- [x] **S04 · Sicher korrigieren.** Als Nutzer möchte ich Änderungen zurücknehmen können, ohne einen Zwischenstand zu verlieren.
  - **Gegeben** ein Knoten mit zwei Kanten, **wenn** ich ihn lösche, **dann** verschwinden beide Kanten mit ihm. Rückgängig stellt alle drei Elemente wieder her, Wiederholen löscht sie erneut. Eine Ziehbewegung zählt als ein Schritt.
  - **Gegeben** eine Schreibstörung, **wenn** automatisches Speichern scheitert, **dann** bleibt die letzte gültige Datei lesbar, der Entwurf bleibt im Browser und die UI bietet einen erneuten Versuch an. „Gespeichert“ erscheint erst nach erfolgreichem Schreiben.

### 2 · Mensch und KI arbeiten auf demselben Stand

**Ausprobieren:** „API kopieren“ und den [Beispielaufruf](../API.md) mit `mode: "preview"` senden. Für eine feste Gruppe im Browser weitere Formen mit Umschalt + Klick auswählen.

- [x] **S05 · Diagramm in einem Aufruf erzeugen.** Als KI-Client möchte ich Knoten über stabile IDs und Kanten über Endpunkte beschreiben, damit ich keine Pixel berechnen muss.
  - **Gegeben** ein leeres Board, **wenn** ich das Beispiel unten sende, **dann** sehe ich ohne Reload drei Knoten, zwei Pfeile und die neue Revision. Die Antwort enthält die vergebenen Positionen. Manuelle Koordinaten haben Vorrang.
  - **Gegeben** eine doppelte ID oder ein fehlendes Kantenziel im Stapel, **wenn** ich ihn sende, **dann** nennt die Antwort die fehlerhafte Operation und die ID; kein Teil wird geschrieben.
- [x] **S06 · Änderungen zusammenführen.** Als Nutzer möchte ich meine Korrekturen behalten, auch wenn die KI noch mit einem älteren Stand arbeitet.
  - **Gegeben** die KI liest Revision 7, **wenn** ich einen Text in Revision 8 ändere und die KI auf Basis von 7 schreibt, **dann** erhält sie HTTP 409 und die aktuelle Revision. Nach erneutem Lesen kann sie gezielt ergänzen. Auch ein veralteter Browser darf keine Änderung überschreiben.
  - **Gegeben** ein externer Eingriff in die Datei, **wenn** das Board erneut speichern will, **dann** stoppt es vor dem Überschreiben und bietet Neuladen oder Sichern des eigenen Entwurfs als Kopie an.
- [x] **S07 · Gruppen bewegen.** Als Moderator möchte ich einen Ast als Einheit verschieben, damit sein innerer Aufbau erhalten bleibt.
  - **Gegeben** drei gruppierte Knoten, **wenn** ich die Gruppe um 80 Einheiten nach rechts bewege, **dann** wandern alle drei um 80, die übrigen um 0. Ausgehende Kanten folgen. Auflösen erhält die Positionen. Erste Version: ein Knoten gehört höchstens einer Gruppe an.
- [x] **S08 · Freiraum messen.** Als KI-Client möchte ich Abstände, Überlappungen und freie Plätze abfragen, damit ich gezielt ergänzen kann.
  - **Gegeben** zwei gleich hohe Boxen mit überlappenden Y-Bereichen und X-Bereichen 0–100 und 124–224, **wenn** ich prüfe, **dann** beträgt die Lücke 24. Bei Beginn 90 statt 124 beträgt die Überdeckung 10; bei 100 berühren sie sich ohne Überdeckung.
  - **Gegeben** zwei Gruppen, **wenn** ich prüfe, **dann** erhalte ich die Abstände ihrer umschließenden Rechtecke getrennt von tatsächlichen Knotenüberschneidungen. Gruppenmitglieder zählen nicht als Hindernisse ihrer eigenen Gruppe.
  - **Gegeben** eine gewünschte Größe, ein Anker und ein Suchbereich, **wenn** ich einen Platz anfrage, **dann** erhalte ich passende Rechtecke nach Nähe sortiert oder eine leere Liste. Die Abfrage verändert die Datei nicht.
- [x] **S09 · Layout vorschlagen.** Als Moderator möchte ich Anordnungen vorab sehen, damit eine Ergänzung mein Diagramm nicht umräumt.
  - **Gegeben** ein belegter Wunschplatz, **wenn** die KI automatisch ergänzt, **dann** sucht sie über die API die nächste freie Position nach den magnetischen Zielabständen aus S20. Bei fest vorgegebenen Konfliktpositionen meldet die API betroffene IDs statt still zu verschieben.
  - **Gegeben** eine Vorschau, **wenn** ich verwerfe, **dann** bleiben Datei und Revision gleich. Übernehmen erzeugt genau eine rückgängig machbare Revision. Eine inzwischen veraltete Vorschau muss neu berechnet werden.
  - **Gegeben** ein dichtes Diagramm, **wenn** ich die Prüfung starte, **dann** werden Kanten durch fremde Knoten und Kreuzungen von Kanten getrennt gemeldet. Gemeinsame Endpunkte zählen nicht als Kreuzung. Vollständiges Neuanordnen ist ein eigener Befehl; fixierte Knoten bleiben stehen.
  - **Gegeben** eine neue Querverbindung, **wenn** mehrere Wege um die Knoten und ihre Texte frei sind, **dann** bevorzugt die automatische Wegsuche den Weg mit weniger Kreuzungen. Bei gleicher Kreuzungszahl bevorzugt sie kurze, fließende Wege. Bestehende Knoten bleiben stehen.
  - **Gegeben** eine verbleibende Kreuzung, **wenn** die Verbinder gezeichnet werden, **dann** springt genau einer mit einem kleinen, freigestellten Bogen über den anderen. Im [Entwurf](Zielbaum.png) überspringt „Rollen geklärt → Plan steht“ den Pfeil „Teammitglieder benannt → Team steht“. Die Kreuzung erzeugt weder einen Knoten noch eine Abzweigung.
  - **Gegeben** mehrere Kreuzungen auf demselben Verbinder, **wenn** ich einen Knoten verschiebe, **dann** werden die Bögen an den aktuellen Schnittpunkten neu berechnet. Entfallene Kreuzungen verlieren ihren Bogen. Die API nennt in `crossings` beide Kanten-IDs, Schnittpunkt und überspringende Kante. Fehlt der Platz für einen lesbaren Bogen, meldet sie die Stelle als ungelöst.

### 3 · Denkwerkzeuge und freies Zeichnen

- [x] **S10 · Vorlagen nutzen.** Als Moderator möchte ich dieselben Vorlagen im Menü und über die API starten, damit die KI fachliche Rollen statt Formen angeben kann.
  - **Gegeben** eine der folgenden Vorlagen, **wenn** ich sie einfüge, **dann** entstehen einzeln bearbeitbare, verknüpfte Knoten mit eindeutigen IDs und Rollen. Erneutes Einfügen überschreibt nichts. Die Pfeilrichtung ist je Vorlage festgelegt.

  | Vorlage | Prüffall |
  |---|---|
  | Goal Tree | Ziel oben, darunter kritische Erfolgsfaktoren und notwendige Bedingungen. Pfeile von der Bedingung zum Erfolgsfaktor und weiter zum Ziel; Querverbindungen möglich. |
  | Future Reality Tree | Intervention → Zwischenwirkung → gewünschte Wirkung; negativer Ast und Gegenmaßnahme unterscheidbar. Zwei gemeinsam notwendige Ursachen laufen über einen UND-Knoten. |

- [x] **S11 · Frei kommentieren.** Als Teilnehmer möchte ich auf der Fläche schreiben und zeichnen, damit unfertige Ideen neben dem Diagramm Platz haben.
  - **Gegeben** eine Zeichnung, **wenn** ich Freitext, eine Linie und einen Stiftstrich ergänze, **dann** kann ich sie einzeln auswählen, verschieben, löschen und nach Neustart weiterbearbeiten. Die Platzsuche berücksichtigt ihre Grenzen.
### 4 · Erläutern und drucken

[A4 hoch – gestaffelte Äste](Hochformat.svg) · [A4 quer – nebeneinanderliegende Äste](Druckansicht.png)

- [x] **S13 · Annotationen und Symbole.** Als Moderator möchte ich an Boxen und Pfeilen Wörter, kurze Sätze und Symbole anbringen, damit Status und Bedeutung der Beziehungen sichtbar sind.
  - **Gegeben** eine ausgewählte Box oder Kante, **wenn** ich über „Anmerkung“ Text, Ampel oder Symbol (Haken, Fragezeichen, Warnzeichen) hinzufüge, **dann** kann ich mehrere davon unabhängig platzieren, ändern und entfernen. Die Ampel kann Rot, Gelb oder Grün zeigen und bleibt durch die Position des aktiven Lichts im Schwarz-Weiß-Druck verständlich.
  - **Gegeben** eine Anmerkung, **wenn** sich Boxgröße oder Pfeilverlauf ändern, **dann** bleibt sie an der gewählten Boxseite oder relativen Stelle entlang der Kurve verankert. Text steht aufrecht und bricht bei Bedarf um. Automatische Platzierung hält Pfeilspitzen, Brückenbögen, Boxen und andere Texte frei; nicht lösbare Konflikte meldet die Layoutprüfung.
- [x] **S14 · Fußnoten.** Als Autor möchte ich längere Erläuterungen über Sternverweise auslagern, damit der Graph übersichtlich bleibt.
  - **Gegeben** eine Box und ein Pfeil, **wenn** ich beiden dieselbe Fußnote zuweise, **dann** zeigen beide `*` und im Verzeichnis steht genau ein Eintrag. Weitere Fußnoten erhalten `**`, `***` usw. Ein Klick auf den Verweis öffnet den Eintrag, vom Eintrag aus sind alle Verweisstellen erreichbar.
  - **Gegeben** mehrere Referenzen, **wenn** ich eine entferne, **dann** bleiben gemeinsam verwendete Einträge erhalten. Beim letzten Verweis entfällt der Eintrag im Verzeichnis. Die Zeichen werden in Anlagefolge lückenlos neu vergeben, die Zuordnung über IDs bleibt erhalten. Rückgängig stellt die Bezüge wieder her.
- [x] **S15 · Druckoptimierung.** Als Moderator möchte ich vor dem Drucken eine maßstabsgetreue Vorschau sehen, damit die Zeichnung auf dem gewählten Papier lesbar ist.
  - **Gegeben** das Beispielboard, **wenn** ich „Drucken“ öffne, **dann** zeigt die Vorschau das gesamte gespeicherte Diagramm einschließlich Anmerkungen und Fußnoten auf weißem Grund, unabhängig von Zoom und Ausschnitt. Werkzeuge, Raster, Auswahl und offene KI-Vorschläge fehlen. Der Browser kann dieselbe Ansicht drucken oder als PDF speichern.
  - **Gegeben** A4, **wenn** ich Hoch- oder Querformat auswähle, **dann** wird das Layout für die nutzbare Fläche nach Abzug der einstellbaren Ränder und des Fußnotenbereichs neu berechnet. „Automatisch“ vergleicht beide Ausrichtungen und empfiehlt die besser lesbare. Eine manuelle Wahl bleibt verbindlich. Bei weniger als 9 pt Textgröße warnt die Vorschau und bietet mehrseitigen Druck an.
  - **Ausbau:** A0 bis A5 mit denselben Layoutregeln in beiden Ausrichtungen. Papiermaße und Ränder sind Eingaben der Berechnung, keine fest eingebauten A4-Koordinaten.
  - **Gegeben** ein großer Graph, **wenn** ich mehrseitig drucke, **dann** bleiben Boxen und Beschriftungen nach Möglichkeit ungeteilt, fortgesetzte Pfeile erhalten passende Seitenverweise und das Fußnotenverzeichnis folgt am Ende. Nicht passende Einzelelemente werden vor dem Druck benannt. Das Drucklayout verändert weder Board-Koordinaten noch Revision.

- [x] **S16 · Spannungsgruppen.** Als Autor möchte ich festlegen, welche Aussagen und Verbindungen räumlich zusammengehören, damit der Graph sich an das Seitenformat anpasst, ohne seinen Zusammenhang zu verlieren.
  - **Gegeben** ein Zielbaum, **wenn** ich „Für Seite anordnen“ wähle, **dann** bilden die Erfolgsfaktoren mit ihren jeweiligen Bedingungen und Verbindungspfeilen zunächst eigene Spannungsgruppen. Eine Querverbindung zwischen Ästen führt die Gruppen nicht automatisch zusammen. Bei freien Graphen schlägt die Anwendung Gruppen anhand der Verbindungen vor.
  - **Gegeben** die vorgeschlagenen Gruppen, **wenn** ich im Board oder per API Mitglieder und Bindungsstärke (schwach, mittel, stark) ändere, **dann** bevorzugt das Layout bei stärkerer Bindung kürzere Wege innerhalb der Gruppe. Eine Spannungsgruppe erlaubt Verschiebungen ihrer Mitglieder zueinander. Eine feste Gruppe aus S07 behält ihre innere Geometrie.
  - **Gegeben** das Beispiel, **wenn** ich von A4 quer auf A4 hoch wechsle, **dann** dürfen die drei Äste höher oder tiefer und seitlich versetzt stehen. „Team steht“ bleibt nahe bei „Rollen geklärt“ und „Teammitglieder benannt“, obwohl „Rollen geklärt“ zusätzlich mit „Plan steht“ verbunden ist. Pfeilrichtung und Zuordnung aller Beschriftungen bleiben erhalten.
  - **Priorität:** Fixierungen, lesbarer Text, freie Boxen und korrekte Verbindungen haben Vorrang. Unter passenden Varianten zuerst Gruppentrennungen über Seiten hinweg vermeiden, dann Kreuzungen und gewichtete Weglängen reduzieren. Passt eine Gruppe nicht auf eine Seite, zeigt die Vorschau den nötigen Umbruch an.
  - **Gegeben** ein manuell angeordnetes Board, **wenn** ich zwischen „Anordnung beibehalten“ und „Für Seite anordnen“ wechsle, **dann** kann ich beide Ergebnisse vergleichen. Weder Vorschau noch Druck verschieben Elemente in der Quelldatei. Gleiche Eingaben ergeben dieselbe Anordnung.
  - **API-Vorschlag:** `tensionGroups` mit `id`, `nodeIds`, `edgeIds` und `strength` speichern. `POST /api/print-layout` nimmt Format, Ausrichtung, Ränder und Layoutmodus entgegen und liefert pro Seite Positionen, Kurven, Schriftgrößen, getrennte Gruppen und ungelöste Konflikte ohne Schreibzugriff.

- [x] **S17 · Logische Pfeilgruppen.** Als Autor möchte ich mehrere Pfeile mit einer gemeinsamen Ellipse umschließen und als UND oder ODER kennzeichnen, damit erkennbar ist, welche Bedingungen zusammen oder alternativ gelten.
  - **Gegeben** mindestens zwei ausgewählte Pfeile zum selben Ziel, **wenn** ich „UND“ wähle, **dann** umschließt eine beschriftete Ellipse die Pfeilschäfte nahe dem Ziel. Alle Pfeilspitzen bleiben sichtbar. Im Beispiel braucht „Plan steht“ sowohl „Umfang abgestimmt“ als auch „Meilensteine festgelegt“.
  - **Gegeben** „Bahn gebucht“ und „Fahrgemeinschaft bestätigt“ → „Anreise gesichert“, **wenn** ich „ODER“ wähle, **dann** zeigt die Ellipse ODER: Mindestens eine Bedingung genügt, beide sind erlaubt. Ohne explizite Verknüpfung bleiben Pfeile einzeln. Eine Spannungsgruppe legt keine logische Beziehung fest.
  - **Gegeben** eine logische Gruppe, **wenn** sich die Anordnung ändert, **dann** folgt die Ellipse ihren Pfeilen auch im Druck. Fremde Pfeile, Beschriftungen und Brücken bleiben außerhalb. Die gewollten Kontakte mit dem Ellipsenrand zählen nicht als Kollisionen. Falls nötig werden die Pfeile dafür lokal gebündelt.
  - **Gegeben** eine Ellipse, **wenn** ich den Operator wechsle oder die Gruppe auflöse, **dann** bleiben alle Pfeile und Knoten erhalten. Nach Entfernen eines Pfeils mit nur noch einem verbleibenden Mitglied entfällt die Ellipse.
  - **API:** `logicGroups` speichern stabile ID, `operator` (`and`/`or`) und `edgeIds`. Beispiel: `{"op":"addLogicGroup","id":"anreise","operator":"or","edgeIds":["bahn","auto"]}`. Fehlende, doppelte oder weniger als zwei verschiedene Kanten sowie verschiedene Zielknoten werden vor dem Schreiben abgewiesen. Nach erneutem Laden sind Operator und Mitglieder unverändert.

- [x] **S18 · Klassen und Nummernkreise.** Als Autor möchte ich Aussagen über ihre Klasse und eine kurze Nummer ansprechen, damit Mensch und KI beim Umbau dieselbe Aussage wiederfinden.
  - **Gegeben** die Zielbaum-Vorlage, **wenn** ich Knoten anlege, **dann** stehen Klassenname und Kennung in einer farbigen Kopfzeile über dem Text. Standardnummernkreise: `GOAL` für Goal (Ziel), `CSF` für Critical Success Factor (kritischer Erfolgsfaktor), `NC` für Necessary Condition (notwendige Bedingung). Beispiel: `GOAL 01`, `CSF 01`, `NC 01`. Die Kurzformen „Erfolgsfaktor“ und „Bedingung“ sparen Platz. Farben kennzeichnen Klassen, nicht Äste.
  - **Gegeben** `NC 01` und `NC 02`, **wenn** ich `NC 01` lösche, das Board neu öffne und automatisch eine Bedingung anlege, **dann** erhält sie `NC 03`. Verschieben, Drucken, Umbenennen und Layoutwechsel ändern keine Nummer. Eine verworfene Vorschau verbraucht keine Nummer.
  - **Gegeben** ein Klassenwechsel, **wenn** ich aus `NC 02` einen Erfolgsfaktor mache, **dann** kann ich eine CSF-Nummer vorgeben oder automatisch ziehen. Seine technische ID, Verbindungen und Annotationen bleiben gleich. Rückgängig stellt die alte Kennung wieder her.
  - **Gegeben** eine eigene Klasse, **wenn** ich Name, eindeutiges Kürzel, Startnummer, Farbe, Standardsymbol oder Sichtbarkeit der Kopfzeile ändere, **dann** wird der Stil auf alle Mitglieder angewendet. Explizite Einzelstile bleiben erhalten. Die Klasse ist unabhängig von Form, Spannungsgruppe und Pfeillogik.
  - **API:** Jede Klasse unter `classes` verweist über `numberRangeId` auf ihren Standardnummernkreis. Die API liefert Klasse, Nummernkreis, Nummer, formatierte Kennung und technische ID zurück und erlaubt die Suche nach Kennung.
  - **Gestaltungsvorbild:** [Flying Logic – Klassen](https://docs.flyinglogic.com/user-guide/domains.html) und [Goal Tree mit drei Klassen](https://flyinglogic.com/1442/how-to-create-a-goal-tree-with-flying-logic). Die getrennten Nummernkreise sind eine eigene Festlegung für Treeboard.

- [x] **S19 · Nummern konfigurieren und vergeben.** Als Autor oder KI-Client möchte ich bestehende Kennungen übernehmen und für neue Knoten automatisch eine freie Nummer ziehen können.
  - **Konfiguration:** In „Nummernkreise“ und per `setNumberRange` lassen sich je Board Kürzel, Trennzeichen, Mindeststellen, Startwert und Schrittweite einstellen. Beispiel: `{"op":"setNumberRange","id":"nc","prefix":"NC","separator":"-","digits":3,"start":10,"step":10}` erzeugt `NC-010`, `NC-020` usw. Die Zielbaum-Defaults sind Leerzeichen, zwei Mindeststellen, Start 1 und Schritt 1. Mehr Stellen werden nicht abgeschnitten.
  - **UI:** Beim Anlegen und später über die Kopfzeile stehen dieselben Optionen zur Verfügung: Nummernkreis auswählen, „Automatisch“ mit Vorschau der nächsten freien Kennung oder „Manuell“ mit Zahlenfeld. Eine explizite freie Nummer darf auch außerhalb der Schrittfolge liegen. Ein Wechsel der Formatierung ändert die Darstellung, nicht die gespeicherten Zahlen.
  - **API:** `{"op":"addNode","id":"rollen","classId":"condition","numberRangeId":"nc","number":42,"text":"Rollen geklärt"}` setzt `NC 42`. `{"op":"addNode","id":"team","classId":"condition","number":"auto","text":"Team benannt"}` zieht im Standardkreis. Ohne `number` gilt beim Anlegen ebenfalls Automatik. Bei `update` behält ein unveränderter Kreis ohne Angabe die Nummer; `{"op":"update","id":"rollen","number":17}` setzt explizit `NC 17`, `"number":"auto"` zieht neu.
  - **Vergaberegel (Vorschlag):** Bei `NC 01` und `NC 02` setzt die KI manuell `NC 42`. Die nächste automatische Vergabe ist `NC 03`, nicht `NC 43`. Erreicht der Zähler später 42, überspringt er die belegte Nummer. Die Datei enthält Kreise und nächsten Zählerstand unter `numberRanges`.
  - **Konfliktfall:** Pro Kreis ist eine Zahl nur einmal belegbar. `CSF 01` und `NC 01` dürfen parallel existieren. Ein zweites `NC 01` zeigt in der UI den belegenden Knoten und die nächste freie Nummer; die API lehnt den ganzen Stapel ohne Zähleränderung ab. Bei gleichzeitigen Anfragen gelten die Revisionsregeln aus S06. Erst beim erfolgreichen Speichern ist die Nummer vergeben.

- [x] **S20 · Platz nach Inhalt und Verwandtschaft.** Als Autor möchte ich schmale Boxen und abgestufte Abstände, damit ich auch im dichten Graphen zusammengehörige Aussagen auf einen Blick erkenne.
  - **Textbreite:** Breite eines rechteckigen Knotens = aufgerundete Breite seiner längsten tatsächlich gesetzten Textzeile + Innenabstand und Kontur auf beiden Seiten. Bei 79,3 px Text, 10 px Innenabstand und 1 px Kontur ergibt das 102 px. Keine einheitliche Klassen- oder Spaltenbreite. Nach dem Umbruch zählt die längste resultierende Zeile, nicht die erlaubte Maximalbreite. Die Kopfzeile wechselt bei Platzmangel zur Kurzkennung; bei extrem kurzen Aussagen stehen Kennung und Symbole außen und zählen als Hindernisse.
  - **Texthöhe:** Die Höhe ergibt sich aus den gesetzten Zeilen in der tatsächlichen Schriftgröße inklusive Zeilenabstand, sichtbarer Kopfzeile, Innenabstand und Kontur. Bei 22 px Kopf, 20 px je Zeile, 6 px Innenabstand und 1 px Kontur oben und unten ergeben sich 56, 76 und 96 px für eine, zwei und drei Zeilen. Eine einzeilige Box bleibt 56 px hoch, auch wenn der Nachbar drei Zeilen hat. Beim Kürzen entfällt die Höhe unbenutzter Zeilen sofort.
  - **Magnetische Zielabstände:** UI und API konfigurieren je Board drei Werte für Nachbarn auf derselben Ebene. Vorschlag: innerhalb derselben Minigruppe **5 px**, zwischen Minigruppen desselben Zweigs **16 px**, zwischen verschiedenen Zweigen **36 px**. Es gilt genau ein Wert, der übergeordnete Wechsel hat Vorrang. Ohne Untergruppen gilt innerhalb eines Zweigs der erste Wert. Der Abstand zwischen Ebenen für Pfeile bleibt separat.
  - **Messung:** Gemeint ist die freie Strecke zwischen Außenkanten einschließlich Kontur in Board-Pixeln bei 100 % Zoom. Endet die erste Box bei x = 120, beginnt ihr Nachbar bei x = 125, 136 oder 156. Zoom und Druckmaßstab ändern diese gespeicherten Werte nicht.
  - **Magnetwirkung:** Bei automatischer Anordnung werden sowohl zu kleine als auch zu große Lücken an den Sollwert angenähert. Kleinere Texte lassen Nachbarn nachrücken. Abweichungen sind erlaubt, wenn etwa Fixierungen, Beschriftungen, Ellipsen oder andere Hindernisse Platz benötigen. Der Layoutbericht zeigt Soll, Ist und Grund. Beim manuellen Bearbeiten bleiben Nachbarn bis zur expliziten Anordnung stehen.
  - **API:** `{"op":"setSpacing","sameGroup":5,"betweenGroups":16,"betweenBranches":36}`. Die Zugehörigkeit zu Zweig und Minigruppe ist an den Spannungsgruppen hinterlegt. Eine Querverbindung ändert diese Zuordnung nicht. Dieselben Werte gelten für Vorschau, Platzsuche und Drucklayout.

- [x] **S21 · Deterministische Layoutprüfung.** Als KI-Client möchte ich nach einer Änderung genau wissen, welche Geometrie noch fehlerhaft ist und welche Korrektur ich ausprobieren kann.
  - **Ein Endpunkt:** `POST /api/review` erhält den Entwurf und liefert Fehler, Hinweise, geprüfte Korrekturideen und ungelöste Fälle. Kein Modellaufruf, kein Schreiben. Identische Eingaben ergeben dieselbe Antwort.
  - **Gegeben** eine Überdeckung von 10 px und einen Sollabstand von 5 px, **wenn** rechts Platz ist, **dann** enthält die Antwort beide IDs und eine Verschiebung um 15 px nach rechts als `update`. Eine Fixierung schließt die Bewegung des betreffenden Elements aus.
  - **Gegeben** ein blockierter Zielplatz, **wenn** der Prüfer den Vorschlag probeweise ausführt, **dann** verwirft er ihn bei einem neuen oder verschärften Befund. Jede Idee gilt einzeln für den geprüften Stand. Nach Übernahme erneut prüfen, bevor die KI die nächste Idee auswählt. Fehlende Lösungen offen melden.

- [x] **S22 · Freies Bildschirmlayout.** Als Leser möchte ich den verfügbaren Browserbereich sinnvoll ausnutzen und große Graphen ohne Seitenwechsel erkunden.
  - **Gegeben** ein Browserfenster, **wenn** ich das Board öffne, **dann** verwenden Bearbeiten und Nur lesen dieselbe gespeicherte Anordnung ohne Papiermaße, Seitenränder oder Seitenumbrüche. Die Fenstergröße bestimmt den sichtbaren Ausschnitt.
  - **Gegeben** der vollständige Software-Zielbaum, **wenn** das Einpassen die Aussagen unter 14 CSS-Pixel verkleinern würde, **dann** hat beim normalen Öffnen Lesbarkeit Vorrang. Das Ziel bleibt oben mittig, die Erfolgsfaktoren stehen darunter nebeneinander. Bei Platzmangel wächst die Fläche in der Breite. „Ziel links“ ist ausschließlich eine manuelle Wahl. Querverbindungen lassen sich ausblenden.
  - **Gegeben** ein Fensterwechsel oder eine Größenänderung, **wenn** die Fläche neu berechnet wird, **dann** bleiben Auswahl und fachliche Verbindungen erhalten. Die manuell angeordneten Board-Koordinaten und das Drucklayout werden nicht überschrieben. „Gesamtansicht“ darf für einen Überblick weiter herauszoomen.

- [x] **S23 · Vertikaler Leerraum.** Als Autor möchte ich X- und Y-Abstände unabhängig einstellen. Jede Achse kennt eigene Zielwerte für Geschwister, Minigruppen und Zweige. Die Lücke zwischen Eltern und Kindern ist separat einstellbar.
  - **Gegeben** zwei unterschiedlich hohe Eltern nebeneinander, **wenn** ich „Kompakt“ wähle, **dann** starten ihre Kinder nach Möglichkeit jeweils 38 px unter dem eigenen Elternknoten. Bei 20 px Höhenunterschied kann der kürzere Ast 20 px einsparen. „Ebenen bündig“ richtet beide Kinderreihen wieder an der höchsten Box aus.
  - **Gegeben** eine vertikale Geschwisterfolge im Spaltenlayout, **wenn** ich den Y-Wert von 5 auf 12 ändere, **dann** wächst die freie vertikale Strecke um 7 px, ohne den X-Wert zu ändern. Prüfen und Drucken berücksichtigen die gewählte Achse.

- [x] **S24 · Hauptfluss und Rückverbindungen.** Als Autor möchte ich einzelne Gegenpfeile einfügen, ohne dass dadurch die Leserichtung kippt.
  - **Gegeben** der Hauptpfad A → B → C, **wenn** C → A hinzukommt, **dann** bleiben die drei Ebenen und alle Pfeilrichtungen erhalten. Der Rückpfeil ist keine Aufforderung zum Umordnen. Das gilt auch bei einem Zyklus.
  - **Gewichtung:** `role: "primary"` bestimmt Ebenen und Reihenfolge, `role: "secondary"` darf den verbleibenden Spielraum für kürzere Wege nutzen. Ausgangswert für die Anziehung 5:1. Die Gewichtung betrifft nur das Layout, nicht die fachliche Notwendigkeit einer Aussage. Eine explizite Rollenzuweisung hat Vorrang vor der automatischen Erkennung.
  - **Testbaum:** 57 Hierarchiepfeile bestimmen die Struktur. Die zwölf zusätzlichen Pfeile bleiben Querverbindungen, auch wenn sie mit dem Hauptfluss laufen. Gegenläufige und gleichrangige Pfeile nutzen freie Korridore. Kollisionen mit fremden Boxen sind für beide Rollen Fehler. Bei einer unvermeidbaren Kreuzung empfiehlt die Prüfung den Brückenbogen auf dem Nebenpfeil.

### 5 · Durchgängige Abnahme

- [x] **S12 · Gemeinsame Abnahme.** Als Nutzer möchte ich den Eingangsablauf mit einem echten CLI-Aufruf, Browser und separaten HTTP-Client durchspielen.
  - **Gegeben** eine neue Datei, **wenn** ich den Ablauf oben bis zum Neustart ausführe, **dann** stimmen IDs, Texte, Gruppen, Koordinaten und Verbindungen in Browser, API und Datei überein. Ein zweiter Test mit 100 Knoten und 120 Kanten prüft Einpassen, Verschieben und die Konfliktliste.

### 6 · Nachforderungen aus der Sichtprüfung

- [x] **S25 · Ziel oben, unabhängig vom Fenster.** Als Leser möchte ich einen Zielbaum von oben nach unten lesen und zuerst das Ziel mit seinen Erfolgsfaktoren sehen.
  - **Gegeben** der vollständige Software-Zielbaum, **wenn** ich `/#bildschirm` öffne, **dann** steht das Ziel oben mittig. Alle drei Erfolgsfaktoren stehen in einer Reihe darunter. Bei ausreichender Breite sind sie gleichzeitig sichtbar.
  - **Wenn** das Fenster schmaler oder niedriger wird, **dann** bleibt diese Leserichtung erhalten. Der Baum darf wachsen und scrollen. Weder Einpassen noch automatische Druckoptimierung drehen das Ziel nach links. Nur die ausdrückliche Wahl „Ziel links“ darf diese Anordnung erzeugen.

- [x] **S26 · Geschwungene Verbinder.** Als Leser möchte ich dem Verlauf eines Pfeils auch in einem dichten Baum folgen können.
  - **Gegeben** zwei seitlich versetzte Knoten mit freier Verbindung, **wenn** der Baum gezeichnet wird, **dann** verläuft der Verbinder als fließende Bézierkurve mit senkrechter Tangente an den horizontalen Boxrändern. Exakt fluchtende Anschlüsse dürfen geradlinig verbunden sein. Die Pfeilspitze folgt der Endtangente.
  - **Gegeben** ein Hindernis, **dann** nutzt der Pfeil einen freien Korridor mit gerundeten Übergängen. Die Prüfung berücksichtigt den Kurvenverlauf. Die Querverbindungen lassen sich für die Lektüre aus- und wieder einblenden, ohne das Board zu ändern.

- [x] **S27 · Anschlussregel für Goal Trees.** Als Autor möchte ich die Leserichtung des Baums und die logische Richtung der Pfeile eindeutig unterscheiden.
  - **Für jeden Pfeil** liegt der Start an der **Oberkante der Quelle**. Er verlässt sie nach oben und trifft die **Unterkante des Ziels** von unten. Auch bei einer seitlich oder tiefer gelegenen Zielbox und bei Querverbindungen bleibt die Regel erhalten.
  - **Gegeben** eine Quelle mit mehreren Ausgängen, **dann** teilen sich die Startpunkte die Oberkante nach derselben Regel wie eingehende Pfeile die Unterkante (S37 ersetzt den festen Abstand von 5 px).

- [x] **S28 · API-Änderungen in der geöffneten Ansicht verfolgen.** Als Nutzer möchte ich im Browser unmittelbar sehen, welche Änderungen ein API-Client vornimmt.
  - **Gegeben** ein geöffnetes Board oder `/#bildschirm`, **wenn** ein Client über `POST /api/changes` Knoten oder Verbindungen ergänzt, ändert oder entfernt, **dann** aktualisiert sich die Zeichnung ohne Neuladen. Boxgrößen, Umbrüche, Anschlüsse und Wege werden neu berechnet.
  - **Gegeben** eine gezoomte oder gescrollte Leseansicht, **dann** bleiben Modus, Zoom und Leseposition bei einer Aktualisierung nach Möglichkeit erhalten. Eine Vorschau wird live gekennzeichnet, Verwerfen zeigt wieder den gespeicherten Stand, Übernehmen zeigt die neue Revision. Ungespeicherte lokale Änderungen bleiben geschützt.

- [x] **S29 · Eine gemeinsame Darstellung.** Als Nutzer möchte ich genau dort bearbeiten können, wo ich gerade lese.
  - **Wenn** ich zwischen „Nur lesen“ und „Bearbeiten“ wechsle, **dann** ändern sich nur die Bedienmöglichkeiten. Positionen, Textumbrüche, Pfeilwege, Markierungen, Sichtbarkeit der Querverbindungen, Zoom und Bildausschnitt bleiben gleich.
  - **Wenn** ich eine Box verschiebe oder die API das Board ändert, **dann** zeigen beide Modi denselben Stand. Ein Moduswechsel ordnet nichts neu an, stellt keinen früheren Ausschnitt wieder her und erzeugt keine Revision.

- [x] **S30 · Verwandtschaft räumlich erkennen.** Als Leser möchte ich auch ohne Pfeile erkennen, welche Aussagen zu welchem Elternknoten gehören.
  - **Gegeben** acht direkte Kinder, **wenn** ich den Zielbaum standardmäßig neu anordne, **dann** stehen alle acht in einer Reihe, auch wenn sie mehr als 2.000 px benötigen. Der Elternknoten steht mittig zwischen den Zentren der beiden äußeren Kinder. Manuelle Fixierungen haben Vorrang.
  - **Gegeben** unterschiedlich tiefe Äste, **dann** bestimmt ihr Platzbedarf auf jeder Ebene den Abstand. Querverbindungen können die Höhe gemäß S32 beeinflussen, ändern aber keine Elternzuordnung. Die 57 Hauptpfeile im Beispiel dürfen sich nicht kreuzen.
  - **Wenn** ich `/#hierarchie` öffne, **dann** sehe ich die gesamte Zeichnung eingepasst ohne Querverbindungen. Ich kann diese wieder einblenden. Beim Überfahren eines Pfeils werden beide Endknoten und der Pfeil hervorgehoben.

- [x] **S31 · Nähe vor durchgehenden Ebenen.** Als Leser möchte ich direkt verbundene Aussagen als Gruppe erkennen. Ihre Nähe ist wichtiger als der gleiche Abstand aller Aussagen einer Ebene vom oberen Rand.
  - **Wenn** ich „Kompakt · Teilbäume staffeln“ wähle, **dann** dürfen Teilbäume auf unterschiedlichen Höhen beginnen. Die lokale Unterkante des Elternknotens bestimmt den Ausgangspunkt für seine Kinder. Andere Äste dürfen freien Raum nutzen. Der Hauptfluss bleibt von unten nach oben.
  - **Gegeben** NC #320 „Die Code-Basis veraltet nicht“, **dann** stehen NC #300, #324 und #310 nebeneinander mit 32–60 px Abstand zur Unterkante von NC #320. In der Demo sind es 46 statt 205 px.
  - **Abnahme:** mindestens 25 % schmaler als die ursprüngliche bündige Anordnung, keine Knotenüberdeckungen und keine Kreuzungen unter Hauptpfeilen. Von ursprünglich 5.831 px sank die Breite auf 3.272 px, mit S32 beträgt sie 3.651 px. Einzelne Verbindungen zu den gestaffelten Teilbäumen dürfen dafür länger werden.

- [x] **S32 · Hauptfluss auch bei Querverbindungen erhalten.** Als Leser möchte ich der Logik von unten nach oben folgen können, auch wenn ein Pfeil einen anderen Ast erreicht.
  - **Wenn** beim Anordnen die Oberkante der Quelle auf Höhe oder oberhalb der Zielunterkante liegt, **dann** rückt die Quelle unter das Ziel. Ihre abhängigen Knoten rücken mit. Maßgeblich sind die Anschlusskanten, nicht die Boxmitten.
  - **Wenn** die Korrektur weitere Pfeile umkehren würde, **dann** wird deren erforderliche Höhe ebenfalls berücksichtigt. Echte Kreise behalten die Richtung der Haupthierarchie. Fixierungen haben Vorrang.
  - **Abnahme:** Alle 57 Haupt- und 12 Querverbindungen des Softwarequalitätsbaums enden höher, als sie beginnen. Dazu gehören NC #102 → #300, #215 → #216, #202 → #221 und #312 → #313. Der Abstand unter NC #320 bleibt bei 46 px.

- [x] **S33 · Breite Gruppen auf zwei Höhen verteilen.** Als Leser möchte ich Unterbedingungen in einer kompakten Gruppe erkennen und jeden Pfeil ohne Kreuzung zum gemeinsamen Ziel verfolgen können.
  - **Wenn** mindestens vier direkte Bedingungen ohne weitere Kinder und ohne Querverbindungen untereinander vorliegen, **dann** vergleicht die kompakte Anordnung eine Reihe mit zwei versetzten Reihen. Die unteren Pfeile erhalten eigene Korridore neben und zwischen den oberen Boxen.
  - **Beispiel** `/#gruppe=NC%20%23205`: NC #218 und #220 stehen oben, NC #217, #219 und #229 darunter. Alle fünf sind gleichrangig und direkt mit NC #205 verbunden. Keiner dieser Pfeile kreuzt einen anderen oder trifft eine fremde Box. Die Gruppe misst 531 statt 802 px Breite.

- [x] **S34 · Geschwister mit Querverbindungen staffeln.** Als Leser möchte ich auch bei einer zusätzlichen Abhängigkeit innerhalb einer Gruppe alle direkten Bedingungen auf engem Raum verfolgen können.
  - **Wenn** zwei Geschwister miteinander verbunden sind, **dann** prüft die kompakte Anordnung, ob die Quelle in der unteren Reihe neben dem Pfeilkorridor zum Ziel in der oberen Reihe Platz findet. Nach außen führende Pfeile sollen die Gruppe am passenden Rand verlassen.
  - **Beispiel** `/#gruppe=NC%20%23311`: #314, #313 und #325 oben, #312 und #317 unten. Die fünf Pfeile zu #311 und die Verbindung #312 → #313 bleiben kreuzungsfrei. Mit vollständigen Wörtern nach S35 misst die Gruppe 598 statt ursprünglich 744 px Breite.

- [x] **S35 · Ganze Wörter lesen.** Als Leser möchte ich, dass Wörter nur an vorhandenen Bindestrichen umbrochen werden.
  - **Wenn** „Die Code-Basis“ zu breit ist, aber „Die Code-“ passt, **dann** folgt „Basis“ in der nächsten Zeile. Der Bindestrich bleibt am Zeilenende. Manuelle Zeilenumbrüche bleiben erhalten.
  - **Wenn** „Pflegeverantwortung“ allein die gewünschte Textbreite überschreitet, **dann** wächst die Box für das vollständige Wort. Knoten, Pfeiltexte, Anmerkungen und Druck verwenden dieselbe Umbruchregel.

- [x] **S36 · Geschwister automatisch staffeln.** Als Autor möchte ich die Regeln aus S33 und S34 beim normalen Anordnen im Browser und über die API nutzen können, unabhängig von Vorlage und Kennungen.
  - **Wenn** vier bis sechzehn freie Blattknoten ein gemeinsames Ziel haben, **dann** vergleicht die automatische Anordnung eine Reihe mit zwei versetzten Reihen. Die Bewertung berücksichtigt Breite, Höhe und zusätzliche Pfeilwege. Bestehende Querverbindungen bestimmen mit, welche Geschwister oben und unten stehen.
  - **Wenn** ich „Anordnen“ oder `relayout` ohne Kompaktvorgabe nutze, **dann** funktioniert das auch für neue, unklassifizierte Knoten. „Ebenen bündig“ deaktiviert die freiwillige Staffelung. „Kompakt“ darf zusätzlich ganze Teilbäume staffeln. Fixierungen, feste Gruppen und die explizite Spaltenanordnung haben Vorrang.

- [x] **S37 · Gleichmäßig verteilte Anschlüsse.** Als Leser möchte ich die ausgehenden Pfeile schon an der Quelle einzeln verfolgen können.
  - **Wenn** mehrere Pfeile dieselbe Boxseite verlassen, **dann** verteilen sich ihre Startpunkte symmetrisch nach derselben Regel wie die Eingänge. Ein einzelner Anschluss sitzt mittig. Haupt- und Nebenpfeile zählen gemeinsam. Die Reihenfolge folgt der Lage der Gegenstellen und den freien Pfeilkorridoren.
  - **Beispiel** NC #205: Bei 153 px Boxbreite liegen die drei Ausgänge rund 42,3 px auseinander. Die Verteilung wird nach Größenänderungen und beim Ein- oder Ausblenden der Querverbindungen neu berechnet.

- [x] **S38 · Lesbare Pfeilspitzen.** Als Leser möchte ich die Richtung auch bei engen Kurven und gestrichelten Querverbindungen eindeutig erkennen.
  - **Wenn** ein Pfeil auf die Box trifft, **dann** zeigt eine offene Spitze mit abgerundeten Enden in Richtung der Endtangente. Ein kurzer, durchgehender Schaft verbindet sie mit der Kurve. Konfliktlinien haben keine Spitze. Board und Druck verwenden dieselbe Darstellung.

- [x] **S39 · Lange Pfeile geschwungener führen.** Als Leser möchte ich lange Verbindungen wie NC #102 → CSF #1 in einem fließenden Bogen verfolgen können.
  - **Wenn** ein gestaffelter Hauptpfeil mindestens 200 px Höhe und 20 px seitlichen Versatz überbrückt und genug Platz hat, **dann** beginnt der Schwung schon an der Quelle. Anschlussrichtung und gerader Schaft vor der Spitze bleiben erhalten.
  - **Wenn** der weite Bogen eine Box, einen Freihandstrich, eine Beschriftung oder einen anderen Pfeil treffen würde, **dann** prüft die Anordnung schrittweise kürzere Bögen. Ist keiner frei, bleibt der bisherige Weg erhalten.

- [x] **S40 · Querverbindungen ohne Rücklauf ausprobieren.** Als Leser möchte ich vergleichen, ob ein konsequenter Verlauf von unten nach oben die Zusammenhänge verständlicher macht.
  - **Wenn** ich „Querverbindungen“ einschalte oder `/#aufwaerts` öffne, **dann** sucht die Vorschau Wege ohne abwärts laufende Abschnitte. Falls nötig verschiebt sie die Quelle und abhängige Knoten nach unten. Manuelle Wegpunkte, Fixierungen und feste Gruppen haben Vorrang. Verbleibende Rückläufe werden als Anzahl angezeigt.
  - **Wenn** ich die Option wieder ausschalte, **dann** erscheinen die gespeicherten Positionen. Die Vorschau verändert weder Datei noch Revision. Über `relayout` mit `upwardSecondary:true` kann die KI die Regel bei einer Neuanordnung anwenden.
  - **Beispiel** Revision 15: NC #102 → NC #300 verläuft ohne Rücklauf. Alle zwölf Querverbindungen führen aufwärts. Die Höhe steigt von 1.552 auf 1.821 px, die Kreuzungen sinken von 45 auf 39. In beiden Varianten gibt es keine Geometriefehler und keine Kreuzungen zwischen Hauptpfeilen.

- [x] **S41 · Diagramm im Betrachter nutzen.** Als Leser möchte ich das Diagramm per API oder KI ändern lassen und im Browser ohne Zeichenwerkzeuge betrachten.
  - **Wenn** ich die normale Board-Adresse öffne, **dann** sehe ich Navigation, Layoutvergleich, Druck und API-Zugang. Ziehen verschiebt die Ansicht, nicht die Knoten. Escape aktiviert keine Bearbeitung. API-Änderungen und Vorschauen erscheinen live.

- [x] **S42 · Vorgänger und Nachfolger unterscheiden.** Als Leser möchte ich beim Überfahren einer Aussage die Richtung ihrer direkten Beziehungen erkennen.
  - **Wenn** ich über NC #205 fahre, **dann** sehe ich fünf eingehende Pfeile orange durchgezogen und drei ausgehende blau gestrichelt. Ausgeblendete Querverbindungen bleiben verborgen.
  - **Wenn** ich den Knoten verlasse, **dann** erscheinen die Pfeile wieder in ihrem ursprünglichen Stil.

- [x] **S43 · Direkte Nachbarn mit hervorheben.** Als Leser möchte ich beim Überfahren einer Aussage die zugehörigen Knoten und Pfeile gemeinsam erkennen.
  - **Wenn** ich NC #205 überfahre, **dann** haben die drei Vorgänger blau gestrichelte und die fünf Nachfolger orange durchgezogene Rahmen. Die Flächen sind passend getönt. Ohne Querverbindungen bleibt nur NC #228 als Vorgänger. Beim Verlassen verschwinden alle Hervorhebungen.

- [x] **S44 · Aufwärtslayout an Querverbindungen koppeln.** Als Leser möchte ich mit einem Schalter zwischen der Hierarchie und dem vollständigen Diagramm wechseln.
  - **Wenn** Querverbindungen sichtbar sind, **dann** verwendet die Ansicht automatisch das Aufwärtslayout. **Wenn** ich sie ausblende, **dann** erscheinen die gespeicherten Knotenpositionen ohne zusätzliche Verschiebung. Erneutes Einschalten stellt das Aufwärtslayout wieder her. Datei und Revision bleiben beim Umschalten unverändert.

- [x] **S45 · Kurze Kopfzeilen.** Als Leser möchte ich die Kennung ohne erklärenden Klassennamen sehen.
  - **Wenn** der Knoten eine Kopfzeile hat, **dann** zeigt sie die Kennung, etwa „NC #205“, ohne „· Bedingung“, „· Ziel“ oder „· Erfolgsfaktor“. Konfigurierte Symbole bleiben erhalten. Dies gilt auch beim Laden bestehender Dateien und im Druck.

- [x] **S46 · Ziel betonen.** Als Leser möchte ich das Ziel am Fettdruck erkennen.
  - **Wenn** ein Ziel im Browser oder im Druck erscheint, **dann** sind seine Kennung und alle Zeilen der Aussage fett. Bei Bedingungen und Erfolgsfaktoren bleibt die Aussage normal gesetzt.

- [x] **S47 · Nachfolger ein- und ausklappen.** Als Leser möchte ich von einem Knoten aus alle nachfolgenden Aussagen vorübergehend ausblenden können.
  - **Wenn** ich im Betrachter auf einen Knoten klicke oder ihn mit Enter oder Leertaste aktiviere, **dann** verschwinden alle über sichtbare Pfeile entgegen der Pfeilrichtung erreichbaren Knoten samt betroffenen Pfeilen und Anmerkungen. Der Ausgangsknoten bleibt auch bei Kreisen sichtbar und trägt „...“. Ziehen verschiebt nur den Ausschnitt.
  - **Wenn** ich den Knoten oder „...“ erneut anklicke, **dann** öffnet sich die Faltung. „Alle ausklappen“ hebt alle Faltungen auf. Zoom, Datei und Revision bleiben beim Falten unverändert. Die sichtbaren Knoten werden nach S49 angeordnet.
  - **Beispiel** NC #205 in der Demo: Die fünf unteren Bedingungen verschwinden, 53 von 58 Knoten bleiben sichtbar, einschließlich NC #228, CSF #2 und GOAL.

- [x] **S48 · Nachfolger in Leserichtung.** Als Leser möchte ich vom Ziel oben zu den Bedingungen unten gehen, auch wenn die Pfeile nach oben zeigen.
  - **Wenn** ich über einen Knoten fahre, **dann** sind die unteren Nachfolger und ihre Pfeile orange, die oberen Vorgänger und ihre Pfeile blau gestrichelt. Das gilt auch für sichtbare Querverbindungen.
  - **Wenn** ich GOAL einklappe, **dann** bleibt im vollständigen Zielbaum nur GOAL mit „...“ darunter sichtbar. Beim Ausklappen erscheinen alle 58 Knoten wieder.

- [x] **S49 · Nur Sichtbares anordnen.** Als Leser möchte ich, dass die verbleibenden Äste den Platz der ausgeblendeten Nachfolger nutzen.
  - **Wenn** ich einen Ast einklappe, **dann** bleibt der angeklickte Knoten als Blatt mit „...“ im Layout. Unsichtbare Nachfolger und ihre Verbindungen zählen weder bei Abständen und Staffelung noch bei der Aufwärtsanordnung und Pfeilführung.
  - **Wenn** der Baum frei beweglich ist, **dann** bleibt der eingeklappte Knoten an seiner Bildschirmposition. Fixierungen, feste Gruppen, Freihandstriche und manuelle Wege haben Vorrang. Nach dem vollständigen Ausklappen erscheint die ursprüngliche Ansicht wieder.
  - **Abnahme:** Im Testbaum mit drei Bedingungen links und einer rechts verringert sich der Abstand der beiden Äste beim Einklappen links um mehr als 30 %. Der rechte Pfeil passt sich an. Nach dem Ausklappen entsprechen Abstand und Pfeilweg wieder dem Ausgangszustand.

- [x] **S50 · Zielbaum Ebene für Ebene zeigen.** Als Vortragender möchte ich mit dem Ziel beginnen und die Bedingungen schrittweise einblenden.
  - **Wenn** ich „Alles einklappen“ wähle oder `/#schrittweise` öffne, **dann** sehe ich nur die Wurzel des Zielbaums. „Nächste Ebene“ öffnet jeweils die sichtbaren eingeklappten Knoten um genau eine Ebene. Ein Klick auf „...“ öffnet nur diesen Ast um eine Ebene.
  - **Wenn** Querverbindungen sichtbar sind, **dann** erscheinen sie erst mit beiden Endpunkten. Die Haupthierarchie bestimmt die Reihenfolge. Die Ansicht passt nach jedem Schritt den sichtbaren Baum ein. „Alle ausklappen“ zeigt den gesamten Baum. Die Datei bleibt unverändert.
  - **Beispiel** Softwarequalität: 1 → 4 → 21 → 44 → 58 sichtbare Knoten.

- [x] **S51 · Sichtbaren Baum drucken.** Als Vortragender möchte ich den aktuellen Klappzustand auf Papier und im PDF wiederfinden.
  - **Wenn** ich nach „Alles einklappen“ einmal „Nächste Ebene“ wähle und drucke, **dann** enthält die Vorschau des Softwarequalitätsbaums genau GOAL, drei CSFs, drei Pfeile und drei „...“. Die Faltzeichen liegen innerhalb der Druckfläche. Das gilt auch bei direktem Browserdruck.
  - **Wenn** ich das Papierformat, die Ausrichtung, die Seitenzahl oder „Für Seite anordnen“ ändere, **dann** bleiben verborgene Knoten, Pfeile, Anmerkungen und ausschließlich verborgene Fußnoten ausgeblendet. Querverbindungen erscheinen nur, wenn sie in der Ansicht sichtbar sind. Gedruckt wird der gesamte aufgeklappte Ausschnitt des Baums unabhängig von Zoom und Fenstergröße.

- [x] **S52 · Knoten unter dem Mauszeiger hervorheben.** Als Leser möchte ich die betrachtete Aussage zwischen ihren Vorgängern und Nachfolgern sofort erkennen.
  - **Wenn** ich über NC #205 fahre, **dann** hat dieser Knoten einen kräftigen violetten Rahmen und eine helle violette Fläche. Die Nachbarn behalten die Farben aus S43. Beim Verlassen erscheinen die ursprünglichen Farben. Die Hervorhebung wird nicht gedruckt.

- [x] **S53 · Ansicht nach Neuladen aus der Druckvorschau wiederherstellen.** Als Leser möchte ich nach Strg+R an derselben Stelle im Diagramm weiterarbeiten.
  - **Wenn** ich im Betrachter die Druckvorschau neu lade und Datei, Revision und Ansichtsadresse gleich sind, **dann** öffnet sich das Board wieder mit demselben Klappzustand, Präsentationsschritt, Querverbindungsschalter, Zoom und Ausschnitt. Bei einer anderen Datei oder Revision wird der alte Ansichtsstand nicht übernommen.
  - **Beispiel:** Sind vor dem Drucken vier von 58 Knoten sichtbar, erscheinen nach Strg+R wieder dieselben vier. Die gespeicherte Datei enthält weiterhin alle 58 Knoten.

## Epic 1 · Annotationen

- [x] **S54 · Wissen am Diagramm.** Als Autor möchte ich Erklärungen, Beobachtungen und Workshop-Notizen über die API an Knoten und Pfeile hängen.
  - **Wenn** mehrere Notizen dasselbe Element betreffen, **dann** bleiben sie einzeln lesbar, änderbar und löschbar. Eine Beobachtung kann auf ein Lagebild verweisen. Ungültige Verweise werden abgewiesen.
- [x] **S55 · Details lesen.** Als Leser möchte ich über einen kleinen Zähler am Element eine Vorschau und per Klick die vollständigen Texte im Seitenpanel sehen.
  - **Wenn** ich den Zähler anklicke, **dann** öffnet sich die passende Detailansicht, ohne den Knoten zu falten. Lange Texte ändern weder Boxgröße noch Pfeilweg.
- [x] **S56 · Ebenen kombinieren.** Als Moderator möchte ich Annotationen, Validierung und Lagebild unabhängig ein- und ausblenden.
  - **Wenn** ich die aktiven Ebenen wechsle, **dann** bleiben Klappzustand und Diagrammdaten erhalten. Verdeckte Elemente tragen keine eigenen sichtbaren Markierungen. Beim Druck erscheinen die eingeschalteten Markierungen am sichtbaren Baum.

## Epic 2 · Inhaltliche Validierung

- [x] **S57 · Fachliche Befunde übernehmen.** Als Prüfer möchte ich CLR-Befunde aus der externen Prüfung mit Prüfkriterium, Frage, Schweregrad, Gegenbeispiel und Empfehlung per API einspielen.
  - **Wenn** ich einen Knoten, Pfeil oder eine Gruppe von Bedingungen prüfe, **dann** kann ich den Befund an der Aussage, der Verbindung oder ihrem Elternknoten verorten. Eine fehlende Bedingung lässt sich als gestrichelter Vorschlag darstellen, ohne sie in den Baum einzufügen.
- [x] **S58 · Prüfung durchgehen.** Als Moderator möchte ich die offenen Einwände einzeln am Baum besprechen.
  - **Wenn** ich „Nächster Befund“ wähle, **dann** wird das betroffene Element sichtbar und fokussiert. Im Panel stehen die fachlichen Details. Filter trennen offene, entschiedene und unauffällige Prüfungen.
- [x] **S59 · Entscheidungen festhalten.** Als Verantwortlicher möchte ich einen Befund mit Begründung in Klärung nehmen, bestätigen, verwerfen, als behoben markieren oder erneut zur Prüfung stellen.
  - **Wenn** ich den Status ändere, **dann** sind Zeitpunkt, Entscheidung und Begründung auch nach dem Neustart nachvollziehbar. Verwerfen ohne Begründung und veraltete Revisionen werden abgewiesen.
- [x] **S60 · Prüfstand erkennen.** Als Leser möchte ich auch an eingeklappten Ästen offene Befunde und Prüfabdeckung erkennen.
  - **Wenn** ein Ast geschlossen ist, **dann** erscheinen Anzahl und höchste Dringlichkeit offener Befunde am Ast. Geprüfte und ungeprüfte Elemente bleiben unterscheidbar. Querverbindungen erzeugen keine Doppelzählung.

## Epic 3 · Lagebild

- [x] **S61 · Datierten Stand einspielen.** Als KI-Client möchte ich Schulnoten zu einem Stichtag mit Belegen, Prüfdatum, Wiedervorlage und Notizen übermitteln.
  - **Wenn** ein Lagebild importiert wird, **dann** bleibt der Baum inhaltlich unverändert. Pro Datei gibt es höchstens einen Stand. Nur Schulnoten von 1 bis 6 sind zulässig. Andere Skalen und unbekannte Knoten werden abgewiesen.
- [x] **S62 · Istzustand lesen.** Als Leser möchte ich zum Stichtag Bewertungen, offene Einschätzungen und kritische Stellen erkennen.
  - **Wenn** ich einen Ast einklappe, **dann** bleiben alle bewertbaren Bedingungen darunter in der Berechnung. Panel und Markierung zeigen den aggregierten Stand. Der Lageindex und die Gesamtnote folgen dem Lagebild-Kontrakt; fehlende Bewertungen zählen nicht als Erfüllung.
- **S63 · Veränderung vergleichen (zurückgestellt).** Der Zeitvergleich ist aus dem Lagebild entfernt. Ein möglicher späterer Vergleich wird als eigenständiges Feature betrachtet. Siehe S71.
- **S64 · Kritische Bedingungen verfolgen (zurückgestellt).** Die separate Liste mit Filter entfällt zugunsten der Wärmekarte. Siehe S72.

- [x] **S65 · Ebenen direkt in der normalen Ansicht schalten.** Als Leser möchte ich Annotationen, Validierung und Lagebild ohne Druckvorschau oder Seitenpanel einzeln ein- und ausblenden.
  - **Wenn** ich die Schalter über dem Diagramm kombiniere, **dann** ändern sich nur die zugehörigen Markierungen. Zoom, Ausschnitt, Klappzustand und Revision bleiben erhalten. Ohne Daten bleibt der jeweilige Schalter sichtbar und deaktiviert.

- [x] **S66 · Sichtbare Ebenen drucken.** Als Vortragender möchte ich die Ebenen nur einmal am Bildschirm auswählen.
  - **Wenn** Annotationen und Lagebild aktiv sind und die Validierung ausgeschaltet ist, **dann** erscheinen in Druckvorschau, Ausdruck und PDF nur Annotationen und Lagebild am sichtbaren Baum. Die Druckvorschau enthält keine Ebenenauswahl. Auch „Für Seite anordnen“ behält die Auswahl bei.

- [x] **S67 · Sichtbarkeit und Details unterscheiden.** Als Leser möchte ich die Ebenen an einer einzigen Stelle steuern und Details lesen können, ohne die sichtbaren Markierungen zu ändern.
  - **Wenn** ich den Stift neben „Lagebild“ anklicke, **dann** öffnet sich der Dialog, ohne das Häkchen zu ändern.

- [x] **S68 · Lagebild anlegen.** Als Verantwortlicher möchte ich ein Lagebild zum Baum erstellen.
  - **Wenn** noch kein Lagebild vorliegt, **dann** kann ich über den Stift neben „Lagebild“ den Stichtag festlegen und einen leeren Stand mit Schulnoten speichern.

- [x] **S69 · Lagebild als Wärmekarte.** Als Leser möchte ich auch in der Gesamtansicht erkennen, welche Äste kritisch sind.
  - **Wenn** ich das Lagebild einschalte, **dann** färbt sich die gesamte Box nach der Einzel- oder Gesamtnote: Grün bei Lageindex ab 80, Gelb darunter, Rot ab Note 3,5 und Grau ohne Bewertung. Rechts oben in der Kopfzeile steht die Note oder ein Strich. Auch eingeklappte Äste und der Druck verwenden die Wärmekarte.
  - **Wenn** ich das Lagebild ausschalte, **dann** erscheinen die ursprünglichen Boxfarben wieder. Die gespeicherten Farben bleiben unverändert.

- [x] **S70 · Knoten bewerten, ohne den Baum zu falten.** Als Verantwortlicher möchte ich im Bearbeitungsmodus jeden Knoten anklicken und nur Note und Begründung eingeben.
  - **Wenn** „Lagebild“ aktiv ist, **dann** öffnen Klick, Enter und Leertaste am Knoten die Eingabe für Note und Begründung, ohne den Klappzustand zu ändern. Eine eigene Note an einer Elternbox ersetzt dort die automatische Anzeige, bis ich das Feld leere.
  - **Wenn** ich das Lagebild ausblende, **dann** klappt ein Klick auf eine Elternbox den Ast wieder um.

- [x] **S71 · Nur einen Stand anzeigen.** Als Leser möchte ich mich im Lagebild auf den ausgewählten Stichtag konzentrieren.
  - **Wenn** ich das Lagebild öffne, **dann** zeigen Wärmekarte, Kennzahlen und Druck nur den Stand dieser Datei ohne Trendpfeile oder Differenzwerte.

- [x] **S72 · Lagebild ohne zweite Knotenliste.** Als Leser möchte ich die Bedingungen direkt im Baum erkunden.
  - **Wenn** ich das Lagebild öffne, **dann** gibt es weder die Checkbox „Nur kritische Bedingungen“ noch eine Liste der Einzelbewertungen.

- [x] **S73 · Note mit einer Nachkommastelle eingeben.** Als Bewertender möchte ich die Note direkt in ein Zahlenfeld tippen, statt sie aus einer Liste zu wählen.
  - **Wenn** ich die Schulnote 2,3 speichere, **dann** bleibt sie mit Nachkommastelle erhalten und fließt in Wärmekarte, Verteilung und Durchschnitt ein. 2,35 und Werte außerhalb von 1 bis 6 werden abgewiesen. Ein leeres Feld entfernt die eigene Note.

- [x] **S74 · Begründungen in der Box lesen und drucken.** Als Leser möchte ich die Begründung direkt unter der bewerteten Aussage sehen.
  - **Wenn** das Lagebild sichtbar ist, **dann** erscheint der Text unter einer feinen Trennlinie in kleinerer Schrift auf leicht abgesetztem Hintergrund. Nur Boxen mit Begründung erhalten einen Zusatzbereich. Umbruch, Anordnung und Pfeile passen sich an.
  - **Wenn** ich drucke, **dann** erscheinen die eingeblendeten Begründungen in den sichtbaren Boxen, auch bei „Für Seite anordnen“.

- [x] **S75 · Bewertung im Modal.** Als Moderator möchte ich direkt am Knoten bewerten.
  - **Wenn** das Lagebild aktiv ist, **dann** öffnet die Box den Dialog mit fokussierter Note und Begründung, auch ohne Seitenpanel. Die Notenanzeige selbst reagiert nicht auf Klick. Strg+Enter speichert, Esc verwirft die Eingabe.

- [x] **S76 · Ein Lagebild je Datei.** Als Verantwortlicher möchte ich nur ein Datum „Lagebild zum Stichtag“ pflegen.
  - **Wenn** ich den Stichtag ändere, **dann** bleiben die Bewertungen erhalten. Es gibt keine Objekt- oder Stichtagsauswahl. Ein zweites Lagebild in derselben Datei wird abgewiesen.

- [x] **S77 · Begründungen automatisch zeigen.** Als Leser möchte ich alle vorhandenen Begründungen zusammen mit der Wärmekarte sehen.
  - **Wenn** ich „Lagebild“ umschalte, **dann** wechseln Begründungen und Noten gemeinsam, auch im Druck. Es gibt keinen zweiten Schalter.

- [x] **S78 · Baum per Tastatur bewerten.** Als Moderator möchte ich alle Knoten schnell erreichen.
  - **Wenn** im Lagebild ein Knoten den Fokus hat, **dann** speichert eine Ziffer von 1 bis 6 die Note ohne Dialog. Die Begründung bleibt erhalten. Bei schneller Navigation gilt jede Note für den Knoten, der beim Tastendruck den Fokus hatte.
  - **Wenn** ich `0` drücke, **dann** entfällt die eigene Note am fokussierten Knoten. Ein Elternknoten zeigt wieder die automatische Bewertung, ein Blatt bleibt unbewertet. Die Begründung bleibt erhalten.
  - **Wenn** das Lagebild aktiv ist, **dann** bewegen die Pfeiltasten den Fokus gemäß S80. Enter öffnet den Dialog. Strg+Pfeiltaste speichert und öffnet den nächsten Knoten nach denselben Baumregeln. Ohne nächstes Ziel oder nach Abbruch bleibt der Fokus am Knoten.

- [x] **S79 · Lagebild zurücksetzen.** Als Moderator möchte ich mit leeren Bewertungen neu beginnen.
  - **Wenn** ich „Lagebild zurücksetzen“ bestätige, **dann** gilt das lokale Tagesdatum, alle Noten zeigen einen Strich und alle Begründungen verschwinden. Der Baum bleibt erhalten. Abbrechen ändert weder Daten noch Revision.

- [x] **S80 · Cursor-Navigation im Baum.** Als Anwender möchte ich in Normalansicht, Edit-Modus und Lagebild jeden Ast mit denselben Tasten durchlaufen.
  - **Wenn** der Tastaturfokus zu einem Knoten wechselt, **dann** liegt dessen Boxmitte in der Fenstermitte, auch bei bereits sichtbaren Knoten. Die Navigation behält den Zoom bei.
  - **Wenn** sich der Fokus ändert, **dann** bewegen sich Baum und Raster gemeinsam in 180 ms zum Ziel und bremsen sanft ab. Die nächste Taste lenkt die Bewegung direkt um. Ziehen oder Scrollen übernimmt den gerade sichtbaren Ausschnitt. Bei reduzierter Bewegung entfällt der Übergang.
  - **Wenn** ich links oder rechts drücke, **dann** wechselt der Fokus nur zwischen Geschwistern in sichtbarer Reihenfolge. Am Rand bleibt er stehen. Querverbindungen und Rückkopplungen sind keine Elternbeziehungen.
  - **Wenn** ich nach oben drücke, **dann** erreiche ich den direkten Elternknoten, bei geteilten Ursachen die zuletzt besuchte Wirkung. Pos1 führt zur Wurzel.
  - **Wenn** ich nach unten drücke, **dann** öffnet sich ein geschlossener Ast und der Fokus wechselt direkt zum ersten Kind. Bei Blättern bleibt er stehen.
  - **Wenn** ich mit der Mitteltaste klicke, **dann** erhält der Knoten nur den Fokus. Ziehen verschiebt die Ansicht. Rechtsklick setzt den Fokus und öffnet das Kontextmenü. Esc führt aus dem Knotenmenü zurück zum markierten Knoten.

- [x] **S81 · Stichtag als Überschrift.** Als Leser möchte ich sofort sehen, für welchen Tag das Lagebild gilt.
  - **Wenn** das Lagebild aktiv ist, **dann** steht über dem Baum und auf jeder Druckseite „Lagebild zum TT.MM.JJJJ“. Eine Änderung des Stichtags aktualisiert die Überschrift. Ohne Lagebild ist sie ausgeblendet.

- [x] **S82 · Lagebild direkt erreichen.** Als Leser möchte ich den Baum ohne mittlere Schalterleiste sehen.
  - **Wenn** ich die Ansicht öffne, **dann** finde ich Lagebild und Stift im Hauptmenü (S85). Annotationen und Validierung erscheinen weder als Schalter noch als Markierungen in Ansicht und Druck. Vorhandene Notizen und Befunde bleiben gespeichert.

- [x] **S83 · Hauptmenü.** Als Leser möchte ich Datei und Werkzeuge bei Bedarf oben rechts aufrufen.
  - **Wenn** ich das Hamburger-Menü öffne, **dann** sehe ich Dateiname, Drucken, API kopieren und Doku. Escape oder ein Klick außerhalb schließt es. Drucken öffnet die Vorschau ohne Menü.

- [x] **S84 · Ansicht im Hauptmenü steuern.** Als Moderator möchte ich die gesamte Zeichenfläche für den Baum nutzen.
  - **Wenn** ich das Menü öffne, **dann** finde ich dort Zoom, Originalgröße und Einpassen sowie je nach Baum und Klappzustand Querverbindungen, Alles einklappen, Nächste Ebene und Alle ausklappen. Die unteren Bedienleisten entfallen.
  - **Wenn** ich mehrfach zoome oder Ebenen aufdecke, **dann** bleibt das Menü offen und die Datei unverändert. Auch nach Rückkehr aus dem Druck sind die Funktionen dort erreichbar.

- [x] **S85 · Lagebild im Hamburger-Menü.** Als Leser möchte ich das Lagebild zusammen mit den anderen Ansichtsoptionen steuern.
  - **Wenn** ich das Hamburger-Menü öffne, **dann** steht die Checkbox „Lagebild“ mit Stift unter dem Dateinamen. Oben links bleibt die Zeichenfläche frei.

- [x] **S86 · Lagebild im Modal bearbeiten.** Als Moderator möchte ich die Einstellungen über einen Stift öffnen, ohne den Baum durch eine Seitenleiste zu verkleinern.
  - **Wenn** ich den Stift anklicke, **dann** schließt sich das Menü und ein zentrierter modaler Dialog öffnet sich, ohne die Checkbox umzuschalten. Dort kann ich das Lagebild anlegen, den Stichtag ändern oder das Lagebild zurücksetzen.
  - **Wenn** ich Esc oder „Schließen“ verwende, **dann** kehre ich zum unveränderten Bildausschnitt zurück. Die Tastatur steuert den Baum erst wieder nach dem Schließen.

- [x] **S87 · Hervorhebung ohne Legende.** Als Leser möchte ich Verbindungen direkt am Baum erkennen.
  - **Wenn** ich über einen Knoten fahre, **dann** erscheinen keine Legendentexte für Vorgänger und Nachfolger. Die farbige Hervorhebung der Knoten und Pfeile sowie der aktive Lagebildtitel bleiben sichtbar.

- [x] **S88 · Lagebild-Dialog vereinfachen.** Als Moderator möchte ich im Dialog nur die Einstellungen des Lagebilds sehen.
  - **Wenn** ich ein bestehendes Lagebild über den Stift öffne, **dann** entfallen Beschreibung, Gesamtnote, Lageindex, kritische Bedingungen, Bewertungsstand und Notenverteilung im Dialog. Stichtag und Zurücksetzen bleiben verfügbar. Die Noten am Baum bleiben erhalten.

- [x] **S89 · Hintergrund für den Lagebildtitel.** Als Leser möchte ich die Überschrift auch über dem Diagramm gut lesen können.
  - **Wenn** das Lagebild sichtbar ist, **dann** steht „Lagebild zum TT.MM.JJJJ“ mittig in einer weißen Box mit abgerundeten Ecken und feinem Rahmen, auch im Druck. Ohne Lagebild verschwindet die Box zusammen mit dem Titel.

- [x] **S90 · Ergänzungsbereich.** Als Moderator möchte ich Lösungen und Annotationen auf mehrere Knoten eines beliebigen Diagrammtyps beziehen.
  - **Wenn** ich eine Lösung oder Annotation anlege, **dann** steht sie unter dem Hauptdiagramm, getrennt durch eine horizontale gestrichelte Linie. Gepunktete Linien oder Pfeile verbinden sie mit ihren Bezugsknoten.
  - **Wenn** ich die Hierarchie bewerte oder einklappe, **dann** zählen Bezüge nicht als Kinder. Eine verknüpfte Ergänzung bleibt sichtbar, solange mindestens ein Ziel sichtbar ist. Die Druckansicht übernimmt die Trennung.
- [x] **S91 · Beschriftete Gruppen.** Als Moderator möchte ich zusammengehörige Knoten durch einen gestrichelten Rahmen mit Label kenntlich machen.
  - **Wenn** ich mindestens zwei Knoten desselben Bereichs gruppiere und beschrifte, **dann** umfasst der Rahmen nur diese Knoten und reserviert Platz für Beschriftung und Abstand. Fremde Knoten dürfen den Rahmen nicht schneiden oder darin liegen.
  - **Wenn** ich die Gruppe auflöse, **dann** bleiben die Knoten und ihre Verbindungen erhalten. Rahmen und Label verschwinden.
- [x] **S92 · Öffentlicher Projektstand.** Als Anwender möchte ich Treeboard über GitHub beziehen. **Wenn** ich das öffentliche Repository klone, **dann** stehen Quellcode, Tests und Startanleitung auf `main` bereit.
- [x] **S93 · Demos.** Als Leser möchte ich die Baumtypen direkt vergleichen. **Wenn** die Demos starten, **dann** öffnet sich je ein Beispiel für Goal Tree, CRT, FRT, PRT und TT mit eigener Datei und lokaler Adresse.

- [x] **S94 · Knotenkennungen linksbündig.** Als Leser möchte ich die Nummer jeder Box am linken Rand der Kopfzeile finden.
  - **Wenn** ein Knoten eine Kopfzeile hat, **dann** beginnt seine Kennung mit 8 px Innenabstand links, auch bei aktivem Lagebild und im Druck. Die Aussage bleibt zentriert und die Note rechts.

- [x] **S95 · Fokus auf Bäume.** Als Anwender möchte ich Treeboard als spezialisiertes Werkzeug für Bäume verwenden.
  - **Wenn** ich das Projekt lokal oder auf GitHub öffne, **dann** heißt es `treeboardA`. Paket, Startbefehl und Oberfläche heißen `treeboard-lokal`, `treeboard` und Treeboard. Die Versionsgeschichte und lokale Boards bleiben erhalten.
  - **Wenn** ich Vorlagen über Menü oder API abrufe, **dann** erhalte ich ausschließlich Baumvorlagen. Die beiden Cloud-Vorlagen entfallen einschließlich der Demos.
- [x] **S96 · Abdeckung der LTP-Bäume prüfen.** Als Anwender möchte ich die Grenzen der aktuellen Darstellung kennen. [Prüfbericht](../../reports/Treeboard%20im%20LTP%20Praxistest.md)
  - **Wenn** die Prüfung vorliegt, **dann** nennt sie für CRT, FRT, PRT und TT die Fachquellen, vorhandene Möglichkeiten, fehlende Darstellungsmerkmale und konkrete Prüffälle. Eine Vorlage allein gilt nicht als Nachweis.

## Regelwerke je Baumtyp

[Architekturentscheidung: Darstellungsregeln je Baumtyp](../ADRs/0002-regelwerke-je-baumtyp.md). Die Profile beschreiben ausschließlich die Abbildung auf der Zeichenfläche. Sie prüfen keine fachlichen Aussagen. Die folgenden Klassen und Formen sind Darstellungsvorgaben, keine Pflichtinhalte.

- [x] **S97 · Regelwerk auswählen.** Als Autor möchte ich den Baumtyp festlegen, damit Treeboard auch nach einem Neustart dieselben Regeln anwendet.
  - **Wenn** ich einen Goal Tree speichere und erneut öffne, **dann** bleiben Typ, Rollen und Darstellungsregeln erhalten. Bestehende Dateien ohne Typ lassen sich ohne automatische Umdeutung öffnen.
- [x] **S98 · Goal Tree als Referenz erhalten.** Als Leser möchte ich die vertraute Anordnung auch nach Einführung der Profile sehen.
  - **Wenn** ich den bestehenden Goal Tree mit identischen Abständen neu anordne, **dann** steht GOAL oben, darunter CSF und NC. Pfeile laufen von der Oberkante der Voraussetzung zur Unterkante des übergeordneten Knotens. Kennungen, Klappverhalten und die Umschaltung der Querverbindungen bleiben erhalten.
- [x] **S99 · Darstellungsprofil per API lesen.** Als KI-Bearbeiter möchte ich die verfügbaren Knotenklassen und ihre Darstellung kennen.
  - **Wenn** ich das aktive Profil abrufe, **dann** erhalte ich dessen Klassen, Standardformen, Farben, Nummernkreise, Ausrichtung und Verbindungszeichen. Datei und Revision bleiben unverändert.
- [x] **S100 · Aussage beim Einklappen erhalten.** Als Leser möchte ich offene Wirkungspfade auch im Ausdruck vollständig nachvollziehen können.
  - **Wenn** ich in der FRT-Demo „Kunden erleben weniger Ausfälle“ einklappe, **dann** bleiben am offenen Negativast die Zwischenwirkung und ihre beiden Ursachen samt UND-Ellipse in Ansicht und Druck erhalten.

- [x] **S101 · Current Reality Tree anordnen.** Als Leser möchte ich von Wurzelursachen über Zwischenwirkungen zu mehreren unerwünschten Wirkungen lesen.
  - **Wenn** ich einen CRT mit zwei Endwirkungen anordne, **dann** stehen Wurzelursachen unten, Zwischenwirkungen dazwischen und die Endwirkungen oben, ohne künstliches gemeinsames Ziel. Die Klassen verwenden abgerundete Rechtecke. Eine gemeinsame Ursache erscheint einmal mit zwei regulären Ausgangspfeilen.
  - **Wenn** zwei Eingänge als UND gruppiert sind und ein dritter unabhängig ist, **dann** umfasst die Ellipse nur die beiden gruppierten Pfeile. Rückkopplungen sind als zurückführende Pfeile erkennbar.
- [x] **S102 · Future Reality Tree anordnen.** Als Leser möchte ich Eingriffe, bestehende Bedingungen, Zwischenwirkungen, gewünschte Wirkungen und negative Nebenwirkungen unterscheiden.
  - **Wenn** ich einen FRT anordne, **dann** erscheinen Eingriffe unten als Sechsecke oder farblich abgesetzte Rechtecke, bestehende Bedingungen als eigene Klasse und gewünschte Endwirkungen oben. Ein Negativast zweigt sichtbar an seinem Ursprung ab und bleibt von einer Gegenmaßnahme unterscheidbar.
- [x] **S103 · Prerequisite Tree anordnen.** Als Leser möchte ich Hindernisse direkt bei den zugehörigen Zwischenzielen erkennen.
  - **Wenn** ich den PRT neu anordne, **dann** steht das Ziel als scharfkantiges Rechteck oben. Die Zwischenziele bilden darunter aufwärts verbundene Rechtecke. Achteckige Hindernisse stehen neben den zugehörigen Zwischenzielen und bilden keine zusätzliche Hierarchieebene.
- [x] **S104 · Transition Tree schrittweise anordnen.** Als Leser möchte ich die Wirkung eines Schrittes als Ausgangslage des nächsten wiedererkennen.
  - **Wenn** ich zwei aufeinanderfolgende Schritte anordne, **dann** stehen aktuelle Realität und Aktion je Schritt nebeneinander, die erwartete Wirkung darüber. Diese dient genau einmal als Realität des Folgeschritts. Ein optionaler Bedarf erhält einen wiederkehrenden Platz je Schritt. Das Endergebnis steht oben.

- [x] **S105 · Lagebild nur im Goal Tree.** Als Leser möchte ich das Lagebild nur bei Zielbäumen nutzen.
  - **Wenn** ich CRT, FRT, PRT oder TT öffne, auch über `/#lagebild`, **dann** erscheinen weder Lagebildschalter noch Stift, Titel, Noten oder Begründungen. Ein Klick klappt weiterhin den Ast um.
  - **Wenn** ich das Profil eines bewerteten Goal Trees wechsle, **dann** bleiben die Bewertungen bis zur Rückkehr zum Goal Tree unverändert und gegen Bearbeitung geschützt. Ältere Zielbäume mit erkennbarem Zielknoten behalten das Lagebild.

## Vorschlag für den technischen Vertrag

| Variante | Vorteil | Nachteil |
|---|---|---|
| **1. JSON + lokales HTTP (Empfehlung)** | Direkt prüfbar, dieselbe Datenstruktur in Datei und API, keine zusätzlichen Parser | Mehr Syntax bei Handarbeit |
| 2. YAML + lokales HTTP | Lange Texte gut lesbar | Einrückung und Typumwandlungen können Inhalte verändern |
| 3. Markdown mit Diagrammblock + lokales HTTP | Passt zu Notizen in Obsidian | Text außerhalb des Blocks muss bei jedem Schreibvorgang erhalten bleiben |

Ein Prozess bedient genau eine Datei auf `127.0.0.1` an einem freien Port. Keine Dateipfade in der API. Nur lokale UI als Browser-Ursprung zulassen. API-Beschreibung mit Beispielen unter `/api/docs`. Keine externen Schriftarten oder Dienste.

**Datei:** UTF-8, lesbar eingerückt, `version`, `revision`, `nodes`, `edges`, `groups`, `strokes`. Knoten haben ID, Typ, Text, Position oben links, Breite, Höhe, Stil und optional Rolle, Gruppe und Fixierung. Kanten referenzieren IDs und tragen Typ, Richtung, Stil und Text. Vorschauen und Auswahl sind flüchtig. Speichern über temporäre Datei im selben Ordner und atomaren Austausch.

**Ergänzungen für UI und API:** `maxWidth` begrenzt die automatische Textbreite. `annotations` speichern ID, `targetId` (Box oder Kante), Typ, Inhalt, Anker und Versatz. `footnotes` enthalten ID und Erläuterung; Sternverweise nutzen `footnoteId`. `addAnnotation` und `addFootnote` sind auch im selben Stapel wie das Zielelement möglich. `update` und `remove` arbeiten auf den jeweiligen IDs. Die Layoutprüfung berücksichtigt die tatsächlich belegten Flächen aller Beschriftungen.

**API-Beispiel:** `GET /api/board` liefert den Stand. `POST /api/changes` nimmt einen Stapel mit Basisrevision entgegen:

```json
{
  "baseRevision": 0,
  "mode": "apply",
  "layout": "bottom-up",
  "operations": [
    {"op":"addNode","id":"ziel","text":"Projekt startklar","shape":"roundRect","fill":"#E8E3FF"},
    {"op":"addNode","id":"team","text":"Team steht"},
    {"op":"addNode","id":"plan","text":"Plan steht"},
    {"op":"addEdge","id":"e1","from":"team","to":"ziel","type":"arrow"},
    {"op":"addEdge","id":"e2","from":"plan","to":"ziel","type":"arrow"}
  ]
}
```

Weitere Operationen: `update`, `remove`, `group`, `moveGroup`, `ungroup`, `relayout`. `mode: "preview"` liefert eine Vorschau-ID und zeigt den Vorschlag im Browser. `POST /api/review` ist der gemeinsame Endpunkt für Layoutbefunde und Korrekturen einschließlich Gruppenabständen und freien Rechtecken. `GET /api/templates` liefert die Rollen für `insertTemplate`. Messungen verwenden achsenparallele Begrenzungsrechtecke einschließlich Text und Kontur; bei Rauten und Ellipsen ist das bewusst konservativ.

**Testaufteilung:** Geometrie und Layout mit festen Zahlenbeispielen; Speicher- und Konfliktfälle mit echten temporären Dateien und HTTP; Bedienablauf im Browser. Keine Cloud-Synchronisation, Benutzerverwaltung oder automatische fachliche Bewertung von Aussagen in der ersten Version.

## Bezug zum lokalen Korpus

Unter `~/Projekte/Training2/` dienten diese Beispiele als Grundlage für die Rollen und Beziehungen, nicht als zu importierende Inhalte:

- `Goal Tree Lernendes P-System/Goal Tree Lernendes P-System _v_final.md` – ASCII-Tree, Erfolgsfaktoren, Bedingungen, Cross-Links.
- `FRT Editing-Tool für Coding-Agent/FRT Editing-Tool für Coding-Agent _v_final.md` – Wirkungsrichtung, negative Äste und Gegenmaßnahmen.
