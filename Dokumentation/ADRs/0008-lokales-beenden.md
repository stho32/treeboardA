# ADR-0008: Lokales Beenden der gemeinsamen Sitzung

- **Status**: Akzeptiert
- **Datum**: 2026-12-16
- **Entscheider**: Projektinhaber

## Kontext

Der Prozess hält die lokale Adresse und gegebenenfalls eine LAN-Adresse offen. Änderungen im Editor werden zeitversetzt geschrieben. Wenn der lokale Benutzer die Anwendung beendet, kann ein anderer Browser noch Daten im Speicher haben.

## Optionen

| Option | Komplexität | Testbarkeit | Reversibilität | Risiko |
|---|---|---|---|---|
| A – Nach dem Speichern im aufrufenden Tab stoppen | gering | ein Browser | hoch | Ausstehende Eingaben anderer Tabs gehen verloren |
| B – Alle Treeboard-Browser über den Ereignisstrom zum Speichern auffordern | mittel | zwei Browser und simulierte Schreibstörung | hoch | Ein nicht erreichbarer Browser kann das Beenden verzögern |
| C – Ungespeicherte Eingaben laufend als Entwürfe auf dem Server halten | hoch | Wiederherstellung und Konflikte je Entwurf | gering | Zweite Datenhaltung neben dem gespeicherten Stand |

## Entscheidung

**B.** Nur die lokale Adresse nimmt den Befehl zum Beenden des Prozesses an. Jeder verbundene Treeboard-Browser schließt seine Schreibvorgänge ab und meldet das Ergebnis über eine einmalige Kennung. Fehlt eine Antwort nach zehn Sekunden oder scheitert eine Speicherung, bleibt die Sitzung geöffnet.

## Konsequenzen

Die Bearbeitung und das Beenden der LAN-Freigabe bleiben gemäß [ADR-0004](0004-gleiche-rechte-im-lan.md) gleichberechtigt. Reine API-Abonnenten erhalten die Abschlussmeldung, müssen aber keine Browser-Eingaben quittieren. Der Prozess beendet beide Listener und die Ereignisströme. Über das Schließen des aufrufenden Tabs entscheidet der Browser.
