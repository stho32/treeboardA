"use strict";
import {auswertung,kategorien,notenAenderung,offen,pruefstaende,schwere,statusnamen} from "./board/ebenen.mjs";
import {findeKnoten} from "./board/klassen.mjs";
import {istZielbaum} from "./board/profile.mjs";
import {neueId} from "./browser.mjs";

const feld = id=>document.getElementById(id);
const inhaltDomElement = feld("ebeneninhalt");
const moduswahl = [...feld("arbeitsmodus").querySelectorAll("input")];
let gewaehlterModus = "normal";
let register = "annotation";
let ziel;
let befundId;
let bewertungskontext;
let filter = "offen";
let zeichneNeu;
let fokussiere;

export function bindePanel(aktualisiere,fokussiereZiel,weiterNachBewertung) {
    zeichneNeu = aktualisiere;
    fokussiere = fokussiereZiel;
    bindeBewertung(weiterNachBewertung);
    for (const wahlDomElement of moduswahl) {
        const kuerzelDomElement = text("kbd",wahlDomElement.getAttribute("aria-keyshortcuts"),wahlDomElement.labels[0]);
        kuerzelDomElement.setAttribute("aria-hidden","true");
        wahlDomElement.onchange = ()=>wechsleModus(wahlDomElement.value);
    }
    feld("detailsZu").onclick = ()=>feld("ebenen").close();
    feld("ebenen").onclose = ()=>feld("hauptmenue").focus();
    for (const tasteDomElement of document.querySelectorAll("[data-register]"))
        tasteDomElement.onclick = ()=>{
            feld("api").hidePopover();
            oeffne(tasteDomElement.dataset.register);
        };
    feld("zeichnung").addEventListener("click",aktiviereMarke);
    feld("zeichnung").addEventListener("keydown",ereignis=>{
        if (["Enter"," "].includes(ereignis.key)) aktiviereMarke(ereignis);
    });
}

export function waehleModusPerTaste(ereignis) {
    if (ereignis.ctrlKey || ereignis.metaKey || ereignis.shiftKey || ereignis.isComposing || ereignis.getModifierState("AltGraph")) return;
    if (ereignis.target.closest("input:not([type=radio],[type=checkbox]),textarea,select,[contenteditable]")) return;
    const kuerzel = "Alt+"+ereignis.key.toUpperCase();
    const wahlDomElement = moduswahl.find(eingabeDomElement=>eingabeDomElement.getAttribute("aria-keyshortcuts")===kuerzel);
    if (!wahlDomElement || wahlDomElement.disabled) return;
    ereignis.preventDefault();
    if (!ereignis.repeat) wechsleModus(wahlDomElement.value);
}

function wechsleModus(neuerModus) {
    if (gewaehlterModus===neuerModus) return;
    gewaehlterModus = neuerModus;
    zeichneNeu();
}

function zeigeModuswahl(modus,vorschau,stand) {
    for (const wahlDomElement of moduswahl) {
        wahlDomElement.disabled = vorschau || (wahlDomElement.value==="lagebild" && !stand);
        wahlDomElement.checked = wahlDomElement.value===modus;
    }
    const zielhinweis = "Strg/Cmd oder Umschalt + Klick: auswählen · Ohne Auswahl und Knotenfokus zählt der Knoten unter der Maus.";
    feld("pruefmodus").labels[0].title = `1: geprüft · 2: mit KI klären · 0 oder 3: nicht geprüft · Klick oder Enter: Hinweis · ${zielhinweis}`;
    const lagebildDomElement = feld("lagebild").labels[0];
    lagebildDomElement.title = "Mit dem Stift zuerst ein Lagebild anlegen.";
    if (stand) lagebildDomElement.title = `Ø: Durchschnitt · Blau: Noten fehlen · 1–6: Note · 0: zurücksetzen · Klick oder Enter: Details · ${zielhinweis}`;
}

function aktiviereMarke(ereignis) {
    const markeDomElement = ereignis.target.closest("[data-ebene]");
    if (!markeDomElement) return;
    ereignis.preventDefault();
    const {ebene,ziel:id} = markeDomElement.dataset;
    if (ebene==="lagebild" || ebene==="pruefmodus") return;
    oeffne(ebene,id);
}

