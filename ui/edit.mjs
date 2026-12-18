"use strict";
import {astLoeschen,eindeutigeEltern,vorgabeKlasse} from "./board/ast.mjs";
import {klassenangebot,nummernvorgabe,naechsteNummer,editKennung,liesNummer,nummerntext} from "./board/klassen.mjs";
import {istZielbaum} from "./board/profile.mjs";
import {istErgaenzung} from "./platz.mjs";
import {neueId} from "./browser.mjs";
import {waehleLoesung} from "./panel.mjs";
import {beschreibung} from "./markdown.mjs";
import {zuordnung} from "./tags.mjs";
import {bindeLayerwahl,zeigeLayermenue} from "./layer.mjs";

const feld = id=>document.getElementById(id);
const menueDomElement = feld("knotenmenue");
const loesungstasteDomElement = feld("loesungHinzufuegen");
const untermenueDomElement = feld("loesungsmenue");
const dialogDomElement = feld("knotenDialog");
let zugriff;

export function bindeKnotenaktionen(kontext) {
    zugriff = kontext;
    const zeichnungDomElement = feld("zeichnung");
    zeichnungDomElement.addEventListener("click",ereignis=>{
        const tasteDomElement = ereignis.target.closest("[data-aktion]");
        if (tasteDomElement) knotenaktion(tasteDomElement.dataset.aktion,tasteDomElement.dataset.ziel);
    });
    zeichnungDomElement.addEventListener("keydown",tastatur);
    zeichnungDomElement.addEventListener("contextmenu",zeigeMenue);
    // Ein Rechtsklick kann das Menü schon vor dem Loslassen öffnen.
    document.addEventListener("pointerdown",schliesseBeiVerlassen,true);
    document.addEventListener("focusin",schliesseBeiVerlassen);
    menueDomElement.oncontextmenu = ereignis=>ereignis.preventDefault();
    feld("knotenAbbrechen").onclick = ()=>dialogDomElement.close();
    dialogDomElement.oncancel = ereignis=>{
        if (dialogDomElement.inert) ereignis.preventDefault();
    };
    dialogDomElement.onkeydown = ereignis=>{
        if (ereignis.key!=="Enter" || ereignis.shiftKey || ereignis.isComposing) return;
        if (ereignis.target!==feld("knotenText") && !ereignis.ctrlKey && !ereignis.metaKey) return;
        ereignis.preventDefault();
        ereignis.stopPropagation();
        if (!ereignis.repeat) feld("knotenFormular").requestSubmit();
    };
}

function tastatur(ereignis) {
    if (!zugriff.lesen() || ereignis.ctrlKey || ereignis.metaKey || ereignis.altKey || ereignis.isComposing) return;
    const {id,ziel,aktion} = ereignis.target.dataset;
    let befehl;
    if (aktion && ["Enter"," "].includes(ereignis.key)) befehl = aktion;
    if (ereignis.target.hasAttribute("data-knoten")) {
        const kuerzel = {e:"bearbeiten",c:"kind",n:"nachbar",delete:"loeschen"};
        befehl = kuerzel[ereignis.key.toLowerCase()];
    }
    if (!befehl) return;
    ereignis.preventDefault();
    if (!ereignis.repeat) knotenaktion(befehl,id || ziel);
}

function zeigeMenue(ereignis) {
    const knotenDomElement = ereignis.target.closest("[data-knoten]");
    if (!knotenDomElement) return;
    if (menueDomElement.matches(":popover-open")) menueDomElement.hidePopover();
    if (feld("api").matches(":popover-open")) feld("api").hidePopover();
    knotenDomElement.focus({preventScroll:true});
    const id = knotenDomElement.dataset.id;
    zeigeMenuegruppen(id,zugriff.lesen(),zugriff.faltzustand(id));
    const ersteTasteDomElement = menuetasten()[0];
    if (!ersteTasteDomElement) return;
    ereignis.preventDefault();
    menueDomElement.onbeforetoggle = ereignis=>{
        knotenDomElement.classList.toggle("menueziel",ereignis.newState==="open");
    };
    menueDomElement.onkeydown = ereignis=>{
        if (ereignis.key!=="Escape") return navigiereMenue(ereignis);
        ereignis.preventDefault();
        ereignis.stopPropagation();
        if (!untermenueDomElement.hidden) return klappeLoesungsmenue(false);
        zurueckZumKnoten();
    };
    menueDomElement.onclick = ereignis=>{
        if (ereignis.button!==0) return;
        const tasteDomElement = ereignis.target.closest("button");
        if (!tasteDomElement) return;
        if (tasteDomElement===loesungstasteDomElement) return klappeLoesungsmenue(untermenueDomElement.hidden);
        zurueckZumKnoten();
        knotenaktion(tasteDomElement.dataset.aktion,id);
    };
    positioniereMenue(ereignis);
    menueDomElement.showPopover();
    menueDomElement.scrollTop = 0;
    ersteTasteDomElement.focus({preventScroll:true});

    function zurueckZumKnoten() {
        menueDomElement.hidePopover();
        knotenDomElement.focus({preventScroll:true});
    }
}

