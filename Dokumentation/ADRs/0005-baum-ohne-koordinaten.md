# ADR-0005: Baum ohne gespeicherte Layoutgeometrie

- **Status**: Akzeptiert
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber
- **Erprobt durch**: Speicher- und Neustarttests mit allen fünf Baumtypen, Browserabnahme von Anzeige, Lagebild und Druck sowie eine Kopie des Software-Factory-Baums mit 108 Knoten

## Kontext

Die Datei enthielt sowohl die Gestaltungsvorgaben als auch die daraus berechnete Zeichnung. Nach Textänderungen, bei einem Ausschnitt oder mit Begründungen im Lagebild passen die alten Positionen nicht mehr zu den Boxen. Ein gespeicherter Pfeilweg kann dabei quer durch einen Knoten führen.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – Baum speichern, Zeichnung bei Bedarf ableiten | Gering | Dieselben Daten vor und nach Neustart vergleichen | Alte Dateien lesbar | Manuelle Altanordnungen gehen beim Speichern verloren |
| B – Koordinaten als Cache mit Versionsschlüssel | Hoch | Alle Änderungen an Eingaben und Layouter prüfen | Cache entfernbar | Veraltete Geometrie bei fehlender Invalidierung |
| C – Nur manuell platzierte Elemente speichern | Mittel | Mischfälle je Ansicht prüfen | Positionen entfernbar | Alte Dateien unterscheiden manuelle und berechnete Positionen nicht |

## Entscheidung

**Option A.** Die Datei hält den Baum, die Reihenfolge der Knoten und Pfeile sowie die Gestaltungsvorgaben. Dazu gehören die maximale Textbreite je Knoten, Abstände und die Ausrichtung. Der vorhandene Layouter bestimmt Positionen, Abmessungen, Staffelung und Pfeilwege. Ein zweiter, manueller Layoutzustand würde bei jedem Wechsel des sichtbaren Teilbaums eine Vorrangregel erfordern.

## Konsequenzen

- Das Öffnen alter Dateien ignoriert die Layoutgeometrie und schreibt nichts. Der nächste Speichervorgang lässt sie weg. Freihandstriche sind gezeichneter Inhalt.
- Die API liefert für den Editor weiterhin ein vermessenes Board. Änderungen und Vorschauen durchlaufen denselben Layouter. Knoten und Gruppen lassen sich weder verschieben noch fixieren.
- Die Reihenfolge der Hauptpfeile legt die Reihenfolge der Kinder fest. Der Markdown-Abgleich ändert sie bei Bedarf, ohne Pfeile samt Verweisen zu löschen.
- Anzeige, Lagebild und Druck verwenden die sichtbaren Knoten und ihre Texte. Begründungen, Faltung und Seitenaufteilung bleiben ansichtsspezifisch. Beim Falten verschiebt sich der Bildausschnitt, damit der angeklickte Knoten im Blick bleibt.
- Bei gleichen Daten, Ansichtsoptionen und gleicher Layouter-Version ist die Zeichnung reproduzierbar. Änderungen am Layouter können die Darstellung bestehender Bäume verändern.

## Bezüge

- [Datei und Laufzeitboard](../API.md#datei-und-laufzeitboard)
- [Speicher- und Neustarttests](../../tests/dateiformat.test.mjs)
