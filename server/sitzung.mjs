"use strict";
import {randomUUID} from "node:crypto";
import {entwurfsdaten} from "../board/operationen.mjs";
import {validiere} from "./datei.mjs";

export function sitzung(datei) {
    const empfaenger = new Set();
    let vorschau = null;
    return {...datei,speichern,aendern,verbinde,neuLaden};

    function verbinde(antwort) {
        antwort.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache"});
        if (antwort.req.method==="HEAD") return antwort.end();
        empfaenger.add(antwort);
        antwort.on("close",()=>empfaenger.delete(antwort));
        antwort.write(nachricht());
    }

    function nachricht() {
        return `data: ${JSON.stringify({board:datei.lesen(),preview:vorschau})}\n\n`;
    }

    function melde() {
        const daten = nachricht();
        for (const antwort of empfaenger) antwort.write(daten);
    }

    function aendern(auftrag) {
        const {baseRevision,mode="apply",previewId} = auftrag;
        if (previewId && previewId!==vorschau?.previewId) konflikt("Vorschau nicht mehr aktuell.");
        if (mode==="discard" && previewId) {
            vorschau = null;
            melde();
            return {revision:datei.lesen().revision};
        }
        if (!Number.isSafeInteger(baseRevision)) throw Error("baseRevision erforderlich.");
        if (baseRevision!==datei.lesen().revision) konflikt("Veraltete Revision.");
        if (previewId) {
            if (mode!=="apply" || auftrag.operations) throw Error("Vorschau nur übernehmen oder verwerfen.");
            return speichern(vorschau.board);
        }
        const entwurf = entwurfsdaten(datei.lesen(),auftrag);
        if (mode==="apply") return speichern(entwurf);
        if (mode!=="preview") throw Error("Unbekannter Modus.");
        const board = validiere(entwurf);
        if (vorschau) konflikt("Es liegt bereits eine Vorschau vor.");
        vorschau = {previewId:randomUUID(),baseRevision,board};
        melde();
        return vorschau;
    }

    function konflikt(text) {
        throw Object.assign(Error(text),{status:409});
    }

    function speichern(board) {
        const neu = datei.speichern(board);
        vorschau = null;
        melde();
        return neu;
    }

    function neuLaden() {
        const neu = datei.neuLaden();
        vorschau = null;
        melde();
        return neu;
    }
}
