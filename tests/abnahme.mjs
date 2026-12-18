"use strict";
import {chromium} from "playwright";
import {spawn} from "node:child_process";
import {once} from "node:events";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {softwarequalitaet} from "./softwarequalitaet.mjs";
import {pruefeLayer} from "./layer-browser.mjs";
import {baumdaten} from "../board/dokument.mjs";
import {pruefeEinstieg,pruefeMarkdown,pruefeBeschreibungstipps,pruefeTags,pruefeFilter,pruefeProfile,pruefeVerlauf} from "./metadaten.mjs";

const ort = mkdtempSync(join(tmpdir(),"treeboard-abnahme-"));
const browser = await chromium.launch({channel:process.env.CHROME_CHANNEL || "chrome"});
const seite = await browser.newPage({viewport:{width:1440,height:900}});
seite.on("pageerror",fehler=>{throw fehler;});
seite.setDefaultTimeout(15000);
let server;
let url;
let pfad;
const lesen = ()=>JSON.parse(readFileSync(pfad,"utf8"));
const gespeichert = ()=>seite.locator("#status").filter({hasText:/^Gespeichert$/}).waitFor({state:"attached"});
const fokussierterKnoten = seite.locator("#zeichnung [data-knoten]:focus");
const fokus = ()=>fokussierterKnoten.getAttribute("data-id");

async function erwarteBoxInMitte(knoten) {
    await seite.waitForFunction(()=>!document.querySelector("#zeichnung").getAnimations().length);
    const boxRect = await knoten.locator(":scope > :first-child").boundingBox();
    const {width,height} = seite.viewportSize();
    const dx = boxRect.x+boxRect.width/2-width/2;
    const dy = boxRect.y+boxRect.height/2-height/2;
    assert(Math.abs(dx)<1 && Math.abs(dy)<1,`Abstand der Boxmitte zur Fenstermitte: ${dx} px, ${dy} px`);
}

async function druckansicht() {
    await seite.click("#hauptmenue");
    await seite.click("#druckansicht");
}
const menue = aktion=>seite.selectOption("#aktionen",aktion);

async function menueaktion(selektor) {
    await seite.click("#hauptmenue");
    await seite.click("#api "+selektor);
    await seite.keyboard.press("Escape");
}

async function oeffneZielbaumMitLagebild(name) {
    await starte(name);
    const bild = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[]}
    ]});
    await seite.goto(url+"/");
    await seite.locator("#zeichnung [data-knoten]").first().waitFor();
    return baumdaten(bild);
}

