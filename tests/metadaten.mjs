"use strict";
import assert from "node:assert/strict";
import {softwarequalitaet} from "./softwarequalitaet.mjs";
import {vorlagen} from "../board/vorlagen.mjs";

export async function pruefeEinstieg({seite,lesen}) {
    const kontext = seite.context();
    await kontext.grantPermissions(["clipboard-read","clipboard-write"]);
    try {
        await seite.click("#hauptmenue");
        await seite.click("#adresse");
        await seite.keyboard.press("Escape");
        const adresse = await seite.evaluate(()=>navigator.clipboard.readText());
        const hole = async pfad=>(await fetch(new URL(pfad,adresse))).json();
        const {documentation,links} = await hole(adresse);
        const vertrag = await hole(documentation);
        const {revision} = await hole(links.board);
        const beispiele = vertrag.paths[links.changes].post.requestBody.content["application/json"].examples;
        const sende = async body=>{
            const antwort = await fetch(new URL(links.changes,adresse),{
                method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)
            });
            assert.equal(antwort.status,200);
            return antwort.json();
        };
        const {previewId} = await sende({...beispiele.preview.value,baseRevision:revision});
        await seite.locator("#vorschau").waitFor();
        await sende({...beispiele.discard.value,previewId});
        await seite.locator("#vorschau").waitFor({state:"hidden"});
        assert.equal(lesen().revision,revision);
    } finally {
        await kontext.clearPermissions();
    }
}

