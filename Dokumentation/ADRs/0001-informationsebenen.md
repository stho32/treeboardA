# ADR-0001: Informationsebenen am Diagramm

**Status**: Akzeptiert  
**Datum**: 2026-12-15  
**Entscheider**: Umsetzung im Auftrag des Nutzers  
**Kontext-Anforderung**: S54–S64

## Kontext

Mehrere Stichtage, fachliche Feststellungen und Notizen gehören zu demselben Baum. Klappen, Hover und Druck sollen dieselben Informationen verwenden, ohne die Aussagen zu überschreiben.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A: Felder an Knoten und Kanten | gering | gut | mittel | Historische Stände verteilen sich über viele Elemente |
| B: Drei Sammlungen in der Board-Datei | mittel | sehr gut | hoch | Mehr Daten je Revision und Live-Update |
| C: Separate Dateien oder Dienste | hoch | mittel | hoch | Mehrere Revisionen müssen beim Laden und Speichern zusammenpassen |

## Entscheidung

**B.** Technische IDs verbinden die Sammlungen mit den Elementen. Damit deckt die vorhandene transaktionale API auch Vorschau, Konflikte und Live-Updates ab. Lagebilder sind übermittelte Stände; der externe Command bleibt für die fachliche Erhebung zuständig.

## Konsequenzen

Kennzahlen und Prüfabdeckung entstehen aus dem gesamten Hauptbaum, die Darstellung aus dem sichtbar gefalteten Ausschnitt. Die Revision umfasst alle Ebenen. Fachliche Einwände liefert der externe Prüfer; der geometrische Review bleibt unabhängig. Die separate Beispieldatei enthält nur ausdrücklich als fiktiv bezeichnete Fälle.
