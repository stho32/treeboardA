"use strict";

import {entscheideBefund,pruefeEbenen} from "./ebenen.mjs";
import {istZielbaum} from "../board/profile.mjs";
import {pruefeMetadaten} from "../board/tags.mjs";
import {pruefeLayer,setzeLayer} from "../board/layer.mjs";

export const sammlungen = {addAnnotation:"annotations",addFootnote:"footnotes",addLogicGroup:"logicGroups",addStroke:"strokes",addTensionGroup:"tensionGroups",
    addNote:"notes",addFinding:"findings",addAssessment:"assessments"};

export function zusatz(board,{op,id,...werte}) {
    if (op==="reviewFinding") {
        entscheideBefund(board,{id,...werte});
        return true;
    }
    const listen = Object.values(sammlungen);
    const liste = listen.find(name=>board[name]?.some(teil=>teil.id===id));
    if ((op==="addAssessment" || liste==="assessments") && !istZielbaum(board))
        throw Error("Das Lagebild ist nur beim Goal Tree aktiv.");
    if (liste) {
        const teil = board[liste].find(e=>e.id===id);
        if (op==="update") {
            if (liste==="findings") throw Error("Für Befundentscheidungen reviewFinding verwenden.");
            if (Object.hasOwn(werte,"__proto__")) throw Error("Ungültiges Feld.");
            const alt = teil.footnoteId;
            Object.assign(teil,werte);
            if (liste==="strokes" && werte.layerParentId!==undefined) setzeLayer(teil,werte.layerParentId);
            if (liste==="annotations" && alt && alt!==teil.footnoteId) verweiseAufraeumen(board);
        } else if (op==="remove") {
            board[liste] = board[liste].filter(e=>e!==teil);
            if (liste==="footnotes") board.annotations = (board.annotations || []).filter(a=>a.footnoteId!==id);
            if (liste==="annotations") verweiseAufraeumen(board);
        } else throw Error("ID bereits belegt.");
        return true;
    }
    if (!Object.hasOwn(sammlungen,op)) return false;
    const name = sammlungen[op];
    if (!board[name]) board[name] = [];
    if (name==="strokes") setzeLayer(werte,werte.layerParentId);
    if (name==="findings") {
        werte.status = "open";
        if (werte.severity==="pass") werte.status = "passed";
        werte.history = [{status:werte.status,date:new Date().toISOString(),reason:""}];
    }
    board[name].push({id,...werte});
    return true;
}

export function verweiseAufraeumen(board) {
    if (board.footnotes) board.footnotes = board.footnotes.filter(f=>board.annotations?.some(a=>a.footnoteId===f.id));
}

export function pruefeZusaetze(board) {
    pruefeLayer(board);
    const knoten = new Set(board.nodes.map(box=>box.id));
    const kanten = new Map(board.edges.map(k=>[k.id,k]));
    const ziele = new Set([...knoten,...kanten.keys()]);
    const ids = new Set([...ziele,...board.groups.map(g=>g.id)]);
    for (const name of Object.values(sammlungen)) {
        for (const teil of board[name] || []) {
            if (!teil.id || typeof teil.id!=="string" || ids.has(teil.id)) throw Error(`Ungültige ID: ${teil.id}`);
            ids.add(teil.id);
        }
    }
    pruefeMetadaten(board,ids);
    const verwendet = new Set();
    pruefeEbenen(board,ziele);
    for (const gruppe of board.logicGroups || []) {
        const {operator,edgeIds} = gruppe;
        if (!["and","or"].includes(operator) || !Array.isArray(edgeIds) || edgeIds.length<2 ||
            new Set(edgeIds.map(id=>kanten.get(id)?.to)).size!==1) throw Error(`${gruppe.id}: UND/ODER benötigt Pfeile zum selben Ziel.`);
        for (const id of edgeIds) {
            if (!kanten.has(id) || verwendet.has(id)) throw Error(`Pfeil fehlt oder ist doppelt: ${id}`);
            verwendet.add(id);
        }
    }
    for (const gruppe of board.tensionGroups || []) {
        if (!["weak","medium","strong"].includes(gruppe.strength) || !Array.isArray(gruppe.nodeIds) ||
            !gruppe.nodeIds.length || gruppe.nodeIds.some(id=>!knoten.has(id)) ||
            (gruppe.edgeIds || []).some(id=>!kanten.has(id))) throw Error(`Ungültige Spannungsgruppe ${gruppe.id}`);
    }
    for (const f of board.footnotes || []) {
        if (typeof f.text!=="string" || !f.text.trim()) throw Error("Fußnotentext fehlt.");
    }
    for (const a of board.annotations || []) {
        if (!ziele.has(a.targetId) || (a.footnoteId && !board.footnotes?.some(f=>f.id===a.footnoteId)))
            throw Error(`Ungültiges Ziel oder Fußnote: ${a.id}`);
        if (a.text!==undefined && typeof a.text!=="string") throw Error("Ungültige Anmerkung.");
        if (a.type && !["text","traffic","symbol"].includes(a.type)) throw Error("Unbekannte Anmerkungsart.");
        if (a.anchor && !["left","right","top","bottom"].includes(a.anchor)) throw Error("Unbekannte Ankerseite.");
        if (a.position<0 || a.position>1) throw Error("Pfeilposition muss zwischen 0 und 1 liegen.");
        for (const wert of [a.dx,a.dy,a.position]) {
            if (wert!==undefined && !Number.isFinite(wert)) throw Error("Ungültige Ankerposition.");
        }
    }
    for (const strich of board.strokes) {
        if (!Array.isArray(strich.points) || strich.points.length<2 || !/^#[\da-f]{6}$/i.test(strich.stroke) ||
            !strich.points.every(p=>Number.isFinite(p.x) && Number.isFinite(p.y))) throw Error("Ungültiger Stiftstrich.");
    }
}

export function strichgrenzen(strich) {
    const xs = strich.points.map(p=>p.x);
    const ys = strich.points.map(p=>p.y);
    const x = Math.min(...xs)-2;
    const y = Math.min(...ys)-2;
    return {id:strich.id,x,y,width:Math.max(...xs)-x+2,height:Math.max(...ys)-y+2};
}
