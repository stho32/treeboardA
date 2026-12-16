"use strict";
import {vermessePlatz} from "./platz.mjs";
import {marken} from "./marken.mjs";
import {ergaenzeEbenen} from "./baum.mjs";

export function pruefe(board) {
    const {nodes, edges = [], spacing = {}} = board;
    const nachId = pruefeEingabe(nodes, edges, spacing,board.routed);
    const issues = [];
    for (const [index, a] of nodes.entries()) {
        for (const b of nodes.slice(index + 1)) pruefeBoxen(a,b,issues);
    }
    let reihen = nodes;
    if (board.columns) reihen = nodes.map(drehe);
    let soll = spacing;
    if (board.columns && board.spacingY) soll = board.spacingY;
    pruefeEbenen(reihen,soll,issues,board.align!==false);
    const wege = edges.map(kante => weg(kante,nachId,board.routed));
    for (const [index, linie] of wege.entries()) {
        for (const box of nodes) pruefeHindernis(linie,box,issues);
        for (const andere of wege.slice(index+1)) pruefeKreuzung(linie,andere,issues);
    }
    const crossings = issues.filter(b=>b.type==="crossing");
    const marks = [];
    if (board.routed) {
        marks.push(...marken(board,crossings));
        for (const marke of marks.filter(m=>m.conflict)) issues.push({type:"annotationHit",severity:"error",ids:[marke.id]});
    }
    for (const kreuzung of crossings) {
        const {point} = kreuzung;
        const eng = crossings.some(k=>k!==kreuzung && Math.hypot(point.x-k.point.x,point.y-k.point.y)<18);
        const nah = [...nodes,...marks].some(box=>schneidetBox(point,point,{x:box.x-10,y:box.y-10,width:box.width+20,height:box.height+20}));
        kreuzung.bridge = !eng && !nah && kreuzung.clearance>=10;
    }
    issues.sort((a,b)=>Number(b.severity==="error")-Number(a.severity==="error"));
    const errors = issues.filter(befund => befund.severity === "error").length;
    return {valid:errors === 0, errors, warnings:issues.length-errors, issues,crossings,marks};
}

function drehe(box) {
    return {...box,x:box.y,y:box.x,width:box.height,height:box.width};
}

export function pruefeStruktur(nodes,edges) {
    if (!Array.isArray(nodes) || !Array.isArray(edges)) throw Error("nodes und edges müssen Listen sein.");
    if (nodes.length>500 || edges.length>600) throw Error("Maximal 500 Knoten und 600 Kanten pro Prüfung.");
    const ids = new Set();
    for (const eintrag of [...nodes,...edges]) {
        const id = eintrag?.id;
        if (typeof id !== "string" || !id.trim() || ids.has(id)) throw Error(`Fehlende oder doppelte ID: ${id}`);
        ids.add(id);
    }
    const nachId = new Map(nodes.map(box => [box.id,box]));
    for (const kante of edges) {
        if (!nachId.has(kante.from) || !nachId.has(kante.to) || kante.from===kante.to)
            throw Error(`${kante.id}: Zwei verschiedene vorhandene Endpunkte erforderlich.`);
    }
    return nachId;
}

function pruefeEingabe(nodes,edges,spacing,geroutet) {
    const nachId = pruefeStruktur(nodes,edges);
    for (const box of nodes) {
        if (![box.x,box.y,box.width,box.height].every(mass) || box.width<=0 || box.height<=0)
            throw Error(`${box.id}: x, y und positive width, height erforderlich.`);
    }
    for (const kante of edges) {
        if (kante.via === undefined) continue;
        if (!Array.isArray(kante.via) || kante.via.length>128 || !kante.via.every(p=>mass(p?.x) && mass(p?.y)))
            throw Error(`${kante.id}: via erwartet bis zu 128 Punkte mit x und y.`);
    }
    if (!geroutet && edges.reduce((sum,e)=>sum+1+(e.via?.length || 0),0)>2400)
        throw Error("Maximal 2400 Strecken pro Prüfung.");
    for (const wert of Object.values(spacing)) {
        if (!mass(wert) || wert<0) throw Error("Abstände müssen nichtnegative Zahlen sein.");
    }
    return nachId;
}

function mass(wert) {
    return Number.isFinite(wert) && Math.abs(wert)<=1e7;
}

function pruefeBoxen(a,b,issues) {
    const overlapX = Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x);
    const overlapY = Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y);
    if (overlapX<=0 || overlapY<=0) return;
    issues.push({type:"overlap",severity:"error",ids:[a.id,b.id],overlapX,overlapY});
}

