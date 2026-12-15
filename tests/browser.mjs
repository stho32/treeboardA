"use strict";
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {spawn} from "node:child_process";
import {once} from "node:events";

const ort = mkdtempSync(join(tmpdir(),"treeboard-ui-"));
const pfad = join(ort,"Über uns.json");
const lesen = ()=>JSON.parse(readFileSync(pfad,"utf8"));
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome"});
const seite = await browser.newPage({viewport:{width:1360,height:820}});
seite.setDefaultTimeout(5000);
seite.on("pageerror",fehler=>{throw fehler;});
const knoten = seite.locator("#zeichnung [data-knoten]");
const kanten = seite.locator("[data-kante]");
const text = seite.locator("#text");
const gespeichert = ()=>seite.getByText("Gespeichert",{exact:true}).waitFor();
let prozess;

async function oeffne() {
    prozess = spawn(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser"]);
    const [url] = await once(prozess.stdout,"data");
    await seite.goto(url.toString().trim()+"/#editor");
    await gespeichert();
}

async function form(art,x,y,inhalt) {
    await seite.click(`[data-werkzeug=${art}]`);
    await seite.mouse.click(x,y);
    await text.fill(inhalt);
}

async function verbinde(von,nach,inhalt) {
    await seite.click("[data-werkzeug=pfeil]");
    await knoten.nth(von).click();
    await knoten.nth(nach).click();
    await text.fill(inhalt);
}

try {
    await oeffne();
    await form("rect",230,300,"Änderung");
    const kurz = await knoten.first().boundingBox();
    const einzelwort = "SehrLangesEinzelwortOhneTrennung".repeat(4);
    await text.fill(einzelwort+"\nZweite Zeile");
    assert((await knoten.first().boundingBox()).height>kurz.height);
    await seite.fill("#maxWidth","105");
    const zeilen = knoten.first().locator("text");
    assert.deepEqual(await zeilen.allTextContents(),[einzelwort,"Zweite Zeile"]);
    const wortbreite = await zeilen.first().evaluate(textDomElement=>textDomElement.getComputedTextLength());
    const boxbreite = await knoten.first().locator("rect").first().evaluate(boxDomElement=>boxDomElement.getBBox().width);
    assert(boxbreite>=wortbreite+20);
    await text.fill("Die Code-Basis");
    assert.deepEqual(await zeilen.allTextContents(),["Die Code-","Basis"]);
    await text.fill("Änderung");
    assert.equal((await knoten.first().boundingBox()).height,kurz.height);
    await seite.fill("#fill","#ffddee");
    await seite.fill("#stroke","#aabbcc");
    await form("ellipse",860,300,"Prüfung");
    await verbinde(0,1,"folgt");
    await form("diamond",550,300,"Frei?");
    assert.match(await kanten.locator("path").first().getAttribute("d"),/Q/);
    await seite.mouse.move(550,300);
    await seite.mouse.down();
    await seite.mouse.move(550,540,{steps:10});
    await seite.mouse.up();
    assert.doesNotMatch(await kanten.locator("path").first().getAttribute("d"),/Q/);
    await seite.click("#zurueck");
    assert.match(await kanten.locator("path").first().getAttribute("d"),/Q/);
    await seite.click("#vor");
    await verbinde(0,2,"braucht");
    await knoten.first().click();
    await seite.click("#loeschen");
    assert.equal(await kanten.count(),0);
    await seite.click("#zurueck");
    assert.equal(await kanten.count(),2);
    await seite.click("#vor");
    assert.equal(await knoten.count(),2);
    await seite.click("#zurueck");
    await gespeichert();
    const vorher = lesen();
    assert.equal(vorher.nodes[0].fill,"#ffddee");
    assert.equal(vorher.nodes[0].stroke,"#aabbcc");
    const vorherRect = await knoten.first().boundingBox();
    await seite.mouse.move(vorherRect.x,vorherRect.y);
    await seite.mouse.wheel(0,-200);
    await seite.waitForFunction(()=>document.querySelector("#zoom").textContent!=="100 %");
    const gezoomtRect = await knoten.first().boundingBox();
    assert(gezoomtRect.width>vorherRect.width);
    assert(Math.abs(gezoomtRect.x-vorherRect.x)<1);
    await seite.keyboard.down("Space");
    await seite.mouse.down();
    await seite.mouse.move(vorherRect.x+90,vorherRect.y);
    await seite.mouse.up();
    await seite.keyboard.up("Space");
    assert(Math.abs((await knoten.first().boundingBox()).x-gezoomtRect.x-90)<1);
    await seite.click("#passen");
    assert.deepEqual(lesen(),vorher);
    prozess.kill();
    await once(prozess,"exit");
    await oeffne();
    assert.deepEqual(await knoten.allTextContents(),["Änderung","Prüfung","Frei?"]);
    assert.deepEqual(await kanten.allTextContents(),["folgt","braucht"]);
    await knoten.first().dblclick();
    assert(await text.evaluate(feldDomElement=>feldDomElement===document.activeElement));
    await seite.route("**/api/board",anfrage=>anfrage.fulfill({status:500,json:{error:"Schreibstörung"}}),{times:1});
    await text.fill("Entwurf");
    await seite.getByText("Nicht gespeichert",{exact:true}).waitFor();
    assert.deepEqual(lesen(),vorher);
    assert.equal(await knoten.first().textContent(),"Entwurf");
    await seite.click("#erneut");
    await gespeichert();
    assert.equal(lesen().nodes[0].text,"Entwurf");
    console.log("Browser: Zeichnen, Umbruch, Umweg, Ziehen, Verlauf, Neustart und erneutes Speichern bestanden.");
    await knoten.first().click();
    await knoten.nth(2).click({modifiers:["Shift"]});
    await seite.click("#gruppieren");
    await seite.fill("#gruppenname","Arbeitsgruppe");
    assert.equal(await seite.locator("#zeichnung [data-gruppe] text").textContent(),"Arbeitsgruppe");
    const formRect = await knoten.first().boundingBox();
    await seite.mouse.move(formRect.x+24,formRect.y+20);
    await seite.mouse.down();
    await seite.mouse.move(formRect.x+104,formRect.y+20,{steps:5});
    await seite.mouse.up();
    await gespeichert();
    const basis = lesen();
    assert.equal(basis.groups.length,1);
    assert.equal(basis.groups[0].label,"Arbeitsgruppe");
    assert.deepEqual(basis.nodes.map((box,i)=>box.x-vorher.nodes[i].x),[80,0,80]);
    const auftrag = {baseRevision:basis.revision,mode:"preview",operations:[
        {op:"addNode",id:"neu",text:"Zusatz"},
        {op:"addEdge",id:"quer",from:"neu",to:basis.nodes[0].id}
    ]};
    async function aendere(inhalt) {
        const antwort = await fetch(new URL("/api/changes",seite.url()),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(inhalt)});
        assert.equal(antwort.status,200,await antwort.text());
    }
    await aendere(auftrag);
    await seite.locator(".vorschlag[data-id=neu]").waitFor();
    const trefferflaeche = await seite.locator(".vorschlag[data-id=quer] path").first().evaluate(pfadDomElement=>getComputedStyle(pfadDomElement).stroke);
    assert.equal(trefferflaeche,"rgba(0, 0, 0, 0)","S108: Die Trefferfläche eines Pfeils bleibt in der Vorschau unsichtbar.");
    await seite.click("#verwerfen");
    await seite.locator("#vorschau").waitFor({state:"hidden"});
    assert.deepEqual(lesen(),basis);
    await aendere(auftrag);
    await seite.click("#annehmen");
    await seite.locator("#vorschau").waitFor({state:"hidden"});
    assert.equal(lesen().revision,basis.revision+1);
    assert.equal(await kanten.count(),3);
    assert.deepEqual(lesen().nodes.slice(0,3),basis.nodes);
    await seite.click("#zurueck");
    await gespeichert();
    assert.deepEqual(lesen(),{...basis,revision:basis.revision+2});
    await aendere({...auftrag,baseRevision:lesen().revision,mode:"apply"});
    await seite.locator("[data-id=neu]").waitFor();
    assert.equal(await knoten.count(),4);
    await seite.reload();
    await gespeichert();
    assert.equal(await knoten.count(),4);
    await knoten.first().click();
    await seite.click("#aufloesen");
    await gespeichert();
    assert.deepEqual(lesen().groups,[]);
    console.log("Browser: Gruppen, Live-Änderungen, Vorschau, Verwerfen, Übernahme und Rückgängig bestanden.");
    const fremd = lesen();
    fremd.nodes[0].text = "Extern";
    writeFileSync(pfad,JSON.stringify(fremd));
    await text.fill("Lokal");
    await seite.getByText("Nicht gespeichert",{exact:true}).waitFor();
    assert.deepEqual(lesen(),fremd);
    const download = seite.waitForEvent("download");
    await seite.click("#kopie");
    const kopie = JSON.parse(readFileSync(await (await download).path(),"utf8"));
    assert.equal(kopie.nodes[0].text,"Lokal");
    seite.once("dialog",dialog=>dialog.accept());
    await seite.click("#laden");
    await gespeichert();
    assert.equal(await knoten.first().textContent(),"Extern");
    assert.deepEqual(lesen(),fremd);
    console.log("Browser: Fremdänderung erkannt, lokale Kopie gesichert und Datei neu geladen.");
} finally {
    prozess?.kill();
    await browser.close();
    rmSync(ort,{recursive:true,force:true});
}
