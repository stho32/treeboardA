"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {entwirf} from "../board/operationen.mjs";
import {struktur} from "../layout/baum.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {auswertung} from "../board/ebenen.mjs";
import {gruppenrahmen} from "../layout/platz.mjs";

const leer = {nodes:[],edges:[],groups:[],strokes:[]};
test("S91: Auch zwischen zwei Gruppenmitgliedern darf keine fremde Box stehen",()=>{
    const bild = entwirf(leer,{operations:[
        ...["a","fremd","b"].map((id,i)=>({op:"addNode",id,text:id,x:200*i,y:100})),
        {op:"group",id:"g",nodeIds:["a","b"],label:"Datenqualität"}
    ]});
    const [a,fremd,b] = bild.nodes;
    const [rahmen] = gruppenrahmen(bild);
    assert.equal(rahmen.label,"Datenqualität");
    assert(rahmen.x<a.x && rahmen.y<a.y && rahmen.x+rahmen.width>b.x+b.width);
    assert(rahmen.y+rahmen.height<fremd.y || rahmen.y>fremd.y+fremd.height);
    assert.equal(b.x-a.x,400);
    assert.equal(fremd.y,100);
    assert.equal(gruppenrahmen(entwirf(bild,{operations:[{op:"ungroup",id:"g"}]})).length,0);
});
for (const template of ["goalTree","proConCloud","evaporatingCloud","futureRealityTree"]) {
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