export async function pruefeMarkdown({seite,lesen,gespeichert,url}) {
    const quelle = "## Begründung\n\n- **Wichtig** und *betont*\n- [Link](https://example.org)\n\n"+
        "```\nCode & <Befehl>\n```\n\n<img src=x onerror=alert(1)> ![Bild](https://example.org/bild)\n"+
        "[Schlecht](jav&#x61;script:alert(1)) [Daten](data:text/html,hi)\n\n"+
        ("Ein Satz im längeren Absatz. ".repeat(20)+"\n\n").repeat(65);
    const knoten = seite.locator('#zeichnung [data-knoten][data-id="t:condition1"]');
    const dialog = seite.locator("#knotenDialog");
    const stift = dialog.getByRole("button",{name:"Beschreibung bearbeiten"});
    const feld = dialog.getByLabel("Beschreibung (Markdown)");
    const format = dialog.locator(".markdown");
    const stand = async ()=> (await (await fetch(url+"/api/board")).json()).nodes.find(n=>n.id==="t:condition1");
    const vorher = await stand();
    const fremd = [];
    const protokoll = request=>{if (!request.url().startsWith(url)) fremd.push(request.url());};
    seite.on("request",protokoll);
    try {
        await seite.keyboard.press("Alt+b");
        await knoten.press("e");
        assert(!await feld.isVisible());
        await stift.press("Enter");
        assert(await feld.evaluate(e=>document.activeElement===e));
        await feld.fill("Zeile");
        await feld.press("Enter");
        assert.equal(await feld.inputValue(),"Zeile\n");
        await feld.selectText();
        await seite.keyboard.insertText(quelle);
        await feld.press("Control+Enter");
        await gespeichert();
        assert.deepEqual(await stand(),{...vorher,description:quelle});
        await knoten.locator("[data-beschreibung]").hover();
        const tipp = seite.getByRole("tooltip");
        assert.equal(await tipp.locator("li strong").textContent(),"Wichtig");
        assert.equal(await tipp.locator("img,script,iframe,object").count(),0);
        assert.deepEqual(await tipp.locator("a").evaluateAll(links=>links.map(a=>a.protocol)),["https:"]);
        const ausschnitt = await seite.getAttribute("#zeichnung","transform");
        await tipp.hover();
        await seite.mouse.wheel(0,200);
        await seite.waitForFunction(()=>document.querySelector('[role="tooltip"] .markdown').scrollTop>0);
        assert.equal(await seite.getAttribute("#zeichnung","transform"),ausschnitt);
        await seite.mouse.move(5,300);
        await tipp.waitFor({state:"hidden"});
        await seite.reload();
        await knoten.waitFor();
        await seite.keyboard.press("Alt+b");
        await knoten.press("e");
        assert(!await feld.isVisible());
        assert.equal(await format.locator("h2").textContent(),"Begründung");
        assert.equal(await format.locator("li strong").textContent(),"Wichtig");
        assert.equal(await format.locator("pre code").textContent(),"Code & <Befehl>\n");
        assert.equal(await format.locator("img,script,iframe,object").count(),0);
        assert.deepEqual(await format.locator("a").evaluateAll(links=>links.map(a=>a.protocol)),["https:"]);
        assert.deepEqual(fremd,[]);
        await seite.setViewportSize({width:360,height:570});
        assert(await dialog.evaluate(e=>e.scrollWidth<=e.clientWidth));
        await stift.click();
        assert.equal(await feld.inputValue(),quelle);
        await feld.fill("Abbrechen");
        await feld.press("Escape");
        await knoten.press("e");
        assert(!await feld.isVisible());
        await stift.click();
        assert.equal(await feld.inputValue(),quelle);
        await feld.fill("  Geändert\n");
        await seite.click("#knotenSpeichern");
        await gespeichert();
        assert.equal(lesen().nodes.find(n=>n.id===vorher.id).description,"  Geändert\n");

        // Ein falscher MIME-Typ für den Parser darf den Start des Boards nicht verhindern.
        await seite.route("**/markdown-it.min.js",anfrage=>anfrage.fulfill({json:{error:"Paket fehlt"}}),{times:1});
        await seite.reload();
        await knoten.waitFor();
        await knoten.locator("[data-beschreibung]").hover();
        assert.equal(await tipp.locator("pre").textContent(),"  Geändert\n");
        await seite.keyboard.press("Escape");
        await seite.keyboard.press("Alt+b");
        await knoten.press("e");
        assert.match(await dialog.textContent(),/npm ci/);
        assert.equal(await format.locator("pre").textContent(),"  Geändert\n");
        await stift.click();
        const roh = "**Hinweis**\n\n<img src=x onerror=alert(1)>";
        await feld.fill(roh);
        await dialog.getByRole("button",{name:"Beschreibung anzeigen"}).click();
        assert.equal(await format.locator("pre").textContent(),roh);
        assert.equal(await format.locator("img").count(),0);
        await seite.click("#knotenSpeichern");
        await gespeichert();
        assert.equal(lesen().nodes.find(n=>n.id===vorher.id).description,roh);
        await seite.reload();
        await knoten.waitFor();
        await seite.keyboard.press("Alt+b");
        await knoten.press("e");
        assert.equal(await format.locator("strong").textContent(),"Hinweis");
        await seite.keyboard.press("Escape");
    } finally {
        seite.off("request",protokoll);
        await seite.setViewportSize({width:1440,height:900});
    }
}