async function knotenmenue() {
    const vorher = await oeffneZielbaumMitLagebild("Knotenmenü");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="t:${id}"]`);
    const links = knoten("factor1");
    const rechts = knoten("factor2");
    const blatt = knoten("condition1");
    const menue = seite.locator("#knotenmenue");
    const rechtsklick = {button:"right"};
    const umrandet = knoten=>knoten.evaluate(knotenDomElement=>getComputedStyle(knotenDomElement).outlineStyle==="solid");
    await menueaktion("#edit");

    // Beim Loslassen kann der Zeiger schon über einem Eintrag oder wieder außerhalb stehen.
    const {x,y,width,height} = await links.boundingBox();
    const start = {x:x+width/2,y:y+height/2};
    for (const ende of [start,{x:start.x+44,y:start.y+40},{x:8,y:400}]) {
        await seite.mouse.move(start.x,start.y);
        await seite.mouse.down(rechtsklick);
        await seite.mouse.move(ende.x,ende.y,{steps:5});
        await seite.mouse.up(rechtsklick);
        assert(await menue.isVisible(),"Loslassen schließt das Knotenmenü nicht");
        assert(await umrandet(links));
        assert(!await seite.isVisible("#knotenDialog"));
        await seite.mouse.click(10,400);
        assert(!await menue.isVisible());
    }

    await rechts.click(rechtsklick);
    assert(await umrandet(rechts));
    await links.click(rechtsklick);
    assert(!await umrandet(rechts));
    assert(await umrandet(links));
    await seite.keyboard.press("Escape");
    assert(!await menue.isVisible());
    assert.equal(await fokus(),"t:factor1");
    await blatt.click(rechtsklick);
    assert(!await menue.getByRole("group",{name:"Ansicht"}).isVisible());
    assert(await menue.getByText("Kind hinzufügen").isVisible());
    await seite.keyboard.press("Escape");

    for (const modus of ["edit","pruefmodus","lagebild","normal"]) {
        if (modus!=="edit") await menueaktion(`input[value=${modus}]`);
        await links.click(rechtsklick);
        assert(await menue.getByText("Ast einklappen").isVisible(),modus);
        assert(await menue.getByRole("group",{name:"Ansicht"}).isVisible());
        assert.equal(await menue.getByText("Ast löschen").isVisible(),modus==="edit");
        if (modus==="edit") await menue.getByText("Ast einklappen").click();
        else {
            await seite.keyboard.press("ArrowUp");
            assert.equal(await menue.locator("button:focus").innerText(),"Ast einklappen");
            await seite.keyboard.press("Enter");
        }
        assert(!await menue.isVisible());
        assert.equal(await blatt.count(),0);
        assert.equal(await fokus(),"t:factor1");
        assert(!await seite.isVisible("dialog[open]"));
        await links.click(rechtsklick);
        await menue.getByText("Ast ausklappen").click();
        assert(await blatt.isVisible());
        assert.equal(await fokus(),"t:factor1");
        await links.click();
        assert.equal(await blatt.isVisible(),modus!=="normal");
        const bewerten = modus==="lagebild" || modus==="pruefmodus";
        assert.equal(await seite.isVisible("#bewertung"),bewerten);
        if (bewerten) await seite.keyboard.press("Escape");
    }
    assert.deepEqual(lesen(),vorher);
    console.log("Knotenmenü: Loslassen, Zielwechsel, Tastatur und Klappen in allen vier Modi bestanden.");
}

async function arbeitsmodus() {
    const board = await oeffneZielbaumMitLagebild("Arbeitsmodus und Tastenkürzel");
    const modus = ()=>seite.locator("#arbeitsmodus input:checked").inputValue();
    const links = seite.locator('#zeichnung [data-id="t:factor1"]');
    await menueaktion("#groesser");
    await links.click();
    await links.click({button:"middle"});
    const ausschnitt = ()=>seite.locator("#zeichnung").getAttribute("transform");
    const vorher = await ausschnitt();
    const kuerzel = {normal:"a",edit:"b",pruefmodus:"p",lagebild:"z"};
    for (const von of Object.keys(kuerzel)) {
        for (const nach of Object.keys(kuerzel)) {
            if (von===nach) continue;
            await seite.keyboard.press("Alt+"+kuerzel[von]);
            assert.equal(await modus(),von);
            await seite.keyboard.press("Alt+"+kuerzel[nach]);
            assert.equal(await modus(),nach,`${von} → ${nach}`);
            assert.equal(await fokus(),"t:factor1");
            assert.equal(await ausschnitt(),vorher);
            assert(await links.locator(".faltzeichen").isVisible());
            assert.equal(await seite.isVisible("#editTitel"),nach==="edit");
            assert.equal(await seite.isVisible("#prueftitel"),nach==="pruefmodus");
            assert.equal(await seite.isVisible("#lagetitel"),nach==="lagebild");
        }
    }

    await menueaktion("#edit");
    assert.equal(await modus(),"edit");
    assert.equal(await fokus(),"t:factor1","Nach dem Moduswechsel im Hauptmenü bleibt der Knoten aktiv");
    assert.equal(await ausschnitt(),vorher);
    await seite.keyboard.press("e");
    await seite.fill("#knotenText","Noch nicht gespeichert");
    await seite.keyboard.press("Alt+a");
    assert.equal(await modus(),"edit");
    assert.equal(await seite.inputValue("#knotenText"),"Noch nicht gespeichert");
    await seite.keyboard.press("Escape");
    await seite.keyboard.press("Alt+l");
    assert.equal(await modus(),"edit","Alt+L bleibt dem Browser überlassen");
    await seite.keyboard.press("Control+Alt+p");
    await seite.keyboard.press("Alt+Shift+z");
    await links.dispatchEvent("keydown",{key:"a",altKey:true,repeat:true});
    assert.equal(await modus(),"edit");
    await druckansicht();
    await seite.keyboard.press("Alt+a");
    assert.equal(await modus(),"edit");
    await seite.click("#zurueckZumBoard");

    await pruefeMenuesImKleinenFenster(links);
    assert.deepEqual(lesen(),board);
    console.log("Arbeitsmodus: zwölf Wechsel, Eingabeschutz und Menüs im kleinen Fenster bestanden.");
}

async function pruefeMenuesImKleinenFenster(links) {
    const menue = seite.locator("#api");
    const kontext = seite.locator("#knotenmenue");
    const fenster = seite.viewportSize();
    const imFenster = async()=>{
        const {x,y,width,height} = await kontext.boundingBox();
        return x>=0 && y>=0 && x+width<=seite.viewportSize().width && y+height<=seite.viewportSize().height;
    };
    await links.click({button:"right"});
    await seite.setViewportSize({width:360,height:320});
    assert(await imFenster(),"Auch ein bereits geöffnetes Menü bleibt im Fenster");
    await seite.keyboard.press("Escape");
    await seite.click("#hauptmenue");
    await menue.getByRole("radio",{name:"Ansicht"}).check();
    assert(!await seite.isVisible("#editTitel"));
    await menue.getByRole("group",{name:"Baumstruktur"}).getByText("Alle ausklappen").click();
    assert(!await links.locator(".faltzeichen").isVisible());
    assert(await menue.isVisible());
    await menue.getByRole("radio",{name:"Bearbeiten-Modus"}).check();
    await seite.keyboard.press("Escape");
    const kopfRect = await seite.locator("header").boundingBox();
    const menueRect = await seite.locator("#hauptmenue").boundingBox();
    assert(kopfRect.x+kopfRect.width<=menueRect.x,"Die Kopfzeile des Bearbeiten-Modus überlappt das Hauptmenü nicht");
    await seite.keyboard.press("Home");
    await erwarteBoxInMitte(fokussierterKnoten);
    await fokussierterKnoten.click({button:"right"});
    assert(await imFenster());
    await seite.keyboard.press("End");
    assert(await kontext.getByText("Ast löschen").evaluate(tasteDomElement=>tasteDomElement.matches(":focus")));
    await seite.keyboard.press("Escape");
    await seite.setViewportSize(fenster);
}

async function oeffneLagebildDialog() {
    await seite.click("#hauptmenue");
    await seite.getByRole("button",{name:"Lagebild bearbeiten",exact:true}).click();
    await seite.locator("#ebenen:modal").waitFor({timeout:2000});
    assert(!await seite.isVisible("#api"));
}

async function starte(name) {
    if (server) {
        server.kill();
        await once(server,"exit");
    }
    pfad = join(ort,name+".json");
    server = spawn(process.execPath,["bin/treeboard.mjs",pfad,"--no-browser"]);
    const [daten] = await once(server.stdout,"data");
    url = daten.toString().trim();
    await seite.goto(url+"/#editor");
    await gespeichert();
}

async function post(weg,daten) {
    const antwort = await fetch(url+"/api/"+weg,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(daten)});
    const inhalt = await antwort.json();
    assert.equal(antwort.status,200,inhalt.error);
    return inhalt;
}

async function beenden() {
    await starte("Sitzungsende");
    const vorher = await post("changes",{baseRevision:0,operations:[{op:"addNode",id:"a",text:"Anfang"}]});
    const zweite = await browser.newPage();
    await zweite.goto(url+"/#editor");
    await zweite.click("#zeichnung [data-knoten]");
    await seite.goto(url+"/#pruefmodus");
    await seite.locator("#prueftitel").waitFor();
    // Ein vom Betriebssystem geöffneter Tab darf window.close() ablehnen.
    await seite.evaluate(()=>{window.close = ()=>{window.schliessversuch = true;};});
    await zweite.route("**/api/board",anfrage=>anfrage.fulfill({status:500,json:{error:"Schreibstörung"}}));
    await zweite.fill("#text","Noch lokal");
    await seite.click("#hauptmenue");
    await seite.click("#beenden");
    await zweite.locator("#fehler").filter({hasText:"Schreibstörung"}).waitFor();
    await seite.locator("#endeFehler").waitFor();
    assert.equal(lesen().revision,vorher.revision);
    assert.equal((await fetch(url+"/api/board")).status,200);
    assert(!await seite.evaluate(()=>window.schliessversuch));
    await zweite.unroute("**/api/board");
    await zweite.click("#erneut");
    const knoten = seite.locator("#zeichnung [data-knoten]").filter({hasText:"Noch lokal"});
    await knoten.waitFor();
    const ende = once(server,"exit",{signal:AbortSignal.timeout(10000)});
    await knoten.click({modifiers:["Control"]});
    await seite.keyboard.press("2");
    await seite.click("#hauptmenue");
    await seite.click("#beenden");
    await seite.waitForFunction(()=>window.schliessversuch);
    for (const tab of [seite,zweite]) {
        await tab.locator("#beendet").waitFor();
        assert(!await tab.isVisible("#verbindung"));
        assert(!await tab.isVisible("#flaeche"));
    }
    assert.deepEqual(await ende,[0,null]);
    server = undefined;
    await zweite.close();
    assert.equal(lesen().nodes[0].text,"Noch lokal");
    assert.deepEqual(lesen().checks,[{targetId:"a",status:"discuss"}]);
}

async function minimap() {
    await starte("Minimap");
    const bild = await post("changes",{baseRevision:0,operations:[
        ...softwarequalitaet(),
        {op:"addNode",id:"idee",classId:"solution",text:"Konkreter Vorschlag"},
        {op:"addEdge",id:"bezug",from:"idee",to:"NC #205"},
        {op:"addNode",id:"schritt",classId:"solution",text:"Nächster Schritt"},
        {op:"addEdge",id:"zumVorschlag",from:"schritt",to:"idee"},
        {op:"setCheck",targetId:"schritt",status:"discuss"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[{targetId:"schritt",value:1}]}
    ]});
    await seite.goto(url+"/#pruefmodus");
    const karte = seite.locator("#minimap");
    const fenster = karte.locator("#ausschnitt");
    const kaestchen = karte.locator("#minibild [data-box]");
    await karte.waitFor({timeout:3000});
    assert.equal(await kaestchen.count(),bild.nodes.length);
    const schritt = seite.locator("#zeichnung [data-id=schritt]");
    const farbe = ()=>karte.locator("[data-box=schritt]").getAttribute("fill");
    const gelb = await farbe();
    assert.equal(gelb,await schritt.locator(":first-child").first().getAttribute("fill"));
    const mitte = async element=>{
        const {x,y,width,height} = await element.boundingBox();
        return {x:x+width/2,y:y+height/2};
    };
    const ziel = await mitte(karte.locator("[data-box=schritt]"));
    await seite.mouse.click(ziel.x,ziel.y);
    await erwarteBoxInMitte(schritt);
    const ampel = ()=>schritt.evaluate(knoten=>getComputedStyle(knoten.firstElementChild).fill);
    const vorFokus = await ampel();
    await schritt.hover();
    assert.equal(await ampel(),vorFokus,"Der Mausfokus darf die gelbe Prüffarbe nicht überdecken.");
    const start = await mitte(fenster);
    const vorher = await schritt.boundingBox();
    await seite.mouse.move(start.x,start.y);
    await seite.mouse.down();
    await seite.mouse.move(start.x-12,start.y,{steps:4});
    await seite.mouse.up();
    assert((await schritt.boundingBox()).x>vorher.x+20);
    assert((await mitte(fenster)).x<start.x);
    const breite = (await fenster.boundingBox()).width;
    await menueaktion("#groesser");
    assert((await fenster.boundingBox()).width<breite);
    await menueaktion("#ebenenleiste input");
    assert.notEqual(await farbe(),gelb);
    await menueaktion("#minimapWahl");
    assert(!await karte.isVisible());
    await menueaktion("#alleZu");
    await menueaktion("#minimapWahl");
    assert.equal(await kaestchen.count(),1);
    await menueaktion("#alleAuf");
    assert.equal(await kaestchen.count(),bild.nodes.length);
    await druckansicht();
    assert(!await karte.isVisible());
    await seite.click("#zurueckZumBoard");
    assert(await karte.isVisible());
    assert.equal(lesen().revision,bild.revision);
}

async function zeichnungNachNeustart() {
    const name = "Automatische Zeichnung";
    await starte(name);
    await post("changes",{baseRevision:0,operations:[
        ...softwarequalitaet(),{op:"setSpacing",align:false},{op:"relayout",compactWidth:1314},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",
            entries:[{targetId:"NC #205",graded:true,value:2,note:"Im Gespräch bestätigt"}]}
    ]});
    const vorher = lesen();
    assert(vorher.nodes.every(n=>!("x" in n || "y" in n || "width" in n || "height" in n)));
    const bilder = async()=>{
        await seite.goto(url+"/");
        await seite.locator("#zeichnung [data-knoten]").nth(57).waitFor();
        const zeichnung = ()=>seite.locator("#zeichnung").innerHTML();
        const anzeige = await zeichnung();
        await menueaktion("#ebenenleiste input");
        await seite.locator("#zeichnung .grundtext").first().waitFor();
        const lage = await zeichnung();
        assert.notEqual(lage,anzeige);
        await druckansicht();
        await seite.selectOption("#modus","keep");
        await seite.uncheck("#mehrseitig");
        const seiten = seite.locator("#seiten .papier");
        assert.equal(await seiten.count(),1);
        const einzeln = await seiten.first().innerHTML();
        assert.match(einzeln,/grundtext/);
        await seite.check("#mehrseitig");
        assert(await seiten.count()>1);
        const mehrere = await seiten.evaluateAll(blaetter=>blaetter.map(blatt=>blatt.innerHTML));
        await seite.click("#zurueckZumBoard");
        return {anzeige,lage,einzeln,mehrere};
    };
    const erste = await bilder();
    await starte(name);
    assert.deepEqual(await bilder(),erste);
    assert.deepEqual(lesen(),vorher);
    console.log("Anzeige, Lagebild, ein- und mehrseitiger Druck nach Neustart identisch.");
}

async function layoutvorgaben() {
    await starte("Ausrichtung");
    await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"baum"},
        {op:"relayout",compactWidth:850,columns:false}
    ]});
    const ziel = seite.locator('#zeichnung [data-id="baum:goal"]');
    const faktor = seite.locator('#zeichnung [data-id="baum:factor1"]');
    const lage = knoten=>knoten.evaluate(gruppeDomElement=>{
        const {x,y,width,height} = gruppeDomElement.firstElementChild.getBBox();
        return {x,y,width,height};
    });
    const oben = await lage(ziel);
    assert(oben.y+oben.height<(await lage(faktor)).y);
    await menue("layout");
    await seite.check("[name=columns]");
    await seite.click("#anwenden");
    assert.equal(await seite.textContent("#meldung"),"");
    await gespeichert();
    assert.equal(lesen().columns,true);
    assert.equal(lesen().compactWidth,850);
    await seite.reload();
    await gespeichert();
    const links = await lage(ziel);
    assert(links.x+links.width<(await lage(faktor)).x);
    await menue("layout");
    assert(await seite.isChecked("[name=columns]"));
    await seite.uncheck("[name=columns]");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().columns,false);
    assert.equal(lesen().compactWidth,850);
    assert.deepEqual(await lage(ziel),oben);
}

async function bedienung() {
    await starte("Werkzeuge");
    await menue("vorlagen");
    await seite.getByText("Goal Tree",{exact:true}).click();
    await gespeichert();
    const anfang = lesen();
    assert.equal(anfang.nodes.length,5);
    await seite.locator("#zeichnung [data-id='goalTree-1:condition1']").click();
    await seite.click("#kennung");
    await seite.fill("[name=number]","42");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().nodes[3].label,"NC 42");
    await seite.click("#kennung");
    await seite.fill("[name=number]","42a");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().nodes[3].label,"NC 42a");
    await seite.click("#kennung");
    assert.equal(await seite.inputValue("[name=number]"),"42a");
    await seite.fill("[name=number]","42");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().nodes[3].label,"NC 42");
    await seite.click("#anmerkung");
    await seite.fill("[name=text]","Beleg");
    await seite.fill("[name=neu]","Quelle im Protokoll");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().annotations.length,1);
    await seite.locator("[data-marke]").click();
    await seite.getByText("* Quelle im Protokoll").waitFor();
    await seite.click("#schliessen");
    const pfeile = seite.locator("#zeichnung [data-kante]");
    for (const index of [0,1]) {
        const ort = await pfeile.nth(index).locator("path").first().evaluate(pfadDomElement=>{
            const p = pfadDomElement.getPointAtLength(pfadDomElement.getTotalLength()/2);
            return new DOMPoint(p.x,p.y).matrixTransform(pfadDomElement.getScreenCTM()).toJSON();
        });
        if (index) await seite.keyboard.down("Shift");
        await seite.mouse.click(ort.x,ort.y);
        await seite.keyboard.up("Shift");
    }
    await seite.click("#logik");
    await seite.selectOption("[name=operator]","or");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().logicGroups[0].operator,"or");
    await seite.locator("#zeichnung").getByText("ODER",{exact:true}).waitFor();
    await menue("layout");
    await seite.fill("[name=xsameGroup]","12");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().spacing.sameGroup,12);
    await menue("kreise");
    await seite.fill("[name=separator]","-");
    await seite.click("#anwenden");
    await gespeichert();
    assert.equal(lesen().nodes[3].label,"NC-42");
    for (const art of ["linie","stift"]) {
        await seite.click(`[data-werkzeug=${art}]`);
        await seite.mouse.move(110,220);
        await seite.mouse.down();
        await seite.mouse.move(230,260,{steps:6});
        await seite.mouse.up();
    }
    await gespeichert();
    assert.equal(lesen().strokes.length,2);
    await seite.reload();
    await gespeichert();
    assert.equal(await seite.locator("#zeichnung polyline").count(),4);
    const vorDruck = lesen();
    await menue("drucken");
    await seite.locator(".papier").first().waitFor();
    await seite.selectOption("#lage","landscape");
    await seite.locator("#druckinfo").filter({hasText:"Querformat"}).waitFor();
    const pdf = await seite.pdf({preferCSSPageSize:true});
    assert(pdf.length>5000);
    await seite.click("#zurueckZumBoard");
    assert.deepEqual(lesen(),vorDruck);
    console.log("Vorlage, Nummer, Anmerkung, Fußnote, Logik, Abstände, Stift und Druck bestanden.");
}

async function gemeinsamerAblauf() {
    await starte("Zusammenarbeit");
    const operations = [{op:"insertTemplate",template:"goalTree",id:"baum"},
        {op:"group",id:"ast",nodeIds:["baum:factor1","baum:condition1"]}];
    const anfang = await post("changes",{baseRevision:0,operations});
    const elternDomElement = seite.locator("[data-id='baum:factor1']");
    await elternDomElement.waitFor();
    const form = elternDomElement.locator("rect").first();
    const ortRect = await form.boundingBox();
    await seite.mouse.move(ortRect.x+30,ortRect.y+35);
    await seite.mouse.down();
    await seite.mouse.move(ortRect.x-50,ortRect.y+35,{steps:5});
    await seite.mouse.up();
    assert.deepEqual(lesen(),baumdaten(anfang));
    assert.deepEqual(await form.boundingBox(),ortRect);
    await seite.fill("#text","Die gelieferte Software ist änderbar.");
    await gespeichert();
    const stand = lesen();
    assert.equal(stand.revision,anfang.revision+1);
    assert.equal(stand.nodes[1].text,"Die gelieferte Software ist änderbar.");
    assert.equal(stand.nodes[1].x,undefined);
    const vorschlag = await post("changes",{baseRevision:stand.revision,mode:"preview",operations:[
        {op:"addNode",id:"lesbar",classId:"condition",text:"Der Code ist für jedes Teammitglied lesbar"},
        {op:"addEdge",id:"pfeil",from:"lesbar",to:"baum:factor1"}
    ]});
    assert.deepEqual(lesen(),stand);
    await seite.click("#annehmen");
    await seite.locator("#vorschau").waitFor({state:"hidden"});
    const neu = lesen();
    const uebernommen = {...vorschlag.board,revision:stand.revision+1};
    assert.deepEqual(neu,baumdaten(uebernommen));
    assert.deepEqual(neu.nodes.slice(0,5),stand.nodes);
    await starte("Zusammenarbeit");
    assert.deepEqual(await (await fetch(url+"/api/board")).json(),uebernommen);
    assert.deepEqual(lesen(),neu);
    assert.equal(await seite.locator("[data-id=lesbar]").count(),1);
    assert.equal(await seite.locator("[data-id=pfeil]").count(),1);
    assert((await elternDomElement.textContent()).includes("änderbar."));
    console.log("CLI, API, automatisch angeordneter Ast, Textänderung, Ergänzung und Neustart bestanden.");
}

function lastfall() {
    const operations = [];
    for (let i=0;i<100;i++) operations.push({op:"addNode",id:"n"+i,text:"Bedingung "+i});
    for (let i=0;i<90;i++) operations.push({op:"addEdge",id:"e"+i,from:"n"+(i+10),to:"n"+i});
    for (let i=0;i<30;i++) operations.push({op:"addEdge",id:"q"+i,from:"n"+(i+11),to:"n"+i,role:"secondary"});
    return operations;
}

async function pruefeGraph(name,operations,anzahl,kanten) {
    await starte(name);
    const board = await post("changes",{baseRevision:0,operations});
    assert.equal(board.nodes.length,anzahl);
    assert.equal(board.edges.length,kanten);
    await seite.waitForFunction(n=>document.querySelectorAll("#zeichnung [data-id]").length===n,anzahl+kanten);
    const bericht = await post("review",board);
    console.log(name,anzahl,kanten,"Fehler",bericht.errors,"Kreuzungen",bericht.crossings.length,
        "ohne Brücke",bericht.crossings.filter(k=>!k.bridge).length,"Abstände",bericht.issues.filter(k=>k.type==="spacing").length);
    assert.equal(bericht.errors,0);
    if (anzahl===58) {
        const zeichnung = ()=>seite.locator("#zeichnung").evaluate(g=>[g.getAttribute("transform"),g.innerHTML]);
        const bearbeitung = await zeichnung();
        await seite.click("#bildschirm");
        assert.deepEqual(await zeichnung(),bearbeitung);
        const zoom = await seite.locator("#zeichnung").evaluate(g=>g.getScreenCTM().a);
        assert(zoom*16>=14);
        const ziel = await seite.locator('[data-id="GOAL"]').boundingBox();
        assert(Math.abs(ziel.x+ziel.width/2-720)<2);
        assert(ziel.y>=75 && ziel.y<140);
        const faktoren = await Promise.all([1,2,3].map(i=>seite.locator(`[data-id="CSF #${i}"]`).boundingBox()));
        assert(faktoren[0].x<0 && faktoren[2].x>1440);
        for (const faktor of faktoren) {
            assert(faktor.y>ziel.y+ziel.height && faktor.y===faktoren[0].y);
        }
        const bogen = seite.locator('[data-id="CSF #1 → GOAL"] path').first();
        assert.match(await bogen.getAttribute("d"),/C/);
        assert(await bogen.evaluate(pfadDomElement=>{
            const laenge = pfadDomElement.getTotalLength();
            const a = pfadDomElement.getPointAtLength(0),b = pfadDomElement.getPointAtLength(laenge);
            const p = pfadDomElement.getPointAtLength(laenge/4);
            const abweichung = Math.abs((p.y-a.y)*(b.x-a.x)-(p.x-a.x)*(b.y-a.y))/Math.hypot(a.x-b.x,a.y-b.y);
            return abweichung>5;
        }));
        await seite.setViewportSize({width:860,height:700});
        await seite.waitForFunction(()=>{
            const zielRect = document.querySelector('[data-id="GOAL"]').getBoundingClientRect();
            return Math.abs(zielRect.x+zielRect.width/2-innerWidth/2)<2 && zielRect.y<140;
        });
        await seite.uncheck("#quer");
        assert.equal(await seite.locator("#zeichnung [data-kante]").count(),57);
        await seite.check("#quer");
        assert.equal(await seite.locator("#zeichnung [data-kante]").count(),69);
        await seite.setViewportSize({width:1440,height:900});
        await seite.mouse.move(600,450);
        await seite.mouse.wheel(0,420);
        await seite.waitForFunction(()=>document.querySelector("#zeichnung").getScreenCTM().f<0);
        const vorher = await seite.locator("#zeichnung").getAttribute("transform");
        const operations = [{op:"update",id:"NC #106",text:"Live geändert"}];
        const vorschau = await post("changes",{mode:"preview",baseRevision:board.revision,operations});
        await seite.locator('#zeichnung [data-id="NC #106"].vorschlag').filter({hasText:"Live geändert"}).waitFor();
        await post("changes",{mode:"discard",previewId:vorschau.previewId});
        await seite.locator('#zeichnung [data-id="NC #106"]').filter({hasText:"Kritik"}).waitFor();
        assert.deepEqual(lesen(),baumdaten(board));
        const neu = await post("changes",{baseRevision:board.revision,operations});
        await seite.locator('#zeichnung [data-id="NC #106"]').filter({hasText:"Live geändert"}).waitFor();
        assert.equal(await seite.locator("#bildschirm").textContent(),"Bearbeiten");
        assert.equal(await seite.locator("#zeichnung").getAttribute("transform"),vorher);
        await seite.uncheck("#quer");
        await seite.click("#groesser");
        const gelesen = await zeichnung();
        await seite.click("#bildschirm");
        assert.deepEqual(await zeichnung(),gelesen);
        assert.equal(await seite.locator("#quer").isChecked(),false);
        await seite.goto(url+"/#hierarchie");
        await seite.waitForFunction(()=>document.querySelector("#zeichnung").getScreenCTM().a<.5);
        const gesamtRect = await seite.locator("#zeichnung").boundingBox();
        assert(gesamtRect.x>=0 && gesamtRect.x+gesamtRect.width<=1440);
        assert.equal(await seite.locator("#zeichnung [data-kante]").count(),57);
        const plan = await post("print-layout",{mode:"layout",multiPage:true});
        assert(plan.fontPt>=9 && plan.pages.length>1);
        assert.equal(new Set(plan.pages.flatMap(s=>s.nodeIds)).size,58);
        const verweise = plan.pages.flatMap(s=>s.references);
        assert(verweise.length>0);
        for (const ref of verweise.filter(v=>v.to)) {
            assert(plan.pages[ref.to-1].references.some(v=>v.from && v.number===ref.number && v.edgeId===ref.edgeId));
        }
        assert.deepEqual(lesen(),baumdaten(neu));
        const automatik = await post("changes",{baseRevision:neu.revision,operations:[
            {op:"setSpacing",align:false},{op:"relayout"}
        ]});
        for (const ziel of ["NC #205","NC #311"]) {
            const ids = automatik.edges.filter(k=>k.to===ziel && k.role!=="secondary").map(k=>k.from);
            const kinder = automatik.nodes.filter(k=>ids.includes(k.id));
            assert.equal(kinder.length,5);
            assert.equal(new Set(kinder.map(k=>k.y)).size,2);
        }
        await seite.goto(url+"/");
        await seite.locator("#quer:checked").waitFor({state:"attached"});
        const ersterAst = seite.locator('#zeichnung [data-knoten][data-id="CSF #1"]');
        const zoomVorAbstieg = await seite.textContent("#zoom");
        assert((await ersterAst.boundingBox()).x<0);
        await seite.keyboard.press("Home");
        await seite.keyboard.press("ArrowDown");
        assert.equal(await fokus(),"CSF #1");
        await erwarteBoxInMitte(ersterAst);
        assert.equal(await seite.textContent("#zoom"),zoomVorAbstieg);
        assert(!await seite.isVisible("#quer"));
        assert(!await seite.isVisible("#zoom"));
        await seite.click("#hauptmenue");
        const vorherigerZoom = await seite.innerText("#zoom");
        await seite.click("#groesser");
        assert.notEqual(await seite.innerText("#zoom"),vorherigerZoom);
        await seite.click("#kleiner");
        assert.equal(await seite.innerText("#zoom"),vorherigerZoom);
        await seite.keyboard.press("Escape");
        assert(!await seite.locator("nav").isVisible());
        assert(!await seite.locator("#bildschirm").isVisible());
        const knoten = seite.locator('[data-id="NC #205"]');
        await knoten.dispatchEvent("pointerover");
        const eingang = seite.locator("#zeichnung [data-kante].nachfolger");
        const ausgang = seite.locator("#zeichnung [data-kante].vorgaenger");
        assert.equal(await eingang.count(),5);
        assert.equal(await ausgang.count(),3);
        const farbe = gruppe=>gruppe.first().locator("path").nth(1).evaluate(p=>getComputedStyle(p).stroke);
        assert.notEqual(await farbe(eingang),await farbe(ausgang));
        const vorgaenger = seite.locator("#zeichnung [data-knoten].vorgaenger");
        const nachfolger = seite.locator("#zeichnung [data-knoten].nachfolger");
        assert.equal(await vorgaenger.count(),3);
        assert.equal(await nachfolger.count(),5);
        const rahmen = gruppe=>gruppe.first().evaluate(g=>getComputedStyle(g.firstElementChild).stroke);
        assert.equal(await rahmen(vorgaenger),await farbe(ausgang));
        assert.equal(await rahmen(nachfolger),await farbe(eingang));
        const fokusfarbe = await rahmen(knoten);
        assert.notEqual(fokusfarbe,await rahmen(vorgaenger));
        assert.notEqual(fokusfarbe,await rahmen(nachfolger));
        await knoten.dispatchEvent("pointerout");
        assert.notEqual(await rahmen(knoten),fokusfarbe);
        assert.equal(await eingang.count()+await ausgang.count(),0);
        assert.equal(await vorgaenger.count()+await nachfolger.count(),0);
        await menueaktion("#quer");
        await knoten.dispatchEvent("pointerover");
        assert.equal(await vorgaenger.count(),1);
        assert.equal(await ausgang.count(),1);
        assert.equal(await vorgaenger.getAttribute("data-id"),"NC #228");
        await menueaktion("#passen");
        const goal = seite.locator('[data-knoten][data-id="GOAL"]');
        assert.equal(await goal.locator(".aussage").first().evaluate(t=>getComputedStyle(t).fontWeight),"700");
        assert.equal(await goal.locator(".kopf").evaluate(t=>getComputedStyle(t).fontWeight),"700");
        assert.equal(await knoten.locator(".kopf").textContent(),"NC 205");
        assert(await knoten.evaluate(g=>{
            const links = g.querySelector(".kopf").getBBox().x-g.firstElementChild.getBBox().x;
            return links>0 && links<=10;
        }));
        const fenster = ()=>seite.locator("#zeichnung").evaluate(g=>{
            const {a,e,f} = g.getScreenCTM();
            return {zoom:a,x:e,y:f};
        });
        const ausschnitt = await fenster();
        await knoten.click();
        assert.equal(await knoten.locator(".faltzeichen").textContent(),"...");
        assert(await knoten.evaluate(g=>{
            const box = g.firstElementChild.getBBox();
            return g.querySelector(".faltzeichen").getBBox().y>=box.y+box.height;
        }));
        assert.equal(await goal.count(),1);
        assert.equal(await seite.locator('[data-id="NC #228"]').count(),1);
        assert.equal(await seite.locator('[data-id="NC #106"]').count(),1);
        assert.equal(await seite.locator('[data-id="NC #217"]').count(),0);
        assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),53);
        await menueaktion("#quer");
        assert.equal(await seite.locator('[data-id="NC #106"]').count(),1);
        await knoten.locator(".faltzeichen").click();
        await goal.click();
        assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),1);
        await goal.locator(".faltzeichen").click();
        assert.equal(await goal.count(),1);
        assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),58);
        assert.equal(await seite.locator("#zeichnung [data-kante]").count(),69);
        const nachFaltung = await fenster();
        assert.equal(nachFaltung.zoom,ausschnitt.zoom);
        assert(Math.hypot(nachFaltung.x-ausschnitt.x,nachFaltung.y-ausschnitt.y)<1e-6);
        await seite.click("#hauptmenue");
        await seite.click("#alleZu",{timeout:2000});
        const ids = ()=>seite.locator("#zeichnung [data-knoten]").evaluateAll(knoten=>knoten.map(k=>k.dataset.id).sort());
        assert.deepEqual(await ids(),["GOAL"]);
        await seite.click("#weiter");
        await seite.keyboard.press("Escape");
        const erste = ["CSF #1","CSF #2","CSF #3","GOAL"];
        assert.deepEqual(await ids(),erste);
        await druckansicht();
        const papier = seite.locator("#seiten .papier").first();
        await papier.waitFor();
        const gedruckt = ()=>papier.locator("[data-knoten]").evaluateAll(knoten=>knoten.map(k=>k.dataset.id).sort());
        assert.deepEqual(await gedruckt(),erste);
        assert.equal(await papier.locator(".faltzeichen").count(),3);
        assert.equal(await papier.locator("[data-kante]").count(),3);
        await seite.selectOption("#modus","layout");
        await seite.locator("#ausgeben:enabled").waitFor();
        assert.deepEqual(await gedruckt(),erste);
        const vorDruck = await seite.locator("#zeichnung").getAttribute("transform");
        await seite.reload();
        await gespeichert();
        assert.deepEqual(await ids(),erste);
        assert.equal(await seite.locator("#zeichnung").getAttribute("transform"),vorDruck);
        assert(!await seite.isVisible("#druck"));
        await druckansicht();
        await seite.click("#zurueckZumBoard");
        assert.equal(await seite.locator("#seiten .papier").count(),0);
        await seite.click("#hauptmenue");
        await seite.uncheck("#quer");
        assert.deepEqual(await ids(),erste);
        await seite.check("#quer");
        await seite.click("#weiter");
        await seite.keyboard.press("Escape");
        const bedingungen = automatik.edges.filter(k=>k.role==="primary" && erste.slice(0,3).includes(k.to));
        assert.deepEqual(await ids(),[...erste,...bedingungen.map(k=>k.from)].sort());
        await goal.click();
        assert.deepEqual(await ids(),["GOAL"]);
        await goal.locator(".faltzeichen").click();
        assert.deepEqual(await ids(),erste);
        await menueaktion("#alleAuf");
        assert.equal((await ids()).length,58);
        assert.deepEqual(lesen(),baumdaten(automatik));
    }
    if (anzahl===100) {
        await seite.click("#passen");
        const ortRect = await seite.locator("[data-id=n0]").boundingBox();
        await seite.mouse.move(ortRect.x+10,ortRect.y+10);
        await seite.mouse.down();
        await seite.mouse.move(ortRect.x+20,ortRect.y+15);
        await seite.mouse.up();
        await gespeichert();
        assert.deepEqual(lesen(),baumdaten(board));
        await menue("pruefen");
        await seite.locator("#inhalt").filter({hasText:"Fehler"}).waitFor();
        await seite.click("#schliessen");
    }
    const vorher = await (await fetch(url+"/api/board")).json();
    assert.deepEqual(lesen(),baumdaten(vorher));
    await starte(name);
    assert.deepEqual(await (await fetch(url+"/api/board")).json(),vorher);
}

async function informationsebenen() {
    await starte("Informationsebenen");
    await seite.goto(url+"/");
    await gespeichert();
    assert(!await seite.isVisible("#ebenenleiste"));
    assert(!await seite.isVisible("#druckansicht"));
    await seite.click("#hauptmenue");
    assert.equal(await seite.locator("#dateiname").innerText(),"Informationsebenen.json");
    assert(!await seite.isVisible("#ebenenleiste"));
    assert(await seite.isVisible("#adresse"));
    assert(await seite.isVisible('#api a[href="/api/docs"]'));
    await seite.keyboard.press("Escape");
    assert(!await seite.isVisible("#api"));
    const operations = [
        {op:"addNode",id:"GOAL",text:"Unser Ziel"},
        {op:"addNode",id:"a",text:"Bedingung"},
        {op:"addEdge",id:"p",from:"a",to:"GOAL"},
        {op:"addNote",id:"n",kind:"explanation",text:"Warum diese Aussage wichtig ist",targetId:"a"},
        {op:"addNote",id:"e",kind:"workshop",text:"Beziehung klären",targetId:"p"},
        {op:"addFinding",id:"f",targetId:"p",criterion:"Skip-Test",severity:"objection",question:"Ist das notwendig?",proposal:"Eine weitere Bedingung"},
        {op:"addAssessment",id:"neu",subject:"Werk",date:"2026-11-01",scale:"schulnoten",entries:[{targetId:"a",value:6,evidence:"Protokoll 3"}]}
    ];
    await post("changes",{baseRevision:0,operations});
    await seite.locator("#ebenenleiste input:enabled").waitFor({state:"attached"});
    await menueaktion("#passen");
    const ausschnitt = await seite.locator("#zeichnung").getAttribute("transform");
    const flaechenfarbe = (bereich,id)=>seite.locator(`${bereich} [data-knoten][data-id="${id}"] > :first-child`).first().getAttribute("fill");
    const ursprung = await flaechenfarbe("#zeichnung","a");
    await seite.click("#hauptmenue");
    await seite.getByRole("radio",{name:"Lagebild"}).check();
    const titel = seite.getByRole("heading",{name:"Lagebild zum 01.11.2026",exact:true});
    assert(await titel.isVisible());
    const kritisch = await flaechenfarbe("#zeichnung","a");
    assert.notEqual(kritisch,ursprung);
    assert.equal(await flaechenfarbe("#zeichnung","GOAL"),kritisch);
    await seite.getByRole("radio",{name:"Ansicht"}).check();
    assert(!await titel.isVisible());
    assert.equal(await flaechenfarbe("#zeichnung","a"),ursprung);
    await seite.getByRole("radio",{name:"Lagebild"}).check();
    await seite.keyboard.press("Escape");
    assert(!await seite.isVisible("#ebenen"));
    assert.equal(await seite.locator("#zeichnung [data-ebene]").count(),2);
    assert.equal(await seite.getByText(/^(Annotationen|Validierung)$/).count(),0);
    await druckansicht();
    assert(!await seite.isVisible("#ebenenleiste"));
    for (const modus of ["keep","layout"]) {
        await seite.selectOption("#modus",modus);
        assert.equal(await seite.locator("#seiten [data-ebene=validierung]").count(),0);
        assert.equal(await seite.locator("#seiten [data-ebene=annotation]").count(),0);
        assert.equal(await seite.locator("#seiten [data-ebene=lagebild]").count(),2);
        assert.equal(await seite.textContent("#seiten [data-ebene=lagebild][data-ziel=GOAL] text"),"Ø 6,0");
        assert.equal(await seite.textContent("#seiten [data-ebene=lagebild][data-ziel=a] text"),"6,0");
        assert.equal(await seite.locator("#seiten .lagetitel").first().textContent(),"Lagebild zum 01.11.2026");
        assert.equal(await flaechenfarbe("#seiten","a"),kritisch);
    }
    await seite.click("#zurueckZumBoard");
    assert.equal(await seite.locator("#zeichnung").getAttribute("transform"),ausschnitt);
    assert.equal(lesen().revision,1);
    await seite.reload();
    await gespeichert();
    await seite.goto(url+"/#lagebild");
    await oeffneLagebildDialog();
    await seite.locator("#stichtag").waitFor();
    assert.equal(await seite.locator("#ebeneninhalt :is(article,h2,p,.kennzahl,input[type=checkbox])").count(),0);
    assert.equal(await seite.locator("#vergleich").count(),0);
    const zielnote = seite.locator('#zeichnung [data-ebene=lagebild][data-ziel=GOAL] text');
    assert.equal(await seite.locator("#zielobjekt,select#stichtag").count(),0);
    await seite.getByLabel("Lagebild zum Stichtag").fill("2026-12-01");
    await seite.click("#datumSpeichern");
    await seite.locator("#datumSpeichern").waitFor({state:"hidden"});
    assert.equal(lesen().assessments[0].date,"2026-12-01");
    await seite.keyboard.press("Escape");
    assert(!await seite.isVisible("#ebenen"));
    assert(await seite.getByRole("heading",{name:"Lagebild zum 01.12.2026",exact:true}).isVisible());
    assert.equal(await zielnote.textContent(),"Ø 6,0");
    await menueaktion("#alleZu");
    assert.equal(await seite.locator("#zeichnung [data-ebene=lagebild]").count(),1);
    assert.equal(await zielnote.textContent(),"Ø 6,0");
    assert.equal(lesen().findings[0].status,"open");
    assert.equal(lesen().notes.length,2);
    await menueaktion("#alleAuf");
    const wurzel = seite.locator('#zeichnung [data-knoten][data-id=GOAL]');
    const modal = seite.locator("#bewertung:modal");
    const vorAbbruch = lesen();
    await seite.click('#zeichnung [data-ebene=lagebild][data-ziel=GOAL]');
    assert(!await modal.count());
    await wurzel.click();
    await modal.waitFor({timeout:2000});
    assert.match(await seite.textContent("#bewertungKennung"),/Note 6,0.*abgeleitet/);
    assert(await seite.locator("#wert").evaluate(e=>e===document.activeElement));
    await seite.fill("#warum","Verwerfen");
    await seite.keyboard.press("Escape");
    await modal.waitFor({state:"hidden"});
    assert.deepEqual(lesen(),vorAbbruch);
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),2);
    await seite.click('#zeichnung [data-knoten][data-id=a]');
    await seite.fill("#wert","1");
    await seite.fill("#warum","Abnahme erfolgreich");
    await seite.keyboard.press("Control+Enter");
    await modal.waitFor({state:"hidden"});
    await zielnote.filter({hasText:"Ø 1,0"}).waitFor();
    assert.notEqual(await flaechenfarbe("#zeichnung","GOAL"),kritisch);
    assert.deepEqual(lesen().assessments[0].entries[0],{targetId:"a",value:1,checked:"2026-12-01",evidence:"Protokoll 3",note:"Abnahme erfolgreich"});
    await menueaktion("#alleZu");
    await wurzel.press("Enter");
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),1);
    await seite.fill("#wert","3.5");
    await seite.fill("#warum","Teilziel noch offen");
    await seite.click("#wertSpeichern");
    await zielnote.filter({hasText:/^3,5$/}).waitFor();
    assert.equal(lesen().assessments[0].entries.find(e=>e.targetId==="GOAL").note,"Teilziel noch offen");
    await wurzel.click();
    assert.match(await seite.textContent("#bewertungKennung"),/Note 3,5.*direkt zugewiesen/);
    await seite.fill("#wert","");
    await seite.click("#wertSpeichern");
    await zielnote.filter({hasText:"Ø 1,0"}).waitFor();
    const notentitel = await seite.textContent("#zeichnung [data-ebene=lagebild][data-ziel=GOAL] title");
    assert.match(notentitel,/abgeleitet/);
    assert.match(notentitel,/Teilziel noch offen/);
    await menueaktion("#alleAuf");
    await seite.click('#zeichnung [data-ebene=lagebild][data-ziel=a]');
    assert(!await modal.count());
    await seite.click('#zeichnung [data-knoten][data-id=a]');
    await modal.waitFor();
    assert.equal(await seite.inputValue("#warum"),"Abnahme erfolgreich");
    await seite.click("#bewertungAbbrechen");
    assert(!await seite.isVisible("#ebenen"));
    const vorGruenden = lesen();
    const knoten = seite.locator('#zeichnung [data-knoten][data-id=a]');
    const boxhoehe = ()=>knoten.locator(":scope > rect").first().getAttribute("height");
    const hoeheMitGrund = await boxhoehe();
    assert.equal(await seite.locator("#gruende").count(),0);
    assert.equal((await knoten.locator(".grundtext").allTextContents()).join(" "),"Abnahme erfolgreich");
    await druckansicht();
    for (const modus of ["keep","layout"]) {
        await seite.selectOption("#modus",modus);
        assert.equal((await seite.locator('#seiten [data-id=a] .grundtext').allTextContents()).join(" "),"Abnahme erfolgreich");
    }
    await seite.click("#zurueckZumBoard");
    await menueaktion("#normal");
    assert(Number(await boxhoehe())<Number(hoeheMitGrund));
    assert.equal(await knoten.locator(".grundtext").count(),0);
    assert.deepEqual(lesen(),vorGruenden);
    assert(!await seite.isVisible("#wert"));
    await wurzel.click();
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),1);
    await starte("Erstes Lagebild");
    await post("changes",{baseRevision:0,operations:operations.slice(0,3)});
    await seite.goto(url+"/");
    await gespeichert();
    await seite.keyboard.press("Alt+z");
    assert(await seite.isChecked("#normal"));
    assert(!await seite.isVisible("#ebenen"));
    await oeffneLagebildDialog();
    assert.equal(await seite.locator("#neuesObjekt").count(),0);
    assert.equal(await seite.locator("#ebeneninhalt select").count(),0);
    await seite.fill("#neuerTag","2026-12-01");
    await seite.click("#anlegen");
    await seite.locator("#stichtag").waitFor();
    assert.equal(lesen().assessments[0].date,"2026-12-01");
    assert.equal(lesen().assessments[0].scale,"schulnoten");
    assert.deepEqual(lesen().assessments[0].entries,[]);
    await seite.click("#detailsZu");
    assert(!await seite.isChecked("#ebenenleiste input"));
    await menueaktion("#ebenenleiste input");
    await seite.click('#zeichnung [data-knoten][data-id=a]');
    const note = seite.getByRole("spinbutton",{name:"Note"});
    await note.fill("7");
    await seite.click("#wertSpeichern");
    assert.deepEqual(lesen().assessments[0].entries,[]);
    await note.fill("2.35");
    await seite.click("#wertSpeichern");
    assert.deepEqual(lesen().assessments[0].entries,[]);
    await note.fill("2.3");
    await seite.click("#wertSpeichern");
    await zielnote.filter({hasText:"Ø 2,3"}).waitFor();
    assert.equal(lesen().assessments[0].entries[0].value,2.3);
    await seite.locator("#bewertung").waitFor({state:"hidden"});
    assert.equal(await fokus(),"a");
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),"GOAL");
    await menueaktion("#alleZu");
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),1);
    await seite.keyboard.press("Home");
    assert.equal(await fokus(),"GOAL");
    await seite.keyboard.press("ArrowDown");
    assert.equal(await fokus(),"a");
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),2);
    assert(!await seite.isVisible("#bewertung"));
    await seite.keyboard.press("ArrowRight");
    assert.equal(await fokus(),"a");
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),"GOAL");
    await menueaktion("#alleZu");
    await seite.keyboard.press("Home");
    await seite.keyboard.press("Enter");
    await seite.fill("#wert","4.1");
    await seite.fill("#warum","Teilweise erreicht");
    await seite.keyboard.press("Control+ArrowDown");
    await seite.locator("#bewertung:modal #bewertungKennung").filter({hasText:"a · Note 2,3"}).waitFor();
    await erwarteBoxInMitte(knoten);
    assert.equal(await seite.inputValue("#wert"),"2.3");
    await seite.keyboard.press("Escape");
    await seite.locator("#bewertung").waitFor({state:"hidden"});
    const vorReset = lesen();
    assert.equal(vorReset.assessments[0].entries.length,2);
    await oeffneLagebildDialog();
    const reset = seite.getByRole("button",{name:"Lagebild zurücksetzen"});
    seite.once("dialog",dialog=>dialog.dismiss());
    await reset.click();
    assert.deepEqual(lesen(),vorReset);
    seite.once("dialog",dialog=>dialog.accept());
    await reset.click();
    await zielnote.filter({hasText:"–"}).waitFor();
    const neu = lesen();
    assert.deepEqual(neu.nodes,vorReset.nodes);
    assert.equal(neu.revision,vorReset.revision+1);
    assert.equal(neu.assessments[0].date,await seite.evaluate(()=>new Date().toLocaleDateString("sv-SE")));
    assert.deepEqual(neu.assessments[0].entries,[]);
    assert.deepEqual(await seite.locator("#zeichnung [data-ebene=lagebild] text").allTextContents(),["–","–"]);
    assert.equal(await seite.locator("#zeichnung .grundtext").count(),0);
}

async function bewertenUnterMauszeiger() {
    const vorher = await oeffneZielbaumMitLagebild("Bewerten ohne Knotenfokus");
    const links = seite.locator('#zeichnung [data-knoten][data-id="t:condition1"]');
    const marke = id=>seite.locator(`#zeichnung [data-ebene][data-ziel="t:${id}"]`);
    const erwarteWert = (id,wert)=>marke(id).locator("text").filter({hasText:wert}).waitFor({timeout:3000});
    const ausschnitt = ()=>seite.locator("#zeichnung").getAttribute("transform");
    await menueaktion("#lagebild");
    const ansicht = await ausschnitt();

    await links.hover();
    await seite.mouse.move(15,400);
    await seite.keyboard.press("5");
    await seite.locator('#zeichnung [data-kante][data-id="t:edge2"]').hover();
    await seite.keyboard.press("1");
    await links.hover();
    await seite.keyboard.press("4");
    await marke("condition2").hover();
    await seite.keyboard.press("6");
    await erwarteWert("condition2","6,0");
    await erwarteWert("condition1","4,0");
    assert.equal(lesen().revision,vorher.revision+2,"Freie Fläche und Pfeil sind keine Bewertungsziele");
    assert.equal(await fokussierterKnoten.count(),0);
    assert.equal(await ausschnitt(),ansicht);
    assert(!await seite.isVisible("#bewertung"));

    // Nach dem Neuzeichnen steht die Maus noch auf der Note des zweiten Knotens.
    await seite.keyboard.press("0");
    await erwarteWert("condition2","–");
    await seite.keyboard.press("Alt+p");
    await links.hover();
    await seite.keyboard.press("2");
    await erwarteWert("condition1","?");
    await marke("condition1").hover();
    await seite.locator("body").dispatchEvent("keydown",{key:"0",code:"Numpad0",location:3});
    await erwarteWert("condition1","–");
    assert.equal(await fokussierterKnoten.count(),0);
    const nachher = lesen();
    assert.deepEqual(nachher.checks,[{targetId:"t:condition1",status:"unchecked"}]);
    assert.equal(nachher.revision,vorher.revision+5);
    assert.equal(nachher.assessments[0].entries.find(e=>e.targetId==="t:condition1").value,4);
    assert.equal(nachher.assessments[0].entries.find(e=>e.targetId==="t:condition2").value,undefined);
}

