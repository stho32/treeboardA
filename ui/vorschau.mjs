"use strict";
import {formatiere} from "./markdown.mjs";

const feld = id=>document.getElementById(id);
let timer;

export function zeigeVorschau(board,vorschau,bisher) {
    const dialog = feld("metadatenDiff");
    dialog.close();
    feld("differenzen").replaceChildren();
    const details = feld("vorschauDetails");
    const meldung = feld("vorschauEnde");
    clearTimeout(timer);
    meldung.hidden = true;
    if (!vorschau) {
        if (bisher && !details.hidden) {
            meldung.textContent = board.revision===bisher.baseRevision ? "Vorschau verworfen" :
                unterschiede(bisher.board,board).length ? "Vorschau durch neuen Stand ersetzt" : "Vorschau übernommen";
            meldung.hidden = false;
            timer = setTimeout(()=>{meldung.hidden = true;},4500);
        }
        details.onclick = null;
        return;
    }
    const neu = vorschau.board;
    const differenz = neu.nodes.length-board.nodes.length;
    const teile = [`Vorschau · ${neu.nodes.length} Formen (${differenz})`,`${neu.edges.length} Pfeile`];
    const aenderungen = unterschiede(board,neu);
    details.hidden = !aenderungen.length;
    if (aenderungen.length) teile.push(`Tags und Beschreibungen: ${aenderungen.length} Änderungen`);
    feld("vorschau").querySelector("span").textContent = teile.join(" · ");
    details.onclick = ()=>{
        feld("differenzen").replaceChildren(...aenderungen.map(zeigeVergleich));
        dialog.showModal();
        dialog.scrollTop = 0;
    };
}

function unterschiede(vorher,nachher) {
    const aenderungen = [];
    for (const art of ["tags","nodes"]) {
        const alt = new Map(vorher[art]?.map(e=>[e.id,e]));
        const neu = new Map(nachher[art]?.map(e=>[e.id,e]));
        for (const id of new Set([...alt.keys(),...neu.keys()])) {
            const a = alt.get(id), b = neu.get(id);
            if (a?.name===b?.name && (a?.description ?? "")===(b?.description ?? "") &&
                JSON.stringify(a?.tagIds ?? [])===JSON.stringify(b?.tagIds ?? [])) continue;
            const titel = art==="tags" ? `Tag · ${b?.name || a.name}` : `Knoten · ${b?.label || a?.label || id}`;
            aenderungen.push({titel,a,b,vorher,nachher});
        }
    }
    return aenderungen;
}

function zeigeVergleich({titel,a,b,vorher,nachher}) {
    const abschnitt = document.createElement("section");
    const kopf = document.createElement("h3");
    kopf.textContent = titel;
    abschnitt.append(kopf);
    for (const [phase,teil,board] of [["Bisher",a,vorher],["Vorschlag",b,nachher]]) {
        const zeile = document.createElement("strong");
        const namen = teil?.tagIds?.map(id=>board.tags.find(t=>t.id===id).name);
        const text = teil ? teil.name || namen?.join(", ") || "Keine Tags" : "Nicht vorhanden";
        zeile.textContent = `${phase}: ${text}`;
        abschnitt.append(zeile);
        if (teil && a?.description!==b?.description) {
            const inhalt = document.createElement("div");
            inhalt.className = "markdown";
            formatiere(inhalt,teil.description);
            abschnitt.append(inhalt);
        }
    }
    return abschnitt;
}