function oeffne(ebene,id) {
    register = ebene;
    feld("ebenen").showModal();
    befundId = undefined;
    ziel = id;
    zeichneNeu();
    inhaltDomElement.scrollTop = 0;
    inhaltDomElement.querySelector("input:enabled")?.focus();
}

export function waehleRegister(ebene) {
    ziel = befundId = undefined;
    feld("ebenen").close();
    gewaehlterModus = "normal";
    if (ebene!=="lagebild" && ebene!=="pruefmodus") return;
    gewaehlterModus = register = ebene;
}

export function ebenenansicht(board) {
    const verfuegbar = istZielbaum(board);
    let stand;
    if (verfuegbar) stand = board.assessments?.[0];
    // Bei /#lagebild kann der erste Stichtag erst per Live-Änderung eintreffen.
    let modus = gewaehlterModus;
    if (modus==="lagebild" && !stand) modus = "normal";
    const gruende = new Map();
    let eintraege = [];
    if (modus==="lagebild") eintraege = stand.entries;
    if (modus==="pruefmodus") eintraege = board.checks || [];
    for (const e of eintraege) if (e.note?.trim()) gruende.set(e.targetId,e.note.trim());
    return {stand,gruende,verfuegbar,modus};
}

export function zeigeEbenen(board,bild,vorschau,{stand,verfuegbar:mitLagebild,modus}) {
    feld("ebenenleiste").hidden = !mitLagebild;
    if (!mitLagebild) {
        if (gewaehlterModus==="lagebild") gewaehlterModus = "normal";
        if (modus!=="pruefmodus") feld("bewertung").close();
        if (register==="lagebild") feld("ebenen").close();
    }
    const titelDomElement = feld("lagetitel");
    titelDomElement.hidden = modus!=="lagebild";
    titelDomElement.textContent = "";
    if (!titelDomElement.hidden) {
        bild.lagetitel = stichtag(stand);
        titelDomElement.textContent = bild.lagetitel;
    }
    zeigeModuswahl(modus,vorschau,stand);
    const anlegen = mitLagebild && !vorschau && board.nodes.length>0;
    if (!stand && !anlegen) feld("ebenen").close();
    feld("ebenenleiste").querySelector("button").disabled = !stand && !anlegen;
    bewertungskontext = undefined;
    feld("prueftitel").hidden = modus!=="pruefmodus";
    bild.modus = modus;
    bild.editieren = modus==="edit" && !vorschau;
    if (!feld("ebenen").open && (modus==="normal" || modus==="edit")) return;
    if (modus==="lagebild" && !vorschau) bild.bewerten = modus;
    let werte;
    if (modus!=="pruefmodus" || register==="validierung") werte = auswertung(board,stand);
    if (bild.bewerten) bewertungskontext = {board,werte,stand};
    if (feld("ebenen").open) {
        inhaltDomElement.replaceChildren();
        if (register==="annotation") notizen(board);
        else if (register==="validierung") pruefung(board,werte,vorschau);
        else if (!stand) erstesLagebild(board);
        else lagebild(board,stand,vorschau);
    }
    if (modus==="pruefmodus") return zeigePruefstand(board,bild,vorschau);
    return markierungen(board,bild,werte);
}

function zeigePruefstand(board,bild,vorschau) {
    const werte = pruefstaende(board);
    const alle = [...werte.values()];
    const geprueft = alle.filter(e=>e.status==="checked").length;
    const gelb = alle.filter(e=>e.status==="discuss").length;
    feld("prueftitel").textContent = `Prüfmodus · ${geprueft} von ${alle.length} geprüft · ${gelb} zur Klärung`;
    if (!vorschau) {
        bild.bewerten = bild.modus;
        bewertungskontext = {board,werte};
    }
    return new Map(bild.nodes.map(({id})=>[id,[ampelmarke(werte.get(id))]]));
}

