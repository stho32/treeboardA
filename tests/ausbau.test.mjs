"use strict";
import {test} from "node:test";
import assert from "node:assert/strict";
import {entwirf} from "../board/operationen.mjs";
import {vorlagen} from "../board/vorlagen.mjs";
import {validiere} from "../server/datei.mjs";
import {pruefe} from "../layout/review.mjs";
import {mitWegen} from "../layout/wege.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {anordnen} from "../layout/baum.mjs";
import {begutachte} from "../layout/review.mjs";

const leer = {version:1,revision:0,nodes:[],edges:[],groups:[],strokes:[]};
function aendere(board,...operations) {
    const neu = entwirf(board,{operations});
    validiere(neu);
    return neu;
}

test("S95: Nur Baumvorlagen anbieten und ausgemusterte Vorlagen ablehnen",()=>{
    assert.deepEqual(vorlagen().map(v=>v.key),["goalTree","currentRealityTree","futureRealityTree","prerequisiteTree","transitionTree"]);
    for (const template of ["evaporatingCloud","proConCloud"])
        assert.throws(()=>aendere(leer,{op:"insertTemplate",template}),/Unbekannte Vorlage/);
});

test("S10: Baumvorlagen bleiben beim zweiten Einfügen eigenständig",()=>{
    for (const {key:template} of vorlagen()) {
        const befehl = {op:"insertTemplate",template};
        const eins = aendere(leer,befehl);
        const zwei = aendere(eins,befehl);
        assert(eins.nodes.length>=5 && eins.edges.length>=4);
        assert.equal(zwei.nodes.length,2*eins.nodes.length);
        const inhalt = ({x,y,...rest})=>rest;
        assert.deepEqual(zwei.nodes.slice(0,eins.nodes.length).map(inhalt),eins.nodes.map(inhalt));
        const bisher = new Set(eins.nodes.map(n=>n.id));
        assert(zwei.edges.every(k=>bisher.has(k.from)===bisher.has(k.to)));
        assert(!pruefe(zwei).issues.some(i=>i.type==="overlap"));
        if (template==="futureRealityTree") assert.equal(eins.logicGroups[0].operator,"and");
    }
});

test("S101: Zwei offene Wirkungen behalten ihre gemeinsame Ursache auch mit Rückkopplung",()=>{
    const bild = aendere(leer,{op:"insertTemplate",template:"currentRealityTree",id:"t"},
        {op:"addEdge",id:"zurueck",from:"t:effect",to:"t:root",role:"feedback"},{op:"relayout"});
    const ursache = bild.nodes.find(n=>n.id==="t:intermediate");
    const aus = bild.edges.filter(k=>k.from===ursache.id);
    assert.equal(aus.length,2);
    for (const k of aus) {
        assert.notEqual(k.role,"secondary");
        assert(ursache.y>bild.nodes.find(n=>n.id===k.to).y);
    }
    assert.equal(bild.nodes.find(n=>n.id==="t:root").shape,"roundRect");
    assert(mitWegen(bild).edges.find(k=>k.id==="zurueck").via.at(-1).y>ursache.y);
});

test("S103–104: Profilanordnung im Board und im Druck",()=>{
    for (const template of ["prerequisiteTree","transitionTree"]) {
        const bild = aendere(leer,{op:"insertTemplate",id:"t",template},{op:"relayout"});
        for (const stand of [bild,drucklayout(bild,{mode:"layout"}).board]) {
            const rolle = id=>stand.nodes.find(n=>n.id==="t:"+id);
            assert.equal(stand.treeType,template);
            if (template==="prerequisiteTree") {
                assert.equal(rolle("obstacle").shape,"octagon");
                assert.equal(rolle("obstacle").y,rolle("objective1").y);
                assert(rolle("objective1").y>rolle("target").y);
            } else {
                const mitte = n=>n.x+n.width/2;
                assert.equal(mitte(rolle("action1")),mitte(rolle("action2")));
                assert.equal(rolle("action2").y,rolle("result1").y);
                assert(mitte(rolle("need1"))<mitte(rolle("reality")));
                assert(mitte(rolle("reality"))<mitte(rolle("action1")));
                assert.equal(stand.logicGroups.length,2);
            }
        }
    }
});

