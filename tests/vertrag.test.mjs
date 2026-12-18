"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {starte,routen} from "../server/http.mjs";
import {oeffne} from "../server/datei.mjs";
import {operationen,entwirf} from "../board/operationen.mjs";
import {kindAnfuegen,nachbarAnfuegen,astLoeschen} from "../board/ast.mjs";
import {softwarequalitaet} from "./softwarequalitaet.mjs";

async function start(t) {
    const ort = mkdtempSync(join(tmpdir(),"treeboard-vertrag-"));
    const pfad = join(ort,"Board.json");
    const url = await starte(oeffne(pfad));
    t.after(async ()=>{
        await sende("/api/shutdown",{});
        rmSync(ort,{recursive:true,force:true});
    });
    async function sende(weg,daten,status=200,method="POST") {
        const antwort = await fetch(url+weg,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(daten)});
        const body = await antwort.json();
        assert.equal(antwort.status,status,body.error);
        return body;
    }
    async function hole(weg,status=200) {
        const antwort = await fetch(url+weg);
        assert.equal(antwort.status,status,weg);
        assert.match(antwort.headers.get("content-type"),/^application\/json/);
        return antwort.json();
    }
    return {hole,sende,pfad,url,lesen:()=>JSON.parse(readFileSync(pfad,"utf8"))};
}

test("Markdown-Module werden auch mit Versionsparameter als JavaScript ausgeliefert",async t=>{
    const {url,hole} = await start(t);
    for (const pfad of ["/markdown.mjs","/markdown-it.min.js"]) {
        const original = await fetch(url+pfad);
        assert.equal(original.status,200);
        assert.match(original.headers.get("content-type"),/^text\/javascript\b/);
        const versioniert = await fetch(url+pfad+"?v=1");
        assert.equal(versioniert.status,200);
        assert.equal(versioniert.headers.get("content-type"),original.headers.get("content-type"));
        assert.equal(versioniert.headers.get("x-content-type-options"),"nosniff");
        assert.equal(await versioniert.text(),await original.text());
    }
    await hole("/unbekannt.js?v=1",404);
});

test("Von der kopierten Adresse über OpenAPI zur Vorschau, Verwerfen, Übernahme und Konflikt",async t=>{
    const {hole,sende,lesen} = await start(t);
    const api = await hole("/api");
    assert.deepEqual(await hole("/api/"),api);
    assert.equal(api.apiVersion,"1");
    const vertrag = await hole(api.documentation);
    assert.match(vertrag.openapi,/^3\.1\./);
    const registriert = Object.entries(vertrag.paths).flatMap(([pfad,methoden])=>
        Object.keys(methoden).map(m=>`${m.toUpperCase()} ${pfad}`));
    assert.deepEqual(registriert.sort(),Object.keys(routen).sort());
    const {schemas} = vertrag.components;
    const ops = schemas.Operation.oneOf.map(ref=>schemas[ref.$ref.split("/").at(-1)].properties.op.const);
    assert.deepEqual(ops.sort(),[...operationen].sort());
    assert.deepEqual([...new Set(Object.values(vertrag["x-browser-actions"]).flat())].sort(),ops);
    for (const [name,schema] of Object.entries(schemas)) {
        if (!name.startsWith("Op_")) continue;
        const op = schema.properties.op.const;
        assert.equal(schemas.Operation.discriminator.mapping[op],`#/components/schemas/${name}`);
    }
    for (const pfad of Object.values(api.links)) assert(vertrag.paths[pfad]);
    const {revision} = await hole(api.links.board);
    const beispiele = vertrag.paths[api.links.changes].post.requestBody.content["application/json"].examples;
    const auftrag = {...beispiele.preview.value,baseRevision:revision};
    const entwurf = await sende(api.links.changes,auftrag);
    assert.equal(lesen().revision,revision);
    await sende(api.links.changes,{...beispiele.discard.value,previewId:entwurf.previewId});
    const {previewId} = await sende(api.links.changes,auftrag);
    const neu = await sende(api.links.changes,{...beispiele.apply.value,previewId,baseRevision:revision});
    assert.equal(neu.revision,revision+1);
    assert.deepEqual(neu.nodes,entwurf.board.nodes);
    const konflikt = await sende(api.links.changes,auftrag,409);
    assert.equal(konflikt.revision,neu.revision);
});

