"use strict";
import {vorlagen} from "./board/vorlagen.mjs";
import {istNetz,profil} from "./board/profile.mjs";
import {liesNummer,naechsteNummer,nummerntext,standardklassen} from "./board/klassen.mjs";
import {abstaende,vorschlagGruppen} from "./layout/baum.mjs";
import {drucken} from "./druck.mjs";
import {neueId} from "./browser.mjs";

const feld = id=>document.getElementById(id);
let kontext;
let board;
let teil;
let auswahl;
let ausgang;

export function bindeDialoge(zugriff) {
    kontext = zugriff;
    feld("aktionen").onchange = ()=>{
        const aktion = feld("aktionen").value;
        feld("aktionen").value = "";
        if (aktion) oeffne(aktion);
    };
    for (const id of ["kennung","anmerkung","logik","rolle","rueckweg"])
        feld(id).onclick = ()=>oeffne(id);
    feld("schliessen").onclick = ()=>feld("dialog").close();
}

export function oeffne(aktion,id) {
    ({board,teil,auswahl} = kontext.lesen());
    ausgang = board;
    board = structuredClone(board);
    standardklassen(board);
    const aktionen = {vorlagen:vorlage,profil:profilwahl,klassen,kreise,kennung,anmerkung,logik,noten,layout,spannung,pruefen,
        rueckweg:()=>{
            let role = "feedback";
            if (teil.role==="feedback") role = "primary";
            sende([{op:"update",id:teil.id,role}]);
        },
        drucken:drucke,
        rolle:()=>{
            let role = "secondary";
            if (teil.role==="secondary") role = "primary";
            sende([{op:"update",id:teil.id,role}]);
        }};
    aktionen[aktion](id);
}

function drucke() {
    if (!kontext.gesichert()) return alert("Bitte zuerst die Änderungen speichern.");
    drucken();
}

function dialog(titel,speichern) {
    feld("dialog").querySelector("h2").textContent = titel;
    feld("inhalt").replaceChildren();
    feld("meldung").textContent = "";
    feld("anwenden").hidden = !speichern;
    feld("formular").onsubmit = ereignis=>{
        ereignis.preventDefault();
        if (speichern) versuche(()=>speichern(werte()));
    };
    if (!feld("dialog").open) feld("dialog").showModal();
}

function werte() {
    const daten = {};
    for (const eingabeDomElement of feld("formular").elements) {
        if (!eingabeDomElement.name) continue;
        let wert = eingabeDomElement.value;
        if (eingabeDomElement.type==="number" && wert!=="") wert = Number(wert);
        if (eingabeDomElement.type==="checkbox") wert = eingabeDomElement.checked;
        daten[eingabeDomElement.name] = wert;
    }
    return daten;
}

function zeile(name,titel,wert,typ="text") {
    const labelDomElement = document.createElement("label");
    labelDomElement.textContent = titel;
    let tag = "input";
    if (Array.isArray(typ)) tag = "select";
    const eingabeDomElement = document.createElement(tag);
    eingabeDomElement.name = name;
    if (tag==="select") {
        for (const [id,text] of typ) eingabeDomElement.add(new Option(text,id));
    } else eingabeDomElement.type = typ;
    if (typ==="checkbox") eingabeDomElement.checked = wert;
    else if (wert!==undefined) eingabeDomElement.value = wert;
    labelDomElement.append(eingabeDomElement);
    feld("inhalt").append(labelDomElement);
    return eingabeDomElement;
}

function hinweis(text) {
    const absatzDomElement = document.createElement("p");
    absatzDomElement.textContent = text;
    feld("inhalt").append(absatzDomElement);
    return absatzDomElement;
}

function taste(titel,aktion) {
    const tasteDomElement = document.createElement("button");
    tasteDomElement.type = "button";
    tasteDomElement.textContent = titel;
    tasteDomElement.onclick = ()=>versuche(aktion);
    feld("inhalt").append(tasteDomElement);
}

function versuche(aktion) {
    try {aktion();}
    catch (fehler) {feld("meldung").textContent = fehler.message;}
}

function sende(operations) {
    if (kontext.lesen().board!==ausgang) throw Error("Board geändert. Dialog neu öffnen.");
    kontext.anwenden(operations);
    feld("dialog").close();
}

