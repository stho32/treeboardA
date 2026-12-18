"use strict";
import {formen} from "../layout/text.mjs";
import {profil} from "./profile.mjs";
import {autoLayout,baumdaten} from "./dokument.mjs";
import {entferne} from "./gruppen.mjs";
import {pruefeGruppen} from "../layout/platz.mjs";
import {aktualisiereKennungen,klasse,nummernkreis,standardklassen,vergib} from "./klassen.mjs";
import {erzeugeVorlage} from "./vorlagen.mjs";
import {pruefeZusaetze,zusatz,sammlungen} from "./zusaetze.mjs";
import {setzePruefstand,setzeBewertung} from "./ebenen.mjs";
import {kindAnfuegen,nachbarAnfuegen,astLoeschen,astInLayer} from "./ast.mjs";
import {loeseLayerAuf,setzeLayer} from "./layer.mjs";
import {ordneBezuegeZu,setzeAbstand} from "../layout/baum.mjs";
import {pruefeGroesse} from "./grenzen.mjs";
import {aendereTag} from "./tags.mjs";

export const operationen = new Set(["setCheck","setSpacing","relayout","setTreeType","insertTemplate",
    "setClass","setNumberRange","addNode","addEdge","orderChildren","group","ungroup","remove","update",
    "addChild","addSibling","removeBranch","moveBranchToLayer","dissolveLayer","setAssessmentEntry","addTag","removeTag","reviewFinding",...Object.keys(sammlungen)]);

export function entwirf(original,auftrag) {
    const bild = autoLayout(entwurfsdaten(original,auftrag));
    pruefeGroesse(bild);
    return bild;
}

export function entwurfsdaten(original,{operations,layout="bottom-up"}) {
    if (!Array.isArray(operations) || !operations.length || operations.length>1200)
        throw Error("1 bis 1200 Operationen erforderlich.");
    if (layout!=="bottom-up") throw Error("Unterstütztes Layout: bottom-up.");
    const board = structuredClone(baumdaten(original));
    for (const [index,schritt] of operations.entries()) {
        try {
            anwenden(board,schritt,original);
        } catch (fehler) {
            throw Error(`Operation ${index+1} (${schritt?.id || schritt?.op}): ${fehler.message}`);
        }
    }
    if (board.nodes.length>500 || board.edges.length>600) throw Error("Board ist zu groß.");
    ordneBezuegeZu(board);
    pruefeZusaetze(board);
    return board;
}

function anwenden(board,schritt,original) {
    const {op,id,...werte} = schritt;
    if (op==="moveGroup") throw Error("Der Layouter platziert Gruppen automatisch.");
    if (!operationen.has(op)) throw Error(`Unbekannte Operation: ${op}`);
    if (op==="setCheck") return setzePruefstand(board,werte);
    if (op==="setAssessmentEntry") {
        ordneBezuegeZu(board);
        return setzeBewertung(board,werte);
    }
    if (op==="setSpacing") return setzeAbstand(board,werte);
    if (op==="relayout") return setzeLayout(board,werte);
    if (op==="setTreeType") {
        board.treeType = profil(werte.treeType).treeType;
        standardklassen(board);
        return;
    }
    if (op==="insertTemplate") {
        const teile = erzeugeVorlage(board,schritt);
        if (board.treeType && board.treeType!==schritt.template) throw Error("Zuerst das Darstellungsprofil wechseln.");
        board.treeType = schritt.template;
        for (const teil of teile) {
            if (teil.op==="addNode") setzeLayer(teil,schritt.layerParentId);
            anwenden(board,teil);
        }
        return;
    }
    if (typeof id!=="string" || !id.trim()) throw Error("ID erforderlich.");
    if (op==="dissolveLayer") return loeseLayerAuf(board,id);
    if (op==="moveBranchToLayer") {
        ordneBezuegeZu(board);
        return astInLayer(board,id);
    }
    if (op==="addTag" || op==="removeTag" || (op==="update" && board.tags?.some(tag=>tag.id===id)))
        return aendereTag(board,schritt,original);
    if (op==="addChild" || op==="addSibling") {
        const {parentId,siblingId,edgeId,...daten} = werte;
        if (typeof daten.text!=="string" || !daten.text.trim()) throw Error("Bitte einen Text eingeben.");
        const anfuegen = op==="addChild" ? kindAnfuegen : nachbarAnfuegen;
        const bezug = op==="addChild" ? parentId : siblingId;
        ordneBezuegeZu(board);
        for (const teil of anfuegen(board,bezug,{...daten,id,kantenId:edgeId})) anwenden(board,teil);
        return;
    }
    if (op==="removeBranch") {
        if (!board.nodes.some(n=>n.id===id)) throw Error("Knoten fehlt.");
        ordneBezuegeZu(board);
        for (const teil of astLoeschen(board,id).operations) anwenden(board,teil);
        return;
    }
    if (op==="setClass" || op==="setNumberRange") {
        standardklassen(board);
        if (op==="setClass") klasse(board,schritt);
        else nummernkreis(board,schritt);
        aktualisiereKennungen(board);
        return;
    }
    if (zusatz(board,schritt)) return;
    const teil = [...board.nodes,...board.edges,...board.groups].find(element=>element.id===id);
    if (["addNode","addEdge","group"].includes(op) && teil) throw Error("Doppelte ID.");
    switch (op) {
        case "addNode": {
            const box = {id,shape:"rect",text:"",fill:"#edeaff",stroke:"#5545c9",maxWidth:280};
            // Ältere Aufrufer liefern beim Anlegen noch Startpositionen.
            const {x,y,fixed,afterId,...inhalt} = werte;
            if ((x!==undefined || y!==undefined) && ![x,y].every(Number.isFinite))
                throw Error("x und y gemeinsam als Zahlen angeben.");
            aktualisiereBox(board,box,inhalt);
            fuegeEin(board.nodes,box,afterId);
            return;
        }
        case "addEdge": {
            const kante = {id,type:"arrow",text:"",stroke:"#39435a"};
            const {afterId,...inhalt} = werte;
            aktualisiereKante(board,kante,inhalt);
            fuegeEin(board.edges,kante,afterId);
            return;
        }
        case "orderChildren": return ordneKinder(board,id,werte.nodeIds);
        case "group":
            board.groups.push({id,nodeIds:werte.nodeIds});
            if (werte.label!==undefined) board.groups.at(-1).label = werte.label;
            pruefeGruppen(board);
            return;
        case "ungroup":
            if (!teil?.nodeIds) throw Error("Gruppe fehlt.");
            board.groups.splice(board.groups.indexOf(teil),1);
            return;
        case "remove": return entferne(board,id);
        case "update":
            if (teil?.nodeIds && Object.keys(werte).length===1 && "label" in werte) {
                teil.label = werte.label;
                return pruefeGruppen(board);
            }
            if (!teil || teil.nodeIds) throw Error("Knoten oder Kante fehlt.");
            if (!teil.shape) return aktualisiereKante(board,teil,werte);
            if ("x" in werte || "y" in werte || "fixed" in werte) throw Error("Der Layouter platziert Knoten automatisch.");
            return aktualisiereBox(board,teil,werte);
        default: throw Error(`Unbekannte Operation: ${op}`);
    }
}

