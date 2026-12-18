"use strict";
import assert from "node:assert/strict";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {createServer,get} from "node:http";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {chromium} from "playwright";
import {baumdaten} from "../board/dokument.mjs";

const adresse = process.argv[2];
if (!adresse) throw Error("Aufruf: npm run test:lan -- <private IPv4-Adresse dieses Rechners>");
const ort = mkdtempSync(join(tmpdir(),"treeboard-lan-"));
const pfad = join(ort,"Freigabe.json");
const lesen = ()=>JSON.parse(readFileSync(pfad,"utf8"));
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome"});
const lokal = await browser.newPage();
const lan = await browser.newPage();
for (const seite of [lokal,lan]) {
    seite.setDefaultTimeout(5000);
    seite.on("pageerror",fehler=>{throw fehler;});
}
const dialog = lokal.getByRole("dialog",{name:"LAN-Freigabe"});
const lagebild = lan.getByRole("radio",{name:"Lagebild"});
const knoten = lan.locator("#zeichnung [data-knoten]");
let prozess;
let url;

async function starte(...optionen) {
    prozess = spawn(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser",...optionen],{
        stdio:["ignore","pipe","inherit"],env:{...process.env,TREEBOARD_PORT:"0"}
    });
    const [daten] = await once(prozess.stdout,"data");
    url = daten.toString().split("\n")[0];
    await lokal.goto(url);
    await lokal.locator("#status").filter({hasText:/^Gespeichert$/}).waitFor({state:"attached"});
}

async function oeffneFreigabe() {
    await lokal.getByRole("button",{name:"Hauptmenü"}).click();
    await lokal.getByRole("button",{name:"LAN-Freigabe"}).click();
    await dialog.waitFor();
}

async function pruefeBelegtenPort() {
    const belegt = createServer();
    belegt.listen(Number(new URL(url).port),adresse);
    await once(belegt,"listening");
    try {
        await dialog.getByRole("button",{name:"Freigeben",exact:true}).click();
        await dialog.getByRole("alert").filter({hasText:"bereits belegt"}).waitFor();
        assert.equal((await (await fetch(url+"/api/lan")).json()).url,null);
    } finally {
        belegt.close();
        await once(belegt,"close");
    }
}

async function aendere(operations,mode="apply") {
    const antwort = await fetch(url+"/api/changes",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({baseRevision:lesen().revision,operations,mode})});
    assert.equal(antwort.status,200,await antwort.text());
}