export async function pruefeBeschreibungstipps({seite,lesen,post,url}) {
    const knoten = seite.locator('#zeichnung [data-knoten][data-id="t:factor1"]');
    const symbol = knoten.locator("[data-beschreibung]");
    const tipp = seite.getByRole("tooltip");
    const masse = ()=>knoten.evaluate(e=>{
        const {x,y,width,height} = e.getBBox();
        return {x,y,width,height};
    });
    const vorher = await masse();
    const aenderung = description=>({op:"update",id:"t:factor1",description});
    const {revision} = await post("changes",{baseRevision:lesen().revision,operations:[
        aenderung("**Hintergrund**\n\n"+"Langer Absatz mit weiteren Informationen. ".repeat(50)),
        {op:"update",id:"t:factor2",description:" \n\t"},{op:"update",id:"t:goal",description:""}
    ]});
    await symbol.waitFor();
    assert.equal(await seite.locator("#zeichnung [data-beschreibung]").count(),1);
    assert.equal(await seite.locator("#minibild [data-beschreibung]").count(),0);
    assert.deepEqual(await masse(),vorher);
    const box = await knoten.boundingBox(), zeichen = await symbol.boundingBox();
    assert(zeichen.x>box.x+box.width/2 && zeichen.y>box.y+box.height/2);
    assert(zeichen.x+zeichen.width<=box.x+box.width+0.01 && zeichen.y+zeichen.height<=box.y+box.height+0.01);
    const ende = await knoten.locator(".aussage").last().boundingBox();
    assert(ende.x+ende.width<=zeichen.x+0.5,"Die letzte Zeile lässt Platz für das Symbol");
    await knoten.hover();
    await assert.rejects(tipp.waitFor({timeout:500}),{name:"TimeoutError"},"Nur das Symbol öffnet die Beschreibung");
    const pruefe = async(ziel=symbol,text="Hintergrund")=>{
        await ziel.hover();
        assert.equal(await tipp.locator("strong").textContent(),text);
        const {x,y,width,height} = await tipp.boundingBox();
        assert(x>=0 && y>=0 && x+width<=seite.viewportSize().width && y+height<=seite.viewportSize().height);
        await seite.keyboard.press("Escape");
        assert(!await tipp.isVisible());
        await seite.mouse.move(5,300);
    };
    for (const taste of ["a","b","p","z"]) {
        await seite.keyboard.press("Alt+"+taste);
        if (taste==="p") await knoten.click({modifiers:["Shift"]});
        await pruefe();
        assert(!await seite.isVisible("dialog[open]"));
        if (taste==="p") assert.equal(await knoten.getAttribute("aria-pressed"),"true","Esc erhält die Auswahl");
    }
    await seite.keyboard.press("Alt+a");
    await knoten.click();
    await pruefe();
    assert(await knoten.locator(".faltzeichen").isVisible());
    await knoten.click();
    await post("changes",{mode:"preview",baseRevision:revision,operations:[aenderung("**Vorschlag**")]});
    await seite.locator("#vorschau").waitFor();
    await pruefe(symbol,"Vorschlag");
    await seite.click("#verwerfen");
    await seite.locator("#vorschau").waitFor({state:"hidden"});
    await seite.click("#hauptmenue");
    await seite.click("#druckansicht");
    const imDruck = seite.locator("#seiten [data-beschreibung]");
    await pruefe(imDruck);
    await seite.emulateMedia({media:"print"});
    assert(!await imDruck.isVisible());
    await seite.emulateMedia({media:"screen"});
    await seite.click("#zurueckZumBoard");
    assert.equal(lesen().revision,revision);
    await seite.goto(url+"/#editor");
    await seite.locator("body:not(.betrachter)").waitFor({state:"attached"});
    await pruefe();
    const fenster = seite.viewportSize();
    try {
        await seite.setViewportSize({width:360,height:420});
        await seite.goto(url+"/#aufwaerts");
        await seite.locator("body.betrachter").waitFor({state:"attached"});
        await pruefe();
        await symbol.hover();
        await tipp.waitFor();
        await post("changes",{baseRevision:revision,operations:[aenderung("")]});
        await symbol.waitFor({state:"detached"});
        assert(!await tipp.isVisible());
    } finally {
        await seite.setViewportSize(fenster);
    }
}

