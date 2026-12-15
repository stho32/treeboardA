"use strict";
import {vermesse,formen} from "../layout/text.mjs";
import {profil,istNetz} from "./profile.mjs";
import {entferne} from "./gruppen.mjs";
import {freiePlaetze,pruefeGruppen,gruppenrahmen,istErgaenzung,rahmenabstand} from "../layout/platz.mjs";
import {pruefe} from "../layout/review.mjs";
import {aktualisiereKennungen,klasse,nummernkreis,standardklassen,vergib} from "./klassen.mjs";
import {erzeugeVorlage} from "./vorlagen.mjs";
import {pruefeZusaetze,strichgrenzen,zusatz} from "./zusaetze.mjs";
import {anordnen,lesebaum,setzeAbstand,ordneErgaenzungen} from "../layout/baum.mjs";
import {aufwaertslayout} from "../layout/wege.mjs";

export function entwirf(original,{operations,layout="bottom-up"}) {
    if (!Array.isArray(operations) || !operations.length || operations.length>1200)
        throw Error("1 bis 1200 Operationen erforderlich.");
    if (layout!=="bottom-up") throw Error("Unterstütztes Layout: bottom-up.");
    let board = structuredClone(original);
    const automatisch = new Set();
    for (const [index,schritt] of operations.entries()) {
        try {
            if (schritt.op==="relayout") {
                platziere(board,automatisch);
                automatisch.clear();
                const {columns,upwardSecondary=board.upwardSecondary} = schritt;
                if (upwardSecondary!==undefined && typeof upwardSecondary!=="boolean") throw Error("upwardSecondary muss boolesch sein.");
                delete board.upwardSecondary;
                merkeStaffelbreite(board,schritt);
                const staffelt = board.compactWidth!==undefined && columns!==true;
                if (staffelt) board = lesebaum(board,board.compactWidth);
                else board = anordnen(board,{columns:columns===true});
                if (upwardSecondary && !istNetz(board)) board = aufwaertslayout(board);
            } else anwenden(board,schritt,automatisch);
        } catch (fehler) {
            throw Error(`Operation ${index+1} (${schritt?.id || schritt?.op}): ${fehler.message}`);
        }
    }
    if (board.nodes.length>500 || board.edges.length>600) throw Error("Board ist zu groß.");
    platziere(board,automatisch);
    pruefeZusaetze(board);
    pruefeKonflikte(original,board);
    return board;
}

function anwenden(board,schritt,automatisch) {
    const {op,id,...werte} = schritt;
    if (op==="setSpacing") return setzeAbstand(board,werte);
    if (op==="setTreeType") {
        board.treeType = profil(werte.treeType).treeType;
        standardklassen(board);
        return;
    }
    if (op==="insertTemplate") {
        const teile = erzeugeVorlage(board,schritt);
        if (board.treeType && board.treeType!==schritt.template) throw Error("Zuerst das Darstellungsprofil wechseln.");
        board.treeType = schritt.template;
        const anfang = board.nodes.length;
        for (const teil of teile) anwenden(board,teil,automatisch);
        if (istNetz(board)) platziereVorlage(board,anfang,schritt);
        return;
    }
    if (typeof id!=="string" || !id.trim()) throw Error("ID erforderlich.");
    if (op==="setClass" || op==="setNumberRange") {
        standardklassen(board);
        if (op==="setClass") klasse(board,schritt);
        else nummernkreis(board,schritt);
        aktualisiereKennungen(board);
        board.nodes.forEach(vermesse);
        return;
    }
    if (zusatz(board,schritt)) return;
    const teil = [...board.nodes,...board.edges,...board.groups].find(element=>element.id===id);
    if (["addNode","addEdge","group"].includes(op) && teil) throw Error("Doppelte ID.");
    switch (op) {
        case "addNode": {
            const box = {id,shape:"rect",text:"",fill:"#edeaff",stroke:"#5545c9",maxWidth:280};
            aktualisiereBox(board,box,werte);
            if (box.x===undefined) automatisch.add(id);
            board.nodes.push(box);
            return;
        }
        case "addEdge": {
            const kante = {id,type:"arrow",text:"",stroke:"#39435a"};
            aktualisiereKante(board,kante,werte);
            board.edges.push(kante);
            return;
        }
        case "group":
            board.groups.push({id,nodeIds:werte.nodeIds});
            if (werte.label!==undefined) board.groups.at(-1).label = werte.label;
            pruefeGruppen(board);
            return;
        case "ungroup":
            if (!teil?.nodeIds) throw Error("Gruppe fehlt.");
            board.groups.splice(board.groups.indexOf(teil),1);
            return;
        case "moveGroup": return bewegeGruppe(board,teil,werte);
        case "remove": return entferne(board,id);
        case "update":
            if (teil?.nodeIds && Object.keys(werte).length===1 && "label" in werte) {
                teil.label = werte.label;
                return pruefeGruppen(board);
            }
            if (!teil || teil.nodeIds) throw Error("Knoten oder Kante fehlt.");
            if (!teil.shape) return aktualisiereKante(board,teil,werte);
            if (werte.x!==undefined) {
                if (gruppeVon(board,id)) throw Error("Gruppe mit moveGroup bewegen.");
                if (teil.fixed) throw Error("Knoten ist fixiert.");
                automatisch.delete(id);
            }
            return aktualisiereBox(board,teil,werte);
        default: throw Error(`Unbekannte Operation: ${op}`);
    }
}