async function mehrfachauswahl() {
    await starte("Mehrfachauswahl");
    const eintrag = {targetId:"b",value:2.3,note:"Nachweis vorhanden",evidence:"Protokoll",due:"2027-01-15"};
    const vorher = await post("changes",{baseRevision:0,operations:[
        ...["GOAL","a","b","c"].map(id=>({op:"addNode",id,text:id})),
        ...["a","b","c"].map(from=>({op:"addEdge",id:"p"+from,from,to:"GOAL"})),
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[eintrag,{targetId:"c",value:3}]}
    ]});
    await seite.goto(url+"/#lagebild");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const markiere = (id,taste)=>knoten(id).click({modifiers:[taste]});
    const anzahl = ()=>seite.locator('#zeichnung [aria-pressed="true"]').count();
    const note = id=>seite.locator(`#zeichnung [data-ebene=lagebild][data-ziel="${id}"] text`);
    await markiere("GOAL","Control");
    assert(!await seite.isVisible("#bewertung"));
    await markiere("c","Shift");
    await markiere("b","Meta");
    await markiere("c","Control");
    assert.equal(await anzahl(),2);
    assert.equal(lesen().revision,vorher.revision);
    await knoten("a").hover();
    await seite.keyboard.press("5");
    await note("b").filter({hasText:"5,0"}).waitFor();
    assert.equal(await note("GOAL").textContent(),"5,0");
    assert.equal(await note("a").textContent(),"–");
    assert.equal(await note("c").textContent(),"3,0");
    assert.equal(await anzahl(),2);
    assert.equal(lesen().revision,vorher.revision+1);
    await seite.keyboard.press("0");
    await note("b").filter({hasText:"–"}).waitFor();
    assert.equal(await note("GOAL").textContent(),"Ø 3,0");
    const nachher = lesen();
    assert.equal(nachher.revision,vorher.revision+2);
    assert.deepEqual(nachher.assessments[0].entries.find(e=>e.targetId==="b"),
        {targetId:"b",note:eintrag.note,evidence:eintrag.evidence,due:eintrag.due,checked:"2026-12-16"});
    await seite.keyboard.press("Escape");
    assert.equal(await anzahl(),0);
    await markiere("a","Control");
    await seite.mouse.click(15,400);
    assert.equal(await anzahl(),0);
    await seite.reload();
    await note("b").filter({hasText:"–"}).waitFor();
    assert.equal(await knoten("b").locator(".grundtext").textContent(),eintrag.note);
}

