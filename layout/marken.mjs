"use strict";
import {textbreite,umbruch,aussenkopf,kopfzeile} from "./text.mjs";
import {strichgrenzen} from "../board/zusaetze.mjs";

export function marken(board,kreuzungen) {
    const belegt = [...board.nodes,...(board.strokes || []).map(strichgrenzen),...kreuzungen.map(k=>({x:k.point.x-10,y:k.point.y-10,width:20,height:20}))];
    const ergebnis = [];
    for (const kante of board.edges) {
        const spitze = kante.via.at(-1);
        belegt.push({x:spitze.x-7,y:spitze.y-7,width:14,height:14});
        if (kante.text) belegt.push(pfeiltext(kante));
    }
    for (const box of board.nodes.filter(aussenkopf)) {
        const marke = anmerkung({id:box.id,targetId:box.id,text:kopfzeile(box),type:"header",color:box.headerColor},board,belegt);
        ergebnis.push(marke);
        belegt.push(marke);
    }
    for (const gruppe of board.logicGroups || []) {
        const kanten = board.edges.filter(k=>gruppe.edgeIds.includes(k.id));
        const ellipse = logik(gruppe,kanten,belegt,board.edges);
        ergebnis.push(ellipse);
        belegt.push(ellipse);
    }
    for (const a of board.annotations || []) {
        const marke = anmerkung(a,board,belegt);
        ergebnis.push(marke);
        belegt.push(marke);
    }
    return ergebnis;
}

export function pfeiltext(kante) {
    const mitte = entlang(kante.via,.5);
    const zeilen = umbruch(kante.text,220);
    const width = Math.max(...zeilen.map(textbreite))+6;
    const height = zeilen.length*21;
    return {x:mitte.x-width/2,y:mitte.y-height/2,width,height};
}

function frei(box,belegt) {
    return !belegt.some(b=>box.x<b.x+b.width+2 && box.x+box.width+2>b.x && box.y<b.y+b.height+2 && box.y+box.height+2>b.y);
}

function logik(gruppe,kanten,belegt,alle) {
    const fremd = alle.filter(k=>!gruppe.edgeIds.includes(k.id));
    let box;
    for (const abstand of [32,45,58,75,95,115,22]) {
        const punkte = kanten.map(k=>entlang(k.via.slice().reverse(),abstand,true));
        const xs = punkte.map(p=>p.x);
        const ys = punkte.map(p=>p.y);
        const width = Math.max(60,(Math.max(...xs)-Math.min(...xs))*1.45+16);
        const height = Math.max(26,(Math.max(...ys)-Math.min(...ys))*1.45+16);
        const x = (Math.min(...xs)+Math.max(...xs)-width)/2;
        const y = (Math.min(...ys)+Math.max(...ys)-height)/2;
        box = {id:gruppe.id,operator:gruppe.operator,x,y,width,height};
        if (frei(box,belegt) && !fremd.some(k=>trifft(k.via,box)) && kanten.every(k=>trifft(k.via,box))) return box;
    }
    return {...box,conflict:true};
}

function trifft(punkte,box) {
    for (let i=1;i<punkte.length;i++) {
        const a = punkte[i-1], b = punkte[i];
        const x = (a.x-box.x)*2/box.width-1, y = (a.y-box.y)*2/box.height-1;
        const dx = (b.x-a.x)*2/box.width, dy = (b.y-a.y)*2/box.height;
        const t = Math.max(0,Math.min(1,-(x*dx+y*dy)/(dx*dx+dy*dy || 1)));
        if (Math.hypot(x+t*dx,y+t*dy)<1) return true;
    }
    return false;
}

function anmerkung(a,board,belegt) {
    const box = board.nodes.find(k=>k.id===a.targetId);
    const kante = board.edges.find(k=>k.id===a.targetId);
    let text = a.text || "";
    if (a.footnoteId) text += "*".repeat(board.footnotes.findIndex(f=>f.id===a.footnoteId)+1);
    if (a.type==="symbol") text = {question:"?",warning:"!"}[a.value] || text;
    const lines = umbruch(text,180);
    let width = Math.max(...lines.map(textbreite))+14;
    let height = lines.length*20+6;
    if (a.type==="traffic") {
        width = 55;
        height = 22;
    }
    if (a.type==="symbol") width = 28;
    const {position=.5} = a;
    let kandidat;
    const richtungen = [a.anchor || "top"];
    if (!a.anchor) richtungen.push("right","bottom","left");
    for (const rand of [6,16,30,50,80]) {
        for (const seite of richtungen) {
            const ort = box || {...entlang(kante.via,position),width:0,height:0};
            let x = ort.x+(ort.width-width)/2;
            let y = ort.y+(ort.height-height)/2;
            if (seite==="top") y = ort.y-height-rand;
            if (seite==="bottom") y = ort.y+ort.height+rand;
            if (seite==="left") x = ort.x-width-rand;
            if (seite==="right") x = ort.x+ort.width+rand;
            kandidat = {...a,lines,x:x+(a.dx || 0),y:y+(a.dy || 0),width,height};
            if (frei(kandidat,belegt) && !board.edges.some(k=>trifft(k.via,kandidat))) return kandidat;
        }
    }
    return {...kandidat,conflict:true};
}

export function entlang(punkte,mass,absolut=false) {
    const laengen = punkte.slice(1).map((p,i)=>Math.hypot(p.x-punkte[i].x,p.y-punkte[i].y));
    let rest = Math.max(0,mass);
    if (!absolut) rest *= laengen.reduce((a,b)=>a+b,0);
    for (const [i,laenge] of laengen.entries()) {
        if (rest<=laenge) {
            const a = punkte[i], b = punkte[i+1];
            const t = rest/(laenge || 1);
            return {x:a.x+t*(b.x-a.x),y:a.y+t*(b.y-a.y)};
        }
        rest -= laenge;
    }
    return punkte.at(-1);
}
