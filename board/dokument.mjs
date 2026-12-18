"use strict";
import {anordnen,lesebaum} from "../layout/baum.mjs";
import {vermesse} from "../layout/text.mjs";
import {aufwaertslayout} from "../layout/wege.mjs";
import {istNetz} from "./profile.mjs";
import {layerAusschnitt,layerEltern,layerVerweise} from "./layer.mjs";

// Strichpunkte sind gezeichneter Inhalt. Nur die Geometrie des Baums ist abgeleitet.
export function baumdaten(board) {
    const {routed,marks,markierungen,lagetitel,bewerten,editieren,faltbar,eingeklappt,layerRootId,seitenraender,
        search,treffer,confirmTagRemovals,confirmLayerRemovals,...daten} = board;
    daten.nodes = board.nodes.map(({x,y,width,height,fixed,astabstand,lesespur,lagegrund,grundbereich,level,branch,group,...box})=>box);
    daten.edges = board.edges.map(({via,d,tangente,fixed,...kante})=>kante);
    daten.groups = board.groups.map(({x,y,width,height,labelY,fixed,...gruppe})=>gruppe);
    return daten;
}

// Bildschirm und Druck mit „Anordnung beibehalten“ verwenden dieselben Abstände.
export function layerAnsicht(board,id=null,quer=true,eltern=layerEltern(board)) {
    const teil = layerAusschnitt(board,id,eltern);
    const verweise = eltern.size ? layerVerweise(board,quer) : new Map();
    if (teil===board) return {teil,verweise,raender:undefined};
    if (quer && !istNetz(teil) && teil.edges.some(k=>k.role==="secondary")) teil.upwardSecondary = true;
    const raender = new Map();
    for (const box of teil.nodes) {
        // Neben dem Stapelsymbol bleibt auch der Griff des linken Nachbarn erreichbar.
        if (box.id!==id && eltern.has(box.id)) raender.set(box.id,24);
        else if (verweise.has(box.id)) raender.set(box.id,14);
    }
    return {teil,verweise,raender:raender.size ? raender : undefined};
}

export function autoLayout(board,gruende,seitenraender) {
    const daten = baumdaten(board);
    if (board.layerRootId) daten.layerRootId = board.layerRootId;
    for (const box of daten.nodes) {
        if (gruende?.has(box.id)) box.lagegrund = gruende.get(box.id);
        vermesse(box);
        if (seitenraender) box.width += 2*(seitenraender.get(box.id) || 0);
    }
    let bild;
    if (daten.compactWidth && !daten.columns) bild = lesebaum(daten,daten.compactWidth);
    else bild = anordnen(daten,{columns:daten.columns});
    // Beim Anordnen die Seitenränder freihalten. Für die Pfeile zählt die ursprüngliche Kontur.
    if (seitenraender) for (const box of bild.nodes) {
        const rand = seitenraender.get(box.id) || 0;
        box.x += rand;
        box.width -= 2*rand;
    }
    if (daten.upwardSecondary && !istNetz(daten) && bild.edges.some(k=>k.role==="secondary"))
        return aufwaertslayout(bild);
    return bild;
}
