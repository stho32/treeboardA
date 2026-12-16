"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {spawn,spawnSync} from "node:child_process";
import {once} from "node:events";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {lanNetze} from "../server/lan.mjs";

test("Freigabe bietet nur private Adapter an und berücksichtigt deren tatsächliche Netzmaske",()=>{
    const adapter = (address,praefix)=>({address,cidr:`${address}/${praefix}`,family:"IPv4",internal:false});
    const netze = lanNetze({
        LAN:[adapter("192.168.4.135",25)],
        WLAN:[adapter("10.2.3.4",23),adapter("172.31.0.1",16)],
        ungeeignet:[adapter("127.0.0.1",8),adapter("0.0.0.0",0),adapter("172.32.0.1",16),
            adapter("192.168.1.1",8),{...adapter("10.2.3.5",24),internal:true},{family:"IPv6",address:"::1"}]
    });
    assert.deepEqual(netze.map(n=>n.address),["192.168.4.135","10.2.3.4","172.31.0.1"]);
    assert(netze[0].netz.check("192.168.4.128"));
    assert(!netze[0].netz.check("192.168.4.127"));
    assert(netze[1].netz.check("10.2.2.1"));
    assert(!netze[1].netz.check("10.2.4.1"));
});

test("Start und abgelehnte Freigaben lassen das Board ausschließlich lokal erreichbar",async t=>{
    const ort = mkdtempSync(join(tmpdir(),"treeboard-lokal-"));
    const pfad = join(ort,"Lokal.json");
    const argumente = ["bin/treeboard.mjs",pfad,"--no-browser"];
    const env = {...process.env,TREEBOARD_PORT:"0"};
    const cli = spawn(process.execPath,argumente,{env});
    t.after(()=>{
        cli.kill();
        rmSync(ort,{recursive:true,force:true});
    });
    const [daten] = await once(cli.stdout,"data");
    const url = daten.toString().trim();
    const vorher = readFileSync(pfad,"utf8");
    const status = async ()=>(await fetch(url+"/api/lan")).json();
    assert.equal((await status()).url,null);
    for (const address of ["0.0.0.0","127.0.0.1","localhost","::","203.0.113.1",undefined]) {
        const antwort = await fetch(url+"/api/lan",{method:"PUT",headers:{"Content-Type":"application/json"},
            body:JSON.stringify({address})});
        assert.equal(antwort.status,400);
        assert.equal((await status()).url,null);
    }
    const start = spawnSync(process.execPath,[...argumente,"--lan","0.0.0.0"],{timeout:4000,encoding:"utf8",env});
    assert.equal(start.status,1);
    assert.match(start.stderr,/LAN/);
    assert.equal(readFileSync(pfad,"utf8"),vorher);
});

test("Beenden: Nur ein lokaler JSON-Aufruf stoppt den Prozess und schließt offene Ereignisströme",async t=>{
    const ort = mkdtempSync(join(tmpdir(),"treeboard-ende-"));
    const pfad = join(ort,"Ende.json");
    const cli = spawn(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser"],{env:{...process.env,TREEBOARD_PORT:"0"}});
    t.after(()=>{
        cli.kill();
        rmSync(ort,{recursive:true,force:true});
    });
    const [daten] = await once(cli.stdout,"data");
    const url = daten.toString().trim();
    const vorher = readFileSync(pfad,"utf8");
    const beenden = headers=>fetch(url+"/api/shutdown",{method:"POST",headers,body:"{}"});
    const json = {"Content-Type":"application/json"};
    assert.equal((await beenden({...json,Origin:"https://fremd.invalid"})).status,403);
    assert.equal((await beenden({})).status,415);
    const strom = await fetch(url+"/api/events",{signal:AbortSignal.timeout(5000)});
    const ende = once(cli,"exit",{signal:AbortSignal.timeout(5000)});
    assert.equal((await beenden(json)).status,200);
    assert.match(await strom.text(),/event: shutdown\n/);
    assert.deepEqual(await ende,[0,null]);
    await assert.rejects(fetch(url+"/api/board"),/fetch failed/);
    assert.equal(readFileSync(pfad,"utf8"),vorher);
});
