"use strict";
import {vorschlagGruppen} from "./baum.mjs";
import {autoLayout} from "../board/dokument.mjs";
import {mitWegen} from "./wege.mjs";
import {pruefe} from "./review.mjs";
import {strichgrenzen} from "../board/zusaetze.mjs";
import {umbruch} from "./text.mjs";
import {gruppenrahmen} from "./platz.mjs";

const formate = {A0:[841,1189],A1:[594,841],A2:[420,594],A3:[297,420],A4:[210,297],A5:[148,210]};
const pixelJeMm = 96/25.4;

export function drucklayout(board,{format="A4",orientation="auto",margin=10,mode="keep",multiPage=false}={}) {
    if (!Object.hasOwn(formate,format) || !["portrait","landscape","auto"].includes(orientation) ||
        !["keep","layout"].includes(mode) || !Number.isFinite(margin) || margin<0 || 2*margin+40>formate[format][0])
        throw Error("Ungültiges Druckformat, Ausrichtung oder Rand.");
    const varianten = druckvarianten(board,mode);
    const ausrichtungen = ["portrait","landscape"].filter(w=>orientation==="auto" || w===orientation);
    const alternativen = varianten.flatMap(stand=>{
        const bild = mitWegen(stand);
        const bericht = pruefe(bild);
        const grenzen = umfang(bild,bericht);
        return ausrichtungen.map(lage=>berechne(bild,bericht,grenzen,format,lage,margin,multiPage));
    });
    alternativen.sort((a,b)=>a.errors-b.errors || a.splitGroups.length-b.splitGroups.length ||
        a.pages.length-b.pages.length || b.fontPt-a.fontPt || a.crossings-b.crossings);
    return alternativen[0];
}

function druckvarianten({seitenraender,...board},mode) {
    const {markierungen,lagetitel,faltbar,eingeklappt} = board;
    const gruende = new Map();
    if (markierungen?.size || lagetitel) {
        for (const box of board.nodes) if (box.lagegrund) gruende.set(box.id,box.lagegrund);
    }
    let vorgaben = [board];
    if (mode==="layout") vorgaben = [
        {...board,columns:false,compactWidth:undefined},
        {...board,columns:false,compactWidth:board.compactWidth || 1200}
    ];
    return vorgaben.map(daten=>({...autoLayout(daten,gruende,mode==="keep"?seitenraender:undefined),markierungen,lagetitel,faltbar,eingeklappt}));
}

function druckboxen(board) {
    return board.nodes.map(box=>{
        if (board.eingeklappt instanceof Map && board.eingeklappt.has(box.id) && board.faltbar.get(box.id)?.length)
            return {...box,height:box.height+28};
        return box;
    });
}

function umfang(board,bericht) {
    const punkte = board.edges.flatMap(k=>k.via.map(p=>({...p,width:0,height:0})));
    const teile = [...druckboxen(board),...gruppenrahmen(board),...board.strokes.map(strichgrenzen),...bericht.marks,...punkte];
    if (!teile.length) return {x:0,y:0,width:1,height:1};
    const x = Math.min(...teile.map(b=>b.x))-18;
    const y = Math.min(...teile.map(b=>b.y))-18;
    return {x,y,width:Math.max(...teile.map(b=>b.x+b.width))-x+18,height:Math.max(...teile.map(b=>b.y+b.height))-y+18};
}

