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
        ["NC #10a","NC #10","#10a Auftrag klar"],
        ["NC #107","NC #10a","Ziel definiert"],
        ["NC #110a","NC #10a","#110a Eigentümerschaft zugeordnet"],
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

test("S106: Bereiche mit Buchstabenkennung bleiben ohne Klasse und tragen die Kennung im Text",()=>{
    const bereich = baue(absatzform).nodes.find(n=>n.id==="NC #10a");
    assert.equal(bereich.classId,undefined);
    assert.equal(bereich.text,"#10a Auftrag klar");
});

test("S106: Ein unveränderter Baum erzeugt keine Operation",()=>{
    const {operationen,unterschiede} = gleicheAb(baue(listenform),liesZielbaum(listenform));
    assert.deepEqual(operationen,[]);
    assert.deepEqual(unterschiede,[]);
});

test("S106: Der Abgleich ergänzt, benennt um, hängt um und entfernt, ohne das Übrige zu bewegen",()=>{
    let board = baue(listenform);
    board = entwirf(board,{operations:[
        {op:"addNode",id:"loesung",classId:"solution",text:"Pair-Review einführen"},
        {op:"addEdge",id:"loesung-102",from:"loesung",to:"NC #102"},
        {op:"update",id:"NC #102",x:900,y:900}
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
    assert.deepEqual([box("NC #102").x,box("NC #102").y],[900,900]);
    assert.equal(box("NC #118").label,"NC #118");
    assert(neu.edges.some(k=>k.id==="NC #117 → NC #300" && k.role==="primary"));
    assert(neu.edges.some(k=>k.id==="loesung-102" && k.role==="reference"));
    const unberuehrt = ["GOAL","CSF #1","CSF #2","NC #100","NC #300"];
    assert.deepEqual(unberuehrt.map(id=>[box(id).x,box(id).y]),unberuehrt.map(id=>{
        const alt = board.nodes.find(n=>n.id===id);
        return [alt.x,alt.y];
    }));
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

    const ueberdeckung = rufe();
    assert.equal(ueberdeckung.status,2,"Das unteilbare lange Wort verbreitert die Box bis in den Nachbarn.");
    assert.match(ueberdeckung.stderr,/Überdeckung: NC #300.*--anordnen/);
    assert.equal(lesen().revision,1,"Bei Überdeckung wird nichts geschrieben.");

    assert.equal(rufe("--anordnen").status,0);
    assert.equal(lesen().nodes.find(n=>n.id==="NC #300").text,"Wissensverteilungsverantwortlichkeitsvereinbarungen");
    assert.equal(lesen().revision,2);

    const fehler = spawnSync(process.execPath,["bin/zielbaum.mjs",join(ort,"fehlt.md"),board],{encoding:"utf8"});
    assert.equal(fehler.status,2);
    assert.match(fehler.stderr,/Zielbaum/);
});
