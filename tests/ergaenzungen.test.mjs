"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {entwirf} from "../board/operationen.mjs";
import {struktur} from "../layout/baum.mjs";
import {mitWegen} from "../layout/wege.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {auswertung} from "../board/ebenen.mjs";
import {gruppenrahmen} from "../layout/platz.mjs";
import {pruefe} from "../layout/review.mjs";
import {baumnavigation,kindAnfuegen} from "../board/ast.mjs";
import {validiere} from "../server/datei.mjs";

const leer = {nodes:[],edges:[],groups:[],strokes:[]};

test("Eine mehrzeilige Lösung lässt Platz für breite Unterlösungen im Nachbarast",()=>{
    const basis = entwirf({...leer,version:1,revision:0},{operations:[
        {op:"addNode",id:"GOAL"},
        {op:"addNode",id:"idee",classId:"solution",text:"Lösung"},
        {op:"addNode",id:"links",classId:"solution",text:"Risiken"},
        {op:"addNode",id:"rechts",classId:"solution",text:"Team"},
        {op:"addNode",id:"schritt",classId:"solution",text:"Einzelgespräche mit mehreren Beteiligten"},
        {op:"addEdge",id:"bezug",from:"idee",to:"GOAL"},
        {op:"addEdge",id:"a",from:"links",to:"idee"},
        {op:"addEdge",id:"b",from:"rechts",to:"idee"},
        {op:"addEdge",id:"c",from:"schritt",to:"rechts"}
    ]});
    const neu = validiere(entwirf(basis,{operations:[
        {op:"update",id:"links",text:"Zuerst\nalle\nSchritte\nfesthalten\nund\nauf\nRisiken\nprüfen"}
    ]}));
    const links = neu.nodes.find(n=>n.id==="links");
    const schritt = neu.nodes.find(n=>n.id==="schritt");
    assert(schritt.y>=links.y+links.height);
    assert.deepEqual(neu.nodes[0],basis.nodes[0]);
});

test("Ergänzungsbäume haben einen eindeutigen, kreisfreien Elternpfad",()=>{
    const basis = entwirf(leer,{operations:[
        {op:"addNode",id:"GOAL"},...["a","b","c"].map(id=>({op:"addNode",id,classId:"solution"})),
        {op:"addEdge",id:"ba",from:"b",to:"a"}
    ]});
    for (const [from,to] of [["a","b"],["b","c"],["GOAL","a"]]) {
        const kante = {op:"addEdge",id:"falsch",from,to};
        assert.throws(()=>entwirf(basis,{operations:[kante]}),/Ergänzung/);
        assert.throws(()=>validiere({...basis,version:1,revision:0,edges:[...basis.edges,
            {...basis.edges[0],id:"falsch",from,to}]}),/Ergänzung/);
    }
});

test("Der Bezug zwischen benachbarten Schritten nutzt die Lücke in Ansicht und Druck",()=>{
    const basis = entwirf(leer,{operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        ...["workshop","links","rechts"].map(id=>({op:"addNode",id,classId:"solution",text:id})),
        {op:"addEdge",id:"haupt",from:"workshop",to:"t:condition1"},
        {op:"addEdge",id:"eins",from:"links",to:"workshop"},
        {op:"addEdge",id:"zwei",from:"rechts",to:"workshop"}
    ]});
    const neu = entwirf(basis,{operations:[{op:"addEdge",id:"bezug",from:"links",to:"rechts",role:"reference"}]});
    for (const bild of [mitWegen(neu),drucklayout(neu,{mode:"layout"}).board]) {
        const [links,rechts] = bild.nodes.slice(-2);
        const {via} = bild.edges.find(k=>k.id==="bezug");
        assert.equal(via[0].x,links.x+links.width);
        assert.equal(via.at(-1).x,rechts.x);
        assert(via.every(p=>p.y>links.y && p.y<links.y+links.height));
        assert.equal(pruefe(bild).errors,0);
    }
    const gegenseitig = entwirf(neu,{operations:[
        {op:"addEdge",id:"zurueck",from:"rechts",to:"links",role:"reference"}
    ]});
    const bild = mitWegen(gegenseitig);
    const [hin,zurueck] = bild.edges.slice(-2);
    assert.notEqual(hin.via[0].y,zurueck.via.at(-1).y,"Die beiden Pfeile haben getrennte Anschlüsse");
    assert.notEqual(hin.via.at(-1).y,zurueck.via[0].y);
    assert.deepEqual(pruefe(bild).crossings,[]);
});

