# ADR-0006: Eigene Prüfebene pro Board

- **Status**: Akzeptiert
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber

## Kontext

Bei der manuellen Durchsicht sollen auch eingeklappte, zur Klärung markierte Knoten für einen externen KI-Client auffindbar sein. Ein Prüfhinweis bezieht sich auf die Aussage, unabhängig von Schulnote, Stichtag und externen Befunden.

## Optionen

| Option | Aufwand | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – `checks` in der Board-Datei | gering | Gemeinsamer Neustart- und Konflikttest | hoch | Größere Live-Nachrichten |
| B – Eigene Befundart in `findings` | mittel | Alle Befundfilter mitprüfen | mittel | Verfälscht fachliche Prüfabdeckung und Verlauf |
| C – Zweite Datei | hoch | Kopieren und Änderungen beider Dateien prüfen | hoch | Verwaiste Verweise und auseinanderlaufende Revisionen |

## Entscheidung

**A.** Die technische Knoten-ID verbindet Aussage und manuellen Prüfstand. Den Status vergibt der Mensch pro Knoten. Die eigene Abfrage für KI-Clients leitet den Kontext aus dem aktuellen Board ab, statt Texte und Beziehungen mitzuspeichern.

## Konsequenzen

Alte Boards und neue Knoten starten ohne Eintrag als „nicht geprüft“. Die Mehrfachauswahl bleibt lokal. Gespeicherte Prüfstände und Hinweise sind für alle verbundenen Clients verfügbar. Die KI kann gezielt nach „zur Klärung“ filtern. Beim Löschen eines Knotens entfällt sein Prüfstand.

Siehe [Informationsebenen](0001-informationsebenen.md).