test("S101: Zwei UND-Bündel bleiben an einer schmalen Wirkung unterscheidbar",()=>{
    const bild = aendere(leer,{op:"setTreeType",treeType:"currentRealityTree"},
        {op:"addNode",id:"B",classId:"undesirableEffect",text:"B"},
        ...["A","C","D","E"].flatMap(id=>[{op:"addNode",id,classId:"rootCause",text:id},{op:"addEdge",id:id+"B",from:id,to:"B"}]),
        {op:"addLogicGroup",id:"paar1",operator:"and",edgeIds:["AB","CB"]},
        {op:"addLogicGroup",id:"paar2",operator:"and",edgeIds:["DB","EB"]},{op:"relayout"});
    const bericht = pruefe(mitWegen(bild));
    assert.equal(bericht.errors,0,JSON.stringify(bericht.issues));
    assert.equal(bericht.marks.filter(m=>m.operator==="and").length,2);
});

test("S18–19: manuelle Vergabe verändert den Zähler nicht, Löschen gibt Nummer nicht erneut aus",()=>{
    const nc = id=>({op:"addNode",id,classId:"condition",text:id});
    const basis = aendere(leer,nc("a"),{...nc("b"),number:42});
    assert.throws(()=>aendere(basis,{...nc("c"),number:42}),/b/);
    const neu = aendere(basis,{op:"remove",id:"a"},nc("d"));
    assert.equal(neu.nodes.at(-1).label,"NC 02");
    const formatiert = aendere(neu,{op:"setNumberRange",id:"nc",prefix:"NC",separator:"-",digits:3,start:10,step:10},nc("e"));
    assert.equal(formatiert.nodes.at(-1).label,"NC-010");
    assert.equal(formatiert.nodes[0].label,"NC-042");
    assert.equal(formatiert.nodes[0].header,"NC-042");
});

test("S13/14/17: geteilte Fußnoten und logische Gruppen folgen dem Löschen",()=>{
    const basis = aendere(leer,{op:"insertTemplate",template:"goalTree"});
    const [a,b,c] = basis.edges;
    const gruppe = {op:"addLogicGroup",id:"logik",operator:"or",edgeIds:[a.id,b.id]};
    assert.throws(()=>aendere(basis,{...gruppe,edgeIds:[a.id,a.id]}));
    const neu = aendere(basis,gruppe,{op:"addFootnote",id:"f",text:"Quelle"},
        ...[a,b].map(k=>({op:"addAnnotation",id:"an"+k.id,targetId:k.id,footnoteId:"f"})));
    const rest = aendere(neu,{op:"remove",id:a.id});
    assert.equal(rest.logicGroups.length,0);
    assert.equal(rest.footnotes.length,1);
    assert.equal(aendere(rest,{op:"remove",id:b.id}).footnotes.length,0);
    assert(rest.edges.some(k=>k.id===c.id));
});

test("S15/16/20/23/24: Layoutwechsel lassen den gespeicherten Graphen intakt",()=>{
    const basis = aendere(leer,{op:"insertTemplate",template:"goalTree"});
    const alt = structuredClone(basis);
    const neu = aendere(basis,{op:"setSpacing",sameGroup:12},
        {op:"addEdge",id:"rueck",from:basis.nodes[0].id,to:basis.nodes.at(-1).id,role:"secondary"},{op:"relayout"});
    assert(neu.nodes[0].y<neu.nodes.at(-1).y);
    assert.equal(pruefe(mitWegen(neu)).errors,0);
    for (const orientation of ["portrait","landscape","auto"]) {
        const plan = drucklayout(basis,{orientation,format:"A4",mode:"layout"});
        assert(plan.pages.length>0);
        assert.deepEqual(drucklayout(basis,{orientation,format:"A4",mode:"layout"}),plan);
    }
    assert.deepEqual(basis,alt);
});

test("S09: Mehrere Kreuzungen auf demselben Nebenpfeil verschwinden beim Verschieben",()=>{
    const box = (id,x,y)=>({id,x,y,width:20,height:20});
    const nodes = [box("a",0,100),box("b",400,100),box("c",100,0),box("d",100,200),box("e",300,0),box("f",300,200)];
    const edges = [{id:"ab",from:"a",to:"b",role:"secondary"},{id:"cd",from:"c",to:"d"},{id:"ef",from:"e",to:"f"}];
    const bericht = begutachte({nodes,edges});
    assert.deepEqual(bericht.crossings.map(k=>[k.point.x,k.bridge,k.bridgeEdge]),[[110,true,"ab"],[310,true,"ab"]]);
    nodes[4].x = nodes[5].x = 106;
    assert.equal(begutachte({nodes,edges}).crossings.filter(k=>k.bridge).length,0);
    nodes[0].y = nodes[1].y = 290;
    assert.equal(pruefe({nodes,edges}).crossings.length,0);
});