function text(tag,inhalt,elternDomElement=inhaltDomElement) {
    const teilDomElement = document.createElement(tag);
    teilDomElement.textContent = inhalt;
    elternDomElement.append(teilDomElement);
    return teilDomElement;
}

function taste(titel,aktion,elternDomElement) {
    const tasteDomElement = text("button",titel,elternDomElement);
    tasteDomElement.type = "button";
    tasteDomElement.onclick = aktion;
    return tasteDomElement;
}

function auswahl(id,titel,optionen,wert,aktion,elternDomElement) {
    const listeDomElement = text("select","",text("label",titel,elternDomElement));
    listeDomElement.id = id;
    for (const [schluessel,name] of optionen) listeDomElement.add(new Option(name,schluessel));
    listeDomElement.value = wert;
    listeDomElement.onchange = ()=>aktion(listeDomElement.value);
}

function bezeichnung(board,id) {
    const kante = board.edges.find(k=>k.id===id);
    if (kante) return `${kante.from} → ${kante.to}`;
    return id;
}

function springe(id) {
    ziel = id;
    fokussiere(id);
    inhaltDomElement.scrollTop = 0;
}

let loesungsauswahl;

export function bindeSuche(leseKnoten,zeigeKnoten) {
    const dialogDomElement = feld("knotensuche");
    const eingabeDomElement = feld("suchbegriff");
    feld("suchen").onclick = ()=>{
        const menueDomElement = feld("api");
        if (menueDomElement.matches(":popover-open")) menueDomElement.hidePopover();
        oeffneSuche(leseKnoten(),"Knoten suchen","ID, Kennung oder Text");
        eingabeDomElement.select();
    };
    dialogDomElement.onclose = ()=>{
        if (!loesungsauswahl) return;
        const {ziel,vorherigerBegriff} = loesungsauswahl;
        loesungsauswahl = undefined;
        eingabeDomElement.value = vorherigerBegriff;
        // Nach einer Live-Änderung existiert das beim Öffnen fokussierte SVG-Element nicht mehr.
        if (document.activeElement===document.body || dialogDomElement.contains(document.activeElement))
            feld("zeichnung").querySelector(`[data-knoten][data-id="${CSS.escape(ziel)}"]`)?.focus({preventScroll:true});
    };
    feld("sucheZu").onclick = feld("sucheAbbrechen").onclick = ()=>dialogDomElement.close();
    eingabeDomElement.oninput = ()=>aktualisiereSuche(leseKnoten());
    eingabeDomElement.onkeydown = navigiereTreffer;
    feld("suchtreffer").onclick = ereignis=>{
        const trefferDomElement = ereignis.target.closest("[role=option]:not([aria-disabled=true])");
        if (!trefferDomElement) return;
        const id = trefferDomElement.dataset.ziel;
        if (loesungsauswahl) {
            try {
                loesungsauswahl.verknuepfe(id,dialogDomElement);
            } catch (fehler) {
                feld("suchfehler").textContent = fehler.message;
            }
            return;
        }
        dialogDomElement.close();
        zeigeKnoten(id);
    };
}

export function waehleLoesung(board,box,verknuepfe) {
    const eingabeDomElement = feld("suchbegriff");
    const verbunden = new Set(board.edges.filter(k=>k.to===box.id).map(k=>k.from));
    const loesungen = board.nodes.filter(n=>n.classId==="solution");
    loesungsauswahl = {ziel:box.id,verbunden,loesungen,knoten:board.nodes,verknuepfe,vorherigerBegriff:eingabeDomElement.value};
    eingabeDomElement.value = "";
    feld("suchbezug").textContent = "Für: "+[box.label || box.id,box.text].filter(Boolean).join(" · ");
    oeffneSuche(board.nodes,"Bestehende Lösung auswählen","Lösung suchen …");
}

function oeffneSuche(knoten,titel,platzhalter) {
    feld("suchtitel").textContent = titel;
    feld("suchbegriff").placeholder = platzhalter;
    feld("suchbezug").hidden = feld("suchabschluss").hidden = !loesungsauswahl;
    feld("knotensuche").showModal();
    aktualisiereSuche(knoten);
}

