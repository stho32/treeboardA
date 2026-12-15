"use strict";
import {profil} from "../board/profile.mjs";
import {freiePlaetze} from "./platz.mjs";
import {strichgrenzen} from "../board/zusaetze.mjs";

// Nur für die Ebenenbildung Rückwege ausnehmen. Alle Pfeile bleiben im Board.
export function wirkungsnetz(board) {
    const kinder = new Map(board.nodes.map(n=>[n.id,[]]));
    const ziele = new Map(board.nodes.map(n=>[n.id,[]]));
    const rueckwege = new Set();
    const hindernisse = new Set();
    if (board.treeType==="prerequisiteTree")
        for (const n of board.nodes) if (n.classId==="obstacle") hindernisse.add(n.id);
    for (const k of board.edges) {
        if (k.role==="reference" || k.role==="secondary") continue;
        if (k.role==="feedback" || erreichbar(ziele,k.to,k.from)) {
            rueckwege.add(k.id);
            continue;
        }
        kinder.get(k.to).push(k.from);
        ziele.get(k.from).push(k.to);
    }
    const spitzen = board.nodes.filter(n=>!ziele.get(n.id).length).map(n=>n.id);
    return {kinder,ziele,spitzen,rueckwege,hindernisse};
}

function erreichbar(ziele,start,ende) {
    const besucht = new Set([start]);
    for (const id of besucht) {
        if (id===ende) return true;
        for (const ziel of ziele.get(id)) besucht.add(ziel);
    }
    return false;
}

export function netzausschnitt(board,geschlossen) {
    const {kinder,spitzen,rueckwege} = wirkungsnetz(board);
    const offen = new Set(spitzen);
    for (const id of offen) {
        if (geschlossen.has(id)) continue;
        for (const kind of kinder.get(id)) offen.add(kind);
    }
    const verborgen = new Set(board.nodes.filter(n=>!offen.has(n.id)).map(n=>n.id));
    const edges = board.edges.filter(k=>rueckwege.has(k.id) || k.role==="reference" || !geschlossen.has(k.to));
    return {kinder,verborgen,edges};
}

export function ordneNetz(board,masse) {
    const netz = wirkungsnetz(board);
    const reihen = bildeReihen(board.nodes,netz);
    const abstand = Math.max(32,masse.x.betweenBranches,masse.x.betweenGroups,masse.x.sameGroup);
    let spalten;
    if (profil(board.treeType).layout==="steps") spalten = schrittbreiten(reihen,abstand);
    const gruppiert = new Set(board.groups.flatMap(g=>g.nodeIds));
    const fest = new Map(board.nodes.filter(n=>n.fixed || gruppiert.has(n.id)).map(n=>[n,n.x]));
    const gesetzt = [...fest.keys(),...board.strokes.map(strichgrenzen)];
    const mitten = new Map();
    let y = 80;
    for (const reihe of reihen) {
        if (spalten) ordneSchritt(reihe,spalten,abstand);
        else ordneReihe(reihe,netz,mitten,abstand);
        for (const n of reihe) {
            if (fest.has(n)) n.x = fest.get(n);
            else {
                platziere(n,y,gesetzt);
                gesetzt.push(n);
            }
            mitten.set(n.id,n.x+n.width/2);
        }
        y += Math.max(0,...reihe.map(n=>n.height))+Math.max(92,masse.step,masse.y.betweenBranches,masse.y.betweenGroups,masse.y.sameGroup);
    }
    board.columns = false;
    return board;
}

function bildeReihen(nodes,{ziele,hindernisse}) {
    const tiefen = new Map();
    function tiefe(id) {
        if (tiefen.has(id)) return tiefen.get(id);
        let schritt = 1;
        if (hindernisse.has(id)) schritt = 0;
        const wert = Math.max(0,...ziele.get(id).map(ziel=>tiefe(ziel)+schritt));
        tiefen.set(id,wert);
        return wert;
    }
    const reihen = [];
    for (const n of nodes) {
        const index = tiefe(n.id);
        if (!reihen[index]) reihen[index] = [];
        reihen[index].push(n);
    }
    return reihen;
}

function ordneReihe(reihe,{ziele,hindernisse},mitten,abstand) {
    const soll = new Map();
    for (const n of reihe) {
        const x = ziele.get(n.id).filter(id=>mitten.has(id)).map(id=>mitten.get(id));
        let mitte = 300;
        if (x.length) mitte = x.reduce((summe,wert)=>summe+wert,0)/x.length;
        soll.set(n.id,mitte);
    }
    const folge = reihe.filter(n=>!hindernisse.has(n.id)).sort((a,b)=>soll.get(a.id)-soll.get(b.id));
    for (const n of reihe.filter(n=>hindernisse.has(n.id))) {
        const index = folge.findIndex(ziel=>ziele.get(n.id).includes(ziel.id));
        if (index<0) folge.push(n);
        else folge.splice(index+1,0,n);
    }
    const breite = gruppenbreite(folge,abstand);
    const zentren = folge.filter(n=>!hindernisse.has(n.id)).map(n=>soll.get(n.id));
    let mitte = 300;
    if (zentren.length) mitte = zentren.reduce((summe,x)=>summe+x,0)/zentren.length;
    verteile(folge,mitte-breite/2,abstand);
}

function spalte(n) {
    if (n.classId==="need") return 0;
    if (n.classId==="action") return 2;
    return 1;
}

function schrittbreiten(reihen,abstand) {
    return [0,1,2].map(i=>Math.max(0,...reihen.map(reihe=>gruppenbreite(reihe.filter(n=>spalte(n)===i),abstand))));
}

function gruppenbreite(gruppe,abstand) {
    return Math.max(0,gruppe.reduce((summe,n)=>summe+n.width+abstand,-abstand));
}

function ordneSchritt(reihe,breiten,abstand) {
    let x = 80;
    for (const [i,breite] of breiten.entries()) {
        const gruppe = reihe.filter(n=>spalte(n)===i);
        verteile(gruppe,x+(breite-gruppenbreite(gruppe,abstand))/2,abstand);
        x += breite+abstand;
    }
}

function verteile(gruppe,x,abstand) {
    for (const n of gruppe) {
        if (!n.fixed) n.x = x;
        x += n.width+abstand;
    }
}

function platziere(n,y,gesetzt) {
    n.y = y;
    if (!gesetzt.some(b=>n.x<b.x+b.width+5 && b.x<n.x+n.width+5 && n.y<b.y+b.height+5 && b.y<n.y+n.height+5)) return;
    const bounds = {x:-1e7,y:-1e7,width:2e7,height:2e7};
    const [platz] = freiePlaetze(gesetzt,{width:n.width,height:n.height,anchor:{x:n.x,y},bounds},5);
    if (!platz) throw Error("Kein freier Platz für "+n.id);
    n.x = platz.x;
    n.y = platz.y;
}