test("Ein Schritt behält seinen Elternpfeil neben Bezügen zu NC, Lösung und Annotation",()=>{
    const basis = entwirf({...leer,version:1,revision:0},{operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        ...["workshop","schritt","test"].map(id=>({op:"addNode",id,classId:"solution",text:id})),
        {op:"addNode",id:"frage",classId:"annotation"},
        {op:"addEdge",id:"haupt",from:"workshop",to:"t:condition1"},
        {op:"addEdge",id:"kind",from:"schritt",to:"workshop"},
        {op:"addAssessment",id:"stand",date:"2026-12-17",scale:"schulnoten",entries:[
            {targetId:"schritt",value:2},{targetId:"t:condition2",value:4},{targetId:"test",value:3}]}
    ]});
    const bezuege = ["t:condition2","test","frage"].map(to=>({op:"addEdge",id:"zu-"+to,from:"schritt",to,role:"reference"}));
    const neu = entwirf(basis,{operations:bezuege});
    const geladen = validiere({...neu,edges:neu.edges.slice().reverse()});
    for (const bild of [neu,geladen]) {
        assert.deepEqual(bild.nodes.map(n=>n.id),basis.nodes.map(n=>n.id));
        assert.equal(bild.edges.filter(k=>k.role==="reference").length,4);
        assert.equal(struktur(bild).eltern.get("schritt"),"workshop");
        assert.equal(baumnavigation(bild).gehe("schritt","ArrowUp"),"workshop");
        assert.deepEqual(bild.assessments,basis.assessments);
        const werte = auswertung(bild,bild.assessments[0]);
        for (const id of ["t:condition2","test","frage"]) assert.equal(werte.get(id).anzahlKinder,0);
        assert.equal(werte.get("t:condition2").note,4);
        assert.equal(werte.get("test").note,3);
        assert.equal(werte.get("workshop").note,2);
        assert.deepEqual(werte.get("workshop").ids,["workshop","schritt"]);
    }
    for (const to of ["schritt","workshop","test","t:condition2"]) {
        const kante = {op:"addEdge",id:"doppelt",from:"schritt",to,role:"reference"};
        assert.throws(()=>entwirf(neu,{operations:[kante]}),/verschiedene|verknüpft/);
    }
});

