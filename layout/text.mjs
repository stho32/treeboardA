"use strict";
import {masse} from "./schrift.mjs";

export const zeilenhoehe = masse.groesse+5;
const faktoren = {text:1,rect:1,squareRect:1,roundRect:1,ellipse:Math.SQRT2,diamond:2,hexagon:1,octagon:1};
export const formen = Object.keys(faktoren);

export function einzug(box) {
    if (box.shape==="hexagon" || box.shape==="octagon") return 15;
    return 0;
}

export function vermesse(box) {
    const zeilen = umbruch(box.text,box.maxWidth);
    let breite = Math.ceil(zeilen.reduce((max,text)=>Math.max(max,textbreite(text)),24))+24;
    let hoehe = zeilen.length*zeilenhoehe+20;
    if (box.header) {
        breite -= 2;
        hoehe = zeilen.length*20+36;
        breite = Math.max(breite,innenkopfbreite(box));
    }
    if (box.lagegrund) {
        const faktor = 13/masse.groesse;
        const platz = Math.max(breite-24,Math.min(190,box.maxWidth));
        const zeilen = umbruch(box.lagegrund,platz/faktor);
        const laengste = zeilen.reduce((max,text)=>Math.max(max,textbreite(text)),0);
        breite = Math.max(breite,Math.ceil(laengste*faktor)+24);
        const zusatz = zeilen.length*17+16;
        box.grundbereich = {zeilen,zusatz,breite,hoehe};
        hoehe += zusatz;
    }
    const faktor = formfaktor(box);
    box.width = Math.ceil(breite*faktor)+2*einzug(box);
    box.height = Math.ceil(hoehe*faktor);
}

// Das Label ist der kürzeste Kopf, den kopfzeile zeichnet; passt es, steht der Kopf im Kasten.
function innenkopfbreite(box) {
    if (["ellipse","diamond"].includes(box.shape)) return 0;
    const kennung = box.label || box.header;
    return (Math.ceil(textbreite(kennung)*.82)+8)/formfaktor(box);
}

export function kopfzeile(box) {
    if (!box.header) return "";
    if (textbreite(box.header)*.82<=box.width-8-2*einzug(box)) return box.header;
    return box.label;
}

export function aussenkopf(box) {
    if (!box.header) return false;
    return textbreite(kopfzeile(box))*.82>box.width-8-2*einzug(box) || ["ellipse","diamond"].includes(box.shape);
}

export function textgrenze(box,breite) {
    return Math.max(60,Math.min(2000,Math.round((breite-2*einzug(box))/formfaktor(box)-24)));
}

export function formfaktor(box) {
    return faktoren[box.shape];
}

export function umbruch(text,grenze) {
    const absaetze = text.split(/\r\n?|\n/).map(absatz=>
        absatz.split(/([ \t]+)|(?<=[\p{L}\p{N}][-‐])(?=[\p{L}\p{N}])/u).filter(Boolean));
    // Ein unteilbares Wort erweitert den verfügbaren Platz für alle Zeilen.
    let breite = grenze;
    for (const teile of absaetze) {
        for (const teil of teile) {
            if (teil.trim()) breite = Math.max(breite,textbreite(teil));
        }
    }
    return absaetze.flatMap(teile=>teileAbsatz(teile,breite));
}

function teileAbsatz(teile,grenze) {
    const zeilen = [];
    let zeile = "";
    let breite = 0;
    for (const teil of teile) {
        const laenge = textbreite(teil);
        if (breite+laenge>grenze) {
            if (zeile.trim()) zeilen.push(zeile.trimEnd());
            zeile = "";
            breite = 0;
            if (!teil.trim()) continue;
        }
        zeile += teil;
        breite += laenge;
    }
    if (zeile || !zeilen.length) zeilen.push(zeile);
    return zeilen;
}

export function textbreite(text) {
    let breite = 0;
    for (const zeichen of text) {
        if (Object.hasOwn(masse.breiten,zeichen)) breite += masse.breiten[zeichen];
        else breite += masse.groesse;
    }
    return breite;
}
