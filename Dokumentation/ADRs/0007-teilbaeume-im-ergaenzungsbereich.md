# ADR-0007: Teilbäume im Ergänzungsbereich

- **Status**: Akzeptiert; die Beschränkung auf Wurzelbezüge ist durch [ADR-0010 · Direkte Bezüge bestehender Lösungen](0010-direkte-loesungsbezuege.md) abgelöst.
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber

## Kontext

Lösungen und Annotationen können mehrere Aussagen im Hauptdiagramm betreffen. Darunter sollen detailliertere Lösungen stehen, ohne die Bedingungen des Zielbaums oder die Wirkungen eines Netzes zu verändern.

## Optionen

| Option | Aufwand | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – `primary` innerhalb der Ergänzungen, `reference` über die Trennlinie | mittel | Bestehende Baumregeln nutzbar | hoch | Bereiche vor dem Layout trennen |
| B – Eigene Kantenrolle für Unterlösungen | mittel | Eigene Fälle in allen Traversierungen | mittel | Abweichende Navigation und Löschregeln |
| C – Eingebettete Bäume je Ergänzung | hoch | Getrenntes Layout einfach | gering | Neue ID- und API-Regeln für Suche, Gruppen und Notizen |

## Entscheidung

**A.** Die Endpunkte bestimmen die Rolle. Nur die Wurzeln eines Ergänzungsbaums haben direkte Bezüge zum Hauptdiagramm; ein Kind hat genau einen Elternknoten. Das macht Falten, Suchen und Löschen eindeutig. Für die Anordnung werden zusammengehörige Bäume und Gruppen mit ihren vollständigen Breiten am Bezug ausgerichtet.

## Konsequenzen

Die Reihenfolge der Hauptpfeile gilt auch unter der Trennlinie. Ein geteilter Lösungsbaum bleibt bis zum letzten Bezug erhalten. Kreisförmige und mehrdeutige Elternbeziehungen werden auch beim Laden abgewiesen. Bestehende flache Ergänzungen brauchen keine Konvertierung.
