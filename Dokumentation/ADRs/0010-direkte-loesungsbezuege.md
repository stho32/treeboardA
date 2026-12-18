# ADR-0010: Direkte Bezüge bestehender Lösungen

- **Status**: Akzeptiert
- **Datum**: 2026-12-17
- **Entscheider**: Projektinhaber
- **Ergänzt**: [ADR-0007 – Teilbäume im Ergänzungsbereich](0007-teilbaeume-im-ergaenzungsbereich.md)

## Kontext

Ein einzelner Schritt eines Workshops kann eine weitere Bedingung, eine Lösung oder eine Annotation betreffen. Er soll dabei seine Kennung, seinen Elternknoten und seine eigenen Kinder behalten. Die bisherige Beschränkung auf Bezüge von Wurzeln zum Hauptdiagramm reicht dafür nicht aus.

## Optionen

| Option | Aufwand | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – `reference` auch für Unterlösungen und zwischen Ergänzungen | mittel | Bestehende Kanten und Traversierungen prüfbar | hoch | Rolle innerhalb des Ergänzungsbereichs ausdrücklich auswerten |
| B – Eigene Kantenrolle für Lösungsverknüpfungen | mittel | Eigene Fälle in jeder Ansicht | mittel | Unterschiedliche Behandlung gleichartiger Bezüge |
| C – Separate Liste der Lösungsbezüge | hoch | Zusätzlicher Abgleich beim Laden | gering | Zwei Quellen für Darstellung und Löschen |

## Entscheidung

**A.** Ein zusätzlicher Bezug hat dieselbe Bedeutung wie ein bisheriger Wurzelbezug. Die vorhandene Rolle `reference` genügt dafür und lässt sich mit dem bestehenden Verlauf einzeln rückgängig machen. Die Lösung ist die Quelle, der angeklickte Knoten das Ziel des gepunkteten Pfeils.

Zwischen Ergänzungen bedeutet nur ein ausdrücklich gesetztes `reference` einen Bezug. Die bisherige Vorgabe für einen neuen Unterknoten bleibt `primary`. Nur diese Elternpfeile bilden die kreisfreie Hierarchie und zählen für die Noten.

## Konsequenzen

Beim Einklappen und Löschen zählen auch alternative Wege über andere Bezüge. Eine extern angebundene Unterlösung bleibt mit ihren Kindern erhalten und erscheint ohne ihren Elternpfeil als eigene Wurzel. Ein ausdrücklich gelöschter Knoten selbst entfällt immer. Die Entscheidung über den übrigen Ast muss unabhängig von der Reihenfolge der Pfeile fallen. Das Dateiformat benötigt keine zusätzlichen Felder.
