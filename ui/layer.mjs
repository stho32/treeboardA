"use strict";
import {istNetz} from "./board/profile.mjs";
import {layerPfad} from "./board/layer.mjs";

const feld = id=>document.getElementById(id);
const name = n=>[n.label,n.text].filter(Boolean).join(" · ") || n.id;

export function bindeLayer(layer,oeffnen,zeigeKnoten,erstesKind) {
    const zeichnung = feld("zeichnung");
    zeichnung.addEventListener("click",aktiviere);
    zeichnung.addEventListener("keydown",ereignis=>{
        if (["Enter"," "].includes(ereignis.key)) aktiviere(ereignis);
    });
    feld("layerZurueck").onclick = ()=>oeffnen(layer.zurueck);
    feld("layerAnfang").onclick = ()=>erstesKind(layer.id);

    function aktiviere(ereignis) {
        const taste = ereignis.target.closest("[data-layer]");
        if (!taste) return;
        ereignis.preventDefault();
        ereignis.stopPropagation();
        if (ereignis.repeat) return;
        const {ziel} = taste.dataset;
        if (taste.dataset.layer==="oeffnen") oeffnen(ziel);
        else zeigeVerweise(ziel);
    }

    function zeigeVerweise(id) {
        const dialog = feld("layerVerweise");
        const quelle = layer.board.nodes.find(n=>n.id===id);
        const verweise = layer.verweise.get(id);
        if (!quelle || !verweise) return dialog.close();
        feld("verweisQuelle").textContent = name(quelle);
        feld("verweisListe").replaceChildren(...verweise.map(({kante,ziel})=>{
            const taste = document.createElement("button");
            taste.type = "button";
            taste.textContent = (kante.from===id?"→ ":"← ")+name(ziel);
            const pfad = layerPfad(layer.board,ziel.layerParentId).map(n=>n.label || n.text || n.id);
            const ort = document.createElement("small");
            ort.textContent = ["Übersicht",...pfad].join(" › ")+(kante.text?" · "+kante.text:"");
            taste.append(ort);
            taste.onclick = ()=>{
                dialog.close();
                zeigeKnoten(ziel.id);
            };
            return taste;
        }));
        dialog.dataset.quelle = id;
        if (!dialog.open) dialog.showModal();
    }
    return zeigeVerweise;
}

export function zeigeLayerpfad(layer,oeffnen,editieren) {
    const leiste = feld("layerleiste");
    leiste.hidden = layer.id===null && layer.zurueck===null;
    if (leiste.hidden) return;
    feld("layerAnfang").hidden = !layer.entwurf || !editieren;
    const pfad = feld("layerpfad");
    pfad.replaceChildren();
    for (const box of [null,...layer.pfad]) {
        if (box) {
            const trenner = document.createElement("i");
            trenner.setAttribute("aria-hidden","true");
            trenner.textContent = "›";
            pfad.append(trenner);
        }
        const id = box?.id ?? null;
        const aktuell = id===layer.id;
        const teil = document.createElement(aktuell?"span":"button");
        teil.title = teil.textContent = box?name(box):"Übersicht";
        if (aktuell) teil.setAttribute("aria-current","page");
        else {
            teil.type = "button";
            teil.onclick = ()=>oeffnen(id);
        }
        pfad.append(teil);
    }
    pfad.scrollLeft = pfad.scrollWidth;
}

export function zeigeLayermenue(layer,id) {
    const wurzel = id===layer.id;
    const belegt = layer.eltern.has(id);
    const aktionen = {
        layerOeffnen:belegt && !wurzel,
        layerAnlegen:layer.bearbeitbar && !wurzel && !belegt && !istNetz(layer.board),
        layerAufloesen:layer.bearbeitbar && belegt,
        layerVerweise:layer.verweise.has(id)
    };
    for (const taste of feld("layermenue").querySelectorAll("button"))
        taste.hidden = !aktionen[taste.dataset.aktion];
}

export function bindeLayerwahl(board,box,auswahl=feld("knotenLayer")) {
    const anzeigen = box && !istNetz(board) && board.nodes.length>(box.points?0:1);
    auswahl.parentElement.hidden = !anzeigen;
    if (!anzeigen) return ()=>undefined;
    // Eine eigene Unterebene kann nicht zugleich der neue übergeordnete Layer sein.
    const kinder = new Map(board.nodes.map(n=>[n.id,[]]));
    for (const n of board.nodes) kinder.get(n.layerParentId)?.push(n.id);
    const ausgeschlossen = new Set([box.id]);
    for (const id of ausgeschlossen) for (const kind of kinder.get(id) || []) ausgeschlossen.add(kind);
    auswahl.replaceChildren(new Option("Übersicht",""));
    for (const n of board.nodes) if (!ausgeschlossen.has(n.id)) auswahl.add(new Option(name(n),n.id));
    auswahl.value = box.layerParentId ?? "";
    return ()=>auswahl.value || null;
}