for (const template of ["goalTree","futureRealityTree"]) {
    test(`Eigener Unterbaum unter ${template}: Gruppen, Navigation, Druck und Reihenfolge`,()=>{
        const basis = entwirf(leer,{operations:[{op:"insertTemplate",template,id:"t"}]});
        const wurzel = basis.nodes[0].id;
        const bild = entwirf(basis,{operations:[
            ...["enkel","a","b","idee"].map(id=>({op:"addNode",id,classId:"solution",text:id})),
            {op:"addNode",id:"frage",classId:"annotation",text:"Offene Frage"},
            {op:"addEdge",id:"bezug",from:"idee",to:wurzel},
            {op:"addEdge",id:"zwei",from:"b",to:"idee"},
            {op:"addEdge",id:"eins",from:"a",to:"idee"},
            {op:"addEdge",id:"tief",from:"enkel",to:"a"},
            {op:"group",id:"g",nodeIds:["idee","frage"],label:"Dienstag"}
        ]});
        const tiefer = entwirf(bild,{operations:kindAnfuegen(bild,"frage",{id:"f",kantenId:"ff",text:"Details"})});
        assert.equal(tiefer.nodes.at(-1).classId,"annotation");
        assert.deepEqual(tiefer.nodes.slice(0,basis.nodes.length),basis.nodes);
        assert.deepEqual(auswertung(tiefer).get(wurzel),auswertung(basis).get(wurzel));
        const {gehe} = baumnavigation(tiefer);
        assert.equal(gehe("idee","ArrowDown"),"b");
        assert.equal(gehe("b","ArrowRight"),"a");
        assert.equal(gehe("enkel","ArrowUp"),"a");
        assert.equal(gehe("idee","ArrowRight"),"frage");
        for (const board of [tiefer,drucklayout(tiefer,{mode:"layout"}).board]) {
            const box = id=>board.nodes.find(n=>n.id===id);
            assert(box("b").x<box("a").x);
            assert(box("a").y>box("idee").y+box("idee").height);
            assert(box("enkel").y>box("a").y+box("a").height);
            assert(!pruefe(board).issues.some(i=>i.type==="overlap"));
        }
    });
}

test("S91: Auch zwischen zwei Gruppenmitgliedern darf keine fremde Box stehen",()=>{
    const bild = entwirf(leer,{operations:[
        ...["a","fremd","b"].map(id=>({op:"addNode",id,text:id})),
        {op:"group",id:"g",nodeIds:["a","b"],label:"Datenqualität"}
    ]});
    const [a,fremd,b] = bild.nodes;
    const [rahmen] = gruppenrahmen(bild);
    assert.equal(rahmen.label,"Datenqualität");
    assert(rahmen.x<a.x && rahmen.y<a.y && rahmen.x+rahmen.width>b.x+b.width);
    assert(rahmen.y+rahmen.height<fremd.y || rahmen.y>fremd.y+fremd.height);
    assert(b.x>a.x+a.width);
    assert.equal(a.y,b.y);
    assert.equal(gruppenrahmen(entwirf(bild,{operations:[{op:"ungroup",id:"g"}]})).length,0);
});
for (const template of ["goalTree","futureRealityTree"]) {
    test(`S90: Ergänzungen unter ${template} verändern die Hauptstruktur nicht`,()=>{
        const basis = entwirf(leer,{operations:[{op:"insertTemplate",template,id:"t"}]});
        const [a,b] = basis.nodes.slice(3);
        const bild = entwirf(basis,{operations:[
            {op:"addNode",id:"s",classId:"solution",text:"Gemeinsame Lösung"},
            {op:"addNode",id:"n",classId:"annotation",text:"Hinweis"},
            {op:"addEdge",id:"sa",from:"s",to:a.id},
            {op:"addEdge",id:"sb",from:"s",to:b.id},
            {op:"addEdge",id:"na",from:"n",to:a.id,type:"line"}
        ]});
        assert.deepEqual(bild.nodes.slice(0,-2),basis.nodes);
        assert.deepEqual(struktur(bild).wurzeln,struktur(basis).wurzeln);
        assert.deepEqual(auswertung(bild).get(a.id),auswertung(basis).get(a.id));
        assert(bild.edges.slice(-3).every(k=>k.role==="reference"));
        const kompakt = entwirf(bild,{operations:[{op:"relayout",compactWidth:540,upwardSecondary:true}]});
        for (const board of [bild,kompakt,drucklayout(bild,{mode:"layout"}).board]) {
            const [loesung,hinweis] = board.nodes.slice(-2);
            const unten = Math.max(...board.nodes.slice(0,-2).map(n=>n.y+n.height));
            assert(Math.min(loesung.y,hinweis.y)>unten);
            assert(loesung.x+loesung.width<=hinweis.x || hinweis.x+hinweis.width<=loesung.x);
        }
    });
}
