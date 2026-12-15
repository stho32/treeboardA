"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";

async function start(t) {
    const ort = mkdtempSync(join(tmpdir(),"board-api-"));
    const pfad = join(ort,"Team.json");
    const cli = spawn(process.execPath,["bin/whiteboard.mjs",pfad,"--no-browser"]);
    t.after(()=>{
        cli.kill();
        rmSync(ort,{recursive:true,force:true});
    });
    const [daten] = await once(cli.stdout,"data");
    const url = daten.toString().trim();
    async function sende(inhalt,status=200,weg="changes") {
        const antwort = await fetch(`${url}/api/${weg}`,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(inhalt)});
        const body = await antwort.json();
        assert.equal(antwort.status,status,JSON.stringify(body));
        return body;
    }
    return {sende,lesen:()=>JSON.parse(readFileSync(pfad,"utf8"))};
}

const operations = [
    {op:"addNode",id:"ziel",text:"Projekt startklar",shape:"roundRect",x:300,y:150},
    {op:"addNode",id:"team",text:"Team steht"},
    {op:"addNode",id:"plan",text:"Plan steht"},
    {op:"addEdge",id:"a",from:"team",to:"ziel"},
    {op:"addEdge",id:"b",from:"plan",to:"ziel"}
];

test("S05/S06: ein Stapel, eine Revision, keine Teiländerungen bei Fehler oder Konkurrenz",async t=>{
    const {sende,lesen} = await start(t);
    const board = await sende({baseRevision:0,layout:"bottom-up",operations});
    assert.deepEqual(board,lesen());
    const [ziel,team,plan] = board.nodes;
    assert.equal(ziel.x,300);
    assert(team.y>ziel.y && plan.y===team.y);
    assert.equal(plan.x-team.x-team.width,5);
    const fehler = await sende({baseRevision:1,operations:[
        {op:"remove",id:"a"},{op:"addEdge",id:"neu",from:"team",to:"fehlt"}]},400);
    assert.match(fehler.error,/2.*fehlt/);
    await sende({baseRevision:1,operations:[operations[0]]},400);
    await sende({baseRevision:0,operations},409);
    assert.deepEqual(lesen(),board);
});

test("S07/S09: Vorschau, Verwerfen, Übernahme, Gruppe bewegen und veraltete Vorschau",async t=>{
    const {sende,lesen} = await start(t);
    const entwurf = {mode:"preview",baseRevision:0,operations:[...operations,{op:"group",id:"ast",nodeIds:["team","plan"]}]};
    const a = await sende(entwurf);
    await sende({previewId:a.previewId,mode:"discard"});
    assert.equal(lesen().revision,0);
    const b = await sende(entwurf);
    const alt = await sende({previewId:b.previewId,mode:"apply",baseRevision:0});
    const vorschlag = await sende({baseRevision:1,mode:"preview",operations:[{op:"remove",id:"ast"}]},400);
    assert.match(vorschlag.error,/ast/);
    const schritt = {baseRevision:1,operations:[{op:"moveGroup",id:"ast",dx:80,dy:0}]};
    const c = await sende({...schritt,mode:"preview"});
    const neu = await sende(schritt);
    assert.deepEqual(neu.nodes.map((box,i)=>box.x-alt.nodes[i].x),[0,80,80]);
    await sende({previewId:c.previewId,mode:"apply",baseRevision:1},409);
    const frei = await sende({baseRevision:2,operations:[{op:"ungroup",id:"ast"}]});
    assert.deepEqual(frei.nodes,neu.nodes);
    assert.deepEqual(lesen().groups,[]);
});

test("S08: Lücken, Gruppen und freie Plätze ohne Schreiben",async t=>{
    const {sende,lesen} = await start(t);
    const box = (id,x,y)=>({id,x,y,width:100,height:40});
    const daten = {nodes:[box("a",0,0),box("b",124,0),box("c",0,80),box("d",124,80)],
        groups:[{id:"l",nodeIds:["a","c"]},{id:"r",nodeIds:["b","d"]}],
        search:{width:20,height:30,anchor:{x:50,y:0},bounds:{x:0,y:0,width:180,height:40}}};
    for (const x of [124,100,90]) {
        daten.nodes[1].x = x;
        const bericht = await sende(daten,200,"review");
        assert.equal(bericht.nodeGaps[0].gap,Math.max(0,x-100));
        assert.equal(bericht.groupGaps[0].gap,Math.max(0,x-100));
        if (x===124) assert.equal(bericht.freeRects[0].x,100);
        else assert.deepEqual(bericht.freeRects,[]);
        if (x===90) assert.equal(bericht.issues[0].overlapX,10);
    }
    assert.equal(lesen().revision,0);
});

test("S09: feste Konfliktposition nennt beide IDs, Board-Prüfung nutzt den sichtbaren Umweg",async t=>{
    const {sende,lesen} = await start(t);
    const fest = (id,x)=>({op:"addNode",text:id,id,x,y:50,fixed:true});
    const board = await sende({baseRevision:0,operations:[
        fest("links",100),fest("mitte",300),fest("rechts",600),
        {op:"addEdge",id:"linie",from:"links",to:"rechts"}
    ]});
    const bericht = await sende(board,200,"review");
    assert.deepEqual(bericht.issues,[]);
    const fehler = await sende({baseRevision:1,operations:[fest("neu",300)]},400);
    assert.deepEqual(fehler.issues[0].ids,["mitte","neu"]);
    assert.deepEqual(lesen(),board);
    const neu = await sende({baseRevision:1,operations:[{op:"addNode",id:"frei",text:"Wachstum"},{op:"relayout"}]});
    assert.deepEqual(neu.nodes.slice(0,3),board.nodes);
});
