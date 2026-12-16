"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";

function datei(t) {
    const ort = mkdtempSync(join(tmpdir(),"treeboard-"));
    t.after(()=>rmSync(ort,{recursive:true,force:true}));
    return join(ort,"Über uns.json");
}

async function starte(pfad) {
    const prozess = spawn(process.execPath,["bin/treeboard.mjs","--no-browser",pfad],{stdio:["ignore","pipe","inherit"]});
    const url = await Promise.race([
        once(prozess.stdout,"data").then(([daten])=>daten.toString().trim()),
        once(prozess,"exit").then(()=>{throw Error("CLI vorzeitig beendet");})
    ]);
    return {url,async stop(){
        const ende = once(prozess,"exit");
        prozess.kill();
        await ende;
    }};
}

test("S105: Vollständiges Speichern darf das ruhende Lagebild nicht ändern",async t=>{
    const pfad = datei(t);
    const server = await starte(pfad);
    t.after(()=>server.stop());
    const lesen = ()=>JSON.parse(readFileSync(pfad,"utf8"));
    const speichern = board=>fetch(server.url+"/api/board",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(board)});
    const assessments = [{id:"lage",date:"2026-12-15",scale:"schulnoten",entries:[]}];
    assert.equal((await speichern({...lesen(),treeType:"goalTree",assessments})).status,200);
    assert.equal((await speichern({...lesen(),treeType:"transitionTree"})).status,200);
    const vorher = lesen();
    assert.equal((await speichern({...vorher,assessments:[]})).status,400);
    assert.deepEqual(lesen(),vorher);
    assert.deepEqual(vorher.assessments,assessments);
});

test("S01/S04: CLI legt Datei an, speichert genau eine Revision und lädt sie erneut",async t=>{
    const pfad = datei(t);
    const server = await starte(pfad);
    const lesen = ()=>JSON.parse(readFileSync(pfad,"utf8"));
    const speichern = board=>fetch(server.url+"/api/board",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(board)});
    const board = lesen();
    assert.equal(board.revision,0);
    const inhalt = {id:"a",shape:"rect",text:"Grüße",fill:"#ffffff",stroke:"#123456",maxWidth:280};
    board.nodes.push({...inhalt,x:1,y:2,width:87,height:42});
    let gespeichert;
    try {
        const antwort = await speichern(board);
        assert.equal(antwort.status,200);
        gespeichert = await antwort.json();
        const [box] = gespeichert.nodes;
        assert.equal(box.height,41);
        assert(box.width>60 && box.width<85);
        assert.notEqual(box.x,1);
        assert.equal((await speichern(board)).status,409);
        assert.deepEqual(lesen().nodes,[inhalt]);
        assert.equal(lesen().revision,1);
    } finally {await server.stop();}
    const neu = await starte(pfad);
    try {
        assert.deepEqual(await (await fetch(neu.url+"/api/board")).json(),gespeichert);
        const extern = {...lesen(),revision:2};
        extern.nodes[0].text = "Externe Änderung";
        writeFileSync(pfad,JSON.stringify(extern));
        const antwort = await fetch(neu.url+"/api/board",{method:"PUT",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({...board,revision:1})});
        assert.equal(antwort.status,409);
        assert.deepEqual(lesen(),extern);
    } finally {await neu.stop();}
});

test("S01: unbekanntes oder defektes Format wird nicht überschrieben",t=>{
    const pfad = datei(t);
    for (const inhalt of ["{", '{"version":99}', '{"version":1,"nodes":{}}']) {
        writeFileSync(pfad,inhalt);
        const start = spawnSync(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser"],{timeout:3000});
        assert.equal(start.status,1);
        assert.match(start.stderr.toString(),/Datei|Version|Format/);
        assert.equal(readFileSync(pfad,"utf8"),inhalt);
    }
});