test("S20/S23: Höhe nach Text, unabhängige Achsen und bündige Ebenen",()=>{
    const baum = aendere(leer,{op:"insertTemplate",template:"goalTree"});
    const lang = aendere(baum,{op:"update",id:baum.nodes[1].id,text:"Eine\nzweite\nZeile"});
    const kompakt = anordnen(lang);
    const buendig = anordnen({...lang,align:true});
    assert.equal(kompakt.nodes[1].height,96);
    assert.equal(kompakt.nodes[2].height,56);
    assert.equal(kompakt.nodes[3].y-kompakt.nodes[4].y,40);
    assert.equal(buendig.nodes[3].y,buendig.nodes[4].y);
    const gruppe = aendere(leer,{op:"insertTemplate",template:"goalTree"},
        {op:"addNode",id:"zusatz",text:"Zusatz"},{op:"addEdge",id:"k",from:"zusatz",to:baum.nodes[1].id});
    const varianten = [5,12].map(sameGroup=>aendere(gruppe,{op:"setSpacing",y:{sameGroup}},{op:"relayout",columns:true}));
    assert.deepEqual(varianten.map(b=>b.nodes.at(-1).y-b.nodes[3].y-b.nodes[3].height),[5,12]);
    assert.equal(varianten[1].spacing.sameGroup,5);
});

test("S16/S24: automatische Rückkante ändert keinen Rang, die Gruppe folgt dem Achsenwechsel",()=>{
    const schritte = ["a","b","c"].map(id=>({op:"addNode",id,text:id}));
    const pfad = aendere(leer,...schritte,{op:"addEdge",id:"ab",from:"a",to:"b"},
        {op:"addEdge",id:"bc",from:"b",to:"c"},{op:"relayout"});
    const kreis = aendere(pfad,{op:"addEdge",id:"ca",from:"c",to:"a"},{op:"relayout"});
    assert.equal(kreis.edges[2].role,"secondary");
    assert.deepEqual(kreis.nodes.map(k=>k.y),pfad.nodes.map(k=>k.y));
    const gebunden = aendere(kreis,{op:"group",id:"g",nodeIds:["a","b"]},{op:"relayout",columns:true});
    assert.deepEqual(gebunden.groups,[{id:"g",nodeIds:["a","b"]}]);
    assert.equal(gebunden.nodes[0].y,gebunden.nodes[1].y);
    assert(gebunden.nodes[0].x>gebunden.nodes[1].x);
    const distanz = strength=>{
        const bild = aendere(pfad,{op:"addTensionGroup",id:"t",strength,nodeIds:["a","b"],edgeIds:["ab"]},{op:"relayout"});
        return bild.nodes[0].y-bild.nodes[1].y;
    };
    assert(distanz("strong")<distanz("weak"));
});

test("S11/13/14: Stiftstrich belegt Platz, Anmerkungen folgen dem Knoten, Sternfolge wird geschlossen",()=>{
    const basis = aendere(leer,{op:"addStroke",id:"linie",stroke:"#abcdef",points:[{x:0,y:0},{x:120,y:20}]},
        {op:"addNode",id:"a",text:"Text"},
        {op:"addFootnote",id:"f",text:"Erste"},{op:"addFootnote",id:"g",text:"Zweite"},
        {op:"addAnnotation",id:"erst",targetId:"a",anchor:"top",footnoteId:"f"},
        {op:"addAnnotation",id:"zweit",targetId:"a",anchor:"bottom",footnoteId:"g"});
    const search = {anchor:{x:0,y:0},width:20,height:10,bounds:{x:0,y:0,width:100,height:20}};
    const vorher = begutachte({...basis,search},mitWegen);
    assert.deepEqual(vorher.freeRects,[]);
    assert.deepEqual(vorher.marks[1].lines,["**"]);
    const neu = aendere(basis,{op:"remove",id:"erst"},{op:"remove",id:"linie"},{op:"update",id:"a",text:"Eine deutlich längere Aussage"});
    const danach = begutachte({...neu,search},mitWegen);
    assert.equal(danach.freeRects[0].x,0);
    assert.deepEqual(danach.marks[0].lines,["*"]);
    const mitte = box=>box.x+box.width/2;
    assert.notEqual(mitte(neu.nodes[0]),mitte(basis.nodes[0]));
    assert.equal(mitte(danach.marks[0]),mitte(neu.nodes[0]));
});