async function fehlendeKindnoten() {
    await oeffneZielbaumMitLagebild("Fehlende Kindnoten");
    await menueaktion("#lagebild");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="t:${id}"]`);
    const marke = id=>seite.locator(`#zeichnung [data-ebene=lagebild][data-ziel="t:${id}"]`);
    const flaeche = (id,bereich="#zeichnung")=>seite.locator(`${bereich} [data-knoten][data-id="t:${id}"] > :first-child`).getAttribute("fill");
    const zielnote = marke("goal").locator("text");
    const unbewertet = await flaeche("goal");
    await knoten("condition1").press("5");
    await zielnote.filter({hasText:"Ø 5,0"}).waitFor({timeout:3000});
    const unvollstaendig = await flaeche("goal");
    const kritisch = await flaeche("factor1");
    assert.notEqual(unvollstaendig,unbewertet);
    assert.notEqual(unvollstaendig,kritisch,"Ein fehlender Wert muss an der Knotenfläche erkennbar sein");
    assert.equal(await marke("goal").locator("rect").getAttribute("fill"),await marke("factor1").locator("rect").getAttribute("fill"));
    assert.match(await marke("goal").locator("title").textContent(),/1 von 2 Unterknoten ohne Note/);

    await menueaktion("#alleZu");
    assert.equal(await flaeche("goal"),unvollstaendig);
    await druckansicht();
    for (const modus of ["keep","layout"]) {
        await seite.selectOption("#modus",modus);
        assert.equal(await flaeche("goal","#seiten"),unvollstaendig);
    }
    await seite.click("#zurueckZumBoard");
    await menueaktion("#alleAuf");
    await knoten("condition2").press("5");
    await marke("factor2").locator("text").filter({hasText:"Ø 5,0"}).waitFor({timeout:3000});
    assert.equal(await zielnote.textContent(),"Ø 5,0");
    assert.equal(await flaeche("goal"),kritisch);
    assert.doesNotMatch(await marke("goal").locator("title").textContent(),/ohne Note/);

    await knoten("goal").press("2");
    await zielnote.filter({hasText:/^2,0$/}).waitFor({timeout:3000});
    assert.notEqual(await flaeche("goal"),unvollstaendig);
    await knoten("condition1").press("0");
    await marke("factor1").locator("text").filter({hasText:"–"}).waitFor({timeout:3000});
    assert.equal(await zielnote.textContent(),"2,0");
    assert.equal(await flaeche("goal"),unvollstaendig);
    await knoten("goal").press("Enter");
    assert.match(await seite.textContent("#bewertungKennung"),/direkt zugewiesen.*1 von 2 Unterknoten ohne Note/s);
    await seite.keyboard.press("Escape");

    await post("changes",{baseRevision:lesen().revision,operations:[
        ...["zweig","bewertet","offen"].map(id=>({op:"addNode",id:"t:"+id,text:id})),
        {op:"addEdge",id:"unter",from:"t:zweig",to:"t:condition1"},
        {op:"addEdge",id:"links",from:"t:bewertet",to:"t:zweig"},
        {op:"addEdge",id:"rechts",from:"t:offen",to:"t:zweig"}
    ]});
    await knoten("bewertet").press("3");
    const faktorNote = marke("factor1").locator("text");
    await faktorNote.filter({hasText:"Ø 3,0"}).waitFor({timeout:3000});
    const gelb = await flaeche("bewertet");
    assert.notEqual(gelb,unvollstaendig);
    for (const id of ["zweig","condition1","factor1","goal"]) assert.equal(await flaeche(id),unvollstaendig,id);
    assert.equal(await flaeche("factor2"),kritisch);
    assert.equal(await zielnote.textContent(),"2,0");
    assert.equal(await marke("factor1").locator("rect").getAttribute("fill"),await marke("bewertet").locator("rect").getAttribute("fill"));
    await knoten("factor1").press("Enter");
    assert.match(await seite.textContent("#bewertungKennung"),/Note 3,0 .*abgeleitet.*Im Unterbaum fehlen noch Noten/s);
    await seite.keyboard.press("Escape");

    await knoten("offen").press("3");
    await marke("offen").locator("text").filter({hasText:"3,0"}).waitFor({timeout:3000});
    assert.equal(await faktorNote.textContent(),"Ø 3,0");
    assert.equal(await flaeche("factor1"),gelb);
    assert.notEqual(await flaeche("goal"),unvollstaendig);
    assert.doesNotMatch(await marke("factor1").locator("title").textContent(),/fehlen/);
}