test("Layer: API, Vorschau, Speicherung, Druck und ungültige Zuordnungen bleiben konsistent",async t=>{
    const {hole,sende,lesen,pfad} = await start(t);
    const {components:{schemas},paths} = await hole("/api/openapi.json");
    for (const typ of ["Node","RuntimeNode","Stroke","Op_addChild","Op_addSibling","Op_addNode","Op_insertTemplate"])
        assert(schemas[typ].properties.layerParentId,typ);
    assert(schemas.Op_update.anyOf.some(s=>s.properties.layerParentId));
    assert(paths["/api/print-layout"].post.requestBody.content["application/json"].schema.properties.layerParentId);
    const ausgang = await sende("/api/changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addChild",id:"detail",parentId:"t:condition1",text:"Detail",edgeId:"d"}
    ]});
    const entwurf = await sende("/api/changes",{mode:"preview",baseRevision:1,operations:[
        {op:"moveBranchToLayer",id:"t:factor1"},{op:"moveBranchToLayer",id:"t:condition1"}
    ]});
    assert.equal(entwurf.board.nodes.at(-1).layerParentId,"t:condition1");
    assert.deepEqual(await hole("/api/board"),ausgang);
    const board = await sende("/api/changes",{baseRevision:1,previewId:entwurf.previewId});
    assert.equal(board.revision,2);
    assert.deepEqual(oeffne(pfad).lesen(),board);
    const datei = lesen();
    assert.equal(datei.nodes.length,6);
    assert(datei.nodes.every(n=>!("x" in n)));
    assert.equal((await hole("/api/nodes?q=detail")).nodes[0].layerParentId,"t:condition1");
    for (const [layerParentId,ids] of [[null,["t:goal","t:factor1","t:factor2","t:condition2"]],
        ["t:factor1",["t:factor1","t:condition1"]],["t:condition1",["t:condition1","detail"]]]) {
        const druck = await sende("/api/print-layout",layerParentId?{layerParentId}:{});
        assert.deepEqual(druck.board.nodes.map(n=>n.id),ids);
        assert.deepEqual(druck.pages.flatMap(s=>s.nodeIds),ids);
    }
    await sende("/api/print-layout",{layerParentId:"unbekannt"},400);
    const ungueltig = structuredClone(datei);
    ungueltig.nodes[0].layerParentId = "fehlt";
    await sende("/api/review",ungueltig,400);
    await sende("/api/board",ungueltig,400,"PUT");
    await sende("/api/board",{...datei,nodes:[],edges:[]},400,"PUT");
    for (const mode of ["preview","apply"]) {
        const fehler = await sende("/api/changes",{baseRevision:2,mode,operations:[
            {op:"update",id:"detail",text:"Wird verworfen"},{op:"update",id:"t:factor1",layerParentId:"detail"}
        ]},400);
        assert.match(fehler.error,/Kreis/);
    }
    await sende("/api/changes",{baseRevision:2,operations:[{op:"removeBranch",id:"t:factor1"}]},400);
    assert.deepEqual(lesen(),datei);
    const stand = await sende("/api/board",datei,200,"PUT");
    assert.deepEqual(stand,{...board,revision:3});
    const operations = [{op:"dissolveLayer",id:"t:factor1"},{op:"update",id:"detail",layerParentId:null}];
    await sende("/api/changes",{baseRevision:2,operations},409);
    const flach = await sende("/api/changes",{baseRevision:3,operations});
    assert.deepEqual(flach,{...ausgang,revision:4});
});

