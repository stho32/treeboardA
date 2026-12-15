"use strict";
// ZB00005, v_final vom 06.10.2026, Abschnitt „Der Tree“ (ohne Verweise auf Nachbarbäume).
const zielbaumDaten = {
  "GOAL": {
    "text": "Qualitativ hochwertige Softwareentwicklung als Basis für hohen Durchsatz",
    "eltern": null,
    "quer": []
  },
  "CSF #1": {
    "text": "Die gelieferte Software ist änderbar.",
    "eltern": "GOAL",
    "quer": []
  },
  "NC #100": {
    "text": "Jedes Code-Element hat die kleinste Reichweite, die seine legitimen Verwender erlauben",
    "eltern": "CSF #1",
    "quer": []
  },
  "NC #108": {
    "text": "Code wird nicht über die Grenze eines Bounded Context hinweg geteilt",
    "eltern": "NC #100",
    "quer": []
  },
  "NC #102": {
    "text": "Der Code ist für jedes Teammitglied lesbar",
    "eltern": "CSF #1",
    "quer": [
      "NC #300"
    ]
  },
  "NC #106": {
    "text": "Kritik am Code wird offen geäußert",
    "eltern": "NC #102",
    "quer": []
  },
  "NC #103": {
    "text": "Der Code spiegelt die Domäne wider",
    "eltern": "CSF #1",
    "quer": []
  },
  "NC #109": {
    "text": "Die Bezeichner im Code sind die Begriffe der Stakeholder",
    "eltern": "NC #103",
    "quer": []
  },
  "NC #110": {
    "text": "Jede fachliche Regel hat im Code einen eigenen, erkennbaren Ort",
    "eltern": "NC #103",
    "quer": []
  },
  "NC #107": {
    "text": "Eine Änderung, die bestehendes Verhalten bricht, fällt vor der Auslieferung auf",
    "eltern": "CSF #1",
    "quer": []
  },
  "NC #111": {
    "text": "Eine fehlerhafte Änderung lässt sich mit geringem Aufwand zurücknehmen",
    "eltern": "CSF #1",
    "quer": []
  },
  "CSF #2": {
    "text": "Die gelieferte Software löst das wirkliche Problem der Stakeholder.",
    "eltern": "GOAL",
    "quer": []
  },
  "NC #200": {
    "text": "Wir erhalten zuverlässige Informationen über das Problem der Stakeholder",
    "eltern": "CSF #2",
    "quer": [
      "NC #207"
    ]
  },
  "NC #213": {
    "text": "Ansprechpartner können das Problem erklären",
    "eltern": "NC #200",
    "quer": []
  },
  "NC #204": {
    "text": "Ansprechpartner kennen ihre Domäne",
    "eltern": "NC #213",
    "quer": []
  },
  "NC #214": {
    "text": "Ansprechpartner nehmen sich die Zeit, das Problem zu erklären",
    "eltern": "NC #213",
    "quer": []
  },
  "NC #215": {
    "text": "Ansprechpartner reagieren, bevor die Arbeit wegen der offenen Frage stockt",
    "eltern": "NC #213",
    "quer": [
      "NC #216"
    ]
  },
  "NC #211": {
    "text": "Der Bedarf ist korrekt ermittelt",
    "eltern": "CSF #2",
    "quer": []
  },
  "NC #228": {
    "text": "Wir haben den Bedarf richtig verstanden",
    "eltern": "CSF #2",
    "quer": []
  },
  "NC #205": {
    "text": "Bei uns herrscht psychologische Sicherheit",
    "eltern": "NC #228",
    "quer": [
      "NC #106",
      "NC #310"
    ]
  },
  "NC #217": {
    "text": "Kritik wird nicht-bloßstellend gegeben",
    "eltern": "NC #205",
    "quer": []
  },
  "NC #218": {
    "text": "Fehler werden ohne Sanktion aufgearbeitet",
    "eltern": "NC #205",
    "quer": []
  },
  "NC #219": {
    "text": "Nichtwissen wird offen zugegeben",
    "eltern": "NC #205",
    "quer": []
  },
  "NC #220": {
    "text": "Abweichende Meinungen werden geäußert",
    "eltern": "NC #205",
    "quer": []
  },
  "NC #229": {
    "text": "Abweichende Meinungen werden gehört",
    "eltern": "NC #205",
    "quer": []
  },
  "NC #216": {
    "text": "Ansprechpartner entscheiden, bevor die Arbeit wegen der offenen Frage stockt",
    "eltern": "NC #228",
    "quer": []
  },
  "NC #227": {
    "text": "Der Bedarf ist verbindlich festgehalten",
    "eltern": "CSF #2",
    "quer": []
  },
  "NC #201": {
    "text": "Der Bedarf ist eindeutig dokumentiert",
    "eltern": "NC #227",
    "quer": []
  },
  "NC #202": {
    "text": "Für den Bedarf ist festgelegt, woran seine Erfüllung geprüft wird",
    "eltern": "NC #227",
    "quer": [
      "NC #221"
    ]
  },
  "NC #230": {
    "text": "Änderungen am Bedarf werden ausdrücklich vereinbart",
    "eltern": "NC #227",
    "quer": []
  },
  "NC #212": {
    "text": "Der Bedarf ist korrekt umgesetzt",
    "eltern": "CSF #2",
    "quer": []
  },
  "NC #221": {
    "text": "Die Umsetzung ist vor der Auslieferung nachweislich gegen die festgelegten Prüfkriterien geprüft",
    "eltern": "NC #212",
    "quer": []
  },
  "NC #226": {
    "text": "Neue Funktionen lassen sich vor der Auslieferung prüfen",
    "eltern": "NC #221",
    "quer": []
  },
  "NC #223": {
    "text": "Was ausgeliefert wird, hat ein Mensch verstanden",
    "eltern": "NC #212",
    "quer": []
  },
  "NC #207": {
    "text": "Unser Bedarfsverständnis ist aktuell",
    "eltern": "CSF #2",
    "quer": []
  },
  "NC #206": {
    "text": "Wir erhalten Feedback aus der Produktion",
    "eltern": "NC #207",
    "quer": []
  },
  "CSF #3": {
    "text": "Die gelieferte Software ist nachhaltig.",
    "eltern": "GOAL",
    "quer": []
  },
  "NC #320": {
    "text": "Die Code-Basis veraltet nicht",
    "eltern": "CSF #3",
    "quer": []
  },
  "NC #300": {
    "text": "Kritisches Wissen ist bei uns auf mehrere Personen verteilt",
    "eltern": "NC #320",
    "quer": [
      "CSF #1"
    ]
  },
  "NC #324": {
    "text": "Die Zahl der Technologien und Versionen, die wir beherrschen müssen, ist klein",
    "eltern": "NC #320",
    "quer": []
  },
  "NC #310": {
    "text": "Veraltung wird offen benannt",
    "eltern": "NC #320",
    "quer": []
  },
  "NC #321": {
    "text": "Was von außen kommt, gefährdet die Bausubstanz nicht",
    "eltern": "CSF #3",
    "quer": []
  },
  "NC #302": {
    "text": "Die Abhängigkeiten der Software sind aktuell",
    "eltern": "NC #321",
    "quer": []
  },
  "NC #303": {
    "text": "Bei Lieferanten-Ausstieg bleibt der Tech-Stack betriebsfähig",
    "eltern": "NC #321",
    "quer": []
  },
  "NC #304": {
    "text": "Es gibt keine bekannten Sicherheitslücken",
    "eltern": "NC #321",
    "quer": []
  },
  "NC #311": {
    "text": "Übernahmebedingungen für fremd erstellten Code sind vorab geklärt",
    "eltern": "NC #321",
    "quer": []
  },
  "NC #312": {
    "text": "Eigentum am Code ist geklärt",
    "eltern": "NC #311",
    "quer": [
      "NC #313"
    ]
  },
  "NC #317": {
    "text": "Lizenzen sind geklärt",
    "eltern": "NC #311",
    "quer": []
  },
  "NC #313": {
    "text": "Pflegeverantwortung ist zugewiesen",
    "eltern": "NC #311",
    "quer": []
  },
  "NC #314": {
    "text": "Fremder Code fügt sich in unseren Stack ein",
    "eltern": "NC #311",
    "quer": [
      "NC #324"
    ]
  },
  "NC #325": {
    "text": "Das Wissen der Ersteller fremden Codes geht uns nicht verloren",
    "eltern": "NC #311",
    "quer": []
  },
  "NC #316": {
    "text": "Die erwartbare technische Drift über die Lebensdauer ist ein entschiedenes Kriterium der Technologiewahl",
    "eltern": "NC #321",
    "quer": [
      "NC #324"
    ]
  },
  "NC #305": {
    "text": "Build und Prüfung liefern unabhängig von Person und Rechner dasselbe Ergebnis",
    "eltern": "CSF #3",
    "quer": [
      "CSF #1"
    ]
  },
  "NC #306": {
    "text": "Die Build-Fähigkeit hängt an keiner einzelnen Maschine",
    "eltern": "CSF #3",
    "quer": []
  },
  "NC #319": {
    "text": "Die Software schützt vor unbeabsichtigtem Datenverlust",
    "eltern": "CSF #3",
    "quer": []
  },
  "NC #323": {
    "text": "Wir können Störungen im Betrieb beheben",
    "eltern": "CSF #3",
    "quer": []
  },
  "NC #309": {
    "text": "Wir können die Ursache einer Störung im Betrieb finden",
    "eltern": "NC #323",
    "quer": []
  },
  "NC #308": {
    "text": "Die Software ist jederzeit auslieferbar",
    "eltern": "NC #323",
    "quer": [
      "CSF #2"
    ]
  }
};