function vorlage() {
    dialog("Vorlage einfügen");
    const {layerParentId} = kontext.lesen();
    for (const {key,name} of vorlagen()) taste(name,()=>sende([{op:"insertTemplate",template:key,layerParentId}]));
}

function profilwahl() {
    dialog("Darstellungsprofil",daten=>sende([{op:"setTreeType",...daten}]));
    const auswahl = vorlagen().map(v=>[v.key,v.name]);
    zeile("treeType","Baumtyp",board.treeType || "goalTree",auswahl);
    hinweis("Das Profil ergänzt die Knotenklassen und ordnet den Baum neu an.");
}

function standardklasse() {
    if (istNetz(board)) return profil(board.treeType).classes[0];
    return {id:"condition",numberRangeId:"nc"};
}

function kreise(id=standardklasse().numberRangeId) {
    dialog("Nummernkreise",daten=>sende([{op:"setNumberRange",...daten}]));
    const kreis = board.numberRanges.find(k=>k.id===id) || {};
    zeile("","Bearbeiten",id,[["","Neu"],...board.numberRanges.map(k=>[k.id,k.prefix])]).onchange = e=>kreise(e.target.value);
    zeile("id","Kreis-ID",id).readOnly = !!id;
    zeile("prefix","Kürzel",kreis.prefix);
    const {separator=" ",start=1} = kreis;
    zeile("separator","Trennzeichen",separator);
    zeile("digits","Mindeststellen",kreis.digits || 2,"number");
    zeile("start","Start",start,"number");
    zeile("step","Schrittweite",kreis.step || 1,"number");
    if (id) hinweis(`Nächste freie Nummer: ${naechsteNummer(board,kreis)}`);
}

function klassen(id=standardklasse().id) {
    dialog("Klassen",daten=>sende([{op:"setClass",...daten}]));
    const art = board.classes.find(k=>k.id===id) || {};
    zeile("","Bearbeiten",id,[["","Neu"],...board.classes.map(k=>[k.id,k.name])]).onchange = e=>klassen(e.target.value);
    zeile("id","Klassen-ID",id).readOnly = !!id;
    zeile("name","Name",art.name);
    zeile("color","Kopffarbe",art.color || "#c1d9ff","color");
    zeile("numberRangeId","Nummernkreis",art.numberRangeId,board.numberRanges.map(k=>[k.id,k.prefix]));
    zeile("symbol","Symbol",art.symbol);
    zeile("showHeader","Kopfzeile",art.showHeader!==false,"checkbox");
}

function kennung() {
    dialog("Klasse und Nummer",({number,...kennung})=>{
        let nummer = {number:"auto"};
        if (number!=="") nummer = liesNummer(number);
        sende([{op:"update",id:teil.id,...kennung,...nummer}]);
    });
    const artDomElement = zeile("classId","Klasse",teil.classId || standardklasse().id,board.classes.map(k=>[k.id,k.name]));
    const kreisDomElement = zeile("numberRangeId","Nummernkreis",teil.numberRangeId || standardklasse().numberRangeId,board.numberRanges.map(k=>[k.id,k.prefix]));
    const nummerDomElement = zeile("number","Manuell (leer: Auto)",nummerntext(teil));
    nummerDomElement.autocapitalize = "off";
    nummerDomElement.spellcheck = false;
    const vorschauDomElement = hinweis("");
    function vorschau() {
        const kreis = board.numberRanges.find(k=>k.id===kreisDomElement.value);
        const nummer = naechsteNummer(board,kreis);
        const kennung = kreis.prefix+kreis.separator+nummerntext({number:nummer},kreis.digits);
        vorschauDomElement.textContent = `Automatisch: ${kennung} · Manuell z. B. ${nummer}a`;
    }
    artDomElement.onchange = ()=>{
        kreisDomElement.value = board.classes.find(k=>k.id===artDomElement.value).numberRangeId;
        kreisDomElement.onchange();
    };
    kreisDomElement.onchange = ()=>{nummerDomElement.value = "";vorschau();};
    vorschau();
}