function berechne(board,bericht,grenzen,format,orientation,margin,multiPage) {
    const masse = formate[format].slice();
    if (orientation==="landscape") masse.reverse();
    const [widthMm,heightMm] = masse;
    const breite = (widthMm-2*margin)*pixelJeMm;
    let titelhoehe = 0;
    if (board.lagetitel) titelhoehe = 36;
    const hoehe = (heightMm-2*margin)*pixelJeMm-titelhoehe;
    const noten = (board.footnotes || []).flatMap((f,i)=>umbruch("*".repeat(i+1)+" "+f.text,breite-24));
    const reserve = Math.min(hoehe*.4,noten.length*23);
    let scale = Math.min(1,breite/grenzen.width,(hoehe-reserve)/grenzen.height);
    const seiten = [];
    const gruppen = [...board.tensionGroups || vorschlagGruppen(board),...gruppenrahmen(board)];
    const splitGroups = [];
    const oversized = [];
    if (multiPage && scale<.75) {
        scale = .75;
        const teile = [...druckboxen(board),...bericht.marks];
        const maxX = breite/scale, maxY = (hoehe-54)/scale;
        teile.push(...gruppenrahmen(board).filter(r=>r.width<=maxX && r.height<=maxY));
        for (const box of teile) {
            if (box.width>maxX || box.height>maxY) oversized.push(box.id);
        }
        const spalten = teileAchse(grenzen,teile,"x","width",maxX);
        const zeilen = teileAchse(grenzen,teile,"y","height",maxY);
        if (spalten.length*zeilen.length>500) throw Error("Mehr als 500 Druckseiten. Bitte größere Papierfläche wählen.");
        for (const y of zeilen) {
            for (const x of spalten) seiten.push({x:x.start,y:y.start,width:x.mass,height:y.mass});
        }
    } else seiten.push(grenzen);
    for (const seite of seiten) {
        seite.nodeIds = board.nodes.filter(b=>enthaelt(seite,b)).map(b=>b.id);
        seite.references = [];
        seite.notes = [];
    }
    for (const gruppe of gruppen) {
        if (!seiten.some(s=>gruppe.nodeIds.every(id=>s.nodeIds.includes(id)))) splitGroups.push(gruppe.id);
    }
    if (seiten.length>1) seitenverweise(board.edges,seiten);
    if (seiten.length===1 && noten.length*23<=reserve) seiten[0].notes = noten;
    else {
        const zeilen = Math.max(1,Math.floor(hoehe/23));
        for (let i=0;i<noten.length;i+=zeilen) seiten.push({notes:noten.slice(i,i+zeilen),references:[],nodeIds:[]});
    }
    return {format,orientation,widthMm,heightMm,margin,titelhoehe,scale,fontPt:12*scale,pages:seiten,board,
        splitGroups,oversized,errors:bericht.errors,crossings:bericht.crossings.length,issues:bericht.issues};
}

function seitenverweise(kanten,seiten) {
    let nummer = 0;
    for (const kante of kanten) {
        let vorher;
        for (let i=1;i<kante.via.length;i++) {
            const a = kante.via[i-1],b = kante.via[i];
            const abschnitte = seiten.flatMap((seite,index)=>ausschnitt(a,b,seite,index)).sort((s,t)=>s.start-t.start);
            for (const teil of abschnitte) {
                if (vorher && vorher.index!==teil.index) {
                    nummer++;
                    const punkt = {x:a.x+(b.x-a.x)*teil.start,y:a.y+(b.y-a.y)*teil.start};
                    const basis = {edgeId:kante.id,number:nummer,...punkt};
                    seiten[vorher.index].references.push({...basis,to:teil.index+1});
                    seiten[teil.index].references.push({...basis,from:vorher.index+1});
                }
                vorher = teil;
            }
        }
    }
}

function ausschnitt(a,b,seite,index) {
    let start = 0,ende = 1;
    for (const [feld,mass] of [["x","width"],["y","height"]]) {
        const delta = b[feld]-a[feld],links = seite[feld]-a[feld],rechts = links+seite[mass];
        if (!delta) {
            if (links>0 || rechts<=0) return [];
            continue;
        }
        start = Math.max(start,Math.min(links/delta,rechts/delta));
        ende = Math.min(ende,Math.max(links/delta,rechts/delta));
    }
    if (ende-start<1e-8) return [];
    return [{index,start}];
}

function enthaelt(seite,box) {
    const x = box.x+box.width/2,y = box.y+box.height/2;
    return x>=seite.x && x<seite.x+seite.width && y>=seite.y && y<seite.y+seite.height;
}

function teileAchse(grenzen,teile,achse,mass,max) {
    let start = grenzen[achse];
    const ende = start+grenzen[mass];
    const teileListe = [];
    while (start<ende) {
        let schnitt = Math.min(start+max,ende);
        if (schnitt<ende) {
            const moeglich = [schnitt,...teile.map(b=>b[achse]-2)].filter(x=>x>start+1 && x<=schnitt);
            const frei = moeglich.filter(x=>teile.every(b=>b[achse]>=x || b[achse]+b[mass]<=x));
            if (frei.length) schnitt = Math.max(...frei);
        }
        teileListe.push({start,mass:schnitt-start});
        if (teileListe.length>500) throw Error("Zu viele Seiten.");
        start = schnitt;
    }
    return teileListe;
}
