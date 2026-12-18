"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {kindAnfuegen,nachbarAnfuegen,astLoeschen} from "../board/ast.mjs";
import {entwirf,entwurfsdaten} from "../board/operationen.mjs";
import {auswertung} from "../board/ebenen.mjs";
import {struktur} from "../layout/baum.mjs";
import {oeffne} from "../server/datei.mjs";
import {sitzung} from "../server/sitzung.mjs";

const leer = {nodes:[],edges:[],groups:[],strokes:[]};
const vorlage = {op:"insertTemplate",template:"goalTree",id:"t"};
const kind = {id:"neu",kantenId:"p",text:"Alle verwenden die gleichen Begriffe"};

test("Kind eines bewerteten Blatts: Nummer und Hauptpfeil entstehen zusammen, die eigene Note bleibt erhalten",()=>{
    const eintrag = {targetId:"t:condition1",value:2.3,note:"Nachgewiesen"};
    const board = entwirf(leer,{operations:[vorlage,
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[eintrag]}]});
    const neu = entwirf(board,{operations:kindAnfuegen(board,eintrag.targetId,kind)});
    assert.equal(neu.nodes.at(-1).label,"NC 102");
    assert.equal(neu.edges.at(-1).from,"neu");
    assert.equal(neu.edges.at(-1).to,eintrag.targetId);
    assert.equal(neu.edges.at(-1).role,"primary");
    assert.deepEqual(neu.assessments[0].entries,[{...eintrag,graded:true}]);
    assert.equal(auswertung(neu,neu.assessments[0]).get(eintrag.targetId).note,2.3);
    assert.deepEqual(board.assessments[0].entries,[eintrag]);
    const loesung = entwirf(board,{operations:kindAnfuegen(board,eintrag.targetId,{...kind,classId:"solution"})});
    assert.equal(loesung.edges.at(-1).role,"reference");
    assert.deepEqual(loesung.assessments,board.assessments);
    const unterbau = entwirf(loesung,{operations:kindAnfuegen(loesung,"neu",{...kind,id:"unter",kantenId:"u"})});
    assert.equal(unterbau.nodes.at(-1).label,"L 02");
    assert.equal(unterbau.edges.at(-1).role,"primary");
    assert.deepEqual(unterbau.assessments,board.assessments);
    assert.throws(()=>kindAnfuegen(loesung,"neu",{...kind,classId:"condition"}),/Ergänzung/);
});

test("NC: Die erste freie Nummer oberhalb des gleichartigen Elternknotens zählt, auch in einer Lücke",()=>{
    const board = entwirf(leer,{operations:[vorlage,
        {op:"update",id:"t:condition1",number:313},
        {op:"update",id:"t:condition2",number:314},
        {op:"addNode",id:"andere",classId:"condition",number:316},
        {op:"addNode",id:"belegt",classId:"factor",numberRangeId:"nc",number:315}
    ]});
    const mitKind = eltern=>entwirf(board,{operations:kindAnfuegen(board,eltern,kind)});
    assert.equal(mitKind("t:condition1").nodes.at(-1).number,317);
    const abweichend = entwirf(board,{operations:kindAnfuegen(board,"t:condition1",{...kind,number:222})});
    assert.equal(abweichend.nodes.at(-1).number,222);
    assert.throws(()=>entwirf(board,{operations:kindAnfuegen(board,"t:condition1",{...kind,number:315})}),/belegt/);
    assert.equal(board.nodes.length,7);
});

test("Manuelle Suffixe bei Kind und Nachbar lassen die reine Zahl für die Automatik frei",()=>{
    const basis = entwirf(leer,{operations:[vorlage]});
    const mitKind = entwirf(basis,{operations:kindAnfuegen(basis,"t:condition1",{...kind,number:102,suffix:"a"})});
    const neben = {id:"rechts",kantenId:"p2",text:"Zweite Bedingung",number:102,suffix:"b"};
    const paar = entwirf(mitKind,{operations:nachbarAnfuegen(mitKind,kind.id,neben)});
    assert.deepEqual(paar.nodes.slice(-2).map(n=>n.label),["NC 102a","NC 102b"]);
    assert.throws(()=>kindAnfuegen(paar,"t:condition2",{...kind,number:102,suffix:"b"}),/102b.*belegt/);
    assert.throws(()=>kindAnfuegen(paar,"t:condition2",{...kind,number:99,suffix:"a"}),/100/);
    const automatisch = {id:"frei",kantenId:"p3",text:"Dritte Bedingung"};
    const unterFaktor = entwirf(paar,{operations:kindAnfuegen(paar,"t:factor2",automatisch)});
    assert.equal(unterFaktor.nodes.at(-1).label,"NC 102");
    const unterKind = entwirf(paar,{operations:kindAnfuegen(paar,kind.id,automatisch)});
    assert.equal(unterKind.nodes.at(-1).label,"NC 103");
    assert.equal(unterKind.edges.at(-1).to,kind.id);
});

