"use strict";
import {test} from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawnSync} from "node:child_process";
import {entwirf} from "../board/operationen.mjs";
import {validiere} from "../server/datei.mjs";
import {liesZielbaum,gleicheAb} from "../import/zielbaum.mjs";

const leer = {version:1,revision:0,nodes:[],edges:[],groups:[],strokes:[]};

test("Markdown-Abgleich aktualisiert Aussagen und behält Beschreibungen sowie Tag-IDs",()=>{
    const importiere = (board,text)=>entwirf(board,{operations:gleicheAb(board,liesZielbaum(text)).operationen});
    const basis = importiere(leer,listenform);
    const mitTag = entwirf(basis,{operations:[
        {op:"addTag",id:"risiko",name:"Risiko",description:"**Definition**"},
        {op:"update",id:"NC #100",description:"  Beispiel\n",tagIds:["risiko"]}
    ]});
    const neu = importiere(mitTag,listenform.replace("Jedes Element","Jeder Teil"));
    const n = neu.nodes.find(box=>box.id==="NC #100");
    assert.match(n.text,/Jeder Teil/);
    assert.equal(n.description,"  Beispiel\n");
    assert.deepEqual(n.tagIds,["risiko"]);
    assert.deepEqual(neu.tags,mitTag.tags);
});

const listenform = `**ZB00005** · [[Zielbaum-Register|Register]]

## Der Tree

- **ZIEL: Gute Software als Basis für Durchsatz**
  - **CSF #1 Die Software ist änderbar.** Leitsatz: Änderungen gelingen mit geringem Risiko.
    - NC #100 Jedes Element hat die kleinste Reichweite
      - NC #108 Code wird nicht über Kontextgrenzen geteilt
    - NC #102 Der Code ist lesbar \`→ #300\`
  - **CSF #2 — Betrieben:** Die Anwendungen laufen dauerhaft \`[Stoßdämpfer]\`
    - #300 Wissen ist verteilt \`* → CSF #1\` \`⇄ ZB00014#401, #207\`
    - #117 Zuarbeit eingeplant \`← #100\`

\`→ #nnn\` = Mehrfachverwendung

**Zählung:** 5 Bedingungen

## Erklärung der Punkte

- NC #999 gehört nicht mehr zum Übersichtsbaum
`;

const absatzform = `## Der Baum auf einen Blick

**Ziel: Planbar liefern.**

- **CSF #1 — Verlässlich liefern**
  - **NC #10 — Ehrlicher Plan** *(→ eigener Zielbaum)*
    - *#10a Auftrag klar*
      - #107\\* Ziel definiert *(→ 2)*
      - #110a Eigentümerschaft zugeordnet
- **CSF #2 — Besser werden**
  - #201 Rückblick findet statt *(→ #10)*
  - #107 \`*\` (aus CSF #1)
`;

function baue(markdown,board=leer) {
    const neu = entwirf(board,{operations:gleicheAb(board,liesZielbaum(markdown)).operationen});
    validiere(neu);
    return neu;
}

function kanten(board) {
    return board.edges.map(k=>`${k.id} [${k.role}]`).sort();
}

test("S106: Listenform liefert Ziel, CSF, Bedingungen und Mehrfachverwendungen",()=>{
    const baum = liesZielbaum(listenform);
    assert.equal(baum.kennung,"ZB00005");
    assert.deepEqual(baum.knoten.map(k=>[k.id,k.eltern,k.text]),[
        ["GOAL",null,"Gute Software als Basis für Durchsatz"],
        ["CSF #1","GOAL","Die Software ist änderbar."],
        ["NC #100","CSF #1","Jedes Element hat die kleinste Reichweite"],
        ["NC #108","NC #100","Code wird nicht über Kontextgrenzen geteilt"],
        ["NC #102","CSF #1","Der Code ist lesbar"],
        ["CSF #2","GOAL","Betrieben: Die Anwendungen laufen dauerhaft"],
        ["NC #300","CSF #2","Wissen ist verteilt"],
        ["NC #117","CSF #2","Zuarbeit eingeplant"]
    ]);
    assert.deepEqual(baum.querpfeile,[["NC #102","NC #300"],["NC #300","CSF #1"],["NC #100","NC #117"]]);
    assert.deepEqual(baum.warnungen,[]);
});