function merkeStaffelbreite(board,{columns,compactWidth}) {
    if (compactWidth===undefined) return;
    if (compactWidth===false) {
        delete board.compactWidth;
        return;
    }
    if (columns || !Number.isFinite(compactWidth) || compactWidth<320 || compactWidth>4000)
        throw Error("Kompakte Anordnung braucht 320–4000 px und das Ziel oben.");
    board.compactWidth = compactWidth;
}

function platziereVorlage(board,anfang,{x,y=100}) {
    const nodes = board.nodes.slice(anfang);
    const ids = new Set(nodes.map(n=>n.id));
    const edges = board.edges.filter(k=>ids.has(k.from));
    const bild = anordnen({...board,nodes,edges,groups:[],strokes:[]});
    if (x===undefined) x = Math.max(0,...board.nodes.slice(0,anfang).filter(n=>Number.isFinite(n.x)).map(n=>n.x+n.width))+80;
    const dx = x-Math.min(...bild.nodes.map(n=>n.x));
    const dy = y-Math.min(...bild.nodes.map(n=>n.y));
    for (const [i,n] of bild.nodes.entries()) Object.assign(nodes[i],{x:n.x+dx,y:n.y+dy});
}

function setze(teil,werte,erlaubt) {
    for (const [name,wert] of Object.entries(werte)) {
        if (!erlaubt.includes(name)) throw Error(`Unbekanntes Feld: ${name}`);
        teil[name] = wert;
    }
    if (typeof teil.text!=="string" || !/^#[\da-f]{6}$/i.test(teil.stroke)) throw Error("Ungültiger Text oder Kontur.");
    if (teil.fixed!==undefined && typeof teil.fixed!=="boolean") throw Error("fixed muss ein Wahrheitswert sein.");
}

function aktualisiereBox(board,box,{classId,numberRangeId,number,...werte}) {
    vergib(board,box,{classId,numberRangeId,number});
    setze(box,werte,["text","shape","fill","stroke","maxWidth","x","y","fixed","role","color"]);
    if (("x" in werte || "y" in werte) && ![werte.x,werte.y].every(Number.isFinite))
        throw Error("x und y gemeinsam als Zahlen angeben.");
    if (!formen.includes(box.shape) || !/^#[\da-f]{6}$/i.test(box.fill) ||
        !Number.isFinite(box.maxWidth) || box.maxWidth<60 || box.maxWidth>2000) throw Error("Ungültige Form oder Textbreite.");
    vermesse(box);
}

function aktualisiereKante(board,kante,werte) {
    setze(kante,werte,["text","type","stroke","from","to","role","fixed","via"]);
    if (!["arrow","conflict","line"].includes(kante.type) || kante.from===kante.to) throw Error("Pfeil mit zwei verschiedenen Endpunkten erforderlich.");
    for (const id of [kante.from,kante.to]) {
        if (!board.nodes.some(box=>box.id===id)) throw Error(`Endpunkt ${id} fehlt.`);
    }
    if (kante.role && !["primary","secondary","reference","feedback"].includes(kante.role)) throw Error("Unbekannte Kantenrolle.");
}

function gruppeVon(board,id) {
    return board.groups.find(gruppe=>gruppe.nodeIds.includes(id));
}

function bewegeGruppe(board,gruppe,{dx,dy}) {
    if (!gruppe?.nodeIds || ![dx,dy].every(Number.isFinite)) throw Error("Gruppe und dx, dy erforderlich.");
    for (const box of board.nodes.filter(box=>gruppe.nodeIds.includes(box.id))) {
        if (box.fixed) throw Error(`${box.id} ist fixiert.`);
        box.x += dx;
        box.y += dy;
    }
}

function platziere(board,automatisch) {
    const zusatz = new Set(board.nodes.filter(istErgaenzung).map(n=>n.id));
    for (const k of board.edges) {
        if (zusatz.has(k.to)) throw Error("Bezüge führen von einer Ergänzung zum Hauptdiagramm.");
        if (zusatz.has(k.from)) k.role = "reference";
        else if (k.role==="reference") delete k.role;
    }
    const offen = board.nodes.filter(box=>automatisch.has(box.id) && !zusatz.has(box.id));
    const gesetzt = [...board.nodes.filter(box=>!automatisch.has(box.id) && !zusatz.has(box.id)),...board.strokes.map(strichgrenzen)];
    const {sameGroup:abstand=5} = board.spacing || {};
    const rand = Math.max(0,rahmenabstand-abstand);
    for (const g of gruppenrahmen(board)) {
        if (g.nodeIds.some(id=>automatisch.has(id) || zusatz.has(id))) continue;
        gesetzt.push({x:g.x-rand,y:g.y-rand,width:g.width+2*rand,height:g.height+2*rand});
    }
    const eltern = new Map();
    for (const kante of board.edges) {
        if (kante.role!=="secondary" && kante.role!=="reference" && !eltern.has(kante.from)) eltern.set(kante.from,kante.to);
    }
    while (offen.length) {
        const box = offen.find(kind=>!offen.some(teil=>teil.id===eltern.get(kind.id))) || offen[0];
        const ziel = gesetzt.find(teil=>teil.id===eltern.get(box.id));
        const geschwister = offen.filter(kind=>eltern.get(kind.id)===eltern.get(box.id));
        const breite = geschwister.reduce((summe,kind)=>summe+kind.width+abstand,-abstand);
        let x = 240;
        let y = 180;
        if (ziel) {
            x = ziel.x+(ziel.width-breite)/2;
            y = ziel.y+ziel.height+(board.levelGap || 38);
        }
        for (const kind of geschwister) {
            const platz = naechsterPlatz(kind,{x,y},gesetzt,abstand);
            kind.x = platz.x;
            kind.y = platz.y;
            gesetzt.push(kind);
            offen.splice(offen.indexOf(kind),1);
            x = kind.x+kind.width+abstand;
        }
    }
    ordneErgaenzungen(board);
}

function naechsterPlatz({width,height},anchor,gesetzt,abstand) {
    if (!gesetzt.some(box=>anchor.x<box.x+box.width+abstand && anchor.x+width+abstand>box.x &&
        anchor.y<box.y+box.height+abstand && anchor.y+height+abstand>box.y)) return anchor;
    const bounds = {x:-1e7,y:-1e7,width:2e7,height:2e7};
    const [platz] = freiePlaetze(gesetzt,{width,height,anchor,bounds},abstand);
    if (!platz) throw Error("Kein freier Platz gefunden.");
    return platz;
}

function pruefeKonflikte(original,board) {
    const alt = pruefe(original).issues.map(befund=>JSON.stringify(befund));
    const neu = pruefe(board).issues.filter(befund=>befund.type==="overlap" && !alt.includes(JSON.stringify(befund)));
    if (neu.length) throw Object.assign(Error(`Überdeckung: ${neu.flatMap(befund=>befund.ids).join(", ")}`),{issues:neu});
}
