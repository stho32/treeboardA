"use strict";
import {struktur} from "../layout/baum.mjs";
import {istZielbaum} from "../board/profile.mjs";

export const statusnamen = {open:"Offen",clarifying:"In Klärung",confirmed:"Bestätigt",
    rejected:"Begründet verworfen",fixed:"Behoben",recheck:"Erneut prüfen",passed:"Ohne Einwand"};
export const schwere = {objection:"Einwand",question:"Klärungsbedarf",suggestion:"Vorschlag",pass:"Ohne Einwand"};
export const kategorien = {explanation:"Erklärung",observation:"Beobachtung",workshop:"Workshop"};

const pruefstatus = ["checked","discuss","unchecked"];

export function setzePruefstand(board,{targetId,status,note}) {
    if (!board.checks) board.checks = [];
    let eintrag = board.checks.find(e=>e.targetId===targetId);
    if (!eintrag) {
        eintrag = {targetId};
        board.checks.push(eintrag);
    }
    eintrag.status = status;
    if (note!==undefined) eintrag.note = note;
}

export function pruefstaende(board) {
    const gespeichert = new Map((board.checks || []).map(e=>[e.targetId,e]));
    return new Map(board.nodes.map(({id})=>[id,gespeichert.get(id) || {targetId:id,status:"unchecked"}]));
}

export function pruefkontext(board,status) {
    if (status!==null && !pruefstatus.includes(status)) throw Error("Unbekannter Prüfstatus.");
    const staende = pruefstaende(board);
    const checks = board.nodes.filter(n=>status===null || staende.get(n.id).status===status)
        .map(({id,label,text})=>({...staende.get(id),label,text}));
    const ids = new Set(checks.map(e=>e.targetId));
    const edges = board.edges.filter(k=>ids.has(k.from) || ids.has(k.to))
        .map(({id,from,to,role,type,text})=>({id,from,to,role,type,text}));
    return {revision:board.revision,checks,edges};
}

function pruefePruefstaende(board) {
    if (!Array.isArray(board.checks)) throw Error("checks muss eine Liste sein.");
    const frei = new Set(board.nodes.map(n=>n.id));
    for (const eintrag of board.checks) {
        if (!frei.delete(eintrag.targetId)) throw Error("Prüfknoten fehlt oder ist doppelt.");
        if (!pruefstatus.includes(eintrag.status)) throw Error("Unbekannter Prüfstatus.");
        pruefeTexte(eintrag,["note"]);
    }
}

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
    if (board.checks!==undefined) pruefePruefstaende(board);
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
    if (stand.scale!=="schulnoten") throw Error('Für Lagebilder ist nur die Skala "schulnoten" (1–6) zulässig.');
    if (!datum(stand.date) || !Array.isArray(stand.entries)) throw Error("Lagebild benötigt Stichtag und Einträge.");
    pruefeTexte(stand,["note"]);
    const bekannt = new Set();
    for (const e of stand.entries) {
        if (!kinder.has(e.targetId) || bekannt.has(e.targetId)) throw Error("Ziel fehlt oder ist doppelt.");
        bekannt.add(e.targetId);
        if (e.value!=null && (!gueltigeNote(e.value) || (kinder.get(e.targetId).length && e.graded!==true)))
            throw Error(`Ungültige Bewertung für ${e.targetId}.`);
        if (e.checked!==undefined && !datum(e.checked)) throw Error("Ungültiges Prüfdatum.");
        if (e.due!==undefined && !datum(e.due)) throw Error("Ungültige Wiedervorlage.");
        pruefeTexte(e,["note","evidence"]);
    }
}

function gueltigeNote(wert) {
    return Number.isFinite(wert) && wert>=1 && wert<=6 && Number.isInteger(wert*10);
}

