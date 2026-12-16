# ADR-0003: LAN-Freigabe einer Treeboard-Sitzung

- **Status**: Akzeptiert; die Beschränkung auf Lesen ist durch [ADR-0004 · Gleiche Rechte im LAN](0004-gleiche-rechte-im-lan.md) abgelöst.
- **Datum**: 2026-12-16
- **Kontext**: Die temporäre LAN-Freigabe hat beim Weiterleiten HTML, JavaScript und CSS verändert. Dadurch zeigte derselbe Goal Tree im LAN „Prüffragen“ anstelle des Lagebilds. Eine Freigabe soll die gespeicherten Änderungen live zeigen und das Schreiben auf den lokalen Rechner begrenzen.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – Zweiter HTTP-Listener im selben Prozess | Mittel: Start und Ende separat verwalten | Beide Adressen direkt prüfbar | Hoch: LAN-Listener schließen | Ein belegter Port am gewählten Adapter verhindert die Freigabe |
| B – Ein Listener für alle Netzwerkkarten | Gering beim Start | Zugriffsregeln für alle Adapter prüfen | Mittel: zur Änderung der Bindung neu starten | Auch auf nicht gewählten Netzen erreichbar |
| C – Statische Lesekopie exportieren | Gering für einen Stand | Datei unabhängig prüfbar | Hoch: Kopie entfernen | Veraltete Ansicht nach Änderungen, eigener Verteilschritt |

## Entscheidung

**Option A.** Treeboard öffnet auf ausdrücklichen Wunsch eine private IPv4-Adresse am selben Port wie `127.0.0.1`. Die beiden Listener nutzen dieselbe Sitzung und dieselben Oberflächendateien. Die LAN-Seite darf nur aus dem gewählten Subnetz auf die Ansicht, das gespeicherte Board und dessen Live-Änderungen zugreifen. Der Server entscheidet über die Berechtigung unabhängig von URL-Fragmenten und Angaben des Browsers.

## Konsequenzen

- Vorschauen, Schreibzugriffe und die Steuerung der Freigabe bleiben lokal. Das vollständige gespeicherte Board einschließlich Notizen und Bewertungen ist im gewählten Netz lesbar.
- Beenden trennt auch offene Live-Verbindungen. Die lokale Sitzung läuft weiter. Die Freigabe steht nicht in der Board-Datei; für einen Start mit Freigabe gibt es `--lan`.
- Ein zweiter belegter Port oder eine fehlende Adresse müssen erkennbar sein. Es gibt keinen Rückfall auf eine Bindung an alle Netzwerkkarten.
