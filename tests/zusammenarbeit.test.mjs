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
    const cli = spawn(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser"]);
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
    return {url,sende,lesen:()=>JSON.parse(readFileSync(pfad,"utf8"))};
}

const operations = [
    {op:"addNode",id:"ziel",text:"Projekt startklar",shape:"roundRect"},
    {op:"addNode",id:"team",text:"Team steht"},
    {op:"addNode",id:"plan",text:"Plan steht"},
    {op:"addEdge",id:"a",from:"team",to:"ziel"},
    {op:"addEdge",id:"b",from:"plan",to:"ziel"}
];

test("Die API speichert die vollständige Kennung, verhindert Duplikate und vergibt automatisch nur Zahlen",async t=>{
    const {url,sende,lesen} = await start(t);
    const nc = {op:"addNode",classId:"condition",number:102};
    await sende({baseRevision:0,operations:[
        {op:"setTreeType",treeType:"goalTree"},
        {op:"setNumberRange",id:"nc",separator:" #",digits:4},
        {...nc,id:"ohne"},{...nc,id:"eins",suffix:"a"},{...nc,id:"zwei",suffix:"b"},
        {op:"addNode",classId:"factor",number:102,suffix:"a",id:"andererKreis"}
    ]});
    const gespeichert = lesen();
    assert.deepEqual(gespeichert.nodes.map(n=>n.label),["NC #0102","NC #0102a","NC #0102b","CSF 102a"]);
    const treffer = await fetch(url+"/api/board?label="+encodeURIComponent("NC #0102a"));
    assert.deepEqual((await treffer.json()).map(n=>n.id),["eins"]);
    const update = {op:"update",id:"zwei"};
    const konflikt = await sende({baseRevision:1,operations:[{...update,suffix:"a"}]},400);
    assert.match(konflikt.error,/0102a.*belegt/);
    for (const suffix of ["aa","2","A",false,null]) {
        await sende({baseRevision:1,operations:[{...update,suffix}]},400);
    }
    await sende({baseRevision:1,operations:[{...update,number:"auto",suffix:"c"}]},400);
    assert.deepEqual(lesen(),gespeichert);
    await sende({baseRevision:1,operations:[
        {...update,number:"auto"},
        {op:"update",id:"eins",text:"Neuer Wortlaut"},
        {op:"setNumberRange",id:"nc",digits:1}
    ]});
    const [,eins,zwei] = lesen().nodes;
    assert.equal(eins.header,"NC #102a");
    assert.equal(eins.text,"Neuer Wortlaut");
    assert.equal(zwei.label,"NC #100");
    assert(!("suffix" in zwei));
});

test("Prüfmodus: Die KI erhält nur gelbe Knoten mit ihrem Umfeld und dem bestätigten Stand",async t=>{
    const {url,sende,lesen} = await start(t);
    const hole = async filter=>{
        const antwort = await fetch(url+"/api/checks"+filter);
        assert.equal(antwort.status,200);
        return antwort.json();
    };
    await sende({baseRevision:0,operations});
    const vorher = lesen();
    const alle = await hole("");
    assert.deepEqual(alle.checks.map(e=>e.status),["unchecked","unchecked","unchecked"]);
    assert.deepEqual(lesen(),vorher);
    const operation = {op:"setCheck",targetId:"plan",status:"discuss",note:"Ist das notwendig?"};
    const entwurf = await sende({baseRevision:1,mode:"preview",operations:[
        operation,{op:"setCheck",targetId:"team",status:"checked"}
    ]});
    assert.deepEqual((await hole("?status=discuss")).checks,[]);
    await sende({baseRevision:1,previewId:entwurf.previewId});
    const gelb = await hole("?status=discuss");
    assert.equal(gelb.revision,2);
    assert.deepEqual(gelb.checks,[{targetId:"plan",text:"Plan steht",status:"discuss",note:operation.note}]);
    assert.deepEqual(gelb.edges.map(k=>[k.from,k.to]),[["plan","ziel"]]);
    const gespeichert = lesen();
    assert.equal(gespeichert.checks.length,2);
    await sende({baseRevision:1,operations:[operation]},409);
    await sende({baseRevision:2,operations:[{...operation,status:"checked"},{...operation,targetId:"b"}]},400);
    await sende({baseRevision:2,operations:[{...operation,status:"passed"}]},400);
    assert.equal((await fetch(url+"/api/checks?status=falsch")).status,400);
    assert.deepEqual(lesen(),gespeichert);
    await sende({baseRevision:2,operations:[{op:"setCheck",targetId:"plan",status:"checked"}]});
    assert.deepEqual((await hole("?status=discuss")).checks,[]);
    assert.equal(lesen().checks.find(e=>e.targetId==="plan").note,operation.note);
    await sende({baseRevision:3,operations:[{op:"remove",id:"plan"}]});
    assert.deepEqual(lesen().checks,[{targetId:"team",status:"checked"}]);
});

