"use strict";
import {istZielbaum,profil} from "./profile.mjs";

const ncStart = 100;

export function klassenangebot(board) {
    // Beim Öffnen des Dialogs auch für alte Boards nur die Auswahllisten ergänzen.
    const angebot = {...board,classes:board.classes?.slice(),numberRanges:board.numberRanges?.slice()};
    standardklassen(angebot);
    return angebot;
}

export function standardklassen(board) {
    if (!board.classes) board.classes = [];
    if (!board.numberRanges) board.numberRanges = [];
    for (const {id,name,prefix,color,numberRangeId} of profil(board.treeType || "goalTree").classes) {
        if (!board.numberRanges.some(k=>k.id===numberRangeId)) {
            let start = 1;
            if (numberRangeId==="nc" && istZielbaum(board)) start = ncStart;
            nummernkreis(board,{id:numberRangeId,prefix,start});
        }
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

function kreisFuer({classes,numberRanges},classId,numberRangeId) {
    const art = classes.find(k=>k.id===classId);
    if (!art) throw Error(`Klasse ${classId} fehlt.`);
    const kreis = numberRanges.find(k=>k.id===(numberRangeId || art.numberRangeId));
    if (!kreis) throw Error("Nummernkreis fehlt.");
    return kreis;
}

export function nummernvorgabe(angebot,classId,numberRangeId,eltern) {
    const gleicheKlasse = eltern?.classId===classId;
    if (!numberRangeId && gleicheKlasse) numberRangeId = eltern.numberRangeId;
    const kreis = kreisFuer(angebot,classId,numberRangeId);
    let ab = kreis.next;
    if (gleicheKlasse && eltern.numberRangeId===kreis.id) ab = eltern.number+1;
    // Importierte Zielbäume können trotz dreistelliger NC noch bei 1 zählen.
    if (kreis.id==="nc") ab = Math.max(ab,ncStart);
    return {kreis,ab};
}

export function naechsteNummer(board,kreis,ab=kreis.next) {
    if (kreis.id==="nc" && kreis.start===1 && istZielbaum(board)) ab = Math.max(ab,ncStart);
    const belegt = new Set(board.nodes.filter(box=>box.numberRangeId===kreis.id && !box.suffix).map(box=>box.number));
    const schritte = Math.max(0,Math.ceil((ab-kreis.start)/kreis.step));
    let nummer = kreis.start+schritte*kreis.step;
    while (Number.isSafeInteger(nummer)) {
        if (!belegt.has(nummer)) return nummer;
        nummer += kreis.step;
    }
    throw Error("Nummernkreis ausgeschöpft.");
}

export function liesNummer(eingabe) {
    const treffer = eingabe.trim().match(/^(\d+)([a-z])?$/);
    if (!treffer) throw Error("Bitte eine ganze Zahl mit höchstens einem Buchstaben (a–z) eingeben, z. B. 102a.");
    return {number:Number(treffer[1]),suffix:treffer[2]};
}

export function nummerntext({number,suffix=""},stellen=1) {
    if (number===undefined) return "";
    return String(number).padStart(stellen,"0")+suffix;
}

export function editKennung(board,{classId,numberRangeId,number,suffix},eltern,bisher) {
    if (!classId) return {};
    const {kreis,ab} = nummernvorgabe(klassenangebot(board),classId,numberRangeId,eltern);
    const kennung = {classId,numberRangeId:kreis.id,number,suffix};
    if (number===undefined && suffix===undefined) {
        kennung.number = naechsteNummer(board,kreis,ab);
        // Nur die reguläre Automatik rückt den Zähler weiter, ein Ast darf frühere Lücken füllen.
        if (kennung.number===naechsteNummer(board,kreis)) kennung.number = "auto";
    } else pruefeEditNummer(board,kennung,bisher);
    return kennung;
}

function pruefeEditNummer(board,kennung,bisher) {
    pruefeNummer(kennung);
    if (bisher && gleicheNummer(bisher,kennung)) return;
    if (kennung.numberRangeId==="nc" && kennung.number<ncStart) throw Error(`NC-Nummern beginnen bei ${ncStart}.`);
    const belegt = belegung(board,kennung);
    if (belegt) throw Error(`${belegt.label} ist bereits durch „${belegt.text || belegt.id}“ belegt.`);
}

function pruefeNummer({number,suffix=""}) {
    if (!Number.isSafeInteger(number) || number<0) throw Error("Bitte eine gültige ganze Nummer eingeben.");
    if (typeof suffix!=="string" || !/^[a-z]?$/.test(suffix)) throw Error("Als Suffix ist ein Kleinbuchstabe von a bis z erlaubt.");
}

function gleicheNummer(a,b) {
    return a.numberRangeId===b.numberRangeId && a.number===b.number && (a.suffix || "")===(b.suffix || "");
}

function belegung(board,kennung) {
    return board.nodes.find(box=>box!==kennung && gleicheNummer(box,kennung));
}

export function vergib(board,box,{classId=box.classId,numberRangeId,number,suffix}) {
    if (!classId && !numberRangeId && number===undefined && suffix===undefined) return;
    standardklassen(board);
    if (!numberRangeId && classId===box.classId) numberRangeId = box.numberRangeId;
    const kreis = kreisFuer(board,classId,numberRangeId);
    vergibNummer(board,box,kreis,number,suffix);
    if (board.treeType && classId!==box.classId) {
        const vorgabe = profil(board.treeType).classes.find(k=>k.id===classId);
        if (vorgabe) box.shape = vorgabe.shape;
    }
    Object.assign(box,{classId,numberRangeId:kreis.id});
    beschrifte(board,box);
}

function vergibNummer(board,box,kreis,number,suffix) {
    if (number===undefined && box.numberRangeId===kreis.id) {
        number = box.number;
        if (suffix===undefined) suffix = box.suffix;
    }
    if (number===undefined || number==="auto") {
        if (suffix!==undefined && suffix!=="") throw Error("Ein Suffix braucht eine manuell vergebene Nummer.");
        number = naechsteNummer(board,kreis);
        kreis.next = number+kreis.step;
    }
    box.number = number;
    if (suffix===undefined || suffix==="") delete box.suffix;
    else box.suffix = suffix;
}

export function aktualisiereKennungen(board) {
    for (const kreis of board.numberRanges || []) pruefeKreis(board,kreis);
    for (const art of board.classes || []) pruefeKlasse(board,art);
    for (const box of board.nodes) {
        if (box.classId) beschrifte(board,box);
        else if (box.suffix!==undefined) throw Error(`Suffix ohne Knotenklasse: ${box.id}`);
    }
}

function beschrifte(board,box) {
    const art = board.classes?.find(k=>k.id===box.classId);
    const kreis = board.numberRanges?.find(k=>k.id===box.numberRangeId);
    if (!art || !kreis) throw Error(`Ungültige Kennung: ${box.id}`);
    pruefeNummer(box);
    box.label = kreis.prefix+kreis.separator+nummerntext(box,kreis.digits);
    const belegt = belegung(board,box);
    if (belegt) throw Error(`${box.label} belegt durch ${belegt.id}. Nächste freie Nummer: ${naechsteNummer(board,kreis)}`);
    box.header = "";
    if (art.showHeader) box.header = [art.symbol,box.label].filter(Boolean).join(" · ");
    box.headerColor = box.color || art.color;
}

export function findeKnoten(knoten,eingabe) {
    const id = eingabe.trim();
    const begriff = suchtext(id);
    if (!begriff) return [];
    const kennung = kompakteKennung(begriff);
    const genau = [], teilweise = [], imText = [];
    for (const box of knoten) {
        const kennungen = [box.id,box.label || ""].map(suchtext);
        const kompakt = kennungen.map(kompakteKennung);
        if (box.id===id) genau.unshift(box);
        else if (kompakt.includes(kennung)) genau.push(box);
        else if (kennungen.some(k=>k.includes(begriff)) || kompakt.some(k=>k.includes(kennung))) teilweise.push(box);
        else if (suchtext(box.text).includes(begriff) || (box.description && suchtext(box.description).includes(begriff))) imText.push(box);
    }
    return [...genau,...teilweise,...imText];
}

function suchtext(text) {
    return text.trim().toLowerCase().replace(/\s+/g," ");
}

function kompakteKennung(text) {
    return text.replace(/[ #]+(?=\d)/g,"");
}
