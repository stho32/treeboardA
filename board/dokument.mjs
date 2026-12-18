"use strict";
import {anordnen,lesebaum} from "../layout/baum.mjs";
import {vermesse} from "../layout/text.mjs";
import {aufwaertslayout} from "../layout/wege.mjs";
import {istNetz} from "./profile.mjs";

// Strichpunkte sind gezeichneter Inhalt. Nur die Geometrie des Baums ist abgeleitet.
export function baumdaten(board) {
    const {routed,marks,markierungen,lagetitel,bewerten,editieren,faltbar,eingeklappt,search,treffer,confirmTagRemovals,...daten} = board;
    daten.nodes = board.nodes.map(({x,y,width,height,fixed,astabstand,lesespur,lagegrund,grundbereich,level,branch,group,...box})=>box);
    daten.edges = board.edges.map(({via,d,tangente,fixed,...kante})=>kante);
    daten.groups = board.groups.map(({x,y,width,height,labelY,fixed,...gruppe})=>gruppe);
    return daten;
}

export function autoLayout(board,gruende) {
    const daten = baumdaten(board);
    for (const box of daten.nodes) {
        if (gruende?.has(box.id)) box.lagegrund = gruende.get(box.id);
        vermesse(box);
    }
    let bild;
    if (daten.compactWidth && !daten.columns) bild = lesebaum(daten,daten.compactWidth);
    else bild = anordnen(daten,{columns:daten.columns});
    if (daten.upwardSecondary && !istNetz(daten) && bild.edges.some(k=>k.role==="secondary"))
        return aufwaertslayout(bild);
    return bild;
}