test("S05/S06: ein Stapel, eine Revision, keine Teiländerungen bei Fehler oder Konkurrenz",async t=>{
    const {sende,lesen} = await start(t);
    const board = await sende({baseRevision:0,layout:"bottom-up",operations});
    const stand = lesen();
    assert.equal(stand.revision,1);
    assert.deepEqual(board.edges,stand.edges);
    assert.deepEqual(board.nodes.map(({x,y,width,height,...box})=>box),stand.nodes);
    const [ziel,team,plan] = board.nodes;
    assert(team.y>ziel.y && plan.y===team.y);
    assert.equal(plan.x-team.x-team.width,36,"Die beiden Hauptzweige nutzen den Zweigabstand.");
    const fehler = await sende({baseRevision:1,operations:[
        {op:"remove",id:"a"},{op:"addEdge",id:"neu",from:"team",to:"fehlt"}]},400);
    assert.match(fehler.error,/2.*fehlt/);
    await sende({baseRevision:1,operations:[operations[0]]},400);
    await sende({baseRevision:0,operations},409);
    assert.deepEqual(lesen(),stand);
});

test("S07/S09: Vorschau, Verwerfen, Übernahme, Gruppenname und veraltete Vorschau",async t=>{
    const {sende,lesen} = await start(t);
    const entwurf = {mode:"preview",baseRevision:0,operations:[...operations,{op:"group",id:"ast",nodeIds:["team","plan"]}]};
    const a = await sende(entwurf);
    await sende({previewId:a.previewId,mode:"discard"});
    assert.equal(lesen().revision,0);
    const b = await sende(entwurf);
    const alt = await sende({previewId:b.previewId,mode:"apply",baseRevision:0});
    const vorschlag = await sende({baseRevision:1,mode:"preview",operations:[{op:"remove",id:"ast"}]},400);
    assert.match(vorschlag.error,/ast/);
    await sende({baseRevision:1,operations:[{op:"moveGroup",id:"ast",dx:80,dy:0}]},400);
    const schritt = {baseRevision:1,operations:[{op:"update",id:"ast",label:"Zusammenarbeit"}]};
    const c = await sende({...schritt,mode:"preview"});
    const neu = await sende(schritt);
    assert.equal(neu.groups[0].label,"Zusammenarbeit");
    assert.deepEqual(neu.nodes,c.board.nodes);
    await sende({previewId:c.previewId,mode:"apply",baseRevision:1},409);
    const frei = await sende({baseRevision:2,operations:[{op:"ungroup",id:"ast"}]});
    assert.deepEqual(frei.nodes,alt.nodes);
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

test("S09: Übernommene Startpositionen blockieren keinen Platz und die Prüfung liefert keine manuellen Verschiebungen",async t=>{
    const {sende,lesen} = await start(t);
    const fest = (id,x)=>({op:"addNode",text:id,id,x,y:50,fixed:true});
    const board = await sende({baseRevision:0,operations:[
        fest("links",100),fest("mitte",300),fest("rechts",600),
        {op:"addEdge",id:"linie",from:"links",to:"rechts"}
    ]});
    const stand = lesen();
    const bericht = await sende(stand,200,"review");
    assert.equal(bericht.errors,0);
    assert.deepEqual(bericht.suggestions,[]);
    assert.deepEqual(await sende(board,200,"review"),bericht);
    for (const werte of [{x:300,y:80},{fixed:true}])
        await sende({baseRevision:1,operations:[{op:"update",id:"mitte",...werte}]},400);
    assert.deepEqual(lesen(),stand);
    const neu = await sende({baseRevision:1,operations:[fest("neu",300)]});
    assert.equal(neu.nodes.length,4);
    assert(neu.nodes.every(k=>!("fixed" in k)));
    assert.equal((await sende(neu,200,"review")).errors,0);
});