function anmerkung(id) {
    const alt = board.annotations?.find(a=>a.id===id);
    const targetId = alt?.targetId || teil.id;
    dialog("Anmerkung",daten=>{
        const operations = [];
        if (daten.neu) {
            daten.footnoteId = neueId();
            operations.push({op:"addFootnote",id:daten.footnoteId,text:daten.neu});
        }
        delete daten.neu;
        let op = "addAnnotation";
        if (alt) op = "update";
        operations.push({op,id:id || neueId(),targetId,...daten});
        sende(operations);
    });
    for (const a of board.annotations || []) {
        if (a.targetId===targetId && a!==alt) taste("Bearbeiten: "+(a.text || a.type || "Fußnote"),()=>anmerkung(a.id));
    }
    zeile("type","Art",alt?.type || "text",[["text","Text"],["traffic","Ampel"],["symbol","Symbol"]]);
    zeile("text","Text / Symbol",alt?.text);
    const artDomElement = feld("formular").elements.namedItem("type");
    const wertDomElement = zeile("value","Farbe / Symbol",alt?.value,[]);
    artDomElement.onchange = ()=>{
        let optionen = [["red","Rot"],["yellow","Gelb"],["green","Grün"]];
        if (artDomElement.value==="symbol") optionen = [["check","Haken"],["question","Fragezeichen"],["warning","Warnzeichen"]];
        wertDomElement.replaceChildren(...optionen.map(([wert,text])=>new Option(text,wert,false,alt?.value===wert)));
        wertDomElement.parentElement.hidden = artDomElement.value==="text";
    };
    artDomElement.onchange();
    zeile("anchor","Seite",alt?.anchor,[["","Automatisch"],["top","Oben"],["right","Rechts"],["bottom","Unten"],["left","Links"]]);
    const {position=.5} = alt || {};
    const ortDomElement = zeile("position","Pfeilposition (0–1)",position,"number");
    ortDomElement.step = ".01";
    ortDomElement.min = 0;
    ortDomElement.max = 1;
    zeile("dx","Versatz X",alt?.dx || 0,"number");
    zeile("dy","Versatz Y",alt?.dy || 0,"number");
    zeile("footnoteId","Fußnote",alt?.footnoteId,[["","Keine"],...(board.footnotes || []).map(f=>[f.id,f.text])]);
    zeile("neu","Neue Fußnote","");
    if (alt) taste("Anmerkung entfernen",()=>sende([{op:"remove",id}]));
}

function noten() {
    dialog("Fußnoten");
    if (!board.footnotes?.length) hinweis("Über „Anmerkung“ eine Fußnote anlegen.");
    for (const [i,f] of (board.footnotes || []).entries()) {
        hinweis("*".repeat(i+1)+" "+f.text);
        taste("Fußnote bearbeiten",()=>{
            dialog("Fußnote bearbeiten",({text})=>sende([{op:"update",id:f.id,text}]));
            zeile("text","Erläuterung",f.text);
        });
        for (const a of board.annotations.filter(a=>a.footnoteId===f.id)) {
            taste("Zur Stelle: "+a.targetId,()=>{
                feld("dialog").close();
                kontext.zeige(a.targetId);
            });
        }
    }
}

function logik(id) {
    const gruppe = board.logicGroups?.find(g=>g.id===id || (!id && g.edgeIds.includes(teil.id)));
    dialog("Logische Pfeilgruppe",({operator})=>{
        let op = "addLogicGroup";
        if (gruppe) op = "update";
        sende([{op,id:gruppe?.id || neueId(),operator,edgeIds:gruppe?.edgeIds || auswahl}]);
    });
    hinweis("Mit Umschalt + Klick mindestens zwei Pfeile zum selben Ziel auswählen.");
    zeile("operator","Verknüpfung",gruppe?.operator,[["and","UND"],["or","ODER"]]);
    if (gruppe) taste("Gruppe auflösen",()=>sende([{op:"remove",id:gruppe.id}]));
}