export function notenAenderung(board,ids,bewertung) {
    const bewertet = new Set(board.assessments[0].entries.filter(e=>e.value!=null).map(e=>e.targetId));
    return ids.filter(id=>bewertung.value!=null || bewertung.note!==undefined || bewertet.has(id))
        .map(targetId=>({op:"setAssessmentEntry",targetId,...bewertung,value:bewertung.value ?? null}));
}

export function setzeBewertung(board,{targetId,value,note}) {
    if (!istZielbaum(board)) throw Error("Das Lagebild ist nur beim Goal Tree aktiv.");
    const stand = board.assessments?.[0];
    if (!stand) throw Error("Zuerst ein Lagebild anlegen.");
    const kinder = struktur(board).kinder.get(targetId);
    if (!kinder) throw Error("Ziel der Bewertung fehlt.");
    if (value!==null && !gueltigeNote(value)) throw Error("Ungültige Bewertung. Zum Zurücksetzen null verwenden.");
    let eintrag = stand.entries.find(e=>e.targetId===targetId);
    if (value===null && eintrag?.value==null && note===undefined) return;
    if (!eintrag) {
        eintrag = {targetId};
        stand.entries.push(eintrag);
    }
    if (value===null) delete eintrag.value;
    else eintrag.value = value;
    if (eintrag.graded || kinder.length) eintrag.graded = value!==null;
    if (note!==undefined) eintrag.note = note;
    eintrag.checked = stand.date;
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
        const kindwerte = kinder.get(id).map(ast);
        const ids = [id,...kindwerte.flatMap(kind=>kind.ids)];
        const elemente = ids.flatMap(n=>[n,...pfeile.get(n)]);
        const lage = astbewertung(id,ids,kinder,eintraege);
        const kinderOhneNote = kindwerte.filter(kind=>kind.note===null).length;
        const fehlenKindnoten = kindwerte.length>1 && kinderOhneNote>0;
        const teilbewertet = lage.note!==null && (fehlenKindnoten || kindwerte.some(kind=>kind.teilbewertet));
        const wert = {...pruefstand(elemente,befunde),...lage,ids,eintrag:eintraege.get(id),
            anzahlKinder:kindwerte.length,kinderOhneNote,teilbewertet};
        ergebnis.set(id,wert);
        return wert;
    }
    for (const n of board.nodes) ast(n.id);
    return ergebnis;
}

function astbewertung(id,ids,kinder,eintraege) {
    const bedingungen = ids.filter(n=>!kinder.get(n).length || eintraege.get(n)?.graded);
    const lage = bewertung(bedingungen,eintraege);
    const eintrag = eintraege.get(id);
    if (!eintrag?.graded || eintrag.value==null) return lage;
    const {note,index} = bewertung([id],eintraege);
    return {...lage,note,index};
}

function pruefstand(ids,befunde) {
    const alle = ids.flatMap(id=>befunde.get(id));
    const offenListe = alle.filter(offen);
    const rang = Object.keys(schwere);
    offenListe.sort((a,b)=>rang.indexOf(a.severity)-rang.indexOf(b.severity));
    return {alle,offen:offenListe,geprueft:new Set(alle.map(f=>f.targetId)).size,umfang:ids.length};
}

function bewertung(ids,eintraege) {
    const werte = ids.map(id=>eintraege.get(id)?.value).filter(w=>w!=null);
    const basis = {anzahl:ids.length,bewertet:werte.length,index:null,note:null,kritisch:0};
    if (!werte.length) return basis;
    // Ganze Zehntel bis zur letzten Rundung, auch bei halben Rundungsschritten.
    const mittelInZehnteln = werte.reduce((summe,wert)=>summe+wert*10,0)/werte.length;
    const verteilung = [...new Set(werte)].sort((a,b)=>a-b)
        .map(w=>({wert:w,anzahl:werte.filter(v=>v===w).length}));
    return {...basis,index:Math.round((60-mittelInZehnteln)*2),note:Math.round(mittelInZehnteln)/10,
        kritisch:werte.filter(w=>w>=3.5).length,verteilung,schlechtester:verteilung.at(-1).wert};
}