export function aktualisiereSuche(knoten) {
    if (!feld("knotensuche").open) return;
    const fehlerDomElement = feld("suchfehler");
    if (loesungsauswahl && loesungsauswahl.knoten!==knoten) {
        fehlerDomElement.textContent = "Board geändert. Dialog neu öffnen.";
        return zeigeTreffer([],"");
    }
    fehlerDomElement.textContent = "";
    const begriff = feld("suchbegriff").value.trim();
    const angebot = loesungsauswahl?.loesungen || knoten;
    if (loesungsauswahl && !angebot.length) return zeigeTreffer([],"Keine Lösungen vorhanden");
    if (!begriff && !loesungsauswahl) return zeigeTreffer([],"Die Suche umfasst auch eingeklappte Äste.");
    let treffer = angebot;
    if (begriff) treffer = findeKnoten(angebot,begriff);
    if (!treffer.length) return zeigeTreffer([],"Keine Treffer");
    zeigeTreffer(treffer,`${treffer.length} Treffer`);
}

function zeigeTreffer(treffer,status) {
    const eingabeDomElement = feld("suchbegriff");
    const listeDomElement = feld("suchtreffer");
    feld("suchstatus").textContent = status;
    listeDomElement.replaceChildren(...treffer.map(trefferzeile));
    listeDomElement.scrollTop = 0;
    listeDomElement.hidden = !treffer.length;
    eingabeDomElement.setAttribute("aria-expanded",String(!listeDomElement.hidden));
    eingabeDomElement.removeAttribute("aria-activedescendant");
    const ersterDomElement = listeDomElement.querySelector("[role=option]:not([aria-disabled=true])");
    if (ersterDomElement) markiereTreffer(ersterDomElement);
}

function trefferzeile({id,label,text:aussage},index) {
    const zeileDomElement = document.createElement("li");
    zeileDomElement.id = `suchtreffer-${index}`;
    zeileDomElement.dataset.ziel = id;
    zeileDomElement.setAttribute("role","option");
    text("strong",label || id,zeileDomElement);
    if (label && label!==id) text("span",`ID: ${id}`,zeileDomElement);
    text("div",aussage,zeileDomElement);
    if (loesungsauswahl?.ziel===id || loesungsauswahl?.verbunden.has(id)) {
        zeileDomElement.setAttribute("aria-disabled","true");
        let grund = "Bereits verknüpft";
        if (loesungsauswahl.ziel===id) grund = "Dieser Knoten";
        text("small",grund,zeileDomElement);
    }
    return zeileDomElement;
}

function navigiereTreffer(ereignis) {
    if (ereignis.isComposing || !["Escape","Enter","ArrowUp","ArrowDown"].includes(ereignis.key)) return;
    ereignis.preventDefault();
    ereignis.stopPropagation();
    if (ereignis.key==="Escape") return feld("knotensuche").close();
    const aktivDomElement = feld("suchtreffer").querySelector("[aria-selected=true]");
    if (!aktivDomElement) return;
    if (ereignis.key==="Enter") return aktivDomElement.click();
    let richtung = "nextElementSibling";
    if (ereignis.key==="ArrowUp") richtung = "previousElementSibling";
    let zielDomElement = aktivDomElement[richtung];
    while (zielDomElement?.hasAttribute("aria-disabled")) zielDomElement = zielDomElement[richtung];
    if (zielDomElement) markiereTreffer(zielDomElement);
}

function markiereTreffer(zielDomElement) {
    feld("suchtreffer").querySelector("[aria-selected=true]")?.setAttribute("aria-selected","false");
    zielDomElement.setAttribute("aria-selected","true");
    feld("suchbegriff").setAttribute("aria-activedescendant",zielDomElement.id);
    zielDomElement.scrollIntoView({block:"nearest"});
}

function notizen(board) {
    if (ziel) taste("Alle Annotationen",()=>oeffne(register));
    for (const n of board.notes.filter(n=>!ziel || n.targetId===ziel)) {
        const karteDomElement = text("article","");
        taste(bezeichnung(board,n.targetId),()=>springe(n.targetId),karteDomElement);
        text("h3",kategorien[n.kind],karteDomElement);
        const stand = board.assessments?.find(s=>s.id===n.assessmentId);
        if (stand) text("p",stichtag(stand),karteDomElement);
        text("p",n.text,karteDomElement);
    }
}