test("PUT schützt auch vor dem Speichern der bloßen Übersicht und erlaubt bestätigtes Rückgängig",async t=>{
    const {hole,sende,lesen} = await start(t);
    const vorher = await hole("/api/board");
    const neu = await sende("/api/changes",{baseRevision:0,operations:[
        {op:"addNode",id:"wurzel"},{op:"addNode",id:"innen",layerParentId:"wurzel"},
        {op:"addStroke",id:"stift",layerParentId:"wurzel",points:[{x:1,y:2},{x:2,y:3}],stroke:"#111111"}
    ]});
    const zurueck = {...vorher,revision:neu.revision};
    const uebersicht = {...zurueck,nodes:[neu.nodes[0]]};
    for (const daten of [zurueck,uebersicht]) {
        for (const memberCount of [undefined,0,1,"2"]) {
            const confirmLayerRemovals = [{id:"wurzel",memberCount}];
            const fehler = await sende("/api/board",{...daten,confirmLayerRemovals},400,"PUT");
            assert.match(fehler.error,/Layer.*2 direkte Mitglieder/);
        }
    }
    assert.deepEqual(await hole("/api/board"),neu);
    const confirmLayerRemovals = [{id:"wurzel",memberCount:2}];
    await sende("/api/board",{...vorher,confirmLayerRemovals},409,"PUT");
    await sende("/api/board",{...zurueck,confirmLayerRemovals},200,"PUT");
    assert.deepEqual(lesen(),{...vorher,revision:2});
});

test("Fachliche API-Aktionen entsprechen der Astbearbeitung, inklusive eigener Note und Aufräumen",async t=>{
    const {sende,lesen} = await start(t);
    const aendere = (baseRevision,...operations)=>sende("/api/changes",{baseRevision,operations});
    const ziel = await aendere(0,{op:"setTreeType",treeType:"goalTree"},{op:"addNode",id:"z",classId:"goal"},
        {op:"addAssessment",id:"stand",scale:"schulnoten",date:"2026-12-18",entries:[{targetId:"z",value:2,note:"ok"}]});
    const schritt = {op:"addChild",id:"a",parentId:"z",edgeId:"az",text:"A"};
    const vorschau = await sende("/api/changes",{baseRevision:1,mode:"preview",operations:[schritt]});
    assert.deepEqual(vorschau.board,entwirf(ziel,{operations:kindAnfuegen(ziel,"z",{id:"a",kantenId:"az",text:"A"})}));
    assert.equal(lesen().revision,1);
    const mitKind = await sende("/api/changes",{baseRevision:1,previewId:vorschau.previewId});
    assert.equal(mitKind.assessments[0].entries[0].graded,true);
    const zwei = await aendere(2,{op:"addSibling",siblingId:"a",id:"b",edgeId:"bz",text:"B"});
    assert.deepEqual(zwei,{...entwirf(mitKind,{operations:nachbarAnfuegen(mitKind,"a",{id:"b",kantenId:"bz",text:"B"})}),revision:3});
    const note = {op:"setAssessmentEntry",targetId:"a",value:3.2};
    const drei = await aendere(3,{...note,note:"Grund"},note,{...note,value:null},{op:"setCheck",targetId:"a",status:"discuss"});
    assert.deepEqual(drei.assessments[0].entries[1],{targetId:"a",note:"Grund",checked:"2026-12-18"});
    assert.equal(drei.assessments[0].entries[0].note,"ok");
    const vier = await aendere(4,{op:"removeBranch",id:"a"});
    assert.deepEqual(vier,{...entwirf(drei,astLoeschen(drei,"a")),revision:5});
    const vorher = lesen();
    await sende("/api/changes",{baseRevision:5,operations:[{op:"removeBranch",id:"b"},note]},400);
    assert.deepEqual(lesen(),vorher);
    await aendere(5,{op:"removeBranch",id:"z"});
    await aendere(6,{op:"setTreeType",treeType:"currentRealityTree"},
        {op:"insertTemplate",template:"currentRealityTree",id:"t"});
    await sende("/api/changes",{baseRevision:7,operations:[{op:"addSibling",id:"x",siblingId:"t:intermediate",edgeId:"k",text:"X"}]},400);
    const rest = await aendere(7,{op:"removeBranch",id:"t:effect"});
    assert(rest.nodes.some(n=>n.id==="t:intermediate"));
});