export async function pruefeTags({seite,lesen,gespeichert,url,post}) {
    const oeffnen = async()=>{
        await seite.click("#hauptmenue");
        await seite.click("#tagsVerwalten");
    };
    const liste = seite.locator("#tagListe");
    const name = seite.locator("#tagName");
    const verwaltung = seite.locator("#tagVerwaltung");
    await oeffnen();
    await seite.click("#tagNeu");
    await name.fill("Risiko");
    await seite.locator("#tagDialog").getByRole("button",{name:"Beschreibung bearbeiten"}).click();
    const feld = seite.locator("#tagDialog textarea");
    await feld.fill("## Bedeutung\n\n**offen**");
    await feld.press("Control+Enter");
    await liste.getByText("Risiko",{exact:true}).waitFor();
    const risiko = lesen().tags[0];
    await seite.click("#tagNeu");
    await name.fill("Workshop");
    await seite.click("#tagSpeichern");
    await liste.getByText("Workshop",{exact:true}).waitFor();
    const workshop = lesen().tags[1];
    await seite.click("#tagZu");
    const box = seite.locator('#zeichnung [data-knoten][data-id="t:goal"]');
    await box.press("e");
    for (const tag of [risiko,workshop]) await seite.selectOption("#tagHinzufuegen",tag.id);
    await seite.getByRole("button",{name:"Workshop entfernen"}).click();
    await seite.click("#knotenSpeichern");
    await gespeichert();
    assert.deepEqual(lesen().nodes[0].tagIds,[risiko.id]);
    await oeffnen();
    await liste.getByRole("button",{name:"Risiko bearbeiten"}).click();
    assert.equal(await seite.locator("#tagDialog .markdown strong").textContent(),"offen");
    assert(!await feld.isVisible());
    await name.fill("Kritisch");
    await name.press("Enter");
    await liste.getByText("Kritisch",{exact:true}).waitFor();
    const vorLoeschen = lesen();
    assert.deepEqual(vorLoeschen.nodes[0].tagIds,[risiko.id]);
    const loeschen = liste.getByRole("button",{name:"Kritisch löschen"});
    await loeschen.click();
    assert.match(await seite.textContent("#tagFrage"),/1 Knoten/);
    await seite.keyboard.press("Escape");
    assert.deepEqual(lesen(),vorLoeschen);
    await loeschen.click();
    const neu = await post("changes",{baseRevision:vorLoeschen.revision,operations:[
        {op:"update",id:"t:factor1",tagIds:[risiko.id]}
    ]});
    await seite.locator("#tagFrage").filter({hasText:"2 Knoten"}).waitFor();
    await seite.click("#tagBestaetigen");
    await liste.getByText("Kritisch",{exact:true}).waitFor({state:"detached"});
    await seite.click("#tagZu");
    assert(!lesen().nodes.some(n=>n.tagIds?.length));
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(lesen().nodes.filter(n=>n.tagIds?.length).map(n=>n.id),["t:goal","t:factor1"]);
    assert.deepEqual(lesen().tags,neu.tags);
    await seite.keyboard.press("Control+y");
    await gespeichert();
    assert.deepEqual(lesen().tags,[workshop]);
    assert(!lesen().nodes.some(n=>n.tagIds?.length));
    await oeffnen();
    await liste.getByRole("button",{name:"Workshop bearbeiten"}).click();
    await name.fill("Lokaler Entwurf");
    await post("changes",{baseRevision:lesen().revision,operations:[{op:"update",id:workshop.id,name:"Extern"}]});
    await liste.getByText("Extern",{exact:true}).waitFor({state:"attached"});
    await seite.click("#tagSpeichern");
    assert.equal(await name.inputValue(),"Lokaler Entwurf");
    assert.match(await seite.textContent("#tagFehler"),/Board geändert/);
    const ende = await fetch(url+"/api/shutdown",{method:"POST",headers:{"Content-Type":"application/json"},body:"{}"});
    assert.equal(ende.status,409);
    await seite.keyboard.press("Escape");
    await seite.keyboard.press("Escape");
    assert(!await verwaltung.isVisible());
}