test("Nur derselbe Knotentyp erbt Kreis und Untergrenze; eigene Startwerte und Schritte bleiben wirksam",()=>{
    const board = entwirf(leer,{operations:[vorlage,
        {op:"setNumberRange",id:"teil",prefix:"T",start:20,step:5},
        {op:"update",id:"t:condition1",numberRangeId:"teil",number:42},
        {op:"update",id:"t:factor1",numberRangeId:"nc",number:800},
        {op:"addNode",id:"belegt",classId:"factor",numberRangeId:"teil",number:45}
    ]});
    const anfuegen = (id,kennung)=>entwirf(board,{operations:kindAnfuegen(board,id,{...kind,...kennung})}).nodes.at(-1);
    assert.equal(anfuegen("t:condition1").label,"T 50");
    assert.equal(anfuegen("t:condition1",{numberRangeId:"nc"}).label,"NC 102");
    assert.equal(anfuegen("t:factor1").label,"NC 102");
    assert.equal(anfuegen("t:condition1",{classId:"factor",numberRangeId:"teil"}).label,"T 20");
    assert.equal(board.numberRanges.find(k=>k.id==="teil").next,20);
});

test("Die reguläre Automatik zählt weiter, der Elternvorschlag nutzt auch eine frühere Lücke",()=>{
    const board = entwirf(leer,{operations:[vorlage]});
    const neu = entwirf(board,{operations:kindAnfuegen(board,"t:factor1",kind)});
    const entfernt = entwirf(neu,astLoeschen(neu,kind.id));
    const naechstes = eltern=>entwirf(entfernt,{operations:kindAnfuegen(entfernt,eltern,kind)}).nodes.at(-1);
    assert.equal(naechstes("t:factor1").number,103);
    assert.equal(naechstes("t:condition1").number,102);
});

test("Ein Nachbar folgt dem gewählten Geschwister, unabhängig von Quer- und impliziten Hauptpfeilen",()=>{
    const board = entwirf(leer,{operations:[vorlage,
        {op:"addEdge",id:"quer",role:"secondary",from:"t:factor1",to:"t:factor2"}
    ]});
    const neu = entwirf(board,{operations:nachbarAnfuegen(board,"t:factor1",kind)});
    assert.deepEqual(struktur(neu).kinder.get("t:goal"),["t:factor1","neu","t:factor2"]);
    assert.equal(neu.nodes.find(n=>n.id==="neu").label,"CSF 03");
    assert.deepEqual(neu.edges.filter(k=>k.id!=="p"),board.edges);
    assert.throws(()=>nachbarAnfuegen(board,"t:goal",kind),/Elternknoten/);
    const tiefer = entwirf(board,{operations:kindAnfuegen(board,"t:condition1",kind)});
    const neben = nachbarAnfuegen(tiefer,"neu",{...kind,id:"zweites",kantenId:"p2"});
    const paar = entwirf(tiefer,{operations:neben});
    assert.deepEqual(struktur(paar).kinder.get("t:condition1"),["neu","zweites"]);
    assert.equal(paar.nodes.find(n=>n.id==="zweites").label,"NC 103");
});

test("Ein Nachbar im Netz braucht genau eine reguläre Wirkung",()=>{
    const board = entwirf(leer,{operations:[{op:"insertTemplate",template:"currentRealityTree",id:"t"}]});
    const neu = entwirf(board,{operations:nachbarAnfuegen(board,"t:root",kind)});
    assert.deepEqual(neu.nodes.slice(-3).map(n=>n.id),["t:root","neu","t:cause"]);
    assert.equal(neu.nodes.at(-2).classId,"rootCause");
    assert.equal(neu.edges.find(k=>k.id==="p").to,"t:intermediate");
    assert.throws(()=>nachbarAnfuegen(board,"t:intermediate",kind),/eindeutigen Elternknoten/);
});