test("Lange Beschreibungen: Vorschau, Ereignisstrom, Datei, Neustart, PUT, Review und Überlauf",async t=>{
    const {sende,pfad,lesen,url} = await start(t);
    const description = "## Gründe\n\n"+"Ä".repeat(33001);
    const operations = softwarequalitaet().map(op=>op.op==="addNode"?{...op,description}:op);
    for (let i=0;i<10;i++) operations.push({op:"addTag",id:`tag-${i}`,name:`Tag ${i}`,description});
    const board = await sende("/api/changes",{baseRevision:0,operations});
    assert(Buffer.byteLength(JSON.stringify(board))>4_000_000);
    assert.deepEqual(oeffne(pfad).lesen(),board);
    const neu = await sende("/api/board",board,200,"PUT");
    await sende("/api/review",neu);
    const update = {op:"update",id:"GOAL",description:"   `Code`\n\n    Text\n"};
    const entwurf = await sende("/api/changes",{baseRevision:2,mode:"preview",operations:[update]});
    const strom = await fetch(url+"/api/events");
    const reader = strom.body.pipeThrough(new TextDecoderStream()).getReader();
    let daten = "";
    while (!daten.endsWith("\n\n")) daten += (await reader.read()).value;
    await reader.cancel();
    const ereignis = JSON.parse(daten.slice(6));
    assert.deepEqual(ereignis.preview,entwurf);
    assert.deepEqual(ereignis.board,neu);
    assert.equal(lesen().nodes.find(n=>n.id==="GOAL").description,description);
    const fertig = await sende("/api/changes",{baseRevision:2,previewId:entwurf.previewId});
    const ziel = b=>b.nodes.find(n=>n.id==="GOAL");
    assert.deepEqual(ziel(fertig),{...ziel(board),description:update.description});
    const gross = {...update,description:"x".repeat(4_300_000)};
    for (const mode of ["preview","apply"])
        await sende("/api/changes",{mode,baseRevision:3,operations:[gross]},413);
    await sende("/api/review",{text:"x".repeat(10_485_760)},413);
    assert.deepEqual(oeffne(pfad).lesen(),fertig);
});

test("Tag-Löschung erfordert aktuelle Verwendungszahl und Revision, auch beim vollständigen Speichern",async t=>{
    const {sende,lesen} = await start(t);
    const tag = {op:"addTag",id:"risiko",name:"Risiko",description:"## Definition"};
    const auftrag = {op:"removeTag",id:tag.id};
    const knoten = Array.from({length:18},(_,i)=>({op:"addNode",id:`n${i}`,tagIds:[tag.id]}));
    const board = await sende("/api/changes",{baseRevision:0,operations:[...knoten,tag]});
    const ohne = {...board,tags:[],nodes:board.nodes.map(n=>({...n,tagIds:[]}))};
    await sende("/api/board",ohne,400,"PUT");
    for (const op of [auftrag,{...auftrag,confirmUsage:17},{...auftrag,confirmUsage:true},{op:"remove",id:tag.id}])
        await sende("/api/changes",{baseRevision:1,operations:[op]},400);
    const bestaetigt = {...auftrag,confirmUsage:18};
    await sende("/api/changes",{baseRevision:1,operations:[{op:"update",id:tag.id,name:"Risiken"}]});
    assert(lesen().nodes.every(n=>n.tagIds[0]===tag.id));
    await sende("/api/changes",{baseRevision:1,operations:[bestaetigt]},409);
    const vorher = lesen();
    const vorschau = await sende("/api/changes",{baseRevision:2,mode:"preview",operations:[bestaetigt]});
    assert.deepEqual(lesen(),vorher);
    const neu = await sende("/api/changes",{baseRevision:2,previewId:vorschau.previewId});
    assert.deepEqual(neu.tags,[]);
    assert.equal(neu.nodes.length,18);
    assert(neu.nodes.every(n=>!n.tagIds?.length));
    await sende("/api/board",{...vorher,revision:3},200,"PUT");
    assert.deepEqual(lesen(),{...vorher,revision:4});
    await sende("/api/board",{...ohne,revision:4,confirmTagRemovals:[{id:tag.id,usageCount:18}]},200,"PUT");
    assert(!("confirmTagRemovals" in lesen()));
});

