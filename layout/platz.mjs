"use strict";
import {strichgrenzen} from "../board/zusaetze.mjs";
import {textbreite} from "./text.mjs";

export function pruefeGruppen({nodes,edges=[],groups=[]}) {
    if (!Array.isArray(groups)) throw Error("groups muss eine Liste sein.");
    const ids = new Set([...nodes,...edges].map(teil=>teil.id));
    const frei = new Set(nodes.map(box=>box.id));
    for (const {id,nodeIds,label} of groups) {
        if (label!==undefined && (typeof label!=="string" || /[\r\n]/.test(label))) throw Error("Gruppenlabel muss einzeilig sein.");
        if (typeof id!=="string" || !id.trim() || ids.has(id)) throw Error(`Ungültige Gruppen-ID: ${id}`);
        ids.add(id);
        if (!Array.isArray(nodeIds) || nodeIds.length<2) throw Error(`${id}: mindestens zwei Knoten erforderlich.`);
        for (const knoten of nodeIds) {
            if (!frei.delete(knoten)) throw Error(`${id}: Knoten ${knoten} fehlt oder ist bereits gruppiert.`);
        }
    }
}

export function istErgaenzung(box) {
    return box.classId==="solution" || box.classId==="annotation";
}

export function gruppenrahmen({nodes,groups=[]}) {
    return groups.filter(g=>g.label?.trim()).map(gruppe=>{
        const {id,x,y,width,height} = umriss(gruppe,nodes);
        const label = gruppe.label.trim();
        const breite = Math.max(width,textbreite(label)*1.1)+32;
        // Die gepunkteten Bezüge verlassen die Ergänzungen oben.
        let oben = y-38;
        let labelY = y-19;
        if (istErgaenzung(nodes.find(n=>n.id===gruppe.nodeIds[0]))) {
            oben = y-16;
            labelY = y+height+19;
        }
        return {id,label,labelY,nodeIds:gruppe.nodeIds,x:x+(width-breite)/2,y:oben,width:breite,height:height+54};
    });
}

function rahmenBelegt(rahmen,sperren,abstand) {
    return sperren.some(n=>n.x<rahmen.x+rahmen.width+abstand && rahmen.x<n.x+n.width+abstand &&
        n.y<rahmen.y+rahmen.height+abstand && rahmen.y<n.y+n.height+abstand);
}

export function pruefeRahmen(board) {
    const gesetzt = [];
    for (const rahmen of gruppenrahmen(board)) {
        const fremde = board.nodes.filter(n=>!rahmen.nodeIds.includes(n.id));
        if (rahmenBelegt(rahmen,[...fremde,...gesetzt],0))
            throw Error(`Gruppenrahmen ${rahmen.label} überschneidet eine fremde Box oder Gruppe.`);
        gesetzt.push(rahmen);
    }
}

export const rahmenabstand = 10;

export function halteRahmenFrei(board) {
    const gesetzt = [];
    for (const rahmen of gruppenrahmen(board)) {
        const fremde = board.nodes.filter(n=>!rahmen.nodeIds.includes(n.id));
        const sperren = [...fremde,...gesetzt];
        if (rahmenBelegt(rahmen,sperren,rahmenabstand)) {
            const teile = board.nodes.filter(n=>rahmen.nodeIds.includes(n.id));
            const bounds = {x:-1e7,y:-1e7,width:2e7,height:2e7};
            const [platz] = freiePlaetze(sperren,{...rahmen,anchor:rahmen,bounds},rahmenabstand);
            if (!platz || teile.some(n=>n.fixed)) throw Error(`Kein freier Gruppenrahmen für ${rahmen.label}.`);
            for (const n of teile) {
                n.x += platz.x-rahmen.x;
                n.y += platz.y-rahmen.y;
            }
            Object.assign(rahmen,platz);
        }
        gesetzt.push(rahmen);
    }
}

export function vermessePlatz(board) {
    pruefeGruppen(board);
    const gruppen = (board.groups || []).map(gruppe=>umriss(gruppe,board.nodes));
    const daten = {nodeGaps:luecken(board.nodes),groupGaps:luecken(gruppen)};
    if (board.search) daten.freeRects = freiePlaetze([...board.nodes,...gruppenrahmen(board),...(board.strokes || []).map(strichgrenzen),...board.marks || []],board.search);
    return daten;
}

function umriss({id,nodeIds},knoten) {
    const teile = knoten.filter(box=>nodeIds.includes(box.id));
    const x = Math.min(...teile.map(box=>box.x));
    const y = Math.min(...teile.map(box=>box.y));
    const width = Math.max(...teile.map(box=>box.x+box.width))-x;
    const height = Math.max(...teile.map(box=>box.y+box.height))-y;
    return {id,x,y,width,height};
}

function luecken(boxen) {
    return boxen.flatMap((a,i)=>boxen.slice(i+1).map(b=>{
        const x = Math.max(0,b.x-a.x-a.width,a.x-b.x-b.width);
        const y = Math.max(0,b.y-a.y-a.height,a.y-b.y-b.height);
        return {ids:[a.id,b.id],gap:Math.hypot(x,y)};
    }));
}

export function freiePlaetze(knoten,{width,height,anchor,bounds},abstand=0) {
    if (![width,height,anchor?.x,anchor?.y,bounds?.x,bounds?.y,bounds?.width,bounds?.height].every(Number.isFinite) ||
        Math.min(width,height,bounds.width,bounds.height)<=0) throw Error("Suche benötigt Größe, Anker und Suchbereich.");
    const rechts = bounds.x+bounds.width-width;
    const unten = bounds.y+bounds.height-height;
    if (rechts<bounds.x || unten<bounds.y) return [];
    const xWerte = kandidaten(bounds.x,rechts,anchor.x,knoten.flatMap(box=>[box.x-width-abstand,box.x+box.width+abstand]));
    const plaetze = [];
    for (const x of xWerte) {
        const spalte = knoten.filter(box=>x<box.x+box.width+abstand && x+width+abstand>box.x);
        const sperren = spalte.map(box=>[box.y-height-abstand,box.y+box.height+abstand]).sort((a,b)=>a[0]-b[0]);
        let oben = bounds.y;
        for (const [von,bis] of [...sperren,[unten,Infinity]]) {
            if (oben<=Math.min(von,unten)) {
                const y = Math.max(oben,Math.min(anchor.y,von,unten));
                plaetze.push({x,y,width,height,distance:Math.hypot(x-anchor.x,y-anchor.y)});
            }
            oben = Math.max(oben,bis);
            if (oben>unten) break;
        }
    }
    return plaetze.sort((a,b)=>a.distance-b.distance || a.y-b.y || a.x-b.x).slice(0,20);
}

function kandidaten(min,max,anker,grenzen) {
    return new Set([min,max,anker,...grenzen].filter(wert=>wert>=min && wert<=max));
}