async function pruefmodus() {
    const name = "Prüfebene";
    await starte(name);
    const lage = {targetId:"t:condition1",value:1,note:"Nur im Lagebild"};
    const vorher = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[lage]}
    ]});
    const knoten = id=>seite.locator(`#zeichnung [data-id="t:${id}"]`);
    const titel = seite.locator("#prueftitel");
    const hinweis = "Welche Alternative gibt es?";
    await seite.goto(url+"/#pruefmodus");
    await titel.filter({hasText:"0 von 5 geprüft"}).waitFor({timeout:3000});
    assert.equal(lesen().revision,vorher.revision);
    await knoten("condition1").click({modifiers:["Control"]});
    await knoten("condition2").click({modifiers:["Shift"]});
    await seite.keyboard.press("2");
    await titel.filter({hasText:"2 zur Klärung"}).waitFor();
    assert.equal(lesen().revision,vorher.revision+1);
    await seite.keyboard.press("Escape");
    await knoten("condition1").click();
    await seite.getByLabel("Prüfhinweis",{exact:true}).fill(hinweis);
    await seite.keyboard.press("Control+Enter");
    await knoten("condition1").locator(".grundtext").waitFor();
    assert.equal(await knoten("condition1").locator(".grundtext").textContent(),hinweis);
    // Das Live-Update kann vor der Antwort des Speicherdialogs eintreffen.
    assert.equal(await fokus(),"t:condition1");
    await knoten("condition2").hover();
    await seite.keyboard.press("0");
    await titel.filter({hasText:"0 von 5 geprüft · 1 zur Klärung"}).waitFor();
    assert.deepEqual(lesen().checks.find(e=>e.targetId===lage.targetId),{targetId:lage.targetId,status:"unchecked",note:hinweis});
    await seite.keyboard.press("1");
    await titel.filter({hasText:"1 von 5 geprüft · 1 zur Klärung"}).waitFor();
    await seite.keyboard.press("3");
    await titel.filter({hasText:"0 von 5 geprüft · 1 zur Klärung"}).waitFor();
    assert.equal(lesen().checks.find(e=>e.targetId===lage.targetId).note,hinweis);
    assert.deepEqual(lesen().assessments,vorher.assessments);
    await menueaktion("#ebenenleiste input");
    assert(!await titel.isVisible());
    assert.equal(await knoten("condition1").locator(".grundtext").textContent(),lage.note);
    await menueaktion("#pruefmodus");
    assert(!await seite.isChecked("#ebenenleiste input"));
    await menueaktion("#alleZu");
    assert.equal(await seite.locator("#zeichnung .grundtext").count(),0);
    const gelb = await (await fetch(url+"/api/checks?status=discuss")).json();
    assert.deepEqual(gelb.checks.map(e=>e.targetId),["t:condition2"]);
    await starte(name);
    await seite.goto(url+"/");
    await knoten("condition1").waitFor();
    assert.equal(await seite.locator("#zeichnung .grundtext").count(),0);
    await menueaktion("#pruefmodus");
    await titel.filter({hasText:"1 zur Klärung"}).waitFor();
    assert.equal(await knoten("condition1").locator(".grundtext").textContent(),hinweis);
    await druckansicht();
    assert.equal(await seite.locator("#seiten .grundtext").first().textContent(),hinweis);
    await seite.click("#zurueckZumBoard");
    await menueaktion("#edit");
    assert(!await titel.isVisible());
    assert.equal(await seite.locator("#zeichnung .grundtext").count(),0);
    await starte("Prüfebene im Wirkungsnetz");
    await post("changes",{baseRevision:0,operations:[{op:"insertTemplate",template:"futureRealityTree",id:"t"}]});
    await seite.goto(url+"/#pruefmodus");
    await knoten("intervention").click();
    await seite.getByRole("radio",{name:/Geprüft/}).check();
    await seite.click("#wertSpeichern");
    await titel.filter({hasText:/1 von/}).waitFor();
    assert.equal(lesen().checks[0].status,"checked");
}

async function direktnoten() {
    const name = "Direktnoten";
    await starte(name);
    const datum = "2026-12-16";
    const eintrag = {targetId:"a",value:2.3,note:"Nachweis vorhanden",evidence:"Protokoll",due:"2027-01-15",checked:"2026-12-01"};
    await post("changes",{baseRevision:0,operations:[
        {op:"addNode",id:"GOAL",text:"Ziel"},
        {op:"addNode",id:"a",text:"Bedingung"},
        {op:"addEdge",id:"p",from:"a",to:"GOAL"},
        {op:"addAssessment",id:"lage",date:datum,scale:"schulnoten",entries:[eintrag]}
    ]});
    const note = id=>seite.locator(`#zeichnung [data-ebene=lagebild][data-ziel="${id}"] text`);
    await seite.goto(url+"/#lagebild");
    await note("a").filter({hasText:"2,3"}).waitFor();
    const vorher = lesen();
    await seite.mouse.move(15,400);
    await seite.keyboard.press("2");
    await seite.keyboard.press("Home");
    await seite.keyboard.press("0");
    await seite.keyboard.press("ArrowDown");
    assert.equal(await fokus(),"a");
    for (const taste of ["7","8","9","Alt+0","Alt+3"]) await seite.keyboard.press(taste);
    await fokussierterKnoten.dispatchEvent("keydown",{key:"4",repeat:true});
    assert.deepEqual(lesen(),vorher);

    for (const wert of [1,4,5,6]) {
        await seite.keyboard.press(String(wert));
        await note("a").filter({hasText:`${wert},0`}).waitFor({timeout:3000});
        assert.equal(await note("GOAL").textContent(),`Ø ${wert},0`);
        assert.equal(await fokus(),"a");
        assert(!await seite.isVisible("#bewertung"));
        assert.deepEqual(lesen().assessments[0].entries,[{...eintrag,value:wert,checked:datum}]);
    }
    assert.equal(lesen().revision,vorher.revision+4);

    // Die zweite Taste trifft ein, während der Server die erste noch nicht gesehen hat.
    let freigeben;
    const sperre = new Promise(fortsetzen=>{freigeben = fortsetzen;});
    await seite.route("**/api/changes",async anfrage=>{
        await sperre;
        await anfrage.continue();
    },{times:1});
    const unterwegs = seite.waitForRequest("**/api/changes",{timeout:3000});
    await seite.keyboard.press("3");
    await unterwegs;
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),"GOAL");
    await fokussierterKnoten.dispatchEvent("keydown",{key:"2",code:"Numpad2",location:3});
    await seite.keyboard.press("ArrowDown");
    assert.equal(await fokus(),"a");
    freigeben();
    await note("GOAL").filter({hasText:"2,0"}).waitFor({timeout:3000});
    assert.equal(await note("a").textContent(),"3,0");
    assert.equal(await fokus(),"a","Eine verspätete Antwort darf den Fokus nicht zurückholen");
    const nachher = lesen();
    assert.equal(nachher.revision,vorher.revision+6);
    assert.deepEqual(nachher.assessments[0].entries.find(e=>e.targetId==="a"),{...eintrag,value:3,checked:datum});
    const elternnote = nachher.assessments[0].entries.find(e=>e.targetId==="GOAL");
    assert.equal(elternnote.value,2);
    assert.equal(elternnote.graded,true);
    await seite.keyboard.press("ArrowUp");
    await seite.keyboard.press("Enter");
    await seite.locator("#bewertung:modal").waitFor();
    assert.equal(await seite.inputValue("#wert"),"2");
    await seite.keyboard.press("5");
    assert.equal(await seite.inputValue("#wert"),"5");
    await seite.keyboard.press("Escape");
    await menueaktion("#edit");
    await seite.keyboard.press("Home");
    assert.equal(await fokus(),"GOAL");
    await seite.keyboard.press("6");
    await starte(name);
    await seite.goto(url+"/#lagebild");
    await note("GOAL").filter({hasText:"2,0"}).waitFor();
    assert.equal(await note("a").textContent(),"3,0");
    assert.deepEqual(lesen(),nachher);
    await pruefeNotenkonflikt(nachher);
    await pruefeNotenRuecksetzen(note);
    console.log("Lagebild: Direktnoten, Zurücksetzen, Fokus bei schneller Folge, Neustart und Revisionskonflikt bestanden.");
}

async function pruefeNotenkonflikt(vorher) {
    await seite.keyboard.press("Home");
    await seite.keyboard.press("ArrowDown");
    assert.equal(await fokus(),"a");
    await seite.route("**/api/changes",async anfrage=>{
        await post("changes",{baseRevision:vorher.revision,operations:[{op:"update",id:"a",text:"Extern geändert"}]});
        await anfrage.continue();
    },{times:1});
    await seite.keyboard.press("5");
    const meldung = seite.getByRole("alert").filter({hasText:"Veraltete Revision"});
    await meldung.waitFor({timeout:3000});
    assert.deepEqual(lesen().assessments,vorher.assessments);
    assert.equal(await fokus(),"a");
    await seite.keyboard.press("4");
    await seite.locator('#zeichnung [data-ebene=lagebild][data-ziel=a] text').filter({hasText:"4,0"}).waitFor();
    assert(!await meldung.isVisible());
    assert.equal(lesen().nodes.find(n=>n.id==="a").text,"Extern geändert");
    assert.equal(lesen().assessments[0].entries.find(e=>e.targetId==="a").value,4);
}

async function pruefeNotenRuecksetzen(note) {
    const vorher = lesen();
    const blatt = vorher.assessments[0].entries.find(e=>e.targetId==="a");
    await seite.keyboard.press("ArrowUp");
    assert.equal(await note("GOAL").textContent(),"2,0");
    await seite.keyboard.press("0");
    await note("GOAL").filter({hasText:"Ø 4,0"}).waitFor({timeout:3000});
    assert.equal(await fokus(),"GOAL");
    const eltern = lesen().assessments[0].entries.find(e=>e.targetId==="GOAL");
    assert.equal(eltern.value,undefined);
    assert.equal(eltern.graded,false);

    // Bei gleichem Zahlenwert wechselt nur die Herkunft der Note.
    await seite.keyboard.press("4");
    await note("GOAL").filter({hasText:/^4,0$/}).waitFor({timeout:3000});
    await seite.keyboard.press("0");
    await note("GOAL").filter({hasText:"Ø 4,0"}).waitFor({timeout:3000});

    await seite.keyboard.press("ArrowDown");
    await fokussierterKnoten.dispatchEvent("keydown",{key:"0",code:"Numpad0",location:3});
    await note("a").filter({hasText:"–"}).waitFor({timeout:3000});
    assert.equal(await fokus(),"a");
    assert.equal(await note("GOAL").textContent(),"–");
    assert(!await seite.isVisible("#bewertung"));
    const nachher = lesen();
    assert.equal(nachher.revision,vorher.revision+4);
    delete blatt.value;
    assert.deepEqual(nachher.assessments[0].entries.find(e=>e.targetId==="a"),blatt);
    await seite.reload();
    await note("GOAL").filter({hasText:"–"}).waitFor();
    assert.equal(await note("a").textContent(),"–");
    assert.equal(await seite.locator("#zeichnung .grundtext").textContent(),blatt.note);
}

async function knotensuche() {
    await starte("Knotensuche");
    const board = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"team"}
    ]});
    const knoten = seite.locator("#zeichnung [data-knoten]");
    await knoten.first().waitFor();
    await seite.goto(url+"/#schrittweise");
    await seite.locator('#zeichnung [data-knoten][aria-expanded="false"]').first().waitFor();
    assert.equal(await knoten.count(),1);
    const ausschnitt = ()=>seite.locator("#zeichnung").getAttribute("transform");
    const anfang = await ausschnitt();
    const dialog = seite.getByRole("dialog",{name:"Knoten suchen"});
    const eingabe = dialog.getByRole("combobox");
    const suchen = seite.getByRole("button",{name:"Knoten suchen",exact:true});
    await seite.click("#hauptmenue");
    await suchen.click();
    assert(!await seite.isVisible("#api"));
    await eingabe.fill("gibt es nicht");
    await eingabe.press("Enter");
    assert(await dialog.getByText("Keine Treffer").isVisible());
    await eingabe.press("Escape");
    assert(!await dialog.isVisible());
    assert.equal(await ausschnitt(),anfang);

    await seite.keyboard.press("Control+f");
    await seite.keyboard.type("team:condition1");
    await seite.keyboard.press("Enter");
    assert.equal(await fokus(),"team:condition1");
    assert.equal(await knoten.count(),4,"Der zweite Ast bleibt eingeklappt");
    await erwarteBoxInMitte(fokussierterKnoten);

    await seite.keyboard.press("Control+f");
    await eingabe.fill("team:factor2");
    await eingabe.press("Enter");
    assert.equal(await fokus(),"team:factor2");
    assert.equal(await fokussierterKnoten.getAttribute("aria-expanded"),"false");
    await erwarteBoxInMitte(fokussierterKnoten);

    await seite.keyboard.press("Control+f");
    await eingabe.fill("Bedingung");
    assert.equal(await dialog.getByRole("option").count(),2);
    await eingabe.press("ArrowDown");
    await eingabe.press("Enter");
    assert.equal(await fokus(),"team:condition2");

    await seite.goto(url+"/#editor");
    await seite.keyboard.press("Alt+p");
    assert.equal(await seite.getAttribute("[data-werkzeug=wahl]","aria-pressed"),"true");
    await suchen.click();
    await eingabe.fill("nc100");
    await dialog.getByRole("option",{name:/Notwendige Bedingung/}).click();
    assert.equal(await seite.inputValue("#text"),"Notwendige Bedingung");
    assert(await seite.isVisible("aside"));
    await seite.keyboard.press("Control+f");
    await eingabe.fill("nc101");
    await eingabe.press("Escape");
    assert(await seite.isVisible("aside"),"Abbrechen erhält die Auswahl im Editor");
    assert.equal(await fokus(),"team:condition1");

    await seite.keyboard.press("Control+f");
    await eingabe.fill("Entwurf");
    assert(await dialog.getByText("Keine Treffer").isVisible());
    await post("changes",{mode:"preview",baseRevision:board.revision,operations:[
        {op:"addNode",id:"vorschlag",text:"Neuer Entwurf"}
    ]});
    await dialog.getByRole("option",{name:/Neuer Entwurf/}).waitFor();
    await eingabe.press("Enter");
    assert.equal(await fokus(),"vorschlag");
    assert(!await seite.isVisible("aside"));
    assert.deepEqual(lesen(),baumdaten(board));
}

