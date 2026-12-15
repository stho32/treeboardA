"use strict";
import {profil} from "./profile.mjs";

export function standardklassen(board) {
    if (!board.classes) board.classes = [];
    if (!board.numberRanges) board.numberRanges = [];
    for (const {id,name,prefix,color,numberRangeId} of profil(board.treeType || "goalTree").classes) {
        if (!board.numberRanges.some(k=>k.id===numberRangeId)) nummernkreis(board,{id:numberRangeId,prefix});
        if (!board.classes.some(k=>k.id===id)) klasse(board,{id,name,numberRangeId,color});
    }
}

export function nummernkreis(board,{id,prefix,separator,digits,start,step}) {
    let kreis = board.numberRanges.find(k=>k.id===id);
    if (!kreis) {
        kreis = {id,separator:" ",digits:2,start:1,step:1,next:1};
        board.numberRanges.push(kreis);
    }
    const alt = kreis.start;
    for (const [name,wert] of Object.entries({prefix,separator,digits,start,step}))
        if (wert!==undefined) kreis[name] = wert;
    if (alt!==kreis.start || step!==undefined) {
        const schritte = Math.max(0,Math.ceil((kreis.next-kreis.start)/kreis.step));
        kreis.next = kreis.start+schritte*kreis.step;
    }
    pruefeKreis(board,kreis);
}

function pruefeKreis(board,kreis) {
    if (!kreis.id || typeof kreis.prefix!=="string" || !kreis.prefix.trim() || typeof kreis.separator!=="string" ||
        ![kreis.start,kreis.step,kreis.next,kreis.digits].every(Number.isSafeInteger) ||
        kreis.start<0 || kreis.next<0 || kreis.step<1 || kreis.digits<1 || kreis.digits>12)
        throw Error("Ungültiger Nummernkreis.");
    if (board.numberRanges.some(k=>k!==kreis && (k.prefix===kreis.prefix || k.id===kreis.id))) throw Error("Kürzel oder Kreis bereits vergeben.");
}

export function klasse(board,{id,name,color,numberRangeId,symbol,showHeader}) {
    let art = board.classes.find(k=>k.id===id);
    if (!art) {
        art = {id,color:"#d6dfff",symbol:"",showHeader:true};
        board.classes.push(art);
    }
    for (const [feld,wert] of Object.entries({name,color,numberRangeId,symbol,showHeader}))
        if (wert!==undefined) art[feld] = wert;
    pruefeKlasse(board,art);
}

function pruefeKlasse(board,art) {
    if (!art.id || typeof art.name!=="string" || !art.name.trim() || !/^#[\da-f]{6}$/i.test(art.color) ||
        typeof art.symbol!=="string" || typeof art.showHeader!=="boolean" ||
        !board.numberRanges.some(k=>k.id===art.numberRangeId)) throw Error("Ungültige Klasse oder fehlender Nummernkreis.");
}

export function naechsteNummer(board,kreis) {
    const belegt = new Set(board.nodes.filter(box=>box.numberRangeId===kreis.id).map(box=>box.number));
    let nummer = kreis.next;
    while (belegt.has(nummer)) {
        nummer += kreis.step;
        if (!Number.isSafeInteger(nummer)) throw Error("Nummernkreis ausgeschöpft.");
    }
    return nummer;
}

export function vergib(board,box,{classId=box.classId,numberRangeId,number}) {
    if (!classId && !numberRangeId && number===undefined) return;
    standardklassen(board);
    const art = board.classes.find(k=>k.id===classId);
    if (!art) throw Error(`Klasse ${classId} fehlt.`);
    if (!numberRangeId && classId===box.classId) numberRangeId = box.numberRangeId;
    const kreis = board.numberRanges.find(k=>k.id===(numberRangeId || art.numberRangeId));
    if (!kreis) throw Error("Nummernkreis fehlt.");
    if (number===undefined && box.numberRangeId===kreis.id) number = box.number;
    if (number===undefined || number==="auto") {
        number = naechsteNummer(board,kreis);
        kreis.next = number+kreis.step;
    }
    if (board.treeType && classId!==box.classId) {
        const vorgabe = profil(board.treeType).classes.find(k=>k.id===classId);
        if (vorgabe) box.shape = vorgabe.shape;
    }
    Object.assign(box,{classId,numberRangeId:kreis.id,number});
    beschrifte(board,box);
}

export function aktualisiereKennungen(board) {
    for (const kreis of board.numberRanges || []) pruefeKreis(board,kreis);
    for (const art of board.classes || []) pruefeKlasse(board,art);
    for (const box of board.nodes) {
        if (box.classId) beschrifte(board,box);
    }
}

function beschrifte(board,box) {
    const art = board.classes?.find(k=>k.id===box.classId);
    const kreis = board.numberRanges?.find(k=>k.id===box.numberRangeId);
    if (!art || !kreis || !Number.isSafeInteger(box.number) || box.number<0) throw Error(`Ungültige Kennung: ${box.id}`);
    box.label = kreis.prefix+kreis.separator+String(box.number).padStart(kreis.digits,"0");
    const belegung = board.nodes.find(k=>k!==box && k.numberRangeId===kreis.id && k.number===box.number);
    if (belegung) throw Error(`${box.label} belegt durch ${belegung.id}. Nächste freie Nummer: ${naechsteNummer(board,kreis)}`);
    box.header = "";
    if (art.showHeader) box.header = [art.symbol,box.label].filter(Boolean).join(" · ");
    box.headerColor = box.color || art.color;
}
