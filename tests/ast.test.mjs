"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {kindAnfuegen} from "../board/ast.mjs";
import {entwirf} from "../board/operationen.mjs";
import {auswertung} from "../board/ebenen.mjs";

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
    assert.throws(()=>kindAnfuegen(loesung,"neu",kind),/Ergänzung/);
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