function pruefung(board,werte,vorschau) {
    const alle = board.findings;
    const geprueft = new Set(alle.map(f=>f.targetId)).size;
    text("div",`${alle.filter(offen).length} offen · ${geprueft} von ${board.nodes.length+board.edges.length} Elementen geprüft`).className = "kennzahl";
    const ast = werte.get(ziel);
    if (ast) {
        text("p",`${bezeichnung(board,ziel)} · ${ast.geprueft}/${ast.umfang} geprüft · ${ast.offen.length} offen`);
        taste("Gesamter Baum",()=>oeffne(register));
    }
    auswahl("prueffilter","Status",[["offen","Offen"],["entschieden","Entschieden"],["passed","Ohne Einwand"],["alle","Alle"]],filter,wert=>{
        filter = wert;
        befundId = undefined;
        zeichneNeu();
    });
    let grundlage = alle;
    if (ast) grundlage = ast.alle;
    const liste = grundlage.filter(passtZumFilter);
    const aktuell = alle.find(f=>f.id===befundId);
    const weiterDomElement = taste("Nächster Befund",()=>{
        const index = liste.indexOf(aktuell);
        zeigeBefund(liste[(index+1)%liste.length]);
    });
    weiterDomElement.id = "naechsterBefund";
    weiterDomElement.disabled = !liste.length;
    if (aktuell) befundkarte(board,aktuell,vorschau);
    else if (ast && liste.length===1) befundkarte(board,liste[0],vorschau);
    for (const f of liste)
        taste(`${bezeichnung(board,f.targetId)} · ${schwere[f.severity]} · ${f.criterion}`,()=>zeigeBefund(f));
    if (!liste.length) text("p","Keine weiteren Befunde für diesen Filter.");
}

function passtZumFilter(f) {
    if (filter==="alle") return true;
    if (filter==="offen") return offen(f);
    if (filter==="passed") return f.status==="passed";
    return !offen(f) && f.status!=="passed";
}

function zeigeBefund(f) {
    befundId = f.id;
    fokussiere(f.targetId);
    inhaltDomElement.scrollTop = 0;
}

function befundkarte(board,f,vorschau) {
    const karteDomElement = text("article","");
    text("h3",`${bezeichnung(board,f.targetId)} · ${f.criterion}`,karteDomElement);
    text("strong",f.question,karteDomElement);
    if (f.counterexample) text("p","Gegenbeispiel: "+f.counterexample,karteDomElement);
    if (f.recommendation) text("p","Empfehlung: "+f.recommendation,karteDomElement);
    if (f.proposal) text("div","Vorschlag: "+f.proposal,karteDomElement).className = "vorschlagsbox";
    for (const h of f.history)
        text("p",`${new Date(h.date).toLocaleString("de-DE")} · ${statusnamen[h.status]} ${h.reason}`,karteDomElement);
    if (vorschau) return;
    let status = f.status;
    auswahl("entscheidung","Status",Object.entries(statusnamen),status,wert=>{status = wert;},karteDomElement);
    const grundDomElement = text("textarea","",karteDomElement);
    grundDomElement.id = "begruendung";
    grundDomElement.placeholder = "Begründung";
    const fehlerDomElement = text("div","",karteDomElement);
    taste("Entscheidung speichern",async ()=>{
        const operation = {op:"reviewFinding",id:f.id,status,reason:grundDomElement.value};
        try {
            const antwort = await fetch("/api/changes",{method:"POST",headers:{"Content-Type":"application/json"},
                body:JSON.stringify({baseRevision:board.revision,operations:[operation]})});
            if (!antwort.ok) throw Error((await antwort.json()).error);
        } catch (fehler) {
            fehlerDomElement.textContent = fehler.message;
        }
    },karteDomElement).id = "entscheiden";
}