async function editmodus() {
    await starte("Bearbeiten-Modus");
    const anfang = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",
            entries:[{targetId:"t:condition1",value:2,note:"Geprüft"}]}
    ]});
    await seite.goto(url+"/");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const aktion = (id,name)=>seite.locator(`#zeichnung [data-ziel="${id}"][data-aktion="${name}"]`);
    const eingabe = seite.getByRole("dialog").getByRole("textbox",{name:"Text",exact:true});
    const lagebild = "#ebenenleiste input";
    const ziel = knoten("t:goal");
    const links = knoten("t:factor1");
    const zoom = ()=>seite.textContent("#zoom");
    async function erwarteMitte(id) {
        assert.equal(await fokus(),id);
        await erwarteBoxInMitte(knoten(id));
        assert.equal(await zoom(),massstab);
    }

    await links.click();
    assert.equal(await knoten("t:condition1").count(),0);
    await menueaktion(lagebild);
    assert(await seite.isVisible("#lagetitel"));
    await menueaktion("#edit");
    assert(!await seite.isChecked(lagebild));
    assert(!await seite.isVisible("#lagetitel"));
    assert.equal(await seite.locator("#zeichnung [data-ebene=lagebild]").count(),0);
    await menueaktion("#groesser");
    const massstab = await zoom();
    await links.click();
    assert.equal(await fokus(),"t:factor1");
    assert.equal(await knoten("t:condition1").count(),0);
    await seite.keyboard.press("ArrowUp");
    await erwarteMitte("t:goal");
    await seite.keyboard.press("e");
    await eingabe.fill("Verwerfen");
    await eingabe.press("Escape");
    assert.deepEqual(lesen(),baumdaten(anfang));

    await aktion("t:goal","bearbeiten").click();
    const kurz = await ziel.boundingBox();
    await eingabe.fill("Das Team kann die gemeinsam entwickelte Software jederzeit sicher ändern");
    await eingabe.press("Control+Enter");
    await gespeichert();
    assert((await ziel.boundingBox()).height>kurz.height);
    assert.equal(lesen().nodes[0].text,"Das Team kann die gemeinsam entwickelte Software jederzeit sicher ändern");
    await erwarteMitte("t:goal");

    await aktion("t:factor1","kind").click();
    await eingabe.fill("Dokumentation");
    await eingabe.press("Enter");
    await gespeichert();
    const kind = lesen().nodes.at(-1);
    assert.equal(kind.label,"NC 102");
    assert.equal(lesen().edges.at(-1).to,"t:factor1");
    assert(await knoten("t:condition1").isVisible());
    await erwarteMitte(kind.id);
    await seite.keyboard.press("c");
    await eingabe.fill("Beispiele");
    await eingabe.press("Enter");
    await gespeichert();
    const enkel = lesen().nodes.at(-1);
    assert.equal(lesen().edges.at(-1).to,kind.id);
    await erwarteMitte(enkel.id);

    const vorAuswahl = lesen();
    await knoten(kind.id).click({button:"right"});
    await seite.getByText("Lösung hinzufügen",{exact:true}).click();
    await seite.getByRole("button",{name:"Bestehende Lösung",exact:true}).click();
    await seite.press("#suchbegriff","Enter");
    assert(await seite.getByText("Keine Lösungen vorhanden").isVisible());
    await seite.click("#sucheAbbrechen");
    assert.equal(await fokus(),kind.id);
    assert.deepEqual(lesen(),vorAuswahl);

    await knoten(kind.id).click({button:"right"});
    await seite.getByText("Lösung hinzufügen",{exact:true}).click();
    await seite.getByRole("button",{name:"Neue Lösung",exact:true}).click();
    await eingabe.fill("Glossar im Team erstellen");
    await eingabe.press("Enter");
    await gespeichert();
    const vorher = lesen();
    const loesung = vorher.nodes.at(-1);
    assert.equal(loesung.classId,"solution");
    assert.equal(vorher.edges.at(-1).role,"reference");
    assert.equal(vorher.edges.at(-1).to,kind.id);
    const trennlinie = Number(await seite.locator("#zeichnung .trennlinie").getAttribute("y1"));
    assert(await knoten(loesung.id).evaluate(g=>g.getBBox().y)>trennlinie);
    assert(await aktion(loesung.id,"kind").isVisible());
    await erwarteMitte(loesung.id);
    await druckansicht();
    assert(await seite.locator(`#seiten [data-knoten][data-id="${loesung.id}"]`).isVisible());
    assert.equal(await seite.locator("#seiten [data-aktion]").count(),0);
    await seite.click("#zurueckZumBoard");

    await knoten(kind.id).click();
    await seite.keyboard.press("Delete");
    await gespeichert();
    assert.deepEqual(lesen().nodes,vorher.nodes.slice(0,-3));
    await erwarteMitte("t:factor1");
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(lesen(),{...vorher,revision:vorher.revision+2});
    await erwarteMitte(kind.id);
    await seite.click("#vor");
    await gespeichert();
    assert.deepEqual(lesen().nodes,vorher.nodes.slice(0,-3));
    await erwarteMitte("t:factor1");
    await seite.click("#zurueck");
    await gespeichert();
    await erwarteMitte(kind.id);

    await menueaktion(lagebild);
    assert(!await seite.isChecked("#edit"));
    assert.equal(await seite.locator("#zeichnung [data-aktion]").count(),0);
    await links.press("Delete");
    await links.press("c");
    assert(!await eingabe.count());
    await menueaktion("#normal");
    await links.click();
    assert.equal(await knoten(kind.id).count(),0);
    await menueaktion("#edit");
    assert(await links.locator(".faltzeichen").isVisible());
    await aktion("t:factor1","loeschen").click();
    await gespeichert();
    await erwarteMitte("t:goal");
    await seite.reload();
    await gespeichert();
    assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),3);
    assert.deepEqual(lesen().nodes.map(n=>n.id),["t:goal","t:factor2","t:condition2"]);
    assert.deepEqual(lesen().assessments[0].entries,[]);
    console.log("Bearbeiten-Modus: Moduswechsel, Knotentasten, Tastatur, Lösungen, ganzer Ast und Rückgängig bestanden.");
}

async function nachbarnUndKennungen() {
    await starte("Nachbarn und Kennungen");
    const basis = await post("changes",{baseRevision:0,operations:[
        {op:"setNumberRange",id:"nc",start:1,separator:" #",digits:1},
        {op:"setTreeType",treeType:"goalTree"},
        {op:"addNode",id:"t:goal",text:"Ziel",classId:"goal"},
        {op:"addNode",id:"t:factor1",text:"Erster Erfolgsfaktor",classId:"factor"},
        {op:"addNode",id:"t:factor2",text:"Zweiter Erfolgsfaktor",classId:"factor"},
        {op:"addNode",id:"t:condition1",text:"Bedingung links",classId:"condition",number:313},
        {op:"addNode",id:"t:condition2",text:"Bedingung rechts",classId:"condition",number:314},
        {op:"addNode",id:"alt",classId:"condition",number:1,text:"Alte Bedingung"},
        {op:"addEdge",id:"links",from:"t:factor1",to:"t:goal"},
        {op:"addEdge",id:"rechts",from:"t:factor2",to:"t:goal"},
        {op:"addEdge",id:"erste",from:"t:condition1",to:"t:factor1"},
        {op:"addEdge",id:"zweite",from:"t:condition2",to:"t:factor2"},
        {op:"addEdge",id:"alt-pfeil",from:"alt",to:"t:factor1"}
    ]});
    assert.equal(basis.numberRanges.find(k=>k.id==="nc").next,1,"Alter Zähler trotz dreistelliger Kennungen");
    await seite.goto(url+"/");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const dialog = seite.locator("#knotenDialog");
    const typ = dialog.getByLabel("Knotentyp");
    const kreis = dialog.getByLabel("Nummernkreis");
    const nummer = dialog.getByLabel("Nummer",{exact:true});
    const text = dialog.getByRole("textbox",{name:"Text",exact:true});
    const speichern = dialog.getByRole("button",{name:"Speichern (Strg+Enter)"});
    await knoten("t:factor2").click();
    await menueaktion("#edit");
    await knoten("t:goal").press("n");
    assert(!await dialog.isVisible());
    await knoten("t:condition1").press("c");
    assert.equal(await typ.inputValue(),"condition");
    assert.equal(await kreis.inputValue(),"nc");
    assert.equal(await nummer.inputValue(),"315","Die 314 im eingeklappten Ast bleibt belegt");
    await text.fill("Kind unter 313");
    await nummer.fill("314");
    await speichern.click();
    assert.match(await dialog.getByRole("alert").textContent(),/belegt|vergeben/);
    assert.deepEqual(lesen(),baumdaten(basis));
    await nummer.fill("2");
    await nummer.press("Control+Enter");
    assert.match(await dialog.getByRole("alert").textContent(),/100/);
    assert.deepEqual(lesen(),baumdaten(basis));
    await nummer.fill("");
    await nummer.press("Control+Enter");
    await gespeichert();
    const kind = lesen().nodes.at(-1);
    assert.equal(kind.label,"NC #315");
    assert.equal(await fokus(),kind.id);

    await knoten("t:condition1").press("n");
    assert.equal(await dialog.locator("h2").textContent(),"Nachbarn hinzufügen");
    assert.equal(await nummer.inputValue(),"100","Der gemeinsame Elternknoten ist ein Erfolgsfaktor");
    await text.fill("Neue Bedingung");
    await text.press("Control+Enter");
    await gespeichert();
    const neu = lesen();
    const nachbar = neu.nodes.find(n=>n.text==="Neue Bedingung");
    assert.equal(nachbar.label,"NC #100");
    assert.equal(neu.numberRanges.find(k=>k.id==="nc").next,101);
    assert.equal(await fokus(),nachbar.id);
    const folge = stand=>stand.edges.filter(k=>k.to==="t:factor1").map(k=>k.from);
    assert.deepEqual(folge(neu),["t:condition1",nachbar.id,"alt"]);
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(folge(lesen()),["t:condition1","alt"]);
    assert.equal(await fokus(),"t:condition1");

    await knoten("alt").click({button:"right"});
    await seite.locator("#knotenmenue").getByText("Nachbarn hinzufügen").click();
    await text.fill("Noch ein Nachbar");
    await nummer.fill("450");
    await speichern.click();
    await gespeichert();
    const id = await fokus();
    assert.equal(lesen().nodes.find(n=>n.id===id).label,"NC #450");
    await seite.keyboard.press("e");
    assert.equal(await nummer.inputValue(),"450");
    await typ.selectOption("factor");
    assert.equal(await kreis.inputValue(),"csf");
    assert.equal(await nummer.inputValue(),"3");
    await kreis.selectOption("nc");
    await nummer.fill("313");
    await speichern.click();
    assert.match(await dialog.getByRole("alert").textContent(),/belegt|vergeben/);
    assert.equal(lesen().nodes.find(n=>n.id===id).classId,"condition");
    await nummer.fill("455");
    await kreis.press("Control+Enter");
    await gespeichert();
    await knoten("alt").press("e");
    await text.fill("Alte Nummer behalten");
    await speichern.click();
    await gespeichert();
    await seite.reload();
    await knoten(id).getByText("NC #455",{exact:true}).waitFor();
    const stand = lesen();
    const geaendert = stand.nodes.find(n=>n.id===id);
    assert.equal(geaendert.classId,"factor");
    assert.equal(geaendert.numberRangeId,"nc");
    assert.equal(geaendert.number,455);
    assert.deepEqual(folge(stand),["t:condition1","alt",id]);
    assert.equal(stand.nodes.find(n=>n.id==="alt").number,1);
    assert.equal(stand.nodes.find(n=>n.id==="alt").text,"Alte Nummer behalten");

    await menueaktion("#edit");
    await knoten("t:condition1").press("c");
    await text.fill("Kind mit Buchstaben");
    await nummer.fill("313ab");
    await speichern.click();
    assert.match(await dialog.getByRole("alert").textContent(),/Buchstabe/);
    assert.deepEqual(lesen(),stand);
    await nummer.fill("313a");
    await nummer.press("Control+Enter");
    await gespeichert();
    const mitSuffix = await fokus();
    await seite.reload();
    await knoten(mitSuffix).getByText("NC #313a",{exact:true}).waitFor();
    await menueaktion("#edit");
    await knoten(mitSuffix).press("e");
    assert.equal(await nummer.inputValue(),"313a");
    await nummer.fill("313");
    await speichern.click();
    assert.match(await dialog.getByRole("alert").textContent(),/313.*belegt/);
    assert.equal(lesen().nodes.find(n=>n.id===mitSuffix).suffix,"a");
    await nummer.fill("313b");
    await speichern.click();
    await gespeichert();
    assert.equal(lesen().nodes.find(n=>n.id===mitSuffix).label,"NC #313b");
    console.log("Bearbeiten-Modus: Nachbarn, Nummernvorschläge, Konflikte, Typ- und Kreiswechsel bestanden.");
}

