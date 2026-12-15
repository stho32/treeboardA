"use strict";
import {struktur} from "../layout/baum.mjs";

export const statusnamen = {open:"Offen",clarifying:"In Klärung",confirmed:"Bestätigt",
    rejected:"Begründet verworfen",fixed:"Behoben",recheck:"Erneut prüfen",passed:"Ohne Einwand"};
export const schwere = {objection:"Einwand",question:"Klärungsbedarf",suggestion:"Vorschlag",pass:"Ohne Einwand"};
export const kategorien = {explanation:"Erklärung",observation:"Beobachtung",workshop:"Workshop"};
export const skalen = {
    grade4:["Ideal","1. Abstufung","2. Abstufung","Voll versaut"],
    schulnoten:[1,2,3,4,5,6],ampel3:["grün","gelb","rot"],stufen5:[5,4,3,2,1],stufen10:[10,9,8,7,6,5,4,3,2,1]
};

export function entscheideBefund(board,{id,status,reason=""}) {
    const befund = board.findings?.find(f=>f.id===id);
    if (!befund) throw Error("Befund fehlt.");
    pruefeEntscheidung({status,reason});
    befund.history.push({status,reason,date:new Date().toISOString()});
    befund.status = status;
}

function pruefeEntscheidung({status,reason}) {
    if (!Object.hasOwn(statusnamen,status)) throw Error("Unbekannter Prüfstatus.");
    if (typeof reason!=="string" || (status==="rejected" && !reason.trim())) throw Error("Begründung fehlt.");
}

export function offen(f) {
    return !["fixed","rejected","passed"].includes(f.status);
}

export function pruefeEbenen(board,ziele) {
    if (!board.findings && !board.notes && !board.assessments) return;
    const staende = new Map((board.assessments || []).map(s=>[s.id,s]));
    if (staende.size>1) throw Error("Pro Datei ist nur ein Lagebild möglich. Für einen weiteren Stichtag die Datei kopieren.");
    const {kinder} = struktur(board);
    for (const stand of staende.values()) {
        pruefeStand(stand,kinder);
    }
    for (const n of board.notes || []) {
        if (!ziele.has(n.targetId)) throw Error("Ziel der Notiz fehlt.");
        if (!Object.hasOwn(kategorien,n.kind) || !inhalt(n.text)) throw Error("Notizart oder Text fehlt.");
        if (n.assessmentId!==undefined && !staende.has(n.assessmentId)) throw Error("Lagebild der Notiz fehlt.");
    }
    for (const f of board.findings || []) {
        if (!ziele.has(f.targetId)) throw Error("Ziel des Befunds fehlt.");
        if (!Object.hasOwn(schwere,f.severity) || !inhalt(f.criterion) || !inhalt(f.question))
            throw Error("Prüfkriterium, Frage und Schweregrad erforderlich.");
        if (!Array.isArray(f.history) || !f.history.length || f.history.at(-1).status!==f.status)
            throw Error("Unvollständiger Entscheidungsverlauf.");
        for (const eintrag of f.history) {
            pruefeEntscheidung(eintrag);
            if (!Number.isFinite(Date.parse(eintrag.date))) throw Error("Ungültiger Entscheidungszeitpunkt.");
        }
        pruefeTexte(f,["counterexample","recommendation","proposal"]);
    }
}

function inhalt(text) {
    return typeof text==="string" && text.trim().length>0;
}

function pruefeTexte(teil,felder) {
    for (const feld of felder)
        if (teil[feld]!==undefined && typeof teil[feld]!=="string") throw Error(`Text erwartet: ${feld}`);
}

function datum(wert) {
    return /^\d{4}-\d\d-\d\d$/.test(wert) && Number.isFinite(Date.parse(wert)) &&
        new Date(wert).toISOString().slice(0,10)===wert;
}

function pruefeStand(stand,kinder) {
    if (!datum(stand.date) || !Object.hasOwn(skalen,stand.scale) || !Array.isArray(stand.entries))
        throw Error("Lagebild benötigt Stichtag, Skala und Einträge.");
    pruefeTexte(stand,["note"]);
    const bekannt = new Set();
    for (const e of stand.entries) {
        if (!kinder.has(e.targetId) || bekannt.has(e.targetId)) throw Error("Ziel fehlt oder ist doppelt.");
        bekannt.add(e.targetId);
        if (e.value!=null && (!gueltigeNote(skalen[stand.scale],e.value) || (kinder.get(e.targetId).length && e.graded!==true)))
            throw Error(`Ungültige Bewertung für ${e.targetId}.`);
        if (e.checked!==undefined && !datum(e.checked)) throw Error("Ungültiges Prüfdatum.");
        if (e.due!==undefined && !datum(e.due)) throw Error("Ungültige Wiedervorlage.");
        pruefeTexte(e,["note","evidence"]);
    }
}