function schliesseBeiVerlassen(ereignis) {
    if (menueDomElement.matches(":popover-open") && !menueDomElement.contains(ereignis.target)) menueDomElement.hidePopover();
}

function zeigeMenuegruppen(id,board,{faltbar,eingeklappt}) {
    untermenueDomElement.hidden = true;
    loesungstasteDomElement.setAttribute("aria-expanded","false");
    feld("astansicht").hidden = !faltbar;
    const klappenDomElement = menueDomElement.querySelector("[data-aktion=klappen]");
    klappenDomElement.setAttribute("aria-expanded",String(!eingeklappt));
    let aktion = "Ast einklappen";
    if (eingeklappt) aktion = "Ast ausklappen";
    klappenDomElement.querySelector("span").textContent = aktion;
    for (const gruppeDomElement of menueDomElement.querySelectorAll(".editgruppe")) gruppeDomElement.hidden = !board;
    const {layer} = zugriff;
    zeigeLayermenue(layer,id);
    if (!board) return;
    const box = board.nodes.find(n=>n.id===id);
    menueDomElement.querySelector("[data-aktion=nachbar]").hidden = id===layer.id || !eindeutigeEltern(board).has(id);
    menueDomElement.querySelector("[data-aktion=loeschen]").hidden = id===layer.id || layer.eltern.has(id);
    loesungstasteDomElement.hidden = !istErgaenzung(box) && !istZielbaum(board);
}

function klappeLoesungsmenue(oeffnen) {
    untermenueDomElement.hidden = !oeffnen;
    loesungstasteDomElement.setAttribute("aria-expanded",String(oeffnen));
    if (oeffnen) untermenueDomElement.querySelector("button").focus();
    else loesungstasteDomElement.focus();
}

function positioniereMenue({clientX,clientY}) {
    menueDomElement.style.setProperty("--klick-x",clientX+"px");
    menueDomElement.style.setProperty("--klick-y",clientY+"px");
}

function menuetasten() {
    return [...menueDomElement.querySelectorAll("button:enabled")].filter(tasteDomElement=>!tasteDomElement.closest("[hidden]"));
}

function navigiereMenue(ereignis) {
    if (ereignis.key==="ArrowRight" && ereignis.target===loesungstasteDomElement) {
        ereignis.preventDefault();
        return klappeLoesungsmenue(true);
    }
    if (ereignis.key==="ArrowLeft" && !untermenueDomElement.hidden) {
        ereignis.preventDefault();
        return klappeLoesungsmenue(false);
    }
    if (!["ArrowUp","ArrowDown","Home","End"].includes(ereignis.key)) return;
    ereignis.preventDefault();
    const tasten = menuetasten();
    if (ereignis.key==="Home") return tasten[0].focus();
    if (ereignis.key==="End") return tasten.at(-1).focus();
    let schritt = 1;
    if (ereignis.key==="ArrowUp") schritt = -1;
    tasten[(tasten.indexOf(ereignis.target)+schritt+tasten.length)%tasten.length].focus();
}