async function pruefeZugriff(link) {
    const vorher = lesen();
    for (const weg of ["/","/board.css","/board.mjs","/panel.mjs","/api/docs","/api/lan","/api/rules","/api/templates",
        "/api","/api/","/api/openapi.json","/api/tags","/api/nodes","/markdown-it.min.js"]) {
        const antwort = await fetch(link+weg);
        assert.equal(antwort.status,200,weg);
        assert.equal(await antwort.text(),await (await fetch(url+weg)).text());
    }
    assert.equal((await fetch(link+"/api/events",{method:"HEAD",signal:AbortSignal.timeout(2000)})).status,200);
    const [antwort] = await once(get(link+"/api/board",{headers:{Host:new URL(url).host}}),"response");
    antwort.resume();
    assert.equal(antwort.statusCode,403);
    const fremd = await fetch(link+"/api/board",{method:"PUT",headers:{Origin:url,"Content-Type":"application/json"},
        body:JSON.stringify(vorher)});
    assert.equal(fremd.status,403);
    assert.equal((await fetch(url+"/api/board",{headers:{Origin:link}})).status,403);
    await lan.click("#hauptmenue");
    assert(!await lan.isVisible("#beenden"));
    assert(!await lan.getByRole("group",{name:"Sitzung"}).isVisible());
    await lan.keyboard.press("Escape");
    const ende = await fetch(link+"/api/shutdown",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    assert.equal(ende.status,403);
    assert.deepEqual(baumdaten(await (await fetch(link+"/api/board")).json()),vorher);
    assert.deepEqual(lesen(),vorher);
}

async function pruefeLagebild(link) {
    const vorher = lesen();
    assert(!vorher.assessments?.length);
    await lokal.locator("#lagebild:disabled").waitFor({state:"attached"});
    assert(await lokal.isChecked("#normal"));
    await lan.goto(link);
    await knoten.first().waitFor();
    await lan.click("#hauptmenue");
    assert(await lagebild.isDisabled());
    await lan.getByRole("button",{name:"Lagebild bearbeiten"}).click();
    await lan.fill("#neuerTag","2026-12-16");
    await lan.getByRole("button",{name:"Lagebild anlegen"}).click();
    await lan.locator("#stichtag").waitFor();
    assert.equal(lesen().assessments[0].date,"2026-12-16");
    await lokal.getByRole("heading",{name:"Lagebild zum 16.12.2026"}).waitFor();
    assert(await lokal.isChecked("#lagebild"));
    await lan.click("#detailsZu");
    await lan.click("#hauptmenue");
    await lagebild.check();
    await lan.keyboard.press("Escape");
    await lan.locator('[data-knoten][data-id="a"]').click();
    await lan.fill("#wert","2.3");
    await lan.fill("#warum","Abgenommen");
    await lan.click("#wertSpeichern");
    await lokal.locator("#zeichnung .grundtext").filter({hasText:"Abgenommen"}).waitFor();
    assert.equal(lesen().assessments[0].entries[0].value,2.3);
    await lan.locator('#zeichnung [data-knoten][data-id="a"]:focus').waitFor();
    await lan.keyboard.press("4");
    await lokal.locator('#zeichnung [data-ebene=lagebild][data-ziel=a] text').filter({hasText:"4,0"}).waitFor();
    assert.equal(lesen().assessments[0].entries[0].value,4);
    assert.equal(await lokal.locator("#zeichnung .grundtext").textContent(),"Abgenommen");
    const veraltet = await fetch(link+"/api/board",{method:"PUT",headers:{"Content-Type":"application/json"},
        body:JSON.stringify(vorher)});
    assert.equal(veraltet.status,409);
    assert.equal(lesen().revision,vorher.revision+3);
}

async function pruefeEditor(link) {
    const vorher = lesen();
    await lan.goto(link+"/#editor");
    await lan.click('[data-werkzeug="rect"]');
    await lan.mouse.click(180,450);
    await lan.fill("#text","Neues LAN-Element");
    await lan.locator("#status").filter({hasText:/^Gespeichert$/}).waitFor();
    const nachher = lesen();
    assert.equal(nachher.nodes.length,vorher.nodes.length+1);
    assert.equal(nachher.nodes.at(-1).text,"Neues LAN-Element");
    await lan.reload();
    await knoten.filter({hasText:"Neues LAN-Element"}).waitFor();
    const bild = await (await fetch(url+"/api/board")).json();
    assert.deepEqual(baumdaten(bild),nachher);
    assert.deepEqual(await (await fetch(link+"/api/board")).json(),bild);
    assert(nachher.nodes.every(n=>!("x" in n || "y" in n || "width" in n || "height" in n)));
}

async function pruefeGemeinsameVorschau() {
    const gespeichert = lesen();
    await aendere([{op:"addTag",id:"neu",name:"LAN-Tag",description:"**Definition**"},
        {op:"update",id:"GOAL",description:"## Entwurf",tagIds:["neu"]}],"preview");
    for (const tab of [lokal,lan]) {
        await tab.locator("#vorschau").filter({hasText:"Tag"}).waitFor();
        await tab.click("#vorschauDetails");
        await tab.locator("#metadatenDiff strong").filter({hasText:"Definition"}).waitFor();
        await tab.locator("#metadatenDiff h2").filter({hasText:"Entwurf"}).waitFor();
        await tab.keyboard.press("Escape");
    }
    await lokal.click("#verwerfen");
    await lan.locator("#vorschau").waitFor({state:"hidden"});
    assert.deepEqual(lesen(),gespeichert);
    await aendere([{op:"addNode",id:"entwurf",text:"Lokaler Entwurf"}],"preview");
    await lokal.locator("#vorschau").waitFor();
    await lan.locator("#vorschau").waitFor();
    await lan.reload();
    await lan.locator('[data-knoten][data-id="entwurf"]').waitFor();
    assert.deepEqual(lesen(),gespeichert);
    await lan.getByRole("button",{name:"Übernehmen",exact:true}).click();
    await lokal.locator("#vorschau").waitFor({state:"hidden"});
    assert.equal(lesen().revision,gespeichert.revision+1);
    assert(lesen().nodes.some(knoten=>knoten.id==="entwurf"));
}

try {
    await starte();
    await aendere([{op:"addNode",id:"GOAL",text:"Unser Ziel"},{op:"addNode",id:"a",text:"Bedingung"},
        {op:"addEdge",id:"p",from:"a",to:"GOAL"},{op:"relayout"}]);
    await oeffneFreigabe();
    await dialog.getByLabel("Netzwerk").selectOption(adresse);
    await pruefeBelegtenPort();
    await dialog.getByRole("button",{name:"Freigeben",exact:true}).click();
    const eingabe = dialog.getByLabel("LAN-Link");
    await eingabe.waitFor();
    const link = await eingabe.inputValue();
    assert.equal(link,`http://${adresse}:${new URL(url).port}`);
    await dialog.getByRole("button",{name:"Schließen"}).click();
    await lokal.goto(url+"/#lagebild");
    await pruefeLagebild(link);
    await pruefeZugriff(link);
    await pruefeEditor(link);
    await pruefeGemeinsameVorschau();
    await oeffneFreigabe();
    await dialog.getByRole("button",{name:"Freigabe beenden"}).click();
    await eingabe.waitFor({state:"hidden"});
    await assert.rejects(fetch(link+"/api/board"),/fetch failed/);
    await lan.getByText("Verbindung unterbrochen",{exact:true}).waitFor();
    assert.deepEqual(baumdaten(await (await fetch(url+"/api/board")).json()),lesen());
    prozess.kill();
    await once(prozess,"exit");
    await starte("--lan",adresse);
    await oeffneFreigabe();
    await eingabe.waitFor();
    const neu = await eingabe.inputValue();
    await lan.goto(neu+"/#lagebild");
    await lan.getByRole("heading",{name:"Lagebild zum 16.12.2026"}).waitFor();
    assert.equal(await knoten.locator(".grundtext").textContent(),"Abgenommen");
    await lan.click("#hauptmenue");
    await lan.getByRole("button",{name:"LAN-Freigabe"}).click();
    const beendet = lan.waitForResponse(antwort=>antwort.url()===neu+"/api/lan" && antwort.request().method()==="PUT");
    await lan.getByRole("button",{name:"Freigabe beenden"}).click();
    assert.equal((await (await beendet).json()).url,null);
    await assert.rejects(fetch(neu+"/api/board"),/fetch failed/);
    await lan.locator("#verbindung").waitFor();
    assert.deepEqual(baumdaten(await (await fetch(url+"/api/board")).json()),lesen());
    await lokal.click("#lanZu");
    await oeffneFreigabe();
    await dialog.getByLabel("Netzwerk").selectOption(adresse);
    await dialog.getByRole("button",{name:"Freigeben",exact:true}).click();
    await eingabe.waitFor();
    await lokal.click("#lanZu");
    await lan.goto(neu+"/#editor");
    // Ein Hash-Wechsel startet den nach der Freigabe getrennten Ereignisstrom nicht neu.
    await lan.locator("#verbindung").waitFor({state:"hidden",timeout:10000});
    await knoten.first().click();
    await lokal.click("#hauptmenue");
    const ende = once(prozess,"exit",{signal:AbortSignal.timeout(8000)});
    await lan.fill("#text","Letzte LAN-Änderung");
    await lokal.click("#beenden");
    await lan.locator("#beendet").waitFor();
    assert.deepEqual(await ende,[0,null]);
    assert.equal(lesen().nodes[0].text,"Letzte LAN-Änderung");
    for (const adresse of [neu,url]) await assert.rejects(fetch(adresse+"/api/board"),/fetch failed/);
    console.log("LAN: Lagebild, Bewertung, Editor, Vorschau, Revisionsschutz, Neustart und beidseitiges Beenden bestanden.");
} finally {
    prozess?.kill();
    await browser.close();
    rmSync(ort,{recursive:true,force:true});
}