test("S106: Absatzform kennt Bereiche, Zweitnennungen und den Vermerk am Ankerknoten",()=>{
    const baum = liesZielbaum(absatzform);
    assert.deepEqual(baum.knoten.map(k=>[k.id,k.eltern,k.text]),[
        ["GOAL",null,"Planbar liefern."],
        ["CSF #1","GOAL","Verlässlich liefern"],
        ["NC #10","CSF #1","Ehrlicher Plan (→ eigener Zielbaum)"],
        ["NC #10a","NC #10","Auftrag klar"],
        ["NC #107","NC #10a","Ziel definiert"],
        ["NC #110a","NC #10a","Eigentümerschaft zugeordnet"],
        ["CSF #2","GOAL","Besser werden"],
        ["NC #201","CSF #2","Rückblick findet statt"]
    ]);
    assert.deepEqual(baum.querpfeile,[["NC #107","CSF #2"],["NC #201","NC #10"]]);
});

test("S106: Ein Pfeil auf einen CSF mit genanntem Knoten führt zum Knoten, Sammelvermerke bleiben ohne Wirkung",()=>{
    const baum = liesZielbaum(listenform
        .replace("`* → CSF #1`","`* → CSF #1 (#100, #102)`")
        .replace("    - #117","    - *(übergreifend hierher: #102)*\n    - #117"));
    assert.deepEqual(baum.querpfeile,[["NC #102","NC #300"],["NC #300","NC #100"],["NC #300","NC #102"],["NC #100","NC #117"]]);
    assert.deepEqual(baum.warnungen,[]);
});

test("S106: Ein Pfeil auf einen unbekannten Knoten wird Warnung statt Kante",()=>{
    const baum = liesZielbaum(listenform.replace("→ #300","→ #999"));
    assert.deepEqual(baum.querpfeile,[["NC #300","CSF #1"],["NC #100","NC #117"]]);
    assert.deepEqual(baum.warnungen,["NC #102 → #999: Ziel fehlt im Übersichtsbaum."]);
});

test("S106: Ohne Übersichtsbaum oder Ziel scheitert das Lesen mit Grund",()=>{
    assert.throws(()=>liesZielbaum("## Uebersicht (ASCII)\n\nGOAL\n └─ CSF"),/Übersichtsbaum/);
    assert.throws(()=>liesZielbaum("## Der Tree\n\n- **CSF #1 Ohne Ziel**\n"),/Ziel/);
});

test("S106: Ein leeres Board wird als Goal Tree mit Kennungen des Baums aufgebaut",()=>{
    const board = baue(listenform);
    assert.equal(board.treeType,"goalTree");
    assert.deepEqual(board.nodes.map(n=>[n.id,n.label,n.classId]),[
        ["GOAL","GOAL 01","goal"],["CSF #1","CSF #1","factor"],["NC #100","NC #100","condition"],
        ["NC #108","NC #108","condition"],["NC #102","NC #102","condition"],["CSF #2","CSF #2","factor"],
        ["NC #300","NC #300","condition"],["NC #117","NC #117","condition"]
    ]);
    assert.deepEqual(kanten(board),[
        "CSF #1 → GOAL [primary]","CSF #2 → GOAL [primary]","NC #100 → CSF #1 [primary]","NC #100 → NC #117 [secondary]",
        "NC #102 → CSF #1 [primary]","NC #102 → NC #300 [secondary]","NC #108 → NC #100 [primary]",
        "NC #117 → CSF #2 [primary]","NC #300 → CSF #1 [secondary]","NC #300 → CSF #2 [primary]"
    ]);
    const ziel = board.nodes.find(n=>n.id==="GOAL");
    const faktor = board.nodes.find(n=>n.id==="CSF #1");
    assert(ziel.y<faktor.y,"Das Ziel steht nach dem Anordnen über dem Erfolgsfaktor.");
});

