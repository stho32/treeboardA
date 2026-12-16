"use strict";
import {istNetz,istZielbaum,istZielknoten,profil} from "./profile.mjs";
import {editKennung} from "./klassen.mjs";
import {istErgaenzung} from "../layout/platz.mjs";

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
