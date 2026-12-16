# ADR-0004: Gleiche Rechte im LAN

- **Status**: Akzeptiert
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber

## Kontext

Treeboard läuft auf einem Rechner, der Benutzer arbeitet am selben Board auch von einem anderen Rechner. Die reine Leseansicht aus [ADR-0003](0003-lan-freigabe.md) verhindert dort schon das Anlegen eines Lagebilds.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – Gemeinsame Sitzung mit gleichen Rechten | Gering | Derselbe Ablauf über beide Adressen | Freigabe beenden | Alle Geräte im gewählten Subnetz dürfen das Board ändern |
| B – Umschaltbare Lese- und Schreibfreigabe | Mittel | Beide Modi und Übergänge prüfen | Modus umschalten | Laufende Browser können den falschen Modus anzeigen |
| C – Persönlicher Bearbeitungslink | Höher | Zusätzlich Ausgabe, Ablauf und Widerruf prüfen | Link widerrufen | Zugang hängt vom richtigen Link ab |

## Entscheidung

**Option A.** Die Freigabe soll den Arbeitsplatz wechseln lassen, ohne dafür eine Rolle auszuwählen. Beide Adressen verwenden dieselbe Oberfläche, API, Vorschau und Revisionsprüfung. Die Bindung an eine ausgewählte private Adresse, die Subnetzprüfung und die Prüfung von Host und Ursprung gelten weiter.

## Konsequenzen

- Die Freigabe umfasst auch das Beenden der Freigabe. Die Antwort muss ankommen, bevor der Server die LAN-Verbindungen trennt.
- Der Browser muss neue IDs über HTTP auch außerhalb von `localhost` erzeugen können. Der Abnahmetest legt deshalb Lagebild und Knoten über die LAN-Adresse an.