function pruefeEbenen(nodes,spacing,issues,ausrichten) {
    const ebenen = new Map();
    for (const box of nodes) {
        if (box.level === undefined) continue;
        if (!ebenen.has(box.level)) ebenen.set(box.level,[]);
        ebenen.get(box.level).push(box);
    }
    for (const reihe of ebenen.values()) {
        reihe.sort((a,b)=>a.x-b.x);
        const oberkanten = reihe.map(box=>box.y).sort((a,b)=>a-b);
        const zielY = oberkanten[Math.floor((reihe.length-1)/2)];
        for (const [index,box] of reihe.entries()) {
            if (ausrichten && Math.abs(box.y-zielY)>.5)
                issues.push({type:"alignment",severity:"warning",ids:[box.id],actual:box.y,target:zielY});
            if (index>0) pruefeLuecke(reihe[index-1],box,spacing,issues);
        }
    }
}

function pruefeLuecke(a,b,spacing,issues) {
    const actual = b.x-a.x-a.width;
    const target = zielabstand(a,b,spacing);
    if (actual<0 || Math.abs(actual-target)<=.5) return;
    let reason = "Abweichung vom magnetischen Zielabstand";
    if (a.fixed || b.fixed) reason = "Fixierter Nachbar";
    else if (a.branch!==b.branch) reason = "Abstand zwischen Zweigen";
    else if (a.group!==b.group) reason = "Abstand zwischen Minigruppen";
    issues.push({type:"spacing",severity:"warning",ids:[a.id,b.id],actual,target,reason});
}

function zielabstand(a,b,{sameGroup=5,betweenGroups=16,betweenBranches=36}={}) {
    if (a.branch!==b.branch) return betweenBranches;
    if (a.group!==b.group) return betweenGroups;
    return sameGroup;
}

function weg(kante,nachId,geroutet) {
    const mitte = box => ({x:box.x+box.width/2,y:box.y+box.height/2});
    let punkte = [mitte(nachId.get(kante.from)), ...kante.via || [], mitte(nachId.get(kante.to))];
    if (geroutet && kante.via?.length>=2) punkte = kante.via;
    const strecken = punkte.slice(1).map((ende,i)=>[punkte[i],ende]);
    return {kante,strecken};
}

function pruefeHindernis({kante,strecken},box,issues) {
    if (box.id===kante.from || box.id===kante.to) return;
    if (strecken.some(([a,b])=>schneidetBox(a,b,box)))
        issues.push({type:"edgeHit",severity:"error",ids:[kante.id,box.id]});
}

// Schnitt der Parameterintervalle beider Achsen auf der Strecke von a bis b.
export function schneidetBox(a,b,box) {
    // Bei der Wegsuche liegen die meisten Boxen ganz außerhalb des Streckenrechtecks.
    if (Math.max(a.x,b.x)<box.x || Math.min(a.x,b.x)>box.x+box.width ||
        Math.max(a.y,b.y)<box.y || Math.min(a.y,b.y)>box.y+box.height) return false;
    const dx = b.x-a.x,dy = b.y-a.y;
    if (!dx || !dy) return true;
    const links = (box.x-a.x)/dx,rechts = (box.x-a.x+box.width)/dx;
    const oben = (box.y-a.y)/dy,unten = (box.y-a.y+box.height)/dy;
    return Math.max(0,Math.min(links,rechts),Math.min(oben,unten))<=Math.min(1,Math.max(links,rechts),Math.max(oben,unten));
}

function pruefeKreuzung(a,b,issues) {
    for (const [von,bis] of a.strecken) {
        for (const [start,ende] of b.strecken) {
            const punkt = schnittpunkt(von,bis,start,ende);
            if (!punkt) continue;
            let bridgeEdge = b.kante.id;
            if (a.kante.role==="secondary") bridgeEdge = a.kante.id;
            let p = start,q = ende;
            if (bridgeEdge===a.kante.id) {p=von;q=bis;}
            let bruecke = b.kante;
            if (bridgeEdge===a.kante.id) bruecke = a.kante;
            let grenzen = [p,q];
            if (bruecke.d) grenzen = [bruecke.via[0],bruecke.via.at(-1)];
            const clearance = Math.min(...grenzen.map(k=>Math.hypot(k.x-punkt.x,k.y-punkt.y)));
            const angle = Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI;
            issues.push({type:"crossing",severity:"warning",ids:[a.kante.id,b.kante.id],point:punkt,bridgeEdge,angle,clearance});
        }
    }
}

export function schnittpunkt(a,b,c,d) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const sx = d.x-c.x, sy = d.y-c.y;
    const det = dx*sy-dy*sx;
    if (!det) return null;
    const t = ((c.x-a.x)*sy-(c.y-a.y)*sx)/det;
    const u = ((c.x-a.x)*dy-(c.y-a.y)*dx)/det;
    if (t<=0 || t>=1 || u<=0 || u>=1) return null;
    return {x:a.x+t*dx,y:a.y+t*dy};
}