function fuegeEin(liste,teil,afterId) {
    if (afterId===undefined) {
        liste.push(teil);
        return;
    }
    const index = liste.findIndex(e=>e.id===afterId);
    if (index<0) throw Error(`Einfügeposition ${afterId} fehlt.`);
    liste.splice(index+1,0,teil);
}

function ordneKinder(board,id,nodeIds) {
    if (!Array.isArray(nodeIds) || nodeIds.length<2 || new Set(nodeIds).size!==nodeIds.length)
        throw Error("Mindestens zwei verschiedene Kinder erforderlich.");
    const pfeile = board.edges.filter(k=>k.role==="primary" && k.to===id && nodeIds.includes(k.from));
    const nachKind = new Map(pfeile.map(k=>[k.from,k]));
    if (pfeile.length!==nodeIds.length || nachKind.size!==nodeIds.length)
        throw Error("Jedes Kind braucht genau einen Hauptpfeil zum Elternknoten.");
    let index = 0;
    board.edges = board.edges.map(k=>{
        if (!pfeile.includes(k)) return k;
        return nachKind.get(nodeIds[index++]);
    });
}

function setzeLayout(board,{columns=false,compactWidth,upwardSecondary}) {
    if (typeof columns!=="boolean") throw Error("columns muss boolesch sein.");
    board.columns = columns;
    if (upwardSecondary!==undefined) {
        if (typeof upwardSecondary!=="boolean") throw Error("upwardSecondary muss boolesch sein.");
        board.upwardSecondary = upwardSecondary;
    }
    if (compactWidth===undefined) return;
    if (compactWidth===false) {
        delete board.compactWidth;
        return;
    }
    if (columns || !Number.isFinite(compactWidth) || compactWidth<320 || compactWidth>4000)
        throw Error("Kompakte Anordnung braucht 320–4000 px und das Ziel oben.");
    board.compactWidth = compactWidth;
}

function setze(teil,werte,erlaubt) {
    for (const [name,wert] of Object.entries(werte)) {
        if (!erlaubt.includes(name)) throw Error(`Unbekanntes Feld: ${name}`);
        teil[name] = wert;
    }
    if (typeof teil.text!=="string" || !/^#[\da-f]{6}$/i.test(teil.stroke)) throw Error("Ungültiger Text oder Kontur.");
}

function aktualisiereBox(board,box,{classId,numberRangeId,number,suffix,layerParentId,...werte}) {
    vergib(board,box,{classId,numberRangeId,number,suffix});
    if (layerParentId!==undefined) setzeLayer(box,layerParentId);
    setze(box,werte,["text","shape","fill","stroke","maxWidth","role","color","description","tagIds"]);
    if (!formen.includes(box.shape) || !/^#[\da-f]{6}$/i.test(box.fill) ||
        !Number.isFinite(box.maxWidth) || box.maxWidth<60 || box.maxWidth>2000) throw Error("Ungültige Form oder Textbreite.");
}

function aktualisiereKante(board,kante,werte) {
    setze(kante,werte,["text","type","stroke","from","to","role"]);
    if (!["arrow","conflict","line"].includes(kante.type) || kante.from===kante.to) throw Error("Pfeil mit zwei verschiedenen Endpunkten erforderlich.");
    for (const id of [kante.from,kante.to]) {
        if (!board.nodes.some(box=>box.id===id)) throw Error(`Endpunkt ${id} fehlt.`);
    }
    if (kante.role && !["primary","secondary","reference","feedback"].includes(kante.role)) throw Error("Unbekannte Kantenrolle.");
}