test("Ungültige Metadaten scheitern als Operation, Datei, PUT und Review ohne Teiländerungen",async t=>{
    const {sende,lesen,pfad} = await start(t);
    const tag = {id:"r",name:"Risiko"};
    const update = {op:"update",id:"n"};
    const board = await sende("/api/changes",{baseRevision:0,operations:[
        {op:"addTag",...tag},{op:"addNode",id:"n",description:"\n ä",tagIds:["r"]}
    ]});
    const vorher = lesen();
    for (const feld of [{description:null},{description:4},{tagIds:"r"},{tagIds:[1]},{tagIds:["falsch"]},{tagIds:["r","r"]}]) {
        await sende("/api/changes",{baseRevision:1,operations:[{...update,text:"neu"}, {...update,...feld}]},400);
        const ungueltig = {...board,nodes:[{...board.nodes[0],...feld}]};
        await sende("/api/board",ungueltig,400,"PUT");
        await sende("/api/review",ungueltig,400);
        assert.deepEqual(lesen(),vorher);
        writeFileSync(pfad+".test",JSON.stringify(ungueltig));
        assert.throws(()=>oeffne(pfad+".test"));
    }
    for (const extra of [{id:"n",name:"Test"},{id:"r",name:"Test"},{id:1,name:"Test"},{name:"  "},{name:" RISIKO "},{name:2},{name:"Test",description:{}}]) {
        await sende("/api/changes",{baseRevision:1,operations:[{op:"addTag",id:"t",...extra}]},400);
        await sende("/api/board",{...board,tags:[tag,{id:"t",...extra}]},400,"PUT");
    }
    await sende("/api/changes",{baseRevision:1,operations:[{...update,id:"r",description:null}]},400);
    assert.deepEqual(lesen(),vorher);
    const neu = await sende("/api/changes",{baseRevision:1,operations:[{...update,description:"",tagIds:[]}]});
    assert.equal(neu.nodes[0].description,"");
    assert.deepEqual(neu.nodes[0].tagIds,[]);
});

test("Tag-Liste, UND/ODER und kombinierte Textsuche lesen immer die gespeicherte Revision",async t=>{
    const {hole,sende} = await start(t);
    const {links} = await hole("/api");
    const a = {id:"a",name:"Workshop",description:"**A**"};
    const b = {id:"b",name:"Risiko"};
    const operations = [{op:"setTreeType",treeType:"goalTree"},{op:"addTag",...a},{op:"addTag",...b},
        {op:"addNode",id:"ziel",classId:"goal",text:"Begriffe sammeln",tagIds:["a"]},
        {op:"addChild",id:"kind",edgeId:"k",parentId:"ziel",text:"Kind",description:"Begriffe\nklären",tagIds:["a","b"]},
        {op:"addSibling",id:"neben",edgeId:"n",siblingId:"kind",text:"Neben",description:"Klären",tagIds:["b"]}];
    await sende(links.changes,{baseRevision:0,operations});
    const vorher = await hole(links.tags);
    assert.deepEqual(vorher,{revision:1,tags:[{...a,usageCount:2},{...b,usageCount:2}]});
    const ids = async query=>{
        const {revision,nodes} = await hole(links.nodes+"?"+query);
        assert.equal(revision,1);
        return nodes.map(n=>n.id);
    };
    assert.deepEqual(await ids("tagId=a&tagId=b"),["kind"]);
    assert.deepEqual(await ids("tagId=a&tagId=b&operator=or"),["ziel","kind","neben"]);
    assert.deepEqual(await ids("q=BEGRIFFE&tagId=b"),["kind"]);
    assert.deepEqual(await ids("q=csf01"),["kind"]);
    assert.deepEqual(await ids("q=neben"),["neben"]);
    assert.deepEqual(await ids("q=begriffe+klären"),["kind"]);
    for (const query of ["operator=x","tagId=fehlt","tagId=","tagId=a&tagId=a"])
        await hole(links.nodes+"?"+query,400);
    await sende(links.changes,{baseRevision:1,mode:"preview",operations:[
        {op:"update",id:"a",description:"Neu"},{op:"update",id:"kind",description:"",tagIds:[]}
    ]});
    assert.deepEqual(await hole(links.tags),vorher);
    assert.deepEqual(await ids("tagId=b&q=begriffe"),["kind"]);
    assert.equal((await hole(links.board+"?label=CSF%2001"))[0].id,"kind");
});