export async function pruefeFilter({browser,seite,lesen,url,post}) {
    const vorher = lesen();
    const [a,b,c] = ["Workshop","Risiko","Architektur"];
    const tags = [a,b,c].map(name=>({op:"addTag",id:name,name}));
    const ids = vorher.nodes.map(n=>n.id);
    const belegung = [[a,b],[a,b,c],[a],[b],[c]];
    await post("changes",{baseRevision:vorher.revision,operations:[...tags,
        ...ids.map((id,i)=>({op:"update",id,tagIds:belegung[i]})),{op:"addNode",id:"ohne",text:"Ohne",classId:"condition",shape:"ellipse"}]});
    ids.push("ohne");
    const basis = lesen();
    const zweite = await browser.newPage();
    const schreibzugriffe = [];
    const protokoll = request=>{if (request.method()!=="GET") schreibzugriffe.push(request.url());};
    seite.on("request",protokoll);
    try {
        await zweite.goto(url);
        const knoten = "#zeichnung [data-knoten]";
        await zweite.locator(knoten).nth(5).waitFor();
        await seite.locator(knoten).nth(5).waitFor();
        const werte = (tab,selektor)=>tab.locator(selektor).evaluateAll((elemente,ids)=>ids.map(id=>{
            const teil = elemente.find(e=>(e.dataset.id || e.dataset.box || e.dataset.ziel)===id);
            return teil && Number(getComputedStyle(teil).opacity);
        }),ids);
        const alles = ids.map(()=>1),und = [1,1,.5,.5,.5,.5],oder = [1,1,1,1,.5,.5];
        const oeffnen = async()=>{
            await seite.click("#hauptmenue");
            await seite.click("#tagFilter");
        };
        const filter = seite.locator("#filterDialog");
        await oeffnen();
        await filter.getByLabel(a).check();
        await filter.getByLabel(b).check();
        assert.deepEqual(await werte(seite,knoten),und);
        assert.equal(await seite.locator('#zeichnung [data-ziel="ohne"][pointer-events=none]').getAttribute("opacity"),"0.5");
        assert.match(await seite.textContent("#filterAnzahl"),/2 von 6/);
        await filter.getByLabel(/ODER/).check();
        assert.deepEqual(await werte(seite,knoten),oder);
        const api = await (await fetch(url+"/api/nodes?tagId=Workshop&tagId=Risiko&operator=or")).json();
        assert.deepEqual(api.nodes.map(n=>n.id),ids.filter((id,i)=>oder[i]===1));
        await seite.keyboard.press("Escape");
        assert(await seite.isVisible("#filterAktiv"));
        assert.deepEqual(await werte(zweite,knoten),alles);
        await seite.keyboard.press("Alt+b");
        assert.deepEqual(await werte(seite,"#zeichnung [data-aktion=bearbeiten]"),oder);
        await seite.keyboard.press("Alt+p");
        assert.deepEqual(await werte(seite,"#zeichnung [data-ebene=pruefmodus]"),oder);
        await seite.keyboard.press("Alt+a");
        await seite.click("#hauptmenue");
        await seite.check("#minimapWahl");
        await seite.click("#alleZu");
        assert.match(await seite.textContent("#filterAktiv"),/4 von 6/);
        await seite.click("#alleAuf");
        assert.deepEqual(await werte(seite,knoten),oder);
        assert.deepEqual(await werte(seite,"#minibild [data-box]"),oder);
        await seite.click("#druckansicht");
        assert.deepEqual(await werte(seite,"#seiten [data-knoten]"),oder);
        await seite.click("#zurueckZumBoard");
        await seite.click("#filterAktiv");
        await seite.click("#filterReset");
        assert.deepEqual(await werte(seite,knoten),alles);
        assert(!await seite.isVisible("#filterAktiv"));
        assert.deepEqual(lesen(),basis);
        assert.deepEqual(schreibzugriffe,[]);
        await filter.getByLabel(a).check();
        await seite.keyboard.press("Escape");
        const aktualisiert = await post("changes",{baseRevision:basis.revision,operations:[{op:"update",id:"ohne",tagIds:[a]}]});
        await seite.locator("#filterAktiv").filter({hasText:"4 von 6"}).waitFor();
        await post("changes",{baseRevision:aktualisiert.revision,operations:[{op:"removeTag",id:a,confirmUsage:4}]});
        await seite.locator("#filterAktiv").waitFor({state:"hidden"});
        assert.deepEqual(await werte(seite,knoten),alles);
    } finally {
        seite.off("request",protokoll);
        await zweite.close();
    }
}

