"use strict";
import {accessSync,constants,linkSync,lstatSync,readFileSync,renameSync,unlinkSync,writeFileSync} from "node:fs";
import {basename,dirname,join} from "node:path";
import {randomUUID} from "node:crypto";
import {isDeepStrictEqual} from "node:util";
import {pruefe,pruefeStruktur} from "../layout/review.mjs";
import {formen} from "../layout/text.mjs";
import {autoLayout,baumdaten} from "../board/dokument.mjs";
import {ordneBezuegeZu} from "../layout/baum.mjs";
import {profil,istZielbaum} from "../board/profile.mjs";
import {pruefeGruppen,pruefeRahmen} from "../layout/platz.mjs";
import {aktualisiereKennungen} from "../board/klassen.mjs";
import {pruefeZusaetze} from "../board/zusaetze.mjs";
import {pruefeGroesse} from "../board/grenzen.mjs";

export function oeffne(pfad) {
    const status = lstatSync(pfad,{throwIfNoEntry:false});
    accessSync(dirname(pfad),constants.W_OK);
    if (!status) {
        const leer = {version:1,revision:0,nodes:[],edges:[],groups:[],strokes:[]};
        schreibe(pfad,formatiere(leer),inhalt=>linkSync(inhalt,pfad),0o600);
    } else if (!status.isFile()) throw Error("Eine reguläre Datei ist erforderlich.");
    accessSync(pfad,constants.R_OK | constants.W_OK);
    let original = readFileSync(pfad,"utf8");
    let board = validiere(JSON.parse(original));
    return {name:basename(pfad),lesen:()=>board,speichern,neuLaden};

    function neuLaden() {
        const text = readFileSync(pfad,"utf8");
        if (text===original) return board;
        const neu = validiere(JSON.parse(text));
        neu.revision = Math.max(board.revision+1,neu.revision);
        pruefeGroesse(neu);
        original = text;
        board = neu;
        return board;
    }

    function speichern(entwurf) {
        if (entwurf?.revision!==board.revision) konflikt("Veraltete Revision.");
        const neu = validiere({...entwurf,revision:board.revision+1});
        if (!istZielbaum(neu) && !isDeepStrictEqual(neu.assessments || [],board.assessments || []))
            throw Error("Das Lagebild ist nur beim Goal Tree aktiv.");
        const text = formatiere(neu);
        schreibe(pfad,text,temp=>{
            if (!lstatSync(pfad).isFile() || readFileSync(pfad,"utf8")!==original)
                konflikt("Datei wurde außerhalb des Boards geändert.");
            renameSync(temp,pfad);
        },lstatSync(pfad).mode & 0o777);
        original = text;
        board = neu;
        return board;
    }
}

function konflikt(text) {
    throw Object.assign(Error(text),{status:409});
}

function formatiere(board) {
    return JSON.stringify(baumdaten(board),null,2)+"\n";
}

function schreibe(pfad,text,uebernehme,modus) {
    const temp = join(dirname(pfad),`.treeboard-${randomUUID()}.tmp`);
    try {
        writeFileSync(temp,text,{flag:"wx",mode:modus,flush:true});
        uebernehme(temp);
    } finally {
        if (lstatSync(temp,{throwIfNoEntry:false})) unlinkSync(temp);
    }
}

export function validiere(board) {
    if (board?.version!==1) throw Error("Unbekannte Board-Version.");
    if (board.routed) throw Error("Druckgeometrie ist kein bearbeitbares Board.");
    if (!Number.isSafeInteger(board.revision) || board.revision<0 ||
        ![board.nodes,board.edges,board.groups,board.strokes].every(Array.isArray))
        throw Error("Ungültiges Board-Format.");
    if (board.treeType!==undefined) profil(board.treeType);
    pruefeStruktur(board.nodes,board.edges);
    pruefeLayoutvorgaben(board);
    const daten = baumdaten(board);
    pruefeInhalte(daten);
    const bild = autoLayout(daten);
    pruefeGroesse(bild);
    pruefeRahmen(bild);
    const ueberdeckungen = pruefe(bild).issues.filter(befund=>befund.type==="overlap");
    if (ueberdeckungen.length)
        throw Object.assign(Error(`Überdeckung: ${ueberdeckungen.flatMap(befund=>befund.ids).join(", ")}`),{issues:ueberdeckungen});
    return bild;
}

function pruefeLayoutvorgaben({columns,align,upwardSecondary,compactWidth,levelGap,spacing,spacingY}) {
    for (const wert of [columns,align,upwardSecondary]) {
        if (wert!==undefined && typeof wert!=="boolean") throw Error("Ungültige Layoutoption.");
    }
    if (compactWidth!==undefined && (!Number.isFinite(compactWidth) || compactWidth<320 || compactWidth>4000))
        throw Error("Kompakte Anordnung braucht 320–4000 px.");
    if (levelGap!==undefined && (!Number.isFinite(levelGap) || levelGap<16)) throw Error("Ungültiger Ebenenabstand.");
    for (const achse of [spacing,spacingY]) {
        if (achse===undefined) continue;
        if (!achse || typeof achse!=="object" || Object.values(achse).some(w=>!Number.isFinite(w) || w<0 || w>1000))
            throw Error("Ungültige Abstände.");
    }
}

function pruefeInhalte(board) {
    aktualisiereKennungen(board);
    ordneBezuegeZu(board);
    pruefeZusaetze(board);
    pruefeGruppen(board);
    for (const box of board.nodes) {
        if (!formen.includes(box.shape) || !Number.isFinite(box.maxWidth) ||
            box.maxWidth<60 || box.maxWidth>2000 || !farbe(box.fill)) throw Error(`Ungültige Form: ${box.id}`);
    }
    for (const teil of [...board.nodes,...board.edges]) {
        if (typeof teil.text!=="string" || !farbe(teil.stroke)) throw Error(`Text oder Kontur fehlt: ${teil.id}`);
        if (teil.color!==undefined && !farbe(teil.color)) throw Error(`Ungültige Kopffarbe: ${teil.id}`);
    }
}

function farbe(wert) {
    return typeof wert==="string" && /^#[\da-f]{6}$/i.test(wert);
}
