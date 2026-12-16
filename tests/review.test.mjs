"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {pruefe, begutachte,schneidetBox} from "../layout/review.mjs";

function box(id, x, y = 0) {
    return {id,x,y,width:100,height:40,level:1};
}

test("Pfeilwege: Berührung am Rand zählt in beiden Laufrichtungen, ein freier Korridor nicht",()=>{
    const hindernis = box("mitte",10,10);
    for (const [a,b,trifft] of [
        [{x:0,y:20},{x:20,y:0},true],
        [{x:0,y:19},{x:19,y:0},false],
        [{x:10,y:30},{x:10,y:30},true],
        [{x:0,y:50},{x:130,y:50},true],
        [{x:110,y:5},{x:110,y:55},true],
        [{x:111,y:5},{x:111,y:55},false],
        [{x:12,y:49},{x:80,y:31},true]
    ]) {
        assert.equal(schneidetBox(a,b,hindernis),trifft);
        assert.equal(schneidetBox(b,a,hindernis),trifft);
    }
});

test("Überdeckung auflösen, feste Nachbarn und Eingabe schützen", () => {
    const board = {nodes:[{...box("a",0),fixed:true}, box("b",90), {...box("c",210),fixed:true}]};
    const vorher = structuredClone(board);
    const bericht = begutachte(board);
    assert.deepEqual(board, vorher);
    assert.equal(bericht.valid, false);
    assert.equal(bericht.issues[0].overlapX,10);
    const [schritt] = bericht.suggestions[0].operations;
    assert.deepEqual(schritt,{op:"update",id:"b",x:105,y:0});
    Object.assign(board.nodes[1],schritt);
    assert.deepEqual(pruefe(board).issues,[]);
});

test("Keine Scheinlösung, wenn die nächste Box den Platz blockiert", () => {
    const board = {nodes:[{...box("a",0),fixed:true},box("b",90),{...box("c",195),fixed:true}]};
    const bericht = begutachte(board);
    assert.equal(bericht.valid,false);
    assert.equal(bericht.suggestions.length,0);
    assert(bericht.unresolved.length);
});

test("Abstände und Fluchtung werden unabhängig geprüft", () => {
    const board = {nodes:[{...box("a",0),group:"g"}, {...box("b",100,4),group:"h"}]};
    const vorher = pruefe(board);
    assert.deepEqual(vorher.issues.map(i=>i.type).sort(),["alignment","spacing"]);
    assert.equal(vorher.issues.find(i=>i.type==="spacing").target,16);
    board.nodes[1].branch="rechts";
    board.nodes[0].branch="links";
    board.nodes[1].x=136;
    board.nodes[1].y=0;
    assert.deepEqual(pruefe(board).issues,[]);
});

test("Kante um das Hindernis führen und Kreuzung unabhängig davon erkennen", () => {
    const nodes=[box("a",0),box("b",400),box("c",200),box("d",300,-100),box("e",300,100)];
    for (const knoten of nodes) delete knoten.level;
    const board={nodes,edges:[{id:"ab",from:"a",to:"b"},{id:"de",from:"d",to:"e"}]};
    const bericht=begutachte(board);
    assert.deepEqual(bericht.issues.map(i=>i.type).sort(),["crossing","edgeHit"]);
    const umweg=bericht.suggestions.find(s=>s.operations[0].id==="ab");
    assert(umweg);
    Object.assign(board.edges[0],umweg.operations[0]);
    assert(!pruefe(board).issues.some(i=>i.type==="edgeHit"));
});

test("Im Spaltenlayout zählt die Unterkante, nicht die Breite",()=>{
    const board={columns:true,nodes:[{...box("a",0),height:77,fixed:true},box("b",0,79)]};
    const bericht=begutachte(board);
    assert.equal(bericht.issues[0].actual,2);
    const [schritt]=bericht.suggestions[0].operations;
    assert.deepEqual(schritt,{op:"update",id:"b",x:0,y:82});
    Object.assign(board.nodes[1],schritt);
    assert.deepEqual(pruefe(board).issues,[]);
});

test("Brückenvorschlag liegt unabhängig von der Eingabereihenfolge auf dem Nebenpfeil",()=>{
    const nodes=[box("a",0),box("b",400),box("c",200,-100),box("d",200,100)];
    for (const knoten of nodes) delete knoten.level;
    const edges=[{id:"haupt",from:"a",to:"b",role:"primary"}];
    assert.deepEqual(pruefe({nodes,edges}).issues,[]);
    edges.push({id:"rueck",from:"d",to:"c",role:"secondary"});
    assert.equal(pruefe({nodes,edges}).issues[0].bridgeEdge,"rueck");
    edges.reverse();
    assert.equal(pruefe({nodes,edges}).issues[0].bridgeEdge,"rueck");
});