async function zielErsetzen() {
    await starte("Zielbaum ohne Profil");
    const alt = await post("changes",{baseRevision:0,operations:[{op:"addNode",id:"GOAL",text:"Altes Ziel"}]});
    assert.equal(alt.treeType,undefined);
    await seite.goto(url+"/");
    await menueaktion("#edit");
    await seite.locator('#zeichnung [data-id="GOAL"]').click({button:"right"});
    await seite.locator("#knotenmenue").getByText("Ast löschen").click();
    await gespeichert();
    assert.deepEqual(lesen().nodes,[]);

    await seite.reload();
    await menueaktion("#edit");
    await seite.click("#anfang");
    await seite.fill("#knotenText","Neues Ziel");
    await seite.press("#knotenText","Enter");
    await gespeichert();
    const ziel = lesen().nodes[0];
    assert.equal(ziel.classId,"goal");
    assert.equal(await fokus(),ziel.id);
    await seite.keyboard.press("c");
    await seite.fill("#knotenText","Alle Kunden erhalten eine Antwort");
    await seite.press("#knotenText","Enter");
    await gespeichert();
    const neu = lesen();
    assert.equal(neu.nodes[1].classId,"factor");
    assert.equal(neu.edges[0].to,ziel.id);
}

async function editmodusMitLiveAenderungen() {
    await starte("Bearbeiten-Modus im Netz");
    const basis = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"prerequisiteTree",id:"t"}
    ]});
    await seite.goto(url+"/");
    await menueaktion("#edit");
    const ziel = seite.locator('#zeichnung [data-id="t:target"]');
    await ziel.click({button:"right"});
    const menue = seite.locator("#knotenmenue");
    assert(await menue.isVisible());
    assert(!await menue.getByText("Lösung hinzufügen").isVisible());
    await menue.getByText("Kind hinzufügen").click();
    await seite.selectOption("#knotenKlasse","obstacle");
    await seite.fill("#knotenText","Freigabe fehlt");
    await seite.click("#knotenSpeichern");
    await gespeichert();
    const neu = lesen();
    assert.equal(neu.revision,basis.revision+1);
    assert.equal(neu.nodes.at(-1).classId,"obstacle");
    assert.equal(neu.edges.at(-1).type,"line");
    assert.equal(neu.edges.at(-1).to,"t:target");

    await ziel.press("e");
    await seite.fill("#knotenText","Lokale Eingabe");
    const fremd = await post("changes",{baseRevision:neu.revision,operations:[
        {op:"update",id:"t:target",text:"Anderes Ziel"}
    ]});
    await ziel.getByText("Anderes Ziel").waitFor();
    await seite.click("#knotenSpeichern");
    assert.match(await seite.textContent("#knotenFehler"),/Board geändert/);
    assert.equal(await seite.inputValue("#knotenText"),"Lokale Eingabe");
    await seite.keyboard.press("Escape");
    assert(await seite.isDisabled("#zurueck"));
    assert.deepEqual(lesen(),baumdaten(fremd));

    const vorschau = await post("changes",{mode:"preview",baseRevision:fremd.revision,operations:[
        {op:"update",id:"t:target",text:"Vorschlag"}
    ]});
    await ziel.getByText("Vorschlag").waitFor();
    assert.equal(await seite.locator("#zeichnung [data-aktion]").count(),0);
    await seite.keyboard.press("Alt+p");
    assert(await seite.isChecked("#edit"));
    await ziel.click();
    assert.equal(await ziel.locator(".faltzeichen").count(),0,"Auch in der Edit-Vorschau klappt ein Linksklick den Ast nicht ein");
    await ziel.press("Delete");
    await post("changes",{mode:"discard",previewId:vorschau.previewId});
    await ziel.getByText("Anderes Ziel").waitFor();
    assert(await seite.isVisible('#zeichnung [data-aktion=kind][data-ziel="t:target"]'));
    assert.deepEqual(lesen(),baumdaten(fremd));
}

async function bestehendeLoesung() {
    await starte("Bestehende Lösung");
    const basis = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addNode",id:"workshop",classId:"solution",text:"Gemeinsamer Workshop"},
        {op:"addNode",id:"schritt",classId:"solution",text:"Erstattung testen"},
        {op:"addNode",id:"intern",classId:"solution",text:"Fristen prüfen"},
        {op:"addNode",id:"frage",classId:"annotation",text:"Welche Erstattung?"},
        {op:"addEdge",id:"links",from:"workshop",to:"t:condition1"},
        {op:"addEdge",id:"unter",from:"schritt",to:"workshop"},
        {op:"addEdge",id:"zweiter",from:"intern",to:"workshop"},
        {op:"addAssessment",id:"stand",date:"2026-12-17",scale:"schulnoten",entries:[{targetId:"schritt",value:2}]}
    ]});
    await seite.goto(url+"/");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const menue = seite.locator("#knotenmenue");
    const hinzufuegen = menue.getByRole("button",{name:"Lösung hinzufügen",exact:true});
    const bestehend = menue.getByRole("button",{name:"Bestehende Lösung",exact:true});
    const dialog = seite.getByRole("dialog",{name:"Bestehende Lösung auswählen"});
    const suche = dialog.getByRole("combobox");
    const rechts = "t:condition2";
    async function oeffneAuswahl(id) {
        await knoten(id).click({button:"right"});
        await hinzufuegen.click();
        await bestehend.click();
        await dialog.waitFor();
    }

    await knoten("workshop").click();
    assert(!await knoten("schritt").count());
    await menueaktion("#edit");
    await knoten(rechts).click({button:"right"});
    await hinzufuegen.press("ArrowRight");
    assert.equal(await menue.locator("button:focus").innerText(),"Neue Lösung");
    await seite.keyboard.press("ArrowDown");
    await seite.keyboard.press("Enter");
    await dialog.waitFor();
    assert(await suche.evaluate(e=>e===document.activeElement));
    assert.equal(await dialog.getByRole("option").count(),3);
    await suche.fill("kein Ergebnis");
    await suche.press("Enter");
    assert(await dialog.getByText("Keine Treffer").isVisible());
    await suche.fill("erstattung");
    assert.equal(await dialog.getByRole("option").count(),1);
    await suche.press("Enter");
    await gespeichert();
    const neu = lesen();
    assert.deepEqual(neu.nodes,baumdaten(basis).nodes);
    assert.deepEqual(neu.assessments,basis.assessments);
    assert.equal(neu.revision,basis.revision+1);
    assert.deepEqual(neu.edges.slice(0,-1),baumdaten(basis).edges);
    const bezug = neu.edges.at(-1);
    assert.deepEqual([bezug.from,bezug.to,bezug.role],["schritt",rechts,"reference"]);
    assert.equal(await fokus(),"schritt");
    assert(!await knoten("intern").count(),"Der Workshop bleibt eingeklappt");
    assert.equal(await seite.locator('#zeichnung [data-id="unter"]').count(),0);
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(lesen().edges,baumdaten(basis).edges);
    assert.equal(await fokus(),rechts);
    await seite.keyboard.press("Control+y");
    await gespeichert();
    assert.deepEqual(lesen().edges,neu.edges);
    await seite.reload();
    const gepunktet = `[data-id="${bezug.id}"] [stroke-dasharray="1 6"]`;
    await seite.locator("#zeichnung "+gepunktet).waitFor();
    await druckansicht();
    await seite.locator("#seiten "+gepunktet).first().waitFor();
    await seite.click("#zurueckZumBoard");
    await menueaktion("#edit");
    const gespeichertVorAuswahl = lesen();
    await oeffneAuswahl(rechts);
    await suche.fill("L02");
    const gesperrt = dialog.getByRole("option",{name:/Bereits verknüpft/});
    assert.equal(await gesperrt.getAttribute("aria-disabled"),"true");
    await suche.press("Enter");
    assert(await dialog.isVisible());
    await suche.press("Escape");
    assert.equal(await fokus(),rechts);
    assert.deepEqual(lesen(),gespeichertVorAuswahl);

    await oeffneAuswahl("schritt");
    assert.equal(await dialog.getByRole("option",{name:/Erstattung/}).getAttribute("aria-disabled"),"true");
    await suche.press("ArrowDown");
    await suche.press("Enter");
    await gespeichert();
    const amSchritt = lesen().edges.at(-1);
    assert.deepEqual([amSchritt.from,amSchritt.to,amSchritt.role],["intern","schritt","reference"]);
    assert.equal(lesen().edges.find(k=>k.id==="zweiter").to,"workshop");
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(lesen().edges,gespeichertVorAuswahl.edges);
    await oeffneAuswahl("frage");
    await suche.fill("schritt");
    await dialog.getByRole("option",{name:/Erstattung/}).click();
    await gespeichert();
    const anFrage = lesen().edges.at(-1);
    assert.deepEqual([anFrage.from,anFrage.to,anFrage.role],["schritt","frage","reference"]);
    await knoten("workshop").press("Delete");
    await gespeichert();
    await seite.reload();
    await knoten("schritt").waitFor();
    assert(!await knoten("workshop").count());
    assert(!await knoten("intern").count());
    assert.deepEqual(lesen().edges.slice(-2),[bezug,anFrage]);
    assert.deepEqual(lesen().assessments,basis.assessments);
    await seite.keyboard.press("Control+f");
    await seite.fill("#suchbegriff","Welche Erstattung");
    await seite.press("#suchbegriff","Enter");
    assert.equal(await fokus(),"frage");
    console.log("Bestehende Lösung: Unterlösung suchen, verknüpfen, falten, drucken und beim Löschen erhalten bestanden.");
}

async function loesungsbezuegeImDialog() {
    await starte("Verknüpfungen im Dialog");
    const basis = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        ...["workshop","schritt","hilfe"].map(id=>({op:"addNode",id,text:id,classId:"solution"})),
        {op:"addEdge",id:"hin",from:"schritt",to:"hilfe",role:"reference"},
        {op:"addEdge",id:"zurueck",from:"hilfe",to:"schritt",role:"reference"},
        {op:"addEdge",id:"kind",from:"schritt",to:"workshop"},
        {op:"addEdge",id:"anker",from:"workshop",to:"t:condition1"}
    ]});
    await seite.goto(url+"/#schrittweise");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    await knoten("t:goal").waitFor();
    assert(!await knoten("schritt").count());
    await seite.keyboard.press("Control+f");
    await seite.fill("#suchbegriff","schritt");
    await seite.press("#suchbegriff","Enter");
    assert.equal(await fokus(),"schritt");
    assert(!await knoten("t:condition2").count());
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),"workshop");

    await menueaktion("#edit");
    await knoten("workshop").click({button:"right"});
    await seite.getByText("Lösung hinzufügen",{exact:true}).click();
    await seite.getByText("Bestehende Lösung",{exact:true}).click();
    const suche = seite.locator("#suchbegriff");
    assert.equal(await suche.inputValue(),"");
    await suche.fill("hilfe");
    assert.equal(await seite.locator("#suchtreffer [aria-selected=true]").count(),1);
    const fremd = await post("changes",{baseRevision:basis.revision,operations:[
        {op:"addEdge",id:"fremd",from:"hilfe",to:"workshop",role:"reference"}
    ]});
    await seite.locator('#zeichnung [data-id="fremd"]').waitFor();
    await suche.press("Enter");
    assert.match(await seite.textContent("#suchfehler"),/Board geändert/);
    assert.equal(await seite.locator("#suchtreffer [aria-selected=true]").count(),0);
    await suche.press("Escape");
    assert.deepEqual(lesen(),baumdaten(fremd));
    await knoten("workshop").and(fokussierterKnoten).waitFor({timeout:2000});
    await seite.keyboard.press("Control+f");
    assert.equal(await suche.inputValue(),"schritt");
    await suche.press("Escape");
}

async function ergaenzungsbereich() {
    await starte("Ergänzungen");
    const bild = await post("changes",{baseRevision:0,operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addNode",id:"s",classId:"solution",text:"Gemeinsame Lösung"},
        {op:"addNode",id:"a",classId:"annotation",text:"Offene Frage"},
        {op:"addEdge",id:"eins",from:"s",to:"t:condition1"},
        {op:"addEdge",id:"zwei",from:"s",to:"t:condition2"},
        {op:"addEdge",id:"drei",from:"a",to:"t:condition2",type:"line"},
        {op:"group",id:"g",nodeIds:["s","a"],label:"Workshop"}
    ]});
    await seite.goto(url+"/#bildschirm");
    await seite.locator("#zeichnung .trennlinie").waitFor({state:"attached"});
    const pruefeBild = async bereich=>{
        assert.equal(await bereich.locator("[data-id=s] .kopf").evaluate(t=>getComputedStyle(t).textAnchor),"start");
        const rahmen = bereich.locator("[data-gruppe=g]");
        assert.equal(await rahmen.textContent(),"Workshop");
        const y = Number(await bereich.locator(".trennlinie").getAttribute("y1"));
        assert(await rahmen.evaluate(g=>g.getBBox().y)>y);
        assert(await bereich.locator('[data-id="t:condition1"]').evaluate(g=>g.getBBox().y+g.getBBox().height)<y);
        assert.equal(await bereich.locator('[stroke-dasharray="1 6"]').count(),3);
        assert.equal(await bereich.locator("[data-id=eins] .spitze").count(),1);
        assert.equal(await bereich.locator("[data-id=drei] .spitze").count(),0);
    };
    await pruefeBild(seite.locator("#zeichnung"));
    await menueaktion("#alleZu");
    assert.equal(await seite.locator("#zeichnung .trennlinie,#zeichnung [data-gruppe]").count(),0);
    await seite.keyboard.press("Control+f");
    await seite.keyboard.type("Offene Frage");
    await seite.keyboard.press("Enter");
    assert.equal(await fokus(),"a");
    await menueaktion("#alleAuf");
    await druckansicht();
    await pruefeBild(seite.locator("#seiten .papier").first());
    await seite.selectOption("#modus","layout");
    await pruefeBild(seite.locator("#seiten .papier").first());
    assert.deepEqual(lesen(),baumdaten(bild));
    await seite.click("#zurueckZumBoard");
    await menueaktion("#edit");
    await seite.click('#zeichnung [data-aktion=kind][data-ziel=s]');
    await seite.fill("#knotenText","Teilvorschlag");
    await seite.press("#knotenText","Enter");
    await gespeichert();
    const teil = lesen().nodes.at(-1);
    assert.equal(teil.classId,"solution");
    assert.equal(lesen().edges.at(-1).to,"s");
    await seite.keyboard.press("c");
    await seite.fill("#knotenText","Einzelschritt");
    await seite.press("#knotenText","Enter");
    await gespeichert();
    const tief = lesen().nodes.at(-1);
    assert.equal(lesen().edges.at(-1).to,teil.id);
    await menueaktion("#normal");
    await seite.click('#zeichnung [data-knoten][data-id=s]');
    const unterbau = seite.locator(`#zeichnung [data-id="${tief.id}"]`);
    assert(!await unterbau.count());
    await menueaktion("#alleZu");
    await seite.keyboard.press("Control+f");
    await seite.fill("#suchbegriff","Einzelschritt");
    await seite.press("#suchbegriff","Enter");
    assert.equal(await fokus(),tief.id);
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),teil.id);
    await menueaktion("#edit");
    await seite.click('#zeichnung [data-knoten][data-id=s]');
    await seite.keyboard.press("Delete");
    await gespeichert();
    assert(!lesen().nodes.some(n=>[teil.id,tief.id,"s"].includes(n.id)));
    await seite.keyboard.press("Control+z");
    await gespeichert();
    await unterbau.waitFor();
    assert.equal(lesen().edges.at(-1).from,tief.id);
}