function stichtag(stand) {
    return "Lagebild zum "+stand.date.split("-").reverse().join(".");
}

function datumsfeld(id,datum) {
    const tagDomElement = text("input","",text("label","Lagebild zum Stichtag"));
    tagDomElement.id = id;
    tagDomElement.type = "date";
    tagDomElement.required = true;
    tagDomElement.value = datum;
    return tagDomElement;
}

function erstesLagebild(board) {
    const tagDomElement = datumsfeld("neuerTag",new Date().toLocaleDateString("sv-SE"));
    speichertaste("anlegen","Lagebild anlegen",board.revision,()=>({
        op:"addAssessment",id:neueId(),date:tagDomElement.value,scale:"schulnoten",entries:[]
    }));
}

function lagebild(board,stand,vorschau) {
    const tagDomElement = datumsfeld("stichtag",stand.date);
    tagDomElement.disabled = vorschau;
    const speichernDomElement = speichertaste("datumSpeichern","Stichtag speichern",board.revision,()=>({
        op:"update",id:stand.id,date:tagDomElement.value
    }));
    speichernDomElement.hidden = true;
    tagDomElement.oninput = ()=>{
        speichernDomElement.hidden = tagDomElement.value===stand.date || !tagDomElement.validity.valid;
    };
    if (!vorschau) resetTaste(board,stand);
}

function resetTaste(board,stand) {
    const fehlerDomElement = text("div","");
    const resetDomElement = taste("Lagebild zurücksetzen",async ()=>{
        if (!confirm("Alle Noten und Begründungen löschen und den Stichtag auf heute setzen?")) return;
        resetDomElement.disabled = true;
        const heute = new Date().toLocaleDateString("sv-SE");
        try {
            await sendeAenderung(board.revision,{op:"update",id:stand.id,date:heute,entries:[],note:""});
        } catch (fehler) {
            fehlerDomElement.textContent = fehler.message;
            resetDomElement.disabled = false;
        }
    });
    resetDomElement.id = "lageReset";
}

function bindeBewertung(weiterNachBewertung) {
    const dialogDomElement = feld("bewertung");
    feld("bewertungAbbrechen").onclick = ()=>dialogDomElement.close();
    dialogDomElement.oncancel = ereignis=>{
        if (feld("wertSpeichern").disabled) ereignis.preventDefault();
    };
    dialogDomElement.onkeydown = ereignis=>{
        if (!(ereignis.ctrlKey || ereignis.metaKey)) return;
        if (!["Enter","ArrowLeft","ArrowRight","ArrowUp","ArrowDown"].includes(ereignis.key)) return;
        ereignis.preventDefault();
        if (ereignis.repeat || feld("wertSpeichern").disabled) return;
        dialogDomElement.dataset.richtung = ereignis.key;
        feld("wertSpeichern").click();
        delete dialogDomElement.dataset.richtung;
    };
    dialogDomElement.onclose = ()=>{
        feld("notenformular").onsubmit = null;
        feld("zeichnung").querySelector(".wirdBewertet")?.classList.remove("wirdBewertet");
        const {id,richtung,gespeichert} = dialogDomElement.rueckkehr;
        weiterNachBewertung(id,richtung,gespeichert);
    };
}

export function waehleBewertung(id) {
    if (!bewertungskontext || feld("bewertung").open) return;
    const {board,werte,stand} = bewertungskontext;
    feld("bewertung").rueckkehr = {id};
    const wert = werte.get(id);
    const box = board.nodes.find(n=>n.id===id);
    feld("bewertungText").textContent = box.text;
    feld("bewertungFehler").textContent = "";
    feld("notenwahl").hidden = feld("wert").disabled = !stand;
    feld("pruefwahl").hidden = feld("pruefwahl").disabled = !!stand;
    if (stand) zeigeNotenfelder(board,box,stand,wert);
    else zeigePrueffelder(board,box,wert);
    for (const knotenDomElement of feld("zeichnung").querySelectorAll("[data-knoten]"))
        if (knotenDomElement.dataset.id===id) knotenDomElement.classList.add("wirdBewertet");
    feld("bewertung").showModal();
    if (!stand) return feld("pruefwahl").querySelector(":checked").focus();
    feld("wert").focus();
    feld("wert").select();
}

