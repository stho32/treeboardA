"use strict";
import {randomUUID} from "node:crypto";
import {entwurfsdaten} from "../board/operationen.mjs";
import {validiere} from "./datei.mjs";
import {geloeschteTags,pruefeBestaetigung} from "../board/tags.mjs";
import {geloeschteLayer} from "../board/layer.mjs";

export function sitzung(datei) {
    const empfaenger = new Set();
    const browser = new Set();
    let vorschau = null;
    let abschluss;
    return {...datei,speichern:vollstaendigSpeichern,aendern,verbinde,neuLaden,abschliessen,quittiere};

    function vollstaendigSpeichern({confirmTagRemovals=[],confirmLayerRemovals=[],...board}) {
        const vorher = datei.lesen();
        if (board.revision!==vorher.revision) konflikt("Veraltete Revision.");
        for (const {id,memberCount} of geloeschteLayer(vorher,board)) {
            if (!confirmLayerRemovals.some(e=>e.id===id && e.memberCount===memberCount))
                throw Error(`Der Layer von ${id} hat ${memberCount} ${memberCount===1?"direktes Mitglied":"direkte Mitglieder"}. Bitte zuerst auflösen oder die Anzahl bestätigen.`);
        }
        for (const {id,name,usageCount} of geloeschteTags(vorher,board)) {
            const bestaetigt = confirmTagRemovals.find(tag=>tag.id===id);
            pruefeBestaetigung(name,usageCount,bestaetigt?.usageCount);
        }
        return speichern(board);
    }

    function verbinde(antwort,istBrowser) {
        if (abschluss) konflikt("Die Sitzung wird gerade beendet.");
        antwort.writeHead(200,{"Content-Type":"text/event-stream","Cache-Control":"no-cache"});
        if (antwort.req.method==="HEAD") return antwort.end();
        empfaenger.add(antwort);
        if (istBrowser) browser.add(antwort);
        antwort.on("close",()=>{
            empfaenger.delete(antwort);
            browser.delete(antwort);
            if (abschluss?.offen.has(antwort)) abschluss.abbruch(Error("Ein Browser hat die Verbindung verloren."));
        });
        antwort.write(nachricht());
    }

    function nachricht() {
        return `data: ${JSON.stringify({board:datei.lesen(),preview:vorschau})}\n\n`;
    }

    function melde() {
        const daten = nachricht();
        for (const antwort of empfaenger) antwort.write(daten);
    }

    // Nur Browser puffern Eingaben. API-Abonnenten lesen bis zum letzten Ereignis mit.
    async function abschliessen(stoppeServer) {
        if (abschluss) konflikt("Die Sitzung wird bereits beendet.");
        let frist;
        try {
            await new Promise((fertig,abbruch)=>{
                const offen = new Map();
                abschluss = {offen,fertig,abbruch};
                if (!browser.size) return fertig();
                frist = setTimeout(()=>abbruch(Error("Ein Browser hat das Speichern nicht bestätigt.")),10000);
                for (const antwort of browser) {
                    const token = randomUUID();
                    offen.set(antwort,token);
                    antwort.write(`event: closing\ndata: ${token}\n\n`);
                }
            });
            stoppeServer();
            for (const antwort of empfaenger) antwort.end("event: shutdown\ndata: {}\n\n");
        } catch (fehler) {
            for (const antwort of browser) antwort.write("event: resume\ndata: {}\n\n");
            abschluss = undefined;
            konflikt(fehler.message);
        } finally {
            clearTimeout(frist);
        }
    }

    function quittiere({token,ready}) {
        if (!abschluss) konflikt("Keine laufende Beendigung.");
        const {offen,fertig,abbruch} = abschluss;
        const eintrag = [...offen].find(([,kennung])=>kennung===token);
        if (!eintrag) konflikt("Unbekannte oder bereits bestätigte Anfrage.");
        offen.delete(eintrag[0]);
        if (ready!==true) return abbruch(Error("In einem Browser sind noch Änderungen offen. Bitte dort das Speichern prüfen."));
        if (!offen.size) fertig();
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