test("S106: Ein neues Board trägt Breiten, Farben und Abstände des Hausstils",()=>{
    const board = baue(listenform);
    const box = id=>board.nodes.find(n=>n.id===id);
    assert.deepEqual(["GOAL","CSF #1","NC #100"].map(id=>box(id).maxWidth),[406,290,146]);
    assert.deepEqual([box("NC #100").fill,box("NC #100").stroke],["#ffffff","#617291"]);
    const farbe = id=>board.edges.find(k=>k.id===id).stroke;
    assert.deepEqual([farbe("NC #100 → CSF #1"),farbe("NC #102 → NC #300")],["#506078","#a55420"]);
    assert.equal(board.levelGap,46);
    assert.deepEqual(board.spacing,{sameGroup:10,betweenGroups:24,betweenBranches:64});
    assert.equal(board.compactWidth,1314);
    assert.equal(baue(absatzform).nodes.find(n=>n.id==="NC #10a").maxWidth,146);
});

test("S106: Ein breiter Baum wird beim Aufbau in der Höhe gestaffelt, ein späterer Abgleich lässt Abstände stehen",()=>{
    const faktoren = [1,2,3].map(f=>`  - **CSF #${f} Erfolgsfaktor ${f}**\n`+[0,1,2,3,4,5].map(b=>
        `    - NC #${f}${b}0 Bedingung ${f}${b} mit einem längeren Text\n      - NC #${f}${b}1 Unterbedingung eins\n      - NC #${f}${b}2 Unterbedingung zwei\n`).join("")).join("");
    const breit = `## Der Baum\n\n- **ZIEL: Breiter Baum**\n${faktoren}`;
    const board = baue(breit);
    const breite = bild=>Math.max(...bild.nodes.map(n=>n.x+n.width))-Math.min(...bild.nodes.map(n=>n.x));
    const ungestaffelt = entwirf(board,{operations:[{op:"relayout",compactWidth:false}]});
    assert(breite(board)<breite(ungestaffelt)*.75,`${breite(board)} gegen ${breite(ungestaffelt)}`);

    const eigen = entwirf(board,{operations:[{op:"setSpacing",levelGap:60}]});
    const {operationen} = gleicheAb(eigen,liesZielbaum(breit.replace("Breiter Baum","Breiter Baum, umbenannt")));
    assert.deepEqual(operationen,[{op:"update",id:"GOAL",text:"Breiter Baum, umbenannt"}]);
    const {operationen:mitAnordnung} = gleicheAb({...eigen,compactWidth:900},liesZielbaum(breit),{anordnen:true});
    assert.deepEqual(mitAnordnung,[{op:"relayout",compactWidth:900}]);
});

test("Buchstabenkennungen werden auch unter 100 als Bedingungen mit eigener Kopfzeile importiert",()=>{
    const board = baue(absatzform);
    const bereich = board.nodes.find(n=>n.id==="NC #10a");
    assert.equal(bereich.classId,"condition");
    assert.equal(bereich.numberRangeId,"nc");
    assert.equal(bereich.number,10);
    assert.equal(bereich.suffix,"a");
    assert.equal(bereich.header,"NC #10a");
    assert.equal(bereich.text,"Auftrag klar");
    assert.deepEqual(gleicheAb(board,liesZielbaum(absatzform)).operationen,[]);
});