export async function pruefeProfile({seite,starte,post,lesen,gespeichert}) {
    for (const {key,roles} of vorlagen()) {
        await starte("Beschreibungen "+key);
        await post("changes",{baseRevision:0,operations:[
            {op:"insertTemplate",template:key,id:"t"},{op:"addTag",id:"a",name:"Workshop"},
            {op:"addNode",classId:"solution",id:"loesung",text:"Lösung"},
            {op:"addNode",classId:"annotation",id:"annotation",text:"Zusatz"}
        ]});
        await seite.goto(new URL("/",seite.url()).href);
        await seite.locator("#zeichnung [data-knoten]").first().waitFor();
        await seite.keyboard.press("Alt+b");
        for (const id of ["t:"+roles[0],"loesung","annotation"]) {
            const box = seite.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
            await box.press("e");
            await seite.selectOption("#tagHinzufuegen","a");
            await seite.click("#knotenBeschreibung button");
            await seite.fill("#knotenBeschreibung textarea",`**${key}**`);
            await seite.press("#knotenBeschreibung textarea","Meta+Enter");
            await gespeichert();
            const knoten = lesen().nodes.find(n=>n.id===id);
            assert.deepEqual(knoten.tagIds,["a"]);
            assert.equal(knoten.description,`**${key}**`);
            assert.equal(await box.locator("[data-beschreibung]").count(),1);
            await box.press("e");
            assert.equal(await seite.textContent("#knotenBeschreibung .markdown strong"),key);
            await seite.keyboard.press("Escape");
        }
    }
}

export async function pruefeVerlauf({seite,lesen,gespeichert,post,url}) {
    const description = "## Gründe\n\n"+"A".repeat(33001);
    let index = 0;
    const operations = softwarequalitaet().map(op=>op.op==="addNode" ?
        {...op,description,tagIds:index++<18?["tag-0"]:[]} : op);
    for (let i=0;i<10;i++) operations.push({op:"addTag",id:`tag-${i}`,name:`Tag ${i}`,description});
    const laufzeit = await post("changes",{baseRevision:0,operations});
    const vorher = lesen();
    assert(Buffer.byteLength(JSON.stringify(laufzeit))>2_000_000);
    await seite.goto(url+"/");
    await seite.locator("#zeichnung [data-knoten]").nth(57).waitFor();
    await seite.click("#hauptmenue");
    await seite.click("#tagsVerwalten");
    await seite.getByRole("button",{name:"Tag 0 löschen"}).click();
    assert.match(await seite.textContent("#tagFrage"),/18 Knoten.*18 Zuordnungen/);
    await seite.click("#tagBestaetigen");
    await seite.locator("#tagLoeschen").waitFor({state:"hidden"});
    await seite.click("#tagZu");
    const geloescht = lesen();
    assert.equal(geloescht.nodes.length,58);
    assert(!geloescht.nodes.some(n=>n.tagIds.length));
    await seite.keyboard.press("Control+z");
    await gespeichert();
    assert.deepEqual(lesen(),{...vorher,revision:3});
    await seite.keyboard.press("Control+y");
    await gespeichert();
    assert.deepEqual(lesen(),{...geloescht,revision:4});
    const ziel = seite.locator('#zeichnung [data-id="GOAL"]');
    await ziel.press("e");
    await seite.click("#knotenBeschreibung button");
    const feld = seite.locator("#knotenBeschreibung textarea");
    await feld.evaluate(e=>{e.value="ü".repeat(3_200_000);});
    await feld.press("Control+Enter");
    assert.match(await seite.textContent("#knotenFehler"),/8 MiB/);
    assert.equal(await feld.evaluate(e=>e.value.length),3_200_000);
    assert.equal(lesen().revision,4);
    await feld.fill("Mein Entwurf");
    await post("changes",{baseRevision:4,operations:[{op:"update",id:"GOAL",description:"Fremde Änderung"}]});
    await seite.locator("#knotenFehler").filter({hasText:"Board geändert"}).waitFor();
    await feld.press("Control+Enter");
    assert.equal(await feld.inputValue(),"Mein Entwurf");
    await feld.press("Escape");
}