function zeigeNotenfelder(board,box,stand,wert) {
    feld("bewertungTitel").textContent = "Lagebild bearbeiten";
    feld("bewertungStand").textContent = stichtag(stand);
    feld("bewertungKennung").textContent = `${box.label || box.id} · ${notenanzeige(wert).lang}`;
    feld("grundtitel").textContent = "Begründung";
    const eingabeDomElement = feld("wert");
    eingabeDomElement.value = wert.eintrag?.value || "";
    eingabeDomElement.placeholder = "Unbewertet";
    if (wert.ids.length>1) eingabeDomElement.placeholder = "Automatisch aus Unterknoten";
    const grundDomElement = feld("warum");
    grundDomElement.placeholder = "Warum diese Note?";
    grundDomElement.value = wert.eintrag?.note || "";
    feld("notenformular").onsubmit = ereignis=>{
        ereignis.preventDefault();
        let value;
        if (eingabeDomElement.value!=="") value = eingabeDomElement.valueAsNumber;
        speichereDialogbewertung(board,box.id,{value,note:grundDomElement.value});
    };
}

function zeigePrueffelder(board,box,wert) {
    feld("bewertungTitel").textContent = "Knoten prüfen";
    feld("bewertungStand").textContent = "Gelbe Knoten kann die KI über die API abrufen.";
    feld("bewertungKennung").textContent = box.label || box.id;
    feld("grundtitel").textContent = "Prüfhinweis";
    feld("warum").placeholder = "Was möchtest du festhalten oder hinterfragen?";
    feld("warum").value = wert.note || "";
    const statusfelder = feld("notenformular").elements.pruefstatus;
    statusfelder.value = wert.status;
    feld("notenformular").onsubmit = ereignis=>{
        ereignis.preventDefault();
        speichereDialogbewertung(board,box.id,{status:statusfelder.value,note:feld("warum").value});
    };
}

async function speichereDialogbewertung(board,id,bewertung) {
    if (feld("wertSpeichern").disabled) return;
    feld("wertSpeichern").disabled = feld("bewertungAbbrechen").disabled = true;
    try {
        const dialogDomElement = feld("bewertung");
        const richtung = dialogDomElement.dataset.richtung;
        const gespeichert = await speichereBewertung(board,[id],bewertung);
        Object.assign(dialogDomElement.rueckkehr,{richtung,gespeichert});
        dialogDomElement.close();
    } catch (fehler) {
        feld("bewertungFehler").textContent = fehler.message;
    } finally {
        feld("wertSpeichern").disabled = feld("bewertungAbbrechen").disabled = false;
    }
}

export async function speichereBewertung(board,ids,bewertung) {
    if (bewertung.status) {
        const checks = ids.map(targetId=>({op:"setCheck",targetId,...bewertung}));
        return sendeAenderung(board.revision,...checks);
    }
    const operations = notenAenderung(board,ids,bewertung);
    if (!operations.length) return board;
    return sendeAenderung(board.revision,...operations);
}

function speichertaste(id,titel,baseRevision,operation) {
    const fehlerDomElement = text("div","");
    const tasteDomElement = taste(titel,async ()=>{
        tasteDomElement.disabled = true;
        try {
            await sendeAenderung(baseRevision,operation());
        } catch (fehler) {
            fehlerDomElement.textContent = fehler.message;
            tasteDomElement.disabled = false;
        }
    });
    tasteDomElement.id = id;
    return tasteDomElement;
}

async function sendeAenderung(baseRevision,...operations) {
    const antwort = await fetch("/api/changes",{method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({baseRevision,operations})});
    if (!antwort.ok) throw Error((await antwort.json()).error);
    return antwort.json();
}