test("Ein ungültiges Suffix darf weder eine kürzere NC verdrängen noch einen Querpfeil dorthin lenken",()=>{
    const mitFehler = absatzform.replace("*#10a Auftrag","#10aa Falsche Kennung\n    - *#10a Auftrag");
    assert.throws(()=>liesZielbaum(mitFehler),/#10aa/);
    const baum = liesZielbaum(absatzform.replace("→ #10)","→ #10aa)"));
    assert.deepEqual(baum.warnungen,["NC #201 → #10aa: Ziel fehlt im Übersichtsbaum."]);
    assert(!baum.querpfeile.some(([von])=>von==="NC #201"));
});

test("Der Abgleich übernimmt klassenlose NCs am selben Knoten, samt Querpfeil, Gestaltung und Bewertungen",()=>{
    const markdown = `## Der Baum
- **ZIEL: Training wirkt**
  - CSF #1 Der Kunde erreicht sein Ziel
    - #102 Der Kunde bleibt dabei
      - NC #102a Fortschritt sichtbar \`→ #302\`
      - #102b Übung bekannt
    - #302 Weiterempfehlung`;
    const id = "NC #102a";
    const alt = entwirf(baue(markdown),{operations:[
        {op:"update",id,shape:"ellipse",maxWidth:215},
        {op:"addNote",id:"notiz",targetId:id,kind:"workshop",text:"Beispiel mitbringen"},
        {op:"setCheck",targetId:id,status:"discuss"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[{targetId:id,value:2}]}
    ]});
    for (const box of alt.nodes.filter(n=>[id,"NC #102b"].includes(n.id))) {
        for (const feld of ["classId","numberRangeId","number","suffix","label","header","headerColor"]) delete box[feld];
    }
    alt.nodes.find(n=>n.id===id).text = "#102a Fortschritt sichtbar";
    const baum = liesZielbaum(markdown);
    assert.equal(gleicheAb(alt,baum).unterschiede.length,2);
    const neu = baue(markdown,alt);
    const a = neu.nodes.find(n=>n.id===id);
    assert.equal(a.text,"Fortschritt sichtbar");
    assert.equal(a.shape,"ellipse");
    assert.equal(a.maxWidth,215);
    assert.deepEqual(neu.nodes.filter(n=>n.classId==="condition").map(n=>n.label),["NC #102",id,"NC #102b","NC #302"]);
    assert(neu.edges.some(k=>k.from===id && k.to==="NC #302" && k.role==="secondary"));
    assert.deepEqual(neu.edges,alt.edges);
    assert.deepEqual(neu.notes,alt.notes);
    assert.deepEqual(neu.checks,alt.checks);
    assert.deepEqual(neu.assessments,alt.assessments);
    assert.deepEqual(gleicheAb(neu,baum).operationen,[]);
});

test("S106: Ein unveränderter Baum erzeugt keine Operation",()=>{
    const {operationen,unterschiede} = gleicheAb(baue(listenform),liesZielbaum(listenform));
    assert.deepEqual(operationen,[]);
    assert.deepEqual(unterschiede,[]);
});

test("S106: Eine neue Geschwisterfolge ordnet vorhandene und eingefügte Äste ohne Verlust der Pfeilnotiz",()=>{
    const markdown = `## Der Baum
- **ZIEL: Liefern**
  - CSF #1 Qualität
    - #101 Prüfen
    - #102 Verbessern`;
    const pfeil = "NC #101 → CSF #1";
    const alt = entwirf(baue(markdown),{operations:[
        {op:"update",id:pfeil,stroke:"#338844"},
        {op:"addNote",id:"hinweis",targetId:pfeil,kind:"explanation",text:"Begründung"}
    ]});
    const getauscht = markdown.replace("    - #101 Prüfen\n    - #102 Verbessern","    - #102 Verbessern\n    - #101 Prüfen");
    const linksNachRechts = board=>board.nodes.filter(n=>n.classId==="condition").sort((a,b)=>a.x-b.x).map(n=>n.id);
    assert.deepEqual(linksNachRechts(alt),["NC #101","NC #102"]);
    assert.deepEqual(gleicheAb(alt,liesZielbaum(getauscht)).unterschiede,["Reihenfolge der Kinder weicht ab: CSF #1"]);
    const neu = baue(getauscht,alt);
    assert.deepEqual(linksNachRechts(neu),["NC #102","NC #101"]);
    const erweitert = getauscht.replace("    - #101","    - #103 Messen\n    - #101");
    const mitMessen = baue(erweitert,neu);
    assert.deepEqual(linksNachRechts(mitMessen),["NC #102","NC #103","NC #101"]);
    assert.equal(mitMessen.edges.find(k=>k.id===pfeil).stroke,"#338844");
    assert.deepEqual(mitMessen.notes,alt.notes);
    assert.deepEqual(gleicheAb(mitMessen,liesZielbaum(erweitert)).operationen,[]);
});

test("S106: Der Abgleich ordnet nach Text- und Strukturänderungen neu an und behält die Gestaltung",()=>{
    let board = baue(listenform);
    board = entwirf(board,{operations:[
        {op:"addNode",id:"loesung",classId:"solution",text:"Pair-Review einführen"},
        {op:"addEdge",id:"loesung-102",from:"loesung",to:"NC #102"},
        {op:"update",id:"NC #102",maxWidth:119,fill:"#efefe0"}
    ]});
    const geaendert = listenform
        .replace("NC #102 Der Code ist lesbar","NC #102 Der Code ist für jedes Teammitglied lesbar")
        .replace("      - NC #108 Code wird nicht über Kontextgrenzen geteilt\n","")
        .replace("    - #117 Zuarbeit eingeplant `← #100`","      - #117 Zuarbeit eingeplant\n    - #118 Betrieb eingeplant");
    const {operationen,unterschiede} = gleicheAb(board,liesZielbaum(geaendert));
    assert.deepEqual(unterschiede,[
        "Überzählig im Board: NC #108",
        "Fehlt im Board: NC #118",
        "Text weicht ab: NC #102",
        "Pfeil überzählig: NC #117 → CSF #2",
        "Pfeil überzählig: NC #100 → NC #117",
        "Pfeil fehlt: NC #117 → NC #300",
        "Pfeil fehlt: NC #118 → CSF #2"
    ]);
    const neu = entwirf(board,{operations:operationen});
    validiere(neu);
    const box = id=>neu.nodes.find(n=>n.id===id);
    assert.equal(box("NC #108"),undefined);
    assert.equal(box("NC #102").text,"Der Code ist für jedes Teammitglied lesbar");
    assert.equal(box("NC #102").maxWidth,119);
    assert.equal(box("NC #102").fill,"#efefe0");
    assert(box("NC #102").height>board.nodes.find(n=>n.id==="NC #102").height);
    assert.equal(box("NC #118").label,"NC #118");
    assert(neu.edges.some(k=>k.id==="NC #117 → NC #300" && k.role==="primary"));
    assert(neu.edges.some(k=>k.id==="loesung-102" && k.role==="reference"));
    assert(box("NC #117").y>box("NC #300").y+box("NC #300").height);
    assert(box("loesung").y>box("NC #102").y+box("NC #102").height);
    assert.deepEqual(gleicheAb(neu,liesZielbaum(geaendert)).operationen,[]);
});

test("S106: Ein Board mit anderem Darstellungsprofil wird abgelehnt",()=>{
    const netz = entwirf(leer,{operations:[{op:"setTreeType",treeType:"currentRealityTree"}]});
    assert.throws(()=>gleicheAb(netz,liesZielbaum(listenform)),/Goal Tree/);
});

test("S106: CLI schreibt das Board, prüft ohne zu schreiben und meldet den Abgleich über den Exit-Code",t=>{
    const ort = mkdtempSync(join(tmpdir(),"treeboard-zielbaum-"));
    t.after(()=>rmSync(ort,{recursive:true,force:true}));
    const baum = join(ort,"Goal Tree Über uns _v_final.md");
    const board = join(ort,"Treeboard Über uns.json");
    const rufe = (...argumente)=>spawnSync(process.execPath,["bin/zielbaum.mjs",baum,board,...argumente],{encoding:"utf8"});
    const lesen = ()=>JSON.parse(readFileSync(board,"utf8"));
    writeFileSync(baum,listenform);

    const neu = rufe();
    assert.equal(neu.status,0,neu.stderr);
    assert.match(neu.stdout,/ZB00005: 8 Knoten, 10 Pfeile/);
    assert.equal(lesen().nodes.length,8);
    assert.equal(lesen().revision,1);
    assert.equal(rufe("--pruefen").status,0);

    writeFileSync(baum,listenform.replace("Wissen ist verteilt","Wissensverteilungsverantwortlichkeitsvereinbarungen"));
    const pruefung = rufe("--pruefen");
    assert.equal(pruefung.status,1);
    assert.match(pruefung.stdout,/Text weicht ab: NC #300/);
    assert.equal(lesen().revision,1,"Die Prüfung schreibt nicht.");

    const abgleich = rufe();
    assert.equal(abgleich.status,0,abgleich.stderr);
    assert(lesen().nodes.every(n=>!("x" in n || "y" in n || "width" in n || "height" in n)));
    assert.equal(rufe("--pruefen").status,0);
    assert.equal(lesen().nodes.find(n=>n.id==="NC #300").text,"Wissensverteilungsverantwortlichkeitsvereinbarungen");
    assert.equal(lesen().revision,2);

    const fehler = spawnSync(process.execPath,["bin/zielbaum.mjs",join(ort,"fehlt.md"),board],{encoding:"utf8"});
    assert.equal(fehler.status,2);
    assert.match(fehler.stderr,/Zielbaum/);
});