export function begutachte(board,aufbereiten=entwurf=>entwurf) {
    if (board.version) board = ergaenzeEbenen(board);
    const geometrie = aufbereiten(board);
    const bericht = pruefe(geometrie);
    const suggestions = [];
    const unresolved = [];
    const schluessel = befund => JSON.stringify([befund.type,...befund.ids.slice().sort()]);
    const vorher = new Map(bericht.issues.map(befund=>[schluessel(befund),schwere(befund)]));
    const strecken = (geometrie.edges || []).reduce((sum,e)=>sum+1+(e.via?.length || 0),0);
    let rest = Math.min(80,Math.floor(24000000/(1+strecken**2+board.nodes.length**2)));
    if (geometrie.routed && board.nodes.length>40) rest = Math.min(rest,6);
    for (const befund of bericht.issues) {
        if (befund.bridge) continue;
        let geloest = false;
        const kandidaten = [];
        if (!board.version && rest>0) kandidaten.push(...ideen(board,befund));
        for (const schritt of kandidaten) {
            if (rest<=0) break;
            rest--;
            if (board.groups?.some(gruppe=>gruppe.nodeIds.includes(schritt.id))) continue;
            const danach = pruefe(aufbereiten(simuliere(board,schritt)));
            const neu = danach.issues.some(fehler => !vorher.has(schluessel(fehler)) ||
                schwere(fehler)>vorher.get(schluessel(fehler)) || schluessel(fehler)===schluessel(befund));
            if (neu) continue;
            suggestions.push({for:befund.type,ids:befund.ids,operations:[schritt],
                after:{errors:danach.errors,warnings:danach.warnings}});
            geloest = true;
            break;
        }
        if (!geloest) unresolved.push({type:befund.type,ids:befund.ids,reason:hinweis(befund,rest,board.version)});
    }
    return {...bericht,...vermessePlatz({...board,marks:bericht.marks}),suggestions,unresolved};
}

function schwere(befund) {
    if (befund.type==="overlap") return befund.overlapX*befund.overlapY;
    if (befund.target!==undefined) return Math.abs(befund.actual-befund.target);
    return 1;
}

function hinweis(befund,rest,version) {
    if (version) return "Der Layouter berechnet Positionen und Pfeilwege aus Baum und Gestaltungsvorgaben.";
    if (befund.type==="crossing") return "Alternative Route prüfen, andernfalls Brückenbogen am Schnittpunkt setzen.";
    if (!rest) return "Prüflimit erreicht. Erste Korrektur anwenden und erneut prüfen.";
    return "Keine konfliktfreie Einzelkorrektur gefunden. Fixierungen und Platz im benachbarten Teilbaum prüfen.";
}

function simuliere(board,{id,op,...werte}) {
    function ersetze(element) {
        if (element.id===id) return {...element,...werte};
        return element;
    }
    return {...board,nodes:board.nodes.map(ersetze),edges:(board.edges || []).map(ersetze)};
}

function ideen(board,befund) {
    if (["crossing","annotationHit"].includes(befund.type)) return [];
    const [a,b] = befund.ids.map(id=>board.nodes.find(box=>box.id===id));
    if (befund.type==="edgeHit") return umwege(board,befund.ids[0],b);
    if (board.columns) return verschiebungen(drehe(a),b && drehe(b),befund,board.spacingY || board.spacing)
        .map(schritt=>({...schritt,x:schritt.y,y:schritt.x}));
    return verschiebungen(a,b,befund,board.spacing);
}

function verschiebungen(a,b,befund,spacing) {
    if (befund.type==="alignment") {
        if (a.fixed) return [];
        return [{op:"update",id:a.id,x:a.x,y:befund.target}];
    }
    const abstand = zielabstand(a,b,spacing);
    const [links,rechts] = [a,b].sort((x,y)=>x.x-y.x);
    const schritte = [];
    if (!rechts.fixed) schritte.push({op:"update",id:rechts.id,x:links.x+links.width+abstand,y:rechts.y});
    if (!links.fixed) schritte.push({op:"update",id:links.id,x:rechts.x-links.width-abstand,y:links.y});
    return schritte;
}

function umwege(board,id,box) {
    const kante = board.edges.find(e=>e.id===id);
    if (kante.fixed) return [];
    const von = board.nodes.find(k=>k.id===kante.from);
    const bis = board.nodes.find(k=>k.id===kante.to);
    const x = box.x-8, y = box.y-8;
    const rechts = box.x+box.width+8, unten = box.y+box.height+8;
    const quer = [x,rechts], hoch = [y,unten];
    if (von.x>bis.x) quer.reverse();
    if (von.y>bis.y) hoch.reverse();
    return [
        ...hoch.map(y=>({op:"update",id,via:quer.map(x=>({x,y}))})),
        ...quer.map(x=>({op:"update",id,via:hoch.map(y=>({x,y}))}))
    ];
}