function notenanzeige(wert) {
    if (wert.note===null) return {kurz:"–",lang:"Unbewertet"};
    const zahl = wert.note.toFixed(1).replace(".",",");
    let kurz = zahl;
    let herkunft = "direkt zugewiesen";
    if (wert.eintrag?.value==null) {
        kurz = `Ø ${zahl}`;
        herkunft = "aus Unterknoten abgeleitet";
    }
    let lang = `Note ${zahl} (${herkunft})`;
    if (wert.teilbewertet) {
        if (wert.kinderOhneNote) lang += `\n${wert.kinderOhneNote} von ${wert.anzahlKinder} Unterknoten ohne Note`;
        else lang += "\nIm Unterbaum fehlen noch Noten.";
    }
    return {kurz,lang};
}

function zusammenfassung(wert) {
    let index = "Lageindex: offen";
    if (wert.index!==null) index = `Lageindex ${wert.index}`;
    return `${index} · ${wert.kritisch} kritisch\nIm gesamten Ast: ${wert.bewertet} von ${wert.anzahl} bewertet`;
}

function markierungen(board,bild,werte) {
    const marken = new Map();
    for (const {id} of [...bild.nodes,...bild.edges]) {
        const liste = [];
        const wert = werte.get(id);
        if (bild.modus==="lagebild" && wert.ids) liste.push(lagemarke(wert));
        if (bild.modus==="validierung" && board.findings?.length) {
            const befunde = wert.alle.filter(f=>f.targetId===id || bild.eingeklappt.has(id));
            if (befunde.length || bild.eingeklappt.has(id)) liste.push(pruefmarke(wert,befunde,bild.eingeklappt.has(id)));
        }
        if (bild.modus==="annotation") {
            const notizen = board.notes?.filter(n=>n.targetId===id);
            if (notizen?.length) liste.push({ebene:"annotation",kurz:"N"+notizen.length,farbe:"#5141bf",titel:notizen.map(n=>n.text).join("\n").slice(0,240)});
        }
        if (liste.length) marken.set(id,liste);
    }
    return marken;
}

const gruen = {farbe:"#087564",flaeche:"#cef3df",kopf:"#a1e2c2"};
const gelb = {farbe:"#906009",flaeche:"#fff0b8",kopf:"#ffda79"};
const rot = {farbe:"#b83442",flaeche:"#ffd9d9",kopf:"#ffb4b8"};

function ampelmarke({status,note}) {
    const marke = {
        checked:{...gruen,kurz:"OK",titel:"Geprüft"},
        discuss:{...gelb,kurz:"?",titel:"Mit der KI klären"},
        unchecked:{...rot,kurz:"–",titel:"Nicht geprüft"}
    }[status];
    if (note?.trim()) marke.titel += "\n"+note.trim();
    return {ebene:"pruefmodus",...marke};
}

function lagemarke(wert) {
    const {kurz,lang} = notenanzeige(wert);
    let titel = lang+"\n"+zusammenfassung(wert);
    const grund = wert.eintrag?.note?.trim();
    if (grund) titel += "\n"+grund;
    return {ebene:"lagebild",kurz,...lagefarben(wert),titel};
}

function lagefarben(wert) {
    if (wert.note===null) return {farbe:"#687388",flaeche:"#edf0f5",kopf:"#d8dee8"};
    let ampel = gruen;
    if (wert.index<80) ampel = gelb;
    if (wert.note>=3.5) ampel = rot;
    if (!wert.teilbewertet) return ampel;
    return {farbe:ampel.farbe,rahmenfarbe:"#2766a8",flaeche:"#d8ebff",kopf:"#a9d2ff"};
}

function pruefmarke(wert,befunde,geschlossen) {
    const offene = wert.offen.filter(f=>befunde.includes(f));
    const farben = {objection:"#b83442",question:"#b84b09",suggestion:"#906807",pass:"#087564"};
    let farbe = "#087564";
    let kurz = "OK";
    if (!befunde.length) {farbe = "#687388";kurz = "?";}
    if (offene.length) {farbe = farben[offene[0].severity];kurz = "!"+offene.length;}
    if (geschlossen) kurz += ` ${wert.geprueft}/${wert.umfang}`;
    return {ebene:"validierung",kurz,farbe,titel:`${offene.length} offen · ${befunde.map(f=>f.question).join("\n")}`};
}
