# ADR-0002: Darstellungsregeln je Baumtyp

- **Status**: Akzeptiert
- **Datum**: 2026-12-15
- **Entscheider**: Projektinhaber
- **Kontext-Anforderung**: S97–S104

## Kontext

Ein Pfeil kann eine notwendige Voraussetzung oder eine hinreichende Ursache ausdrücken. Die bisherige Haupthierarchie dient der Platzierung, kann aber beim Einklappen einen weiterhin benötigten Wirkungspfad verdecken. Eine Einfügevorlage allein legt die Bedeutung späterer Änderungen nicht fest.

## Optionen

| Option | Vorteil | Nachteil |
|---|---|---|
| A – Gemeinsamer Kern mit modularen Regelwerken | Fachregeln einzeln testbar, gemeinsame Zeichenfunktionen | Schnittstellen zwischen Regeln und Kern nötig |
| B – Rein deklarative JSON-Regeln | Einfache Rollen und Stile ohne Code änderbar | Schrittanordnung und Faltung geteilter Pfade sind schwer auszudrücken |
| C – Eigene Implementierung je Typ | Freie Gestaltung jedes Editors | Mehrfachpflege von Druck, Interaktion und API |

## Entscheidung

**Gewählt: Option A.** Ein Darstellungsprofil übersetzt die vom Autor angegebenen Klassen und Beziehungen in eine Zeichnung. Es bestimmt Klassenstile, Kennungen, Formen, Ausrichtung, Platzierung, Pfeilanschlüsse, Verbindungszeichen und Faltverhalten. Rollen und Vorgaben lassen sich als Daten beschreiben, Entscheidungen wie die Sichtbarkeit geteilter Ursachen als Funktionen. Der Kern übernimmt Zeichnen, Speicherung, Druck und API.

Das Profil bewertet weder Aussagen noch die fachliche Zulässigkeit von Beziehungen. Technische Dateiprüfung, geometrische Prüfung und vorhandene externe Befunde sind davon unabhängig.

## Konsequenzen

- Der Goal Tree ist die visuelle Referenz für sein eigenes Profil. Seine Regeln für Haupthierarchie und optionale Querverbindungen gelten nicht automatisch für andere Typen.
- Die Anordnung der Ebenen, die Pfeilrichtung und die Leserichtung werden getrennt beschrieben. Mehrere Wirkungen dürfen dieselbe Quelle nutzen, ohne dass das Layout dafür Knoten dupliziert oder Pfeile abwertet.
- Die Faltung verändert nur den sichtbaren Ausschnitt. Der Druck übernimmt die sichtbaren Beziehungen und ihre Verbindungszeichen.
- Der zusätzliche Aufwand liegt in typbezogenen Referenzfällen für Bearbeitung, Faltung und Druck. Erstes Referenzregelwerk ist der Goal Tree; der FRT liefert die Gegenprobe für gemeinsam genutzte Ursachen.

## Quellen und Bezüge

- [User Stories S97–S104](../Review/Whiteboard.md#regelwerke-je-baumtyp)
- Training2, `Ablage/Logical Thinking Process`: LTP07 §§ 2.9, 4.3, 6.1–6.4, 7.1–7.4 sowie die Artikel „Future Reality Tree“, „Prerequisite Tree“ und „Transition Tree“.
- [LTP-Praxistest](../../reports/Treeboard%20im%20LTP%20Praxistest.md)
- [Informationsebenen](0001-informationsebenen.md)