function gueltigeNote(stufen,wert) {
    if (typeof stufen[0]==="string") return stufen.includes(wert);
    return Number.isFinite(wert) && wert>=1 && wert<=stufen.length && Number.isInteger(wert*10);
}

// Für Kanten zählt die Quellbedingung. Zweitnennungen erzeugen keinen zweiten Teilbaum.
export function auswertung(board,stand) {
    const {kinder} = struktur(board);
    const ergebnis = new Map();
    const eintraege = new Map((stand?.entries || []).map(e=>[e.targetId,e]));
    const pfeile = new Map(board.nodes.map(n=>[n.id,[]]));
    for (const k of board.edges) pfeile.get(k.from).push(k.id);
    const befunde = new Map([...board.nodes,...board.edges].map(t=>[t.id,[]]));
    for (const f of board.findings || []) befunde.get(f.targetId).push(f);
    for (const k of board.edges) ergebnis.set(k.id,pruefstand([k.id],befunde));
    function ast(id) {
        if (ergebnis.has(id)) return ergebnis.get(id);
        const teil = kinder.get(id).map(ast);
        const ids = [id,...teil.flatMap(t=>t.ids)];
        const elemente = ids.flatMap(n=>[n,...pfeile.get(n)]);
        const lage = astbewertung(id,ids,kinder,eintraege,stand?.scale);
        const wert = {...pruefstand(elemente,befunde),...lage,ids,eintrag:eintraege.get(id)};
        ergebnis.set(id,wert);
        return wert;
    }
    for (const n of board.nodes) ast(n.id);
    return ergebnis;
}

function astbewertung(id,ids,kinder,eintraege,skala) {
    const bedingungen = ids.filter(n=>!kinder.get(n).length || eintraege.get(n)?.graded);
    const lage = bewertung(bedingungen,eintraege,skala);
    const eintrag = eintraege.get(id);
    if (!eintrag?.graded || eintrag.value==null) return lage;
    const {note,index} = bewertung([id],eintraege,skala);
    return {...lage,note,index};
}

function pruefstand(ids,befunde) {
    const alle = ids.flatMap(id=>befunde.get(id));
    const offenListe = alle.filter(offen);
    const rang = Object.keys(schwere);
    offenListe.sort((a,b)=>rang.indexOf(a.severity)-rang.indexOf(b.severity));
    return {alle,offen:offenListe,geprueft:new Set(alle.map(f=>f.targetId)).size,umfang:ids.length};
}

function bewertung(ids,eintraege,skala) {
    const werte = ids.map(id=>eintraege.get(id)?.value).filter(w=>w!=null);
    const basis = {anzahl:ids.length,bewertet:werte.length,index:null,note:null,kritisch:0};
    if (!werte.length) return basis;
    const stufen = skalen[skala];
    // Ganze Zehntel bis zur letzten Rundung, auch bei halben Rundungsschritten.
    let maximum = (stufen.length-1)*10;
    if (skala==="grade4") maximum = 60;
    function mangel(wert) {
        if (skala==="grade4") return [0,10,30,60][stufen.indexOf(wert)];
        if (skala==="ampel3") return stufen.indexOf(wert)*10;
        return Math.abs(wert*10-stufen[0]*10);
    }
    const maengel = werte.map(mangel);
    const summe = maengel.reduce((gesamt,m)=>gesamt+m,0);
    const gesamt = maximum*werte.length;
    const verteilung = [...new Set(werte)].sort((a,b)=>mangel(a)-mangel(b))
        .map(w=>({wert:w,anzahl:werte.filter(v=>v===w).length}));
    return {...basis,index:Math.round(100*(gesamt-summe)/gesamt),note:(10+Math.round(50*summe/gesamt))/10,
        kritisch:maengel.filter(m=>m*2>=maximum).length,verteilung,schlechtester:verteilung.at(-1).wert};
}
