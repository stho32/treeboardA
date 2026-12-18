"use strict";
import {verweiseAufraeumen} from "./zusaetze.mjs";
import {schuetzeLayer} from "../board/layer.mjs";

export function entferne(board,id) {
    if (board.strokes.some(s=>s.id===id)) {
        board.strokes = board.strokes.filter(s=>s.id!==id);
        return;
    }
    if (![...board.nodes,...board.edges].some(teil=>teil.id===id)) throw Error("Knoten oder Kante fehlt.");
    schuetzeLayer(board,new Set([id]));
    board.nodes = board.nodes.filter(box=>box.id!==id);
    if (board.checks) board.checks = board.checks.filter(e=>e.targetId!==id);
    board.edges = board.edges.filter(kante=>![kante.id,kante.from,kante.to].includes(id));
    for (const gruppe of board.groups) gruppe.nodeIds = gruppe.nodeIds.filter(knoten=>knoten!==id);
    board.groups = board.groups.filter(gruppe=>gruppe.nodeIds.length>1);
    const kanten = new Set(board.edges.map(k=>k.id));
    const ziele = new Set([...kanten,...board.nodes.map(k=>k.id)]);
    if (board.annotations) board.annotations = board.annotations.filter(a=>ziele.has(a.targetId));
    verweiseAufraeumen(board);
    for (const gruppe of [...board.logicGroups || [],...board.tensionGroups || []]) {
        if (gruppe.edgeIds) gruppe.edgeIds = gruppe.edgeIds.filter(k=>kanten.has(k));
        if (gruppe.nodeIds) gruppe.nodeIds = gruppe.nodeIds.filter(k=>k!==id);
    }
    if (board.logicGroups) board.logicGroups = board.logicGroups.filter(g=>g.edgeIds.length>=2);
    if (board.tensionGroups) board.tensionGroups = board.tensionGroups.filter(g=>g.nodeIds.length);
}
