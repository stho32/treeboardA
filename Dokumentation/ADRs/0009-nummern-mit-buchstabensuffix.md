# ADR-0009: Knotennummern mit optionalem Buchstabensuffix

- **Status**: Akzeptiert
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber

## Kontext

In Zielbäumen kommen `NC #102`, `NC #102a` und `NC #102b` nebeneinander vor. Der Import legte die Buchstabenkennungen bisher als Knoten ohne Klasse an. Ihre technischen IDs werden bereits für Pfeile, Notizen und Bewertungen verwendet.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – Ganze Zahl und optionaler Buchstabe | mittel | Vergabe und Abgleich getrennt prüfbar | hoch | Alle Belegungsprüfungen müssen den Buchstaben berücksichtigen |
| B – Im Markdown rein numerisch umnummerieren | gering im Werkzeug | Abgleich je Baum | gering | Verweise in anderen Dokumenten verlieren ihr Ziel |
| C – Freie alphanumerische Kennungen | hoch | Zusätzliche Regeln für die Automatik nötig | gering | Keine eindeutige nächste Nummer oberhalb der Elternnummer |

## Entscheidung

**A.** `number` bleibt eine ganze Zahl. `suffix` ist optional und enthält einen Kleinbuchstaben von `a` bis `z`. Die Kombination aus Nummernkreis, Zahl und Suffix ist eindeutig. Der Buchstabe sagt nichts über die Einhängung aus: Die Hierarchie bestimmen die Hauptpfeile.

## Konsequenzen

Die Automatik vergibt nur reine Zahlen. Ein manuell vergebenes `102a` belegt daher nicht die `102`. Beim Markdown-Abgleich erhalten bisher klassenlose Bedingungen ihre Kennung am bestehenden Knoten. Die technische ID bleibt erhalten, die Kennung entfällt im Text.