function layout() {
    dialog("Anordnen",daten=>{
        const {columns,align,levelGap} = daten;
        const werte = achse=>Object.fromEntries(Object.keys(masse.x).map(name=>[name,daten[achse+name]]));
        const abstand = {op:"setSpacing",x:werte("x"),y:werte("y"),levelGap,align};
        if (istNetz(board)) return sende([abstand]);
        const layout = {op:"relayout",columns};
        if (!columns) {
            layout.compactWidth = false;
            if (daten.kompakt) layout.compactWidth = board.compactWidth || Math.max(320,Math.min(4000,innerWidth-64));
        }
        sende([abstand,layout]);
    });
    const masse = abstaende(board);
    for (const achse of ["x","y"]) {
        for (const [name,text] of Object.entries({sameGroup:"Geschwister",betweenGroups:"Minigruppen",betweenBranches:"Zweige"}))
            zeile(achse+name,text+" "+achse.toUpperCase(),masse[achse][name],"number");
    }
    zeile("levelGap","Ebenenabstand",masse.step,"number");
    if (istNetz(board)) {
        hinweis("Knoten und Gruppen werden automatisch nach Darstellungsprofil angeordnet.");
        return;
    }
    zeile("align","Ebenen bündig",!!board.align,"checkbox");
    const kompaktDomElement = zeile("kompakt","Kompakt · Teilbäume staffeln",!!board.compactWidth,"checkbox");
    const spaltenDomElement = zeile("columns","Ziel links",!!board.columns,"checkbox");
    kompaktDomElement.disabled = spaltenDomElement.checked;
    spaltenDomElement.onchange = ()=>{kompaktDomElement.disabled = spaltenDomElement.checked;};
    hinweis("„Ebenen bündig“ hält Geschwister in einer Reihe. „Kompakt“ darf ganze Teilbäume staffeln und pausiert bei „Ziel links“.");
}

function spannung(id) {
    const gruppen = board.tensionGroups || vorschlagGruppen(board);
    const gruppe = gruppen.find(g=>g.id===id);
    dialog("Spannungsgruppen",daten=>{
        const nodeIds = board.nodes.filter((box,i)=>daten["k"+i]).map(box=>box.id);
        const edgeIds = board.edges.filter((k,i)=>daten["p"+i]).map(k=>k.id);
        let op = "addTensionGroup";
        if (board.tensionGroups?.some(g=>g.id===id)) op = "update";
        sende([{op,id:id || neueId(),strength:daten.strength,nodeIds,edgeIds}]);
    });
    zeile("","Gruppe",id || "",[["","Neue Gruppe"],...gruppen.map(g=>[g.id,g.id])]).onchange = e=>spannung(e.target.value);
    zeile("strength","Bindung",gruppe?.strength || "medium",[["weak","Schwach"],["medium","Mittel"],["strong","Stark"]]);
    for (const [i,box] of board.nodes.entries()) zeile("k"+i,box.label || box.text,gruppe?.nodeIds.includes(box.id) || auswahl.includes(box.id),"checkbox");
    for (const [i,k] of board.edges.entries()) zeile("p"+i,k.text || k.id,gruppe?.edgeIds?.includes(k.id),"checkbox");
    if (board.tensionGroups?.some(g=>g.id===id)) taste("Auflösen",()=>sende([{op:"remove",id}]));
}

async function pruefen() {
    dialog("Layout prüfen");
    const meldungDomElement = hinweis("Prüfung läuft …");
    try {
        const antwort = await fetch("/api/review",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(kontext.lesen().board)});
        const bericht = await antwort.json();
        if (!antwort.ok) throw Error(bericht.error);
        meldungDomElement.textContent = `${bericht.errors} Fehler · ${bericht.warnings} Hinweise · ${bericht.unresolved.length} ungelöst`;
        const arten = {spacing:"Abstand",alignment:"Flucht",overlap:"Überdeckung",edgeHit:"Pfeil durch Knoten",crossing:"Kreuzung",annotationHit:"Anmerkung"};
        for (const befund of bericht.issues) {
            let text = `${arten[befund.type] || befund.type}: ${befund.ids.join(" / ")}`;
            if (befund.bridge) text += " · Brücke";
            if (befund.target!==undefined) text += ` · Ist ${befund.actual}, Soll ${befund.target}`;
            if (befund.reason) text += " · "+befund.reason;
            taste(text,()=>{
                feld("dialog").close();
                kontext.zeige(befund.ids[0]);
            });
        }
    } catch (fehler) {meldungDomElement.textContent = fehler.message;}
}