export function knotenaktion(aktion,id) {
    if (aktion==="klappen") return zugriff.klappeAst(id);
    if (aktion.startsWith("layer")) return zugriff.layeraktion(aktion,id);
    const board = zugriff.lesen();
    if (!board) return;
    const box = board.nodes.find(n=>n.id===id);
    if (!box && aktion!=="anfang") return;
    if (aktion==="verknuepfen") return verknuepfeLoesung(board,box);
    if (aktion==="loeschen") {
        if (id===zugriff.layer.id || zugriff.layer.eltern.has(id)) {
            zugriff.fehler("Die Layer-Wurzel ist geschützt. Zuerst den Layer verlassen oder auflösen.");
            return;
        }
        try {
            const {operations,elternId} = astLoeschen(board,id);
            const {layer} = zugriff;
            const fokus = layer.teil.nodes.some(n=>n.id===elternId) ? elternId : layer.id;
            uebernehme(operations,id,fokus);
        } catch (fehler) {
            zugriff.fehler(fehler.message);
        }
        return;
    }
    let eltern = box;
    if (aktion==="nachbar" || aktion==="bearbeiten") {
        const elternId = eindeutigeEltern(board).get(id);
        eltern = board.nodes.find(n=>n.id===elternId);
    }
    if (aktion==="nachbar" && (!eltern || id===zugriff.layer.id)) return;
    oeffneDialog(aktion,board,box,eltern);
}

function verknuepfeLoesung(board,box) {
    waehleLoesung(board,box,(id,suchdialogDomElement)=>{
        if (board!==zugriff.lesen()) throw Error("Board geändert. Dialog neu öffnen.");
        const bezug = {op:"addEdge",id:neueId(),from:id,to:box.id,role:"reference"};
        uebernehme([bezug],box.id,id,suchdialogDomElement);
    });
}

function oeffneDialog(aktion,board,box,eltern) {
    const titel = {anfang:"Erste Aussage erstellen",bearbeiten:"Knoten bearbeiten",kind:"Kind hinzufügen",
        nachbar:"Nachbarn hinzufügen",loesung:"Neue Lösung"};
    feld("knotenTitel").textContent = titel[aktion];
    feld("knotenFehler").textContent = "";
    feld("knotenBezug").textContent = "";
    const textDomElement = feld("knotenText");
    textDomElement.value = "";
    if (aktion==="bearbeiten") {
        feld("knotenBezug").textContent = box.label || "";
        textDomElement.value = box.text;
    } else if (box) feld("knotenBezug").textContent = [box.label,box.text].filter(Boolean).join(" · ");
    const leseKennung = bindeKennung(board,aktion,box,eltern);
    const leseLayer = bindeLayerwahl(board,aktion==="bearbeiten" && box);
    const original = aktion==="bearbeiten" ? box : {};
    textDomElement.required = aktion!=="bearbeiten" || !!box.text;
    const leseBeschreibung = beschreibung(feld("knotenBeschreibung"),original.description);
    const leseTags = zuordnung(board,original);
    feld("knotenFormular").onsubmit = async ereignis=>{
        ereignis.preventDefault();
        if (dialogDomElement.inert) return;
        try {
            if (board!==zugriff.lesen()) throw Error("Board geändert. Dialog neu öffnen.");
            const unveraendert = original.text?.replace(/\r\n?/g,"\n")===textDomElement.value;
            const text = unveraendert ? original.text : textDomElement.value.trim();
            if (!text && !unveraendert) throw Error("Bitte einen Text eingeben.");
            const {operations,fokus} = aenderung(aktion,board,box,eltern,text,leseKennung());
            if (aktion!=="bearbeiten") operations[0].layerParentId = zugriff.layer.id;
            else {
                const layerParentId = leseLayer();
                if (layerParentId!==undefined && layerParentId!==(box.layerParentId ?? null)) operations[0].layerParentId = layerParentId;
            }
            const description = leseBeschreibung();
            if (description!==(original.description ?? "")) operations[0].description = description;
            const tagIds = leseTags();
            if (JSON.stringify(tagIds)!==JSON.stringify(original.tagIds ?? [])) operations[0].tagIds = tagIds;
            dialogDomElement.inert = true;
            await zugriff.speichern(board,operations,{vorher:box?.id,nachher:fokus});
            dialogDomElement.close();
            zugriff.zentriere(fokus);
        } catch (fehler) {
            feld("knotenFehler").textContent = fehler.message;
        } finally {
            dialogDomElement.inert = false;
        }
    };
    dialogDomElement.showModal();
    dialogDomElement.scrollTop = 0;
    textDomElement.select();
}