test("Bei mehreren gleichrangigen Eltern reicht die Zeichenreihenfolge nicht für einen Nachbarn",()=>{
    for (const role of [undefined,"primary"]) {
        // Vor dem Layout (innerhalb desselben Stapels) sind Nebenpfeile noch nicht als solche markiert.
        const board = entwurfsdaten(leer,{operations:[
            ...["links","rechts","a"].map(id=>({op:"addNode",id})),
            {op:"addEdge",id:"al",from:"a",to:"links",role},
            {op:"addEdge",id:"ar",from:"a",to:"rechts",role}
        ]});
        assert.throws(()=>nachbarAnfuegen(board,"a",kind),/eindeutigen Elternknoten/);
        board.edges[1].role = "secondary";
        assert.equal(nachbarAnfuegen(board,"a",kind)[1].to,"links");
    }
});

test("Ast löschen: Nur betroffene Verweise und Lösungen ohne verbleibenden Bezug entfallen in einer Revision",t=>{
    const ort = mkdtempSync(join(tmpdir(),"treeboard-ast-"));
    t.after(()=>rmSync(ort,{recursive:true,force:true}));
    const pfad = join(ort,"Baum.json");
    const server = sitzung(oeffne(pfad));
    const links = "t:condition1", rechts = "t:condition2";
    const basis = server.aendern({baseRevision:0,operations:[vorlage,
        {op:"addEdge",id:"quer",role:"secondary",from:rechts,to:links},
        ...["geteilt","eigen","frei"].map(id=>({op:"addNode",id,classId:"solution",text:id})),
        {op:"addEdge",id:"eins",from:"geteilt",to:links},
        {op:"addEdge",id:"zwei",from:"geteilt",to:rechts},
        {op:"addEdge",id:"drei",from:"eigen",to:links},
        {op:"addNode",id:"schritt",classId:"solution",text:"Konkreter Schritt"},
        {op:"addEdge",id:"vier",from:"schritt",to:"geteilt"},
        {op:"setCheck",targetId:"schritt",status:"discuss"},
        {op:"group",id:"gruppe",nodeIds:["geteilt","eigen"],label:"Lösungen"},
        {op:"addNote",id:"n",kind:"workshop",text:"Nachfragen",targetId:"eins"},
        {op:"addNote",id:"bleibt",kind:"explanation",text:"Beleg",targetId:rechts},
        {op:"addFinding",id:"f",targetId:"quer",criterion:"Bezug",severity:"question",question:"Warum?"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[
            {targetId:links,value:1},{targetId:rechts,value:2}]}
    ]});
    const {operations,elternId} = astLoeschen(basis,"t:factor1");
    assert.equal(elternId,"t:goal");
    server.aendern({baseRevision:basis.revision,operations});
    const neu = oeffne(pfad).lesen();
    assert.equal(neu.revision,basis.revision+1);
    assert.deepEqual(neu.nodes.map(n=>n.id),["t:goal","t:factor2",rechts,"geteilt","frei","schritt"]);
    assert.deepEqual(neu.edges.map(k=>k.id),["t:edge1","t:edge3","zwei","vier"]);
    assert.deepEqual(neu.checks,basis.checks);
    assert.deepEqual(neu.notes,[basis.notes[1]]);
    assert.deepEqual(neu.findings,[]);
    assert.deepEqual(neu.assessments[0].entries,[{targetId:rechts,value:2}]);
    assert.deepEqual(neu.groups,[]);
    const rest = entwirf(neu,astLoeschen(neu,"t:factor2"));
    assert.deepEqual(rest.nodes.map(n=>n.id),["t:goal","frei"]);
    assert.deepEqual(rest.checks,[]);
    const direkt = astLoeschen(neu,"geteilt");
    assert.equal(direkt.elternId,rechts);
    assert.deepEqual(entwirf(neu,direkt).nodes.map(n=>n.id),["t:goal","t:factor2",rechts,"frei"]);
});