async function halbiereNaechsteFokusfahrt() {
    // Noch im Tastendruck anhalten, damit auch ein langsamer Testrechner den Zwischenstand sieht.
    await seite.evaluate(()=>{
        window.addEventListener("keydown",()=>{
            for (const fahrt of document.querySelector("#flaeche").getAnimations({subtree:true})) {
                fahrt.pause();
                fahrt.currentTime = fahrt.effect.getComputedTiming().duration/2;
            }
        },{once:true});
    });
}

async function baumnavigation() {
    await starte("Baumnavigation");
    await seite.emulateMedia({reducedMotion:"no-preference"});
    const operations = ["mitte","fern","links","oben","rechts","unten","blatt"].map(id=>({op:"addNode",id,text:id}));
    operations.push({op:"setTreeType",treeType:"goalTree"},
        ...["links","mitte","rechts","fern"].map(from=>({op:"addEdge",id:from+"-oben",from,to:"oben"})),
        {op:"addEdge",id:"unten-mitte",from:"unten",to:"mitte"},
        {op:"addEdge",id:"blatt-links",from:"blatt",to:"links"},
        {op:"addAssessment",id:"lage",date:"2026-12-15",scale:"schulnoten",entries:[]});
    await post("changes",{baseRevision:0,operations});
    const vorher = lesen();
    await seite.goto(url+"/#schrittweise");
    const knoten = id=>seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const ausschnitt = ()=>seite.locator("#zeichnung").getAttribute("transform");
    const schritt = async(taste,ziel)=>{
        const zoom = await seite.textContent("#zoom");
        await seite.keyboard.press(taste);
        assert.equal(await seite.evaluate(()=>document.activeElement.dataset.id),ziel,taste);
        await erwarteBoxInMitte(fokussierterKnoten);
        assert.equal(await seite.textContent("#zoom"),zoom,taste);
    };
    await knoten("oben").locator(".faltzeichen").waitFor();
    await schritt("Home","oben");
    await schritt("ArrowRight","oben");
    await schritt("ArrowDown","links");
    assert.equal(await knoten("blatt").count(),0);
    await schritt("Tab","oben");
    await schritt("Shift+Tab","links");
    await schritt("ArrowRight","mitte");
    await schritt("ArrowDown","unten");
    assert.equal(await knoten("blatt").count(),0,"Der andere Ast bleibt geschlossen");
    await schritt("ArrowUp","mitte");

    const zielmitte = ()=>knoten("rechts").evaluate(g=>{
        const {x,width} = g.firstElementChild.getBoundingClientRect();
        return x+width/2;
    });
    const vorFahrt = await zielmitte();
    await halbiereNaechsteFokusfahrt();
    await seite.keyboard.press("ArrowRight");
    assert.equal(await fokus(),"rechts");
    const unterwegs = await zielmitte();
    assert(unterwegs>seite.viewportSize().width/2 && unterwegs<vorFahrt,"Der Knoten bewegt sich sichtbar zur Mitte");
    assert(await seite.evaluate(()=>getComputedStyle(document.querySelector("#zeichnung")).transform===
        getComputedStyle(document.querySelector("#raster")).transform));
    await schritt("ArrowRight","fern");
    await schritt("ArrowRight","fern");
    await seite.emulateMedia({reducedMotion:"reduce"});
    await seite.keyboard.press("ArrowLeft");
    assert.equal(await fokus(),"rechts");
    assert.equal(await seite.locator("#zeichnung").evaluate(g=>g.getAnimations().length),0);
    await erwarteBoxInMitte(fokussierterKnoten);
    await seite.emulateMedia({reducedMotion:"no-preference"});
    await schritt("ArrowDown","rechts");

    const vorMausklick = await ausschnitt();
    await knoten("unten").click({button:"right"});
    assert.equal(await fokus(),"unten");
    assert.equal(await ausschnitt(),vorMausklick);
    assert(!await seite.isVisible("#knotenmenue"));
    await knoten("links").click({button:"middle"});
    assert.equal(await fokus(),"links");
    assert.equal(await ausschnitt(),vorMausklick);
    assert.equal(await knoten("blatt").count(),0);
    await menueaktion("#edit");
    await knoten("links").click({button:"right"});
    const menue = seite.locator("#knotenmenue");
    assert(await menue.isVisible());
    const rahmen = id=>knoten(id).evaluate(g=>getComputedStyle(g).outlineStyle);
    assert.equal(await rahmen("links"),"solid");
    await seite.keyboard.press("ArrowDown");
    assert(await menue.getByText("Kind hinzufügen").evaluate(t=>t.matches(":focus")));
    await schritt("Escape","links");
    assert(!await menue.isVisible());
    await schritt("ArrowDown","blatt");
    assert(!await seite.isVisible("#knotenDialog"));
    assert.equal(await rahmen("links"),"none");
    await schritt("ArrowRight","blatt");
    await schritt("ArrowUp","links");
    await schritt("ArrowLeft","links");
    await schritt("End","blatt");

    await menueaktion("#ebenenleiste input");
    await knoten("mitte").click({button:"middle"});
    assert.equal(await fokus(),"mitte");
    assert(!await seite.isVisible("#bewertung"));
    await schritt("ArrowDown","unten");
    await schritt("ArrowLeft","unten");
    await halbiereNaechsteFokusfahrt();
    await seite.keyboard.press("ArrowUp");
    assert.equal(await fokus(),"mitte");
    const anfang = await ausschnitt();
    const {x,y,width,height} = await knoten("links").boundingBox();
    await seite.mouse.move(x+width/2,y+height/2);
    await seite.mouse.down({button:"middle"});
    await seite.mouse.move(x+width/2+60,y+height/2+40,{steps:5});
    await seite.mouse.up({button:"middle"});
    assert.notEqual(await ausschnitt(),anfang);
    const verschoben = await knoten("links").boundingBox();
    const dx = verschoben.x+verschoben.width/2-(x+width/2);
    const dy = verschoben.y+verschoben.height/2-(y+height/2);
    assert(Math.abs(dx-60)<1 && Math.abs(dy-40)<1,`Ziehen ab Zwischenstand: ${dx} px, ${dy} px statt 60 px, 40 px`);
    assert.equal(await fokus(),"mitte","Verschieben setzt keinen neuen Fokus");
    assert.deepEqual(lesen(),vorher);
    console.log("Baumnavigation: Astgrenzen, Aufklappen, Menüfokus und Mitteltaste in allen drei Modi bestanden.");
}

async function faltlayout() {
    await starte("Faltlayout");
    await seite.goto(url+"/#hierarchie");
    const operations = [
        {op:"addNode",id:"GOAL",text:"Ziel"},
        {op:"addNode",id:"links",text:"Linker Ast"},
        {op:"addNode",id:"rechts",text:"Rechter Ast"},
        {op:"addEdge",id:"links-ziel",from:"links",to:"GOAL"},
        {op:"addEdge",id:"rechts-ziel",from:"rechts",to:"GOAL"}
    ];
    for (let i=0;i<3;i++) {
        operations.push({op:"addNode",id:"kind"+i,text:"Bedingung mit viel Platzbedarf "+i},
            {op:"addEdge",id:"ast"+i,from:"kind"+i,to:"links"});
    }
    operations.push({op:"addNode",id:"blatt",text:"Weitere Bedingung rechts"},
        {op:"addEdge",id:"blatt-rechts",from:"blatt",to:"rechts"},{op:"relayout"});
    const original = await post("changes",{baseRevision:0,operations});
    const links = seite.locator('[data-knoten][data-id="links"]');
    const rechts = seite.locator('[data-knoten][data-id="rechts"]');
    const abstand = async()=>await rechts.evaluate(g=>g.getBBox().x)-await links.evaluate(g=>g.getBBox().x);
    await links.waitFor();
    const vorher = await abstand();
    const pfeil = seite.locator('[data-id="rechts-ziel"] path').first();
    const verlauf = await pfeil.getAttribute("d");
    const position = ()=>links.evaluate(g=>g.firstElementChild.getBoundingClientRect().toJSON());
    const ort = await position();
    await links.click();
    const gefaltet = await position();
    assert(Math.abs(ort.x-gefaltet.x)<1 && Math.abs(ort.y-gefaltet.y)<1);
    assert.equal(await seite.locator("[data-knoten]").count(),4);
    assert(await abstand()<vorher*.7);
    assert.notEqual(await pfeil.getAttribute("d"),verlauf);
    await links.locator(".faltzeichen").click();
    assert.equal(await abstand(),vorher);
    assert.equal(await pfeil.getAttribute("d"),verlauf);
    await seite.keyboard.press("Home");
    await seite.keyboard.press("ArrowDown");
    assert.equal(await fokus(),"links");
    await seite.keyboard.press("Enter");
    assert.equal(await seite.locator("[data-knoten]").count(),4);
    await erwarteBoxInMitte(links);
    assert.deepEqual(lesen(),baumdaten(original));
}

async function queransicht() {
    await starte("Querverbindungen");
    await seite.goto(url+"/");
    const original = await post("changes",{baseRevision:0,operations:[
        {op:"addNode",id:"a",text:"Quelle"},
        {op:"addNode",id:"b",text:"Ziel"},
        {op:"addEdge",id:"ab",from:"a",to:"b",role:"secondary"}
    ]});
    const quelle = seite.locator('[data-knoten][data-id="a"]');
    const hoehe = ()=>quelle.evaluate(g=>g.getBBox().y);
    await quelle.waitFor();
    const mitQuer = await hoehe();
    const ziel = seite.locator('[data-knoten][data-id="b"]');
    assert(mitQuer>await ziel.evaluate(g=>g.getBBox().y+g.getBBox().height));
    await menueaktion("#quer");
    assert.equal(await hoehe(),await ziel.evaluate(g=>g.getBBox().y));
    await menueaktion("#quer");
    assert.equal(await hoehe(),mitQuer);
    assert.deepEqual(lesen(),baumdaten(original));
}

async function baumprofile() {
    await starte("Profilwechsel");
    for (const treeType of ["currentRealityTree","transitionTree"]) {
        await menue("profil");
        await seite.selectOption("[name=treeType]",treeType);
        await seite.click("#anwenden");
        await gespeichert();
        assert.equal(lesen().treeType,treeType);
        assert.equal(lesen().nodes.length,0);
    }
    for (const [name,typ] of [["Current Reality Tree","currentRealityTree"],["Future Reality Tree","futureRealityTree"],
        ["Prerequisite Tree","prerequisiteTree"],["Transition Tree","transitionTree"]]) {
        await starte(typ);
        await menue("vorlagen");
        await seite.getByText(name,{exact:true}).click();
        await gespeichert();
        const bild = lesen();
        assert.equal(bild.treeType,typ);
        const profil = await (await fetch(url+"/api/rules")).json();
        assert.equal(profil.treeType,typ);
        assert(profil.classes.some(k=>k.id===bild.nodes[0].classId));
        await seite.goto(url+"/#aufwaerts");
        await seite.reload();
        await seite.locator("[data-knoten]").first().waitFor();
        assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),bild.nodes.length);
        await seite.goto(url+"/#lagebild");
        await seite.click("#hauptmenue");
        assert(!await seite.isVisible("#ebenenleiste"));
        assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),bild.nodes.length);
        await seite.keyboard.press("Escape");
        if (typ==="prerequisiteTree") assert.equal(await seite.locator("#zeichnung [data-knoten] polygon").count(),1);
        if (typ==="transitionTree") assert.equal(await seite.locator("#zeichnung [data-marke]").count(),2);
        if (typ==="futureRealityTree") {
            const id = rolle=>`[data-id="${typ}-1:${rolle}"]`;
            await seite.click("#zeichnung "+id("effect"));
            assert.equal(await seite.locator("#zeichnung "+id("edge2")).count(),0);
            await druckansicht();
            await seite.locator("#seiten .papier").first().waitFor();
            for (const bereich of ["#zeichnung","#seiten"]) {
                for (const rolle of ["intermediate","intervention","cause","negative","edge3"])
                    assert.equal(await seite.locator(bereich+" "+id(rolle)).count(),1);
                assert.equal(await seite.locator(bereich+" [data-marke]").count(),2);
            }
        }
        if (typ==="currentRealityTree") {
            await menueaktion("#alleZu");
            assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),2);
            await menueaktion("#weiter");
            assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),3);
            await menueaktion("#weiter");
            assert.equal(await seite.locator("#zeichnung [data-knoten]").count(),5);
        }
        assert.deepEqual(lesen(),bild);
    }
    console.log("Darstellungsprofile, API, Wiederöffnen, geteilte Ursachen und Druck bestanden.");
}

try {
    await starte("Layer");
    await pruefeLayer({browser,seite,url,post,lesen,gespeichert,fokus,menueaktion,druckansicht});
    await oeffneZielbaumMitLagebild("Markdown");
    await pruefeEinstieg({seite,lesen});
    await pruefeMarkdown({seite,lesen,gespeichert,url});
    await oeffneZielbaumMitLagebild("Beschreibungstipps");
    await pruefeBeschreibungstipps({seite,lesen,post,url});
    console.log("Beschreibungen: Symbol, Markdown-Tooltip, Arbeitsmodi, Editor, Vorschau und Druck bestanden.");
    await oeffneZielbaumMitLagebild("Tags");
    await pruefeTags({seite,lesen,gespeichert,url,post});
    await oeffneZielbaumMitLagebild("Filter");
    await pruefeFilter({browser,seite,lesen,url,post});
    await pruefeProfile({seite,starte,post,lesen,gespeichert});
    await starte("Große Beschreibungen");
    await pruefeVerlauf({seite,lesen,gespeichert,post,url});
    console.log("Markdown und Tags: fünf Baumtypen, Konflikte, Filter, Druck, zwei Tabs und Verlauf mit 58 Langtexten bestanden.");
    await bestehendeLoesung();
    await loesungsbezuegeImDialog();
    await knotenmenue();
    await arbeitsmodus();
    await beenden();
    await minimap();
    await bewertenUnterMauszeiger();
    await mehrfachauswahl();
    await fehlendeKindnoten();
    await pruefmodus();
    await baumnavigation();
    await direktnoten();
    await nachbarnUndKennungen();
    await editmodus();
    await zielErsetzen();
    await editmodusMitLiveAenderungen();
    await layoutvorgaben();
    await zeichnungNachNeustart();
    await knotensuche();
    await baumprofile();
    await ergaenzungsbereich();
    await informationsebenen();
    await faltlayout();
    await queransicht();
    await bedienung();
    await gemeinsamerAblauf();
    await pruefeGraph("Softwarequalität",softwarequalitaet(),58,69);
    await pruefeGraph("Belastung",lastfall(),100,120);
} finally {
    server?.kill();
    await browser.close();
    rmSync(ort,{recursive:true,force:true});
}
