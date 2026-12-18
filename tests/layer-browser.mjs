"use strict";
import assert from "node:assert/strict";

export async function pruefeLayer({browser,seite,url,post,lesen,gespeichert,fokus,menueaktion,druckansicht}) {
    const kind = (id,parentId)=>({op:"addChild",id,parentId,edgeId:id+"-p",text:id});
    const aendere = (...operations)=>post("changes",{baseRevision:lesen().revision,operations});
    const basis = await aendere({op:"setTreeType",treeType:"goalTree"},
        {op:"addNode",id:"ziel",classId:"goal",text:"Ziel"},
        kind("Lieferfähigkeit","ziel"),kind("Qualität","ziel"),kind("Bestand","Lieferfähigkeit"),
        kind("Transport","Lieferfähigkeit"),kind("Spedition","Transport"),kind("Menge","Bestand"),
        kind("Meldung","Bestand"),kind("Prüfung","Qualität"),
        {op:"addEdge",id:"quer",from:"Bestand",to:"Prüfung",role:"secondary",text:"Abgleich"},
        {op:"addAssessment",id:"lage",date:"2026-12-18",scale:"schulnoten",entries:[
            {targetId:"Menge",value:2},{targetId:"Meldung",value:4}]});
    const knoten = (id,tab=seite)=>tab.locator(`#zeichnung [data-knoten][data-id="${id}"]`);
    const symbol = (id,typ="oeffnen",tab=seite)=>tab.locator(`#zeichnung [data-layer="${typ}"][data-ziel="${id}"]`);
    const ausschnitt = ()=>seite.getAttribute("#zeichnung","transform");
    const mitte = async id=>{
        await seite.waitForFunction(()=>!document.querySelector("#zeichnung").getAnimations().length);
        const {x,y,width,height} = await knoten(id).locator(":scope > :first-child").boundingBox();
        return [Math.round(x+width/2),Math.round(y+height/2)];
    };
    const sichtbar = async (...ids)=>{
        const gezeichnet = await seite.locator("#zeichnung [data-knoten]").evaluateAll(k=>k.map(n=>n.dataset.id));
        assert.deepEqual(gezeichnet,ids);
        assert.deepEqual(await seite.locator("#minibild [data-box]").evaluateAll(k=>k.map(n=>n.dataset.box)),ids);
    };
    const aktion = async (id,text)=>{
        await knoten(id).click({button:"right"});
        await seite.locator("#knotenmenue").getByText(text,{exact:true}).click();
    };
    const zurueck = ()=>seite.click("#layerZurueck");
    const speichereText = async text=>{
        await seite.fill("#knotenText",text);
        await seite.press("#knotenText","Enter");
        await seite.locator("#knotenDialog").waitFor({state:"hidden"});
        await gespeichert();
    };
    const suche = async (text,tab=seite)=>{
        await tab.keyboard.press("Control+f");
        await tab.fill("#suchbegriff",text);
        await tab.press("#suchbegriff","Enter");
    };
    await seite.goto(url+"/");
    await knoten("ziel").waitFor();
    await seite.keyboard.press("Alt+b");
    // Ein einziger Befehl nimmt den ganzen Ast mit, auch wenn seine Kinder gerade verborgen sind.
    await aktion("Lieferfähigkeit","Ast einklappen");
    await sichtbar("ziel","Lieferfähigkeit","Qualität","Prüfung");
    const lieferort = await mitte("Lieferfähigkeit");
    await knoten("Lieferfähigkeit").click({button:"right"});
    assert.deepEqual(await seite.locator("#layermenue button:visible").allTextContents(),["Layer anlegen"]);
    await seite.locator("#layermenue").getByText("Layer anlegen",{exact:true}).click();
    await gespeichert();
    await sichtbar("Lieferfähigkeit","Bestand","Transport","Spedition","Menge","Meldung");
    assert(!await seite.isVisible("#layerAnfang"));
    assert.equal(lesen().revision,basis.revision+1);
    assert.equal(lesen().nodes.find(n=>n.id==="Spedition").layerParentId,"Lieferfähigkeit");
    const bestandsort = await mitte("Bestand");
    await aktion("Bestand","Layer anlegen");
    await gespeichert();
    await sichtbar("Bestand","Menge","Meldung");
    assert.equal(await fokus(),"Bestand");
    assert.equal(await seite.locator("#layerpfad button").count(),2);
    const verschachtelt = lesen();
    assert.deepEqual(verschachtelt.edges,basis.edges);
    assert.deepEqual(verschachtelt.assessments,basis.assessments);
    assert.equal(verschachtelt.nodes.find(n=>n.id==="Bestand").layerParentId,"Lieferfähigkeit");
    await knoten("Bestand").press("Delete");
    assert.match(await seite.textContent("#hinweis"),/geschützt/);
    await knoten("Bestand").press("n");
    assert(!await seite.isVisible("#knotenDialog"));
    // Der äußere Layer fehlt nur in der Vorschau. „Zurück“ soll ihn danach wieder erreichen.
    await post("changes",{mode:"preview",baseRevision:verschachtelt.revision,operations:[
        {op:"dissolveLayer",id:"Lieferfähigkeit"}]});
    await seite.locator("#verwerfen").waitFor();
    await sichtbar("Bestand","Menge","Meldung");
    assert.equal(await seite.locator("#layerpfad button").count(),1);
    await seite.click("#verwerfen");
    await seite.locator("#vorschau").waitFor({state:"hidden"});
    assert.equal(await seite.locator("#layerpfad button").count(),2);
    await zurueck();
    await sichtbar("Lieferfähigkeit","Bestand","Transport","Spedition");
    assert.deepEqual(await mitte("Bestand"),bestandsort);
    await aktion("Transport","Ast einklappen");
    await menueaktion("#groesser");
    const vorher = await ausschnitt();
    await symbol("Bestand").press("Enter");
    await sichtbar("Bestand","Menge","Meldung");
    await zurueck();
    await sichtbar("Lieferfähigkeit","Bestand","Transport");
    assert.equal(await ausschnitt(),vorher);
    assert.equal(await fokus(),"Bestand");
    await zurueck();
    await sichtbar("ziel","Lieferfähigkeit","Qualität","Prüfung");
    assert.deepEqual(await mitte("Lieferfähigkeit"),lieferort);
    assert(!await seite.isVisible("#layerleiste"));
    assert.deepEqual(lesen(),verschachtelt);

    await seite.keyboard.press("Alt+a");
    await symbol("Lieferfähigkeit").click();
    await symbol("Bestand","verweise").click();
    await seite.locator("#verweisListe").getByText(/Prüfung/).click();
    assert.equal(await fokus(),"Prüfung");
    await sichtbar("ziel","Lieferfähigkeit","Qualität","Prüfung");
    await zurueck();
    await sichtbar("Lieferfähigkeit","Bestand","Transport");
    await zurueck();
    await sichtbar("ziel","Lieferfähigkeit","Qualität","Prüfung");
    await suche("Meldung");
    assert.equal(await fokus(),"Meldung");
    await sichtbar("Bestand","Menge","Meldung");
    await seite.keyboard.press("Alt+z");
    assert.match(await seite.textContent('#zeichnung [data-ebene=lagebild][data-ziel="Bestand"]'),/Ø.*3/);
    await druckansicht();
    for (const modus of ["keep","layout"]) {
        await seite.selectOption("#modus",modus);
        assert.deepEqual(await seite.locator("#seiten .papier").first().locator("[data-knoten]").evaluateAll(k=>k.map(n=>n.dataset.id)),
            ["Bestand","Menge","Meldung"]);
        assert.equal(await seite.locator("#seiten [data-layer]").count(),0);
    }
    await seite.click("#zurueckZumBoard");
    await seite.keyboard.press("Alt+a");
    await knoten("Bestand").click();
    await sichtbar("Bestand");
    await druckansicht();
    assert.equal(await seite.locator("#seiten [data-knoten]").count(),1);
    await seite.reload();
    await knoten("Bestand").waitFor();
    await sichtbar("Bestand");
    await knoten("Bestand").click();
    await seite.locator("#layerpfad").getByText(/Lieferfähigkeit/).click();
    await sichtbar("Lieferfähigkeit","Bestand","Transport");
    assert.deepEqual(lesen(),verschachtelt);

    const zweite = await browser.newPage();
    zweite.on("pageerror",fehler=>{throw fehler;});
    zweite.setDefaultTimeout(5000);
    try {
        await zweite.goto(url+"/");
        await knoten("Lieferfähigkeit",zweite).waitFor();
        await seite.keyboard.press("Alt+b");
        await aktion("Transport","Ast ausklappen");
        await aktion("Spedition","Layer anlegen");
        await sichtbar("Spedition");
        await zurueck();
        assert.deepEqual(lesen(),verschachtelt,"Ein leerer Layer braucht keine Revision");
        await aktion("Spedition","Layer anlegen");
        await seite.click("#layerAnfang");
        await speichereText("Fahrplan");
        const fahrplan = lesen().nodes.find(n=>n.text==="Fahrplan");
        assert.equal(fahrplan.layerParentId,"Spedition");
        await knoten(fahrplan.id).press("n");
        await speichereText("Route");
        const route = lesen().nodes.find(n=>n.text==="Route");
        assert.equal(route.layerParentId,"Spedition");
        await knoten(route.id).press("c");
        await speichereText("Verkehr");
        const verkehr = lesen().nodes.find(n=>n.text==="Verkehr");
        assert.equal(verkehr.layerParentId,"Spedition");
        await sichtbar("Spedition",fahrplan.id,route.id,verkehr.id);
        await seite.keyboard.press("Control+z");
        await gespeichert();
        await sichtbar("Spedition",fahrplan.id,route.id);
        await seite.keyboard.press("Control+y");
        await gespeichert();
        await sichtbar("Spedition",fahrplan.id,route.id,verkehr.id);
        await knoten("Spedition").press("e");
        assert.equal(await seite.inputValue("#knotenLayer"),"Lieferfähigkeit");
        await speichereText("Spedition Nord");
        assert.equal(lesen().nodes.filter(n=>n.id==="Spedition").length,1);
        assert.equal(lesen().nodes.find(n=>n.id==="Spedition").layerParentId,"Lieferfähigkeit");
        assert.equal(await zweite.locator("#zeichnung [data-knoten]").count(),4);
        await symbol("Lieferfähigkeit","oeffnen",zweite).click();
        await knoten("Spedition",zweite).getByText("Spedition Nord").waitFor();
        await knoten(verkehr.id).press("e");
        await seite.selectOption("#knotenLayer","Bestand");
        await speichereText("Verkehr");
        await sichtbar("Bestand","Menge","Meldung",verkehr.id);
        await aktion("Bestand","Layer auflösen");
        await gespeichert();
        await sichtbar("Lieferfähigkeit","Bestand","Transport","Spedition","Menge","Meldung",verkehr.id);
        assert.equal(lesen().nodes.find(n=>n.id===verkehr.id).layerParentId,"Lieferfähigkeit");
        await symbol("Spedition").click();
        const vorVorschau = lesen();
        await post("changes",{mode:"preview",baseRevision:vorVorschau.revision,operations:[
            {...kind("Vorschlag","Spedition"),layerParentId:"Spedition"}]});
        await knoten("Vorschlag").waitFor();
        assert.equal(await seite.locator("#zeichnung [data-aktion]").count(),0);
        await seite.click("#verwerfen");
        await knoten("Vorschlag").waitFor({state:"hidden"});
        assert.deepEqual(lesen(),vorVorschau);
        const blick = await ausschnitt();
        await post("changes",{mode:"preview",baseRevision:vorVorschau.revision,operations:[
            {op:"dissolveLayer",id:"Spedition"}]});
        await knoten("Lieferfähigkeit").waitFor();
        await seite.click("#verwerfen");
        await knoten("Lieferfähigkeit").waitFor({state:"hidden"});
        await sichtbar("Spedition",fahrplan.id,route.id);
        assert.equal(await ausschnitt(),blick);
        assert.deepEqual(lesen(),vorVorschau);
        // Der zweite Tab springt aus Spedition zurück nach Lieferfähigkeit. Nach
        // Auflösung von Spedition führt sein Rückweg weiter bis zur Übersicht.
        await symbol("Spedition","oeffnen",zweite).click();
        await suche("Transport",zweite);
        await knoten("Transport",zweite).waitFor();
        await aendere({op:"dissolveLayer",id:"Spedition"});
        await knoten("Lieferfähigkeit").waitFor();
        assert.equal(await knoten("ziel").count(),0);
        assert.equal(await knoten(fahrplan.id).count(),1);
        await knoten(fahrplan.id,zweite).waitFor();
        await zweite.click("#layerZurueck");
        await knoten("ziel",zweite).waitFor();
        await symbol("Lieferfähigkeit","oeffnen",zweite).click();
        await aendere({op:"dissolveLayer",id:"Lieferfähigkeit"});
        for (const tab of [seite,zweite]) {
            await knoten("ziel",tab).waitFor();
            assert(!await tab.isVisible("#layerleiste"));
            assert.equal(await tab.locator("#zeichnung [data-knoten]").count(),lesen().nodes.length);
        }
    } finally {
        await zweite.close();
    }

    await seite.goto(url+"/#editor");
    await aktion("Bestand","Layer anlegen");
    await gespeichert();
    await sichtbar("Bestand","Menge","Meldung");
    await seite.click("[data-werkzeug=rect]");
    await seite.mouse.click(180,300);
    await seite.fill("#text","Freie Form");
    await gespeichert();
    assert.equal(lesen().nodes.at(-1).layerParentId,"Bestand");
    await seite.click("[data-werkzeug=linie]");
    await seite.mouse.move(160,300);
    await seite.mouse.down();
    await seite.mouse.move(210,330);
    await seite.mouse.up();
    await gespeichert();
    assert.equal(lesen().strokes.at(-1).layerParentId,"Bestand");
    await zurueck();
    assert.equal(await seite.locator("#zeichnung polyline").count(),0);
    await suche("Freie Form");
    assert.equal(await seite.inputValue("#text"),"Freie Form");
    assert.equal(await seite.locator("#zeichnung polyline").count(),2);
    assert.equal(lesen().nodes.length,basis.nodes.length+4);
    assert.equal(await seite.inputValue("#editorLayer"),"Bestand");
    await seite.selectOption("#editorLayer","");
    await gespeichert();
    assert.equal(lesen().nodes.at(-1).layerParentId,undefined);
    assert.equal(await seite.locator("#zeichnung polyline").count(),0);
    await seite.selectOption("#editorLayer","Bestand");
    await gespeichert();
    assert.equal(lesen().nodes.at(-1).layerParentId,"Bestand");
    await seite.click("#passen");
    await seite.locator("#zeichnung polyline").last().click();
    await seite.selectOption("#editorLayer","");
    await gespeichert();
    assert.equal(lesen().strokes.at(-1).layerParentId,undefined);
    assert.equal(await knoten("ziel").count(),1);

    // Zwei schnelle Schritte werden gemeinsam als vollständiges Board gespeichert.
    const vorherigeKnoten = lesen().nodes;
    for (let i=0;i<2;i++) {
        await seite.click("[data-werkzeug=rect]");
        await seite.mouse.click(180,300);
        await gespeichert();
        if (!i) await aktion(lesen().nodes.at(-1).id,"Layer anlegen");
    }
    const mitLayer = lesen();
    assert.equal(mitLayer.nodes.at(-1).layerParentId,mitLayer.nodes.at(-2).id);
    for (const [taste,nodes] of [["zurueck",vorherigeKnoten],["vor",mitLayer.nodes]]) {
        await seite.evaluate(id=>{
            document.getElementById(id).click();
            document.getElementById(id).click();
        },taste);
        await gespeichert();
        assert.deepEqual(lesen().nodes,nodes);
        assert(!("confirmLayerRemovals" in lesen()));
    }

    const linie = async abbrechen=>{
        await seite.click("[data-werkzeug=linie]");
        await seite.mouse.move(160,300);
        await seite.mouse.down();
        await seite.mouse.move(210,330);
        if (abbrechen) await seite.keyboard.press("Escape");
        await seite.mouse.up();
        await gespeichert();
    };
    // Nach dem Neuladen und einem abgebrochenen Strich zählt nur das gespeicherte Mitglied.
    const wurzel = mitLayer.nodes.at(-2).id;
    const vorAbbruch = lesen();
    await seite.reload();
    await symbol(wurzel).waitFor();
    await suche(mitLayer.nodes.at(-1).id);
    await linie(true);
    assert.deepEqual(lesen(),vorAbbruch);
    await knoten(mitLayer.nodes.at(-1).id).click();
    await seite.click("#loeschen");
    await gespeichert();
    assert.deepEqual(lesen().nodes,mitLayer.nodes.slice(0,-1));
    assert.equal(await symbol(wurzel).count(),0);
    await suche(wurzel);
    await aktion(wurzel,"Layer anlegen");
    for (const abbrechen of [true,false]) {
        await linie(abbrechen);
        await sichtbar(wurzel);
        assert.equal(lesen().strokes.length,mitLayer.strokes.length+Number(!abbrechen));
    }
    assert.equal(lesen().strokes.at(-1).layerParentId,wurzel);
    await seite.click("#loeschen");
    await gespeichert();
    assert.deepEqual(lesen().strokes,mitLayer.strokes);
    assert.equal(await symbol(wurzel).count(),0);
    assert.equal(await knoten("ziel").count(),1,"Nach dem letzten Strich ist die Übersicht wieder offen");

    // Auch bei 5 px Geschwisterabstand bleiben beide Symbole, Beschreibung und Griff erreichbar.
    await aendere({...kind("Abgleich","Prüfung"),description:"Abgleich der Angaben"},
        kind("Freigabe","Prüfung"),{...kind("Entscheidung","Freigabe"),layerParentId:"Freigabe"},
        {...kind("Extern","Prüfung"),layerParentId:"Freigabe"},
        {op:"addEdge",id:"verweis",from:"Abgleich",to:"Menge",role:"secondary"});
    await symbol("Freigabe").waitFor();
    await suche("Abgleich");
    const erreichbar = element=>element.evaluate(e=>{
        const {x,y,width,height} = e.getBoundingClientRect();
        return e.contains(document.elementFromPoint(x+width/2,y+height/2));
    });
    for (const ziel of [symbol("Abgleich","verweise"),symbol("Freigabe"),
        knoten("Abgleich").locator("[data-beschreibung]"),knoten("Abgleich").locator(".griff")])
        assert(await erreichbar(ziel),ziel.toString());
    await seite.goto(url+"/");
    await symbol("Freigabe").waitFor();
    assert(await erreichbar(symbol("Abgleich","verweise")));
    assert(await erreichbar(symbol("Freigabe")));
    const konturen = bereich=>seite.locator(`${bereich} [data-knoten]>:first-child`).evaluateAll(
        formen=>formen.map(form=>[form.parentElement.dataset.id,form.getBBox().x,form.getBBox().y]));
    const bild = await konturen("#zeichnung");
    const plan = await post("print-layout",{mode:"keep"});
    assert.deepEqual(plan.board.nodes.map(n=>[n.id,n.x,n.y]),bild);
    await druckansicht();
    await seite.selectOption("#modus","keep");
    assert.deepEqual(await konturen("#seiten .papier"),bild);
    await seite.click("#zurueckZumBoard");
    await symbol("Freigabe").click();
    await seite.keyboard.press("Alt+b");
    await knoten("Extern").press("Delete");
    await gespeichert();
    await sichtbar("Freigabe","Entscheidung");
    assert.equal(await fokus(),"Freigabe","Der fachliche Elternknoten liegt in einem anderen Layer");
    await knoten("Entscheidung").press("Delete");
    await gespeichert();
    assert.equal(await symbol("Freigabe").count(),0);
    assert.equal(await fokus(),"Freigabe");
    await seite.keyboard.press("Control+z");
    await gespeichert();
    await sichtbar("Freigabe","Entscheidung");
    assert.equal(await fokus(),"Entscheidung");
    await aktion("Freigabe","Ast einklappen");
    await sichtbar("Freigabe");
    await zurueck();
    await seite.goto(url+"/#editor");
    await seite.locator("body:not(.betrachter) #zeichnung [data-id=Freigabe]").waitFor();
    await suche("Entscheidung");
    await sichtbar("Freigabe","Entscheidung");
    assert.equal(await seite.inputValue("#text"),"Entscheidung");

    // Beim Anlegen um einen bestehenden Unterlayer wandert nur dessen Wurzel mit.
    await zurueck();
    await seite.click("#passen");
    const mitUnterlayer = lesen();
    await aktion("Prüfung","Layer anlegen");
    await gespeichert();
    await sichtbar("Prüfung","Abgleich","Freigabe");
    assert.equal(lesen().nodes.find(n=>n.id==="Freigabe").layerParentId,"Prüfung");
    assert.equal(lesen().nodes.find(n=>n.id==="Entscheidung").layerParentId,"Freigabe");
    assert.deepEqual(lesen().edges,mitUnterlayer.edges);
    await symbol("Freigabe").click();
    await sichtbar("Freigabe","Entscheidung");
    await zurueck();
    await seite.click("#zurueck");
    await gespeichert();
    assert.deepEqual(lesen().nodes,mitUnterlayer.nodes);
    console.log("Layer: Verschachtelung, Bearbeiten, Rückweg, Suche, Verweise, Druck, zwei Tabs und Editor bestanden.");
}
