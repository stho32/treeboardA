"use strict";
import {liesNummer} from "../board/klassen.mjs";

const zielId = "GOAL";
const hausstil = {
    textbreite:{goal:406,factor:290,condition:146},
    box:{fill:"#ffffff",stroke:"#617291"},
    pfeil:{primary:"#506078",secondary:"#a55420"},
    abstand:{levelGap:46,x:{sameGroup:10,betweenGroups:24,betweenBranches:64}},
    staffelbreite:1314
};

export function liesZielbaum(markdown) {
    const zeilen = uebersichtszeilen(markdown).map(zerlege).filter(zeile=>zeile.id || zeile.text);
    const warnungen = [];
    const knoten = haengeEin(zeilen,warnungen);
    const querpfeile = loeseAuf(sammleQuerpfeile(zeilen),knoten,warnungen);
    const kennung = (markdown.match(/\*\*(ZB\d{5})\*\*/) || ["",""])[1];
    return {kennung,knoten,querpfeile,warnungen};
}

function uebersichtszeilen(markdown) {
    const abschnitt = markdown.match(/^#{1,3} [^\n]*(?:Baum auf einen Blick|Der Baum|Der Tree)[^\n]*\n([\s\S]*?)(?=^#{1,3} |$(?![\s\S]))/m);
    if (!abschnitt) throw Error("Übersichtsbaum fehlt: Abschnitt „Der Baum auf einen Blick“, „Der Baum“ oder „Der Tree“ erwartet.");
    return abschnitt[1].split("\n").filter(zeile=>/^\s*[-*] /.test(zeile) || /^\*\*\s*ziel\s*:/i.test(zeile));
}

function zerlege(zeile) {
    const vermerke = [];
    const ohneVermerke = zeile.replace(/`([^`]*)`|\*\(([^)]*)\)\*/g,(treffer,code,klammer)=>{
        vermerke.push((code || klammer || "").trim());
        return " ";
    });
    const inhalt = ohneVermerke.replace(/^\s*[-*]\s+/,"").replace(/\\?\*/g,"").replace(/\s+/g," ").trim();
    const teil = {einzug:zeile.search(/\S/),vermerke,...bestimmeArt(inhalt)};
    if (vermerke.some(vermerk=>vermerk.includes("eigener Zielbaum"))) teil.text += " (→ eigener Zielbaum)";
    return teil;
}

function bestimmeArt(inhalt) {
    const ziel = inhalt.match(/^ziel\s*:\s*(.+)$/i);
    if (ziel) return {art:"ziel",id:zielId,text:ziel[1]};
    const faktor = inhalt.match(/^CSF\s*#(\d+)\s*[—–:-]?\s*(.*)$/);
    if (faktor) return {art:"faktor",id:`CSF #${faktor[1]}`,text:faktor[2].split(" Leitsatz:")[0]};
    const bedingung = inhalt.match(/^(?:NC\s*)?(#\d+[\p{L}\d_]*)\s*[—–:-]?\s*(.*)$/u);
    if (!bedingung) return {art:"unbekannt",id:"",text:inhalt};
    const [,kennung,text] = bedingung;
    const id = knotenId(kennung);
    if (!id) throw Error(`Ungültige NC-Kennung ${kennung}: Auf die Zahl darf ein Kleinbuchstabe von a bis z folgen.`);
    if (/\(aus [^)]*\)/.test(text)) return {art:"zweitnennung",id,text:""};
    return {art:"bedingung",id,text};
}

function haengeEin(zeilen,warnungen) {
    const ziel = zeilen.find(zeile=>zeile.art==="ziel");
    if (!ziel) throw Error("Ziel fehlt im Übersichtsbaum: Zeile „**ZIEL: …**“ oder „**Ziel: …**“ erwartet.");
    const knoten = [{id:zielId,eltern:null,text:ziel.text}];
    const pfad = [];
    for (const zeile of zeilen) {
        if (zeile.art==="ziel") continue;
        if (zeile.art==="unbekannt") {
            warnungen.push(`Zeile ohne Kennung übersprungen: ${zeile.text}`);
            continue;
        }
        while (pfad.length && pfad.at(-1).einzug>=zeile.einzug) pfad.pop();
        zeile.eltern = bestimmeEltern(zeile,pfad);
        if (!zeile.eltern) {
            warnungen.push(`${zeile.id}: steht über keinem CSF.`);
            continue;
        }
        if (zeile.art==="zweitnennung") continue;
        if (knoten.some(k=>k.id===zeile.id)) {
            warnungen.push(`${zeile.id}: Kennung doppelt im Übersichtsbaum.`);
            continue;
        }
        knoten.push({id:zeile.id,eltern:zeile.eltern,text:zeile.text});
        pfad.push(zeile);
    }
    return knoten;
}

function bestimmeEltern(zeile,pfad) {
    if (zeile.art==="faktor") return zielId;
    if (!pfad.length) return null;
    return pfad.at(-1).id;
}

function sammleQuerpfeile(zeilen) {
    const pfeile = [];
    for (const zeile of zeilen.filter(z=>z.eltern)) {
        if (zeile.art==="zweitnennung") pfeile.push({von:zeile.id,nach:zeile.eltern,meldung:`${zeile.id} (Zweitnennung)`});
        for (const vermerk of zeile.vermerke) {
            for (const ziel of nenneKnoten(vermerk,"→")) pfeile.push({von:zeile.id,nach:knotenId(ziel),meldung:`${zeile.id} → ${ziel}: Ziel`});
            for (const quelle of nenneKnoten(vermerk,"←")) pfeile.push({von:knotenId(quelle),nach:zeile.id,meldung:`${quelle} → ${zeile.id}: Quelle`});
        }
    }
    return pfeile;
}

function nenneKnoten(vermerk,richtung) {
    const treffer = vermerk.match(new RegExp(`^\\*?\\s*${richtung}\\s*(.+)$`));
    if (!treffer) return [];
    const nennungen = treffer[1].matchAll(/(CSF\s*#?\d+|#\d+[\p{L}\d_]*|\d+)(?:\s*\(([^)]*)\))?/gu);
    return [...nennungen].flatMap(([,knoten,genauer])=>{
        if (!genauer) return [knoten];
        return genauer.split(",").map(name=>name.trim());
    });
}

function knotenId(name) {
    const faktor = name.match(/^(?:CSF\s*#?)?(\d+)$/);
    if (faktor) return `CSF #${faktor[1]}`;
    const bedingung = name.match(/^(?:NC\s*)?#(\d+[a-z]?)$/);
    if (bedingung) return `NC #${bedingung[1]}`;
    return "";
}

function loeseAuf(pfeile,knoten,warnungen) {
    const querpfeile = [];
    for (const {von,nach,meldung} of pfeile) {
        const quelle = knoten.find(k=>k.id===von);
        if (!quelle || !knoten.some(k=>k.id===nach)) {
            warnungen.push(`${meldung} fehlt im Übersichtsbaum.`);
            continue;
        }
        const istNeu = von!==nach && quelle.eltern!==nach && !querpfeile.some(([a,b])=>a===von && b===nach);
        if (istNeu) querpfeile.push([von,nach]);
    }
    return querpfeile;
}

export function gleicheAb(board,baum,{anordnen=false}={}) {
    if (board.treeType && board.treeType!=="goalTree") throw Error("Das Board ist kein Goal Tree.");
    const istBaumknoten = id=>id===zielId || /^(CSF|NC) #/.test(id);
    const alteKnoten = board.nodes.filter(box=>istBaumknoten(box.id));
    const entfallen = alteKnoten.filter(box=>!baum.knoten.some(k=>k.id===box.id)).map(box=>box.id);
    const alteKanten = board.edges.filter(k=>k.role!=="reference" && istBaumknoten(k.from) && istBaumknoten(k.to) &&
        !entfallen.includes(k.from) && !entfallen.includes(k.to));
    const sollKanten = [
        ...baum.knoten.filter(k=>k.eltern).map(k=>({from:k.id,to:k.eltern,role:"primary"})),
        ...baum.querpfeile.map(([from,to])=>({from,to,role:"secondary"}))
    ];
    const gleich = (a,b)=>a.from===b.from && a.to===b.to;
    const aenderungen = [
        ...profilFuer(board),
        ...entfallen.map(id=>[`Überzählig im Board: ${id}`,{op:"remove",id}]),
        ...gleicheKnotenAb(alteKnoten,baum.knoten),
        ...alteKanten.filter(alt=>!sollKanten.some(soll=>gleich(alt,soll)))
            .map(alt=>[`Pfeil überzählig: ${alt.from} → ${alt.to}`,{op:"remove",id:alt.id}]),
        ...sollKanten.filter(soll=>!alteKanten.some(alt=>gleich(alt,soll)))
            .map(soll=>[`Pfeil fehlt: ${soll.from} → ${soll.to}`,{op:"addEdge",id:`${soll.from} → ${soll.to}`,...soll,stroke:hausstil.pfeil[soll.role]}]),
        ...sollKanten.flatMap(soll=>alteKanten.filter(alt=>gleich(alt,soll) && alt.role!==soll.role)
            .map(alt=>[`Pfeilrolle weicht ab: ${soll.from} → ${soll.to}`,{op:"update",id:alt.id,role:soll.role}])),
        ...abweichendeFolgen(alteKanten,baum.knoten)
    ];
    const operationen = aenderungen.map(([,operation])=>operation);
    const istNeuesBoard = !board.nodes.length && operationen.length>0;
    if (istNeuesBoard) operationen.push({op:"setSpacing",...hausstil.abstand});
    if (istNeuesBoard || anordnen) operationen.push({op:"relayout",compactWidth:board.compactWidth || hausstil.staffelbreite});
    return {operationen,unterschiede:aenderungen.map(([unterschied])=>unterschied)};
}

function abweichendeFolgen(alteKanten,knoten) {
    const kinder = new Map(knoten.map(k=>[k.id,[]]));
    for (const {id,eltern} of knoten) if (eltern) kinder.get(eltern).push(id);
    const aenderungen = [];
    for (const [id,nodeIds] of kinder) {
        if (nodeIds.length<2) continue;
        // Bestehende Pfeile behalten ihren Platz, neue kommen beim Abgleich ans Ende.
        const vorhanden = alteKanten.filter(k=>k.to===id && nodeIds.includes(k.from)).map(k=>k.from);
        if (vorhanden.every((kind,index)=>kind===nodeIds[index])) continue;
        aenderungen.push([`Reihenfolge der Kinder weicht ab: ${id}`,{op:"orderChildren",id,nodeIds}]);
    }
    return aenderungen;
}

function profilFuer(board) {
    const kennungWieImBaum = id=>(board.numberRanges || []).some(kreis=>kreis.id===id && kreis.separator===" #" && kreis.digits===1);
    const aenderungen = [];
    if (!board.treeType) aenderungen.push(["Darstellungsprofil Goal Tree fehlt",{op:"setTreeType",treeType:"goalTree"}]);
    for (const id of ["csf","nc"]) {
        if (!kennungWieImBaum(id)) aenderungen.push([`Kennungen im Nummernkreis ${id} weichen vom Baum ab`,{op:"setNumberRange",id,separator:" #",digits:1}]);
    }
    return aenderungen;
}

function gleicheKnotenAb(alteKnoten,knoten) {
    const bisher = new Map(alteKnoten.map(box=>[box.id,box]));
    const neu = [], geaendert = [];
    for (const {id,text} of knoten) {
        const box = bisher.get(id);
        const kennung = baumkennung(id);
        if (!box) {
            const maxWidth = hausstil.textbreite[kennung.classId];
            neu.push([`Fehlt im Board: ${id}`,{op:"addNode",id,text,maxWidth,...hausstil.box,...kennung}]);
        } else if (kennung.suffix && !box.classId) {
            // Bei älteren Importen stand die Kennung im Text. Die Form bleibt trotz Klassenwechsel erhalten.
            geaendert.push([`NC-Kennung fehlt: ${id}`,{op:"update",id,text,shape:box.shape,...kennung}]);
        } else if (box.text!==text) {
            geaendert.push([`Text weicht ab: ${id}`,{op:"update",id,text}]);
        }
    }
    return [...neu,...geaendert];
}

function baumkennung(id) {
    if (id===zielId) return {classId:"goal",number:1};
    const [art,nummer] = id.split(" #");
    const klassen = {CSF:"factor",NC:"condition"};
    return {classId:klassen[art],...liesNummer(nummer)};
}
