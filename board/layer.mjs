"use strict";
import {istNetz} from "./profile.mjs";

// Die Layer-Hierarchie ist unabhängig von den fachlichen Pfeilen.
// Die Übersicht hat die ID null. Eine Layer-Wurzel bleibt Mitglied ihres äußeren Layers.
export function pruefeLayer({nodes,strokes=[]}) {
    const eltern = new Map(nodes.map(n=>[n.id,n.layerParentId]));
    for (const {id,layerParentId} of [...nodes,...strokes]) {
        if (layerParentId==null) continue;
        if (typeof layerParentId!=="string" || !layerParentId.trim() || !eltern.has(layerParentId))
            throw Error(`${id}: Layer-Parent muss ein vorhandener Knoten sein.`);
        if (id===layerParentId) throw Error(`${id}: Ein Knoten kann nicht sein eigener Layer-Parent sein.`);
    }
    const geprueft = new Set();
    for (const id of eltern.keys()) {
        if (geprueft.has(id)) continue;
        const pfad = new Set();
        for (let ziel=id;ziel!=null && !geprueft.has(ziel);ziel=eltern.get(ziel)) {
            if (pfad.has(ziel)) throw Error(`${ziel}: Kreis in der Layer-Zuordnung.`);
            pfad.add(ziel);
        }
        for (const ziel of pfad) geprueft.add(ziel);
    }
}

export function layerEltern({nodes,strokes=[]}) {
    const ids = new Set();
    for (const teil of [...nodes,...strokes]) {
        if (teil.layerParentId!=null) ids.add(teil.layerParentId);
    }
    return ids;
}

export function layerPfad({nodes},id) {
    if (id==null) return [];
    const knoten = new Map(nodes.map(n=>[n.id,n]));
    const pfad = [];
    for (let box=knoten.get(id);box;box=knoten.get(box.layerParentId)) pfad.push(box);
    return pfad.reverse();
}

export function setzeLayer(teil,id) {
    if (id==null) delete teil.layerParentId;
    else teil.layerParentId = id;
}

export function loeseLayerAuf(board,id) {
    const wurzel = board.nodes.find(n=>n.id===id);
    if (!wurzel || !layerEltern(board).has(id)) throw Error("Layer fehlt.");
    for (const teil of [...board.nodes,...board.strokes]) {
        if (teil.layerParentId===id) setzeLayer(teil,wurzel.layerParentId);
    }
}

export function schuetzeLayer(board,entfaellt) {
    for (const id of layerEltern(board)) {
        if (entfaellt.has(id)) throw Error(`Der Layer von ${id} enthält noch Inhalte. Bitte zuerst den Layer auflösen.`);
    }
}

// Ein vollständiges PUT darf weder eine belegte Wurzel noch alle ihre Inhalte
// stillschweigend weglassen. Beim Auflösen bleiben die Mitglieder in der Datei.
export function geloeschteLayer(vorher,nachher) {
    const wurzeln = new Set(nachher.nodes.map(n=>n.id));
    const behalten = new Set([...wurzeln,...nachher.strokes.map(s=>s.id)]);
    const anzahl = new Map(), erhalten = new Set();
    for (const {id,layerParentId} of [...vorher.nodes,...vorher.strokes]) {
        if (layerParentId==null) continue;
        anzahl.set(layerParentId,(anzahl.get(layerParentId) || 0)+1);
        if (behalten.has(id) && wurzeln.has(layerParentId)) erhalten.add(layerParentId);
    }
    return [...anzahl].filter(([id])=>!erhalten.has(id)).map(([id,memberCount])=>({id,memberCount}));
}

// null = Übersicht, undefined = keine gemeinsame Ansicht. Der Pfeil zwischen
// der Wurzel und einem Mitglied gehört in die innere Ansicht.
export function gemeinsamerLayer(a,b) {
    if (a.id===b.layerParentId) return a.id;
    if (b.id===a.layerParentId) return b.id;
    if ((a.layerParentId ?? null)===(b.layerParentId ?? null)) return a.layerParentId ?? null;
}

export function layerVerweise(board,quer=true) {
    const knoten = new Map(board.nodes.map(n=>[n.id,n]));
    const verweise = new Map();
    for (const kante of board.edges) {
        if (!quer && kante.role==="secondary") continue;
        const a = knoten.get(kante.from), b = knoten.get(kante.to);
        if (gemeinsamerLayer(a,b)!==undefined) continue;
        for (const [von,nach] of [[a,b],[b,a]]) {
            if (!verweise.has(von.id)) verweise.set(von.id,[]);
            verweise.get(von.id).push({kante,ziel:nach});
        }
    }
    return verweise;
}

// Nur zum Zeichnen. Änderungen, Suche und Auswertung verwenden das vollständige Board.
export function layerAusschnitt(board,id=null,eltern=layerEltern(board)) {
    if (id==null && !eltern.size) return board;
    if (id!=null && !board.nodes.some(n=>n.id===id)) throw Error("Layer-Parent fehlt.");
    const imLayer = teil=>(teil.layerParentId ?? null)===id;
    const nodes = board.nodes.filter(n=>n.id===id || imLayer(n));
    const ids = new Set(nodes.map(n=>n.id));
    const edges = board.edges.filter(k=>ids.has(k.from) && ids.has(k.to));
    const teil = ausschnitt(board,nodes,edges);
    if (id!==null) teil.layerRootId = id;
    teil.strokes = board.strokes.filter(imLayer);
    teil.groups = teil.groups.filter(g=>g.nodeIds.length>1);
    return teil;
}

// Für Layer und Faltungen dieselben Regeln für Verweise und Gruppen anwenden.
export function ausschnitt(quelle,nodes,edges) {
    if (istNetz(quelle) && quelle.logicGroups?.length) {
        const sichtbar = new Set(edges.map(k=>k.id));
        const unvollstaendig = quelle.logicGroups.filter(g=>g.edgeIds.some(id=>!sichtbar.has(id)));
        const entfaellt = new Set(unvollstaendig.flatMap(g=>g.edgeIds));
        edges = edges.filter(k=>!entfaellt.has(k.id));
    }
    const ids = new Set([...edges,...nodes].map(teil=>teil.id));
    const annotations = quelle.annotations?.filter(a=>ids.has(a.targetId));
    const footnotes = quelle.footnotes?.filter(f=>annotations?.some(a=>a.footnoteId===f.id));
    const logicGroups = quelle.logicGroups?.filter(g=>g.edgeIds.every(id=>ids.has(id)));
    const groups = quelle.groups.map(g=>({...g,nodeIds:g.nodeIds.filter(id=>ids.has(id))})).filter(g=>g.nodeIds.length);
    const tensionGroups = quelle.tensionGroups?.map(g=>({...g,nodeIds:g.nodeIds.filter(id=>ids.has(id)),
        edgeIds:g.edgeIds?.filter(id=>ids.has(id))})).filter(g=>g.nodeIds.length);
    return {...quelle,nodes,edges,annotations,footnotes,logicGroups,groups,tensionGroups};
}
