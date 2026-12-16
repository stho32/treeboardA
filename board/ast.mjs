"use strict";
import {istNetz,istZielbaum,istZielknoten,profil} from "./profile.mjs";
import {editKennung} from "./klassen.mjs";
import {struktur} from "../layout/baum.mjs";
import {wirkungsnetz} from "../layout/netz.mjs";
import {istErgaenzung} from "../layout/platz.mjs";

export function eindeutigeEltern(board) {
    if (!istNetz(board)) return struktur(board).eltern;
    const eltern = new Map();
    for (const [id,ziele] of wirkungsnetz(board).ziele) {
        if (ziele.length===1) eltern.set(id,ziele[0]);
    }
    return eltern;
}

export function nachbarAnfuegen(board,id,daten) {
    const elternId = eindeutigeEltern(board).get(id);
    if (!elternId) throw Error("Ein Nachbar braucht einen eindeutigen Elternknoten.");
    const neben = board.nodes.find(n=>n.id===id);
    const pfeil = board.edges.find(k=>k.from===id && k.to===elternId && k.role!=="secondary" && k.role!=="feedback");
    if (!pfeil) throw Error("Hauptpfeil zum Elternknoten fehlt.");
    const operations = kindAnfuegen(board,elternId,{classId:neben.classId,...daten});
    // Im Baum bestimmt die Pfeilfolge die Reihenfolge, im Netz die Knotenfolge.
    const [kind,verbindung] = operations;
    kind.afterId = id;
    verbindung.afterId = pfeil.id;
    // Explizite Hauptpfeile kämen vor allen impliziten der Vorlage.
    if (!pfeil.role) delete verbindung.role;
    return operations;
}

export function vorgabeKlasse(board,eltern) {
    if (istNetz(board)) return profil(board.treeType).classes[0].id;
    if (!istZielbaum(board)) return "";
    if (!eltern) return "goal";
    if (istZielknoten(eltern)) return "factor";
    return "condition";
}

export function kindAnfuegen(board,elternId,{id,kantenId,text,classId,numberRangeId,number}) {
    const eltern = board.nodes.find(n=>n.id===elternId);
    if (!eltern) throw Error("Elternknoten fehlt.");
    if (istErgaenzung(eltern)) throw Error("Eine Ergänzung kann keine Kinder haben.");
    if (classId==="solution" && !istZielbaum(board)) throw Error("Lösungen nur im Goal Tree anfügen.");
    if (classId===undefined) classId = vorgabeKlasse(board,eltern);
    const kennung = editKennung(board,{classId,numberRangeId,number},eltern);
    const kind = {op:"addNode",id,text,...kennung};
    const muster = board.nodes.find(n=>n.classId===classId);
    if (muster) Object.assign(kind,{fill:muster.fill,stroke:muster.stroke,maxWidth:muster.maxWidth});
    const pfeil = {op:"addEdge",id:kantenId,from:id,to:elternId,role:"primary"};
    if (board.treeType==="prerequisiteTree" && classId==="obstacle") pfeil.type = "line";
    const operations = [kind,pfeil];
    if (!istErgaenzung(kind)) erhalteEigeneNote(board,elternId,operations);
    return operations;
}

function erhalteEigeneNote(board,elternId,operations) {
    const stand = board.assessments?.[0];
    const note = stand?.entries.find(e=>e.targetId===elternId);
    if (note?.value==null || note.graded) return;
    // Mit dem ersten Kind wird das bewertete Blatt zum inneren Knoten.
    const entries = stand.entries.map(e=>{
        if (e===note) return {...e,graded:true};
        return e;
    });
    operations.push({op:"update",id:stand.id,entries});
}

export function astLoeschen(board,id) {
    const {knoten,elternId} = bestimmeAst(board,id);
    ergaenzeLetzteLoesungen(board,knoten);
    const betroffeneIds = new Set(knoten);
    for (const k of board.edges) {
        if (knoten.has(k.from) || knoten.has(k.to)) betroffeneIds.add(k.id);
    }
    const operations = entferneBewertungen(board,knoten);
    for (const eintrag of [...board.notes || [],...board.findings || []]) {
        if (betroffeneIds.has(eintrag.targetId)) operations.push({op:"remove",id:eintrag.id});
    }
    // Ältere Dateien verraten den Baumtyp nur über den Zielknoten.
    const ziele = board.nodes.filter(istZielknoten);
    if (!board.treeType && ziele.length && ziele.every(ziel=>knoten.has(ziel.id)))
        operations.push({op:"setTreeType",treeType:"goalTree"});
    for (const id of knoten) operations.push({op:"remove",id});
    return {operations,elternId};
}

function bestimmeAst(board,id) {
    const knoten = new Set([id]);
    const bezug = board.edges.find(k=>k.role==="reference" && k.from===id);
    if (bezug) return {knoten,elternId:bezug.to};
    if (istNetz(board)) {
        const {kinder,ziele} = wirkungsnetz(board);
        for (const ziel of knoten) {
            for (const kind of kinder.get(ziel)) {
                if (ziele.get(kind).every(z=>knoten.has(z))) knoten.add(kind);
            }
        }
        return {knoten,elternId:ziele.get(id)[0]};
    }
    const {eltern,kinder} = struktur(board);
    for (const ziel of knoten) {
        for (const kind of kinder.get(ziel)) knoten.add(kind);
    }
    return {knoten,elternId:eltern.get(id)};
}

function ergaenzeLetzteLoesungen(board,knoten) {
    for (const box of board.nodes.filter(n=>n.classId==="solution")) {
        const bezuege = board.edges.filter(k=>k.from===box.id && k.role==="reference");
        if (bezuege.length && bezuege.every(k=>knoten.has(k.to))) knoten.add(box.id);
    }
}

function entferneBewertungen(board,knoten) {
    const stand = board.assessments?.[0];
    if (!stand) return [];
    const entries = stand.entries.filter(e=>!knoten.has(e.targetId));
    if (entries.length===stand.entries.length) return [];
    return [{op:"update",id:stand.id,entries}];
}