for (const template of ["goalTree","futureRealityTree"]) {
    test(`Ast löschen in ${template}: Extern verknüpfte Schritte bleiben mit ihrem Unterbau erhalten`,()=>{
        const basis = entwirf(leer,{operations:[{op:"insertTemplate",template,id:"t"}]});
        const [links,rechts] = basis.nodes.slice(3).map(n=>n.id);
        const board = entwirf(basis,{operations:[
            ...["workshop","intern","schritt","detail","weitere"].map(id=>({op:"addNode",id,classId:"solution",text:id})),
            {op:"addEdge",id:"geteilt",from:"weitere",to:"detail",role:"reference"},
            {op:"addEdge",id:"folge",from:"detail",to:"schritt"},
            {op:"addEdge",id:"eigener",from:"schritt",to:rechts},
            {op:"addEdge",id:"unter",from:"schritt",to:"workshop"},
            {op:"addEdge",id:"privat",from:"intern",to:"workshop"},
            {op:"addEdge",id:"ursprung",from:"workshop",to:links},
            {op:"setCheck",targetId:"detail",status:"discuss",note:"Offene Frage"},
            {op:"addNote",id:"notiz",targetId:"eigener",kind:"workshop",text:"Weiterverfolgen"}
        ]});
        const loesche = (stand,id)=>entwirf(stand,astLoeschen(stand,id));
        const loesungen = stand=>stand.nodes.filter(n=>n.classId==="solution").map(n=>n.id);
        const rest = loesche(board,"workshop");
        assert.deepEqual(loesungen(rest),["schritt","detail","weitere"]);
        assert.deepEqual(rest.edges.slice(basis.edges.length).map(k=>k.id),["geteilt","folge","eigener"]);
        assert.deepEqual(rest.checks,board.checks);
        assert.deepEqual(rest.notes,board.notes);
        assert.deepEqual(loesungen(loesche(rest,rechts)),[]);
        assert.deepEqual(loesungen(loesche(board,"schritt")),["workshop","intern"]);
        assert.deepEqual(loesungen(loesche(board,rechts)),loesungen(board));
    });
}

test("Der Verlust eines NC-Astes trennt nur die nicht anderweitig angebundenen Ergänzungen ab",()=>{
    const board = entwirf(leer,{operations:[vorlage,
        ...["workshop","schritt","hilfe"].map(id=>({op:"addNode",id,classId:"solution"})),
        {op:"addEdge",id:"verweis",from:"schritt",to:"hilfe",role:"reference"},
        {op:"addEdge",id:"kind",from:"schritt",to:"workshop"},
        {op:"addEdge",id:"links",from:"workshop",to:"t:condition1"},
        {op:"addEdge",id:"rechts",from:"hilfe",to:"t:condition2"}
    ]});
    const rest = entwirf(board,astLoeschen(board,"t:factor1"));
    assert.deepEqual(rest.nodes.slice(-2).map(n=>n.id),["schritt","hilfe"]);
    assert(!rest.nodes.some(n=>n.id==="workshop"));
    assert.equal(rest.edges.find(k=>k.id==="verweis").role,"reference");
    const leererAst = entwirf(rest,astLoeschen(rest,"t:factor2"));
    assert.deepEqual(leererAst.nodes.map(n=>n.id),["t:goal"]);
});

test("Gegenseitige Bezüge erhalten keinen abgetrennten Ast und hinterlassen ein erreichbares Fokusziel",()=>{
    const board = entwirf(leer,{operations:[vorlage,
        ...["a","b"].map(id=>({op:"addNode",id,classId:"solution"})),
        {op:"addEdge",id:"hin",from:"a",to:"b",role:"reference"},
        {op:"addEdge",id:"zurueck",from:"b",to:"a",role:"reference"},
        {op:"addEdge",id:"anker",from:"a",to:"t:condition1"}
    ]});
    const auftrag = astLoeschen(board,"a");
    assert.equal(auftrag.elternId,"t:condition1");
    const rest = entwirf(board,auftrag);
    assert.deepEqual(rest.nodes.map(n=>n.id),board.nodes.slice(0,-2).map(n=>n.id));
    const ohneAnker = entwirf(board,astLoeschen(board,"t:condition1"));
    assert(!ohneAnker.nodes.some(n=>n.classId==="solution"));
});

test("Im Wirkungsnetz bleibt eine geteilte Ursache samt Unterbau bis zum letzten regulären Ziel stehen",()=>{
    const board = entwirf(leer,{operations:[
        {op:"insertTemplate",template:"currentRealityTree",id:"t"},
        {op:"addEdge",id:"rueckweg",role:"feedback",from:"t:other",to:"t:root"}
    ]});
    const teil = entwirf(board,astLoeschen(board,"t:effect"));
    assert.deepEqual(teil.nodes.map(n=>n.id),["t:other","t:intermediate","t:root","t:cause"]);
    const ohneAst = entwirf(teil,astLoeschen(teil,"t:intermediate"));
    assert.deepEqual(ohneAst.nodes.map(n=>n.id),["t:other"]);
    assert.deepEqual(ohneAst.edges,[]);
    assert.deepEqual(ohneAst.logicGroups,[]);
});