function bindeKennung(board,aktion,box,eltern) {
    const angebot = klassenangebot(board);
    const klasseDomElement = feld("knotenKlasse");
    const kreisDomElement = feld("knotenKreis");
    const nummerDomElement = feld("knotenNummer");
    const start = anfangsklasse(board,aktion,box,eltern);
    klasseDomElement.replaceChildren();
    if (!start) klasseDomElement.add(new Option("Ohne Typ",""));
    for (const {id,name} of angebot.classes) {
        if (eltern && istErgaenzung(eltern)) {
            if (!istErgaenzung({classId:id})) continue;
        } else if (aktion!=="bearbeiten" && istErgaenzung({classId:id}) && id!==start) continue;
        klasseDomElement.add(new Option(name,id));
    }
    klasseDomElement.value = start;
    klasseDomElement.disabled = aktion==="loesung";
    kreisDomElement.replaceChildren(...angebot.numberRanges.map(k=>new Option(k.prefix,k.id)));
    let manuell;
    klasseDomElement.onchange = waehleStandardkreis;
    kreisDomElement.onchange = ()=>zeigeVorschlag(kreisDomElement.value);
    nummerDomElement.oninput = ()=>{
        manuell = nummerDomElement.value!=="";
        feld("knotenFehler").textContent = "";
    };
    waehleStandardkreis();
    return ()=>{
        const kennung = {classId:klasseDomElement.value,numberRangeId:kreisDomElement.value};
        if (manuell) Object.assign(kennung,liesNummer(nummerDomElement.value));
        return kennung;
    };

    function waehleStandardkreis() {
        let kreis;
        if (aktion==="bearbeiten" && klasseDomElement.value===box.classId) kreis = box.numberRangeId;
        zeigeVorschlag(kreis);
    }

    function zeigeVorschlag(numberRangeId) {
        feld("knotenFehler").textContent = "";
        const classId = klasseDomElement.value;
        kreisDomElement.disabled = nummerDomElement.disabled = !classId;
        if (!classId) {
            manuell = false;
            kreisDomElement.value = nummerDomElement.value = nummerDomElement.placeholder = "";
            feld("knotenVorschlag").textContent = "";
            return;
        }
        const {kreis,ab} = nummernvorgabe(angebot,classId,numberRangeId,eltern);
        kreisDomElement.value = kreis.id;
        manuell = aktion==="bearbeiten" && box.numberRangeId===kreis.id;
        nummerDomElement.value = nummerDomElement.placeholder = "";
        if (manuell) nummerDomElement.value = nummerntext(box);
        try {
            const nummer = naechsteNummer(board,kreis,ab);
            nummerDomElement.placeholder = nummer;
            if (!manuell) nummerDomElement.value = nummer;
            feld("knotenVorschlag").textContent = `Automatisch bei leerem Feld: ${nummer} · Manuell z. B. ${nummer}a`;
        } catch (fehler) {
            feld("knotenVorschlag").textContent = fehler.message;
        }
    }
}

function anfangsklasse(board,aktion,box,eltern) {
    if (aktion==="bearbeiten" || aktion==="nachbar") return box.classId || "";
    if (aktion==="loesung") return "solution";
    return vorgabeKlasse(board,eltern);
}

function aenderung(aktion,board,box,eltern,text,eingabe) {
    if (aktion==="bearbeiten") {
        const kennung = editKennung(board,eingabe,eltern,box);
        return {operations:[{op:"update",id:box.id,text,...kennung}],fokus:box.id};
    }
    const id = neueId();
    if (aktion==="anfang") {
        const kennung = editKennung(board,eingabe);
        return {operations:[{op:"addNode",id,text,...kennung}],fokus:id};
    }
    const daten = {id,edgeId:neueId(),text};
    if (eingabe.classId) Object.assign(daten,eingabe);
    if (aktion==="nachbar") return {operations:[{op:"addSibling",siblingId:box.id,...daten}],fokus:id};
    return {operations:[{op:"addChild",parentId:box.id,...daten}],fokus:id};
}

function uebernehme(operations,vorher,nachher,abschlussDomElement=dialogDomElement) {
    zugriff.anwenden(operations,{vorher,nachher});
    abschlussDomElement.close();
    zugriff.zentriere(nachher);
}
