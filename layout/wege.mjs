"use strict";
import {schneidetBox,schnittpunkt} from "./review.mjs";
import {marken,pfeiltext} from "./marken.mjs";
import {strichgrenzen} from "../board/zusaetze.mjs";
import {struktur,mitErgaenzungen} from "./baum.mjs";
import {istErgaenzung} from "./platz.mjs";
import {einzug} from "./text.mjs";
import {istNetz} from "../board/profile.mjs";
import {wirkungsnetz} from "./netz.mjs";

export function ruecklauf(kante) {
    if (kante.role!=="secondary") return false;
    return kante.via[0].y<=kante.via.at(-1).y || faelltAbschnitt(kante.via);
}

function faelltAbschnitt(punkte) {
    return punkte.some((p,i)=>i && p.y>punkte[i-1].y);
}

export function aufwaertslayout(original) {
    if (original.nodes.some(istErgaenzung)) return mitErgaenzungen(original,aufwaertslayout);
    const board = structuredClone(original);
    board.upwardSecondary = true;
    const {kinder,neben} = struktur(board);
    for (const k of neben) kinder.get(k.to).push(k.from);
    const fest = new Set((board.groups || []).flatMap(g=>g.nodeIds));
    let bild = mitWegen(board);
    for (const originalkante of board.edges.filter(k=>k.role==="secondary" && !k.via?.length)) {
        const kante = bild.edges.find(k=>k.id===originalkante.id);
        if (!ruecklauf(kante)) continue;
        // Auch die Quellen einmündender Querverbindungen müssen unter ihrem Ziel bleiben.
        const ast = new Set([kante.from]);
        for (const id of ast) for (const kind of kinder.get(id)) ast.add(kind);
        const teilbaum = board.nodes.filter(n=>ast.has(n.id));
        if (ast.has(kante.to) || teilbaum.some(n=>n.fixed || fest.has(n.id))) continue;
        const erlaubt = new Set(bild.edges.filter(ruecklauf).map(k=>k.id));
        erlaubt.delete(kante.id);
        bild = verschiebeBisFrei(board,teilbaum,kante,erlaubt,bild);
    }
    return board;
}

function verschiebeBisFrei(board,teilbaum,kante,erlaubt,ausgang) {
    const quelle = teilbaum.find(n=>n.id===kante.from);
    const andere = board.nodes.filter(n=>!teilbaum.includes(n));
    const ziel = andere.find(n=>n.id===kante.to);
    const start = quelle.y;
    const hoehen = andere.map(n=>n.y+n.height+36).filter(y=>y>start && y>ziel.y+ziel.height).sort((a,b)=>a-b);
    const hindernisse = [...andere,...(board.strokes || []).map(strichgrenzen)];
    const alle = [...hindernisse,...teilbaum];
    const vorher = teilbaum.map(n=>n.y);
    const verschiebe = dy=>teilbaum.forEach((n,i)=>n.y=vorher[i]+dy);
    for (const y of new Set(hoehen)) {
        verschiebe(y-start);
        if (teilbaum.some(n=>hindernisse.some(k=>ueberdeckt(n,k)))) continue;
        const a = auslauf({...kante.via[0],y:kante.via[0].y+(y-start)},-1,alle);
        const b = auslauf(kante.via.at(-1),1,alle);
        // Für eine Probehöhe lohnt sich die Suche nach einem rückläufigen Ersatzweg nicht.
        if (a.y<b.y || !sucheWeg(a,b,alle,true).length) continue;
        const bild = mitWegen(board);
        if (bild.edges.some(k=>ruecklauf(k) && !erlaubt.has(k.id))) continue;
        if (bild.edges.every(k=>bogenFrei(k,alle.filter(n=>n.id!==k.from && n.id!==k.to)))) return bild;
    }
    verschiebe(0);
    return ausgang;
}

function ueberdeckt(n,k) {
    return n.x<k.x+k.width+5 && n.x+n.width+5>k.x && n.y<k.y+k.height+5 && n.y+n.height+5>k.y;
}

export function mitWegen(board) {
    const hindernisse = [...board.nodes,...(board.strokes || []).map(strichgrenzen)];
    const edges = [];
    const rahmen = {
        links:Math.min(...hindernisse.map(k=>k.x))-25,rechts:Math.max(...hindernisse.map(k=>k.x+k.width))+25,
        oben:Math.min(...hindernisse.map(k=>k.y))-25,unten:Math.max(...hindernisse.map(k=>k.y+k.height))+25
    };
    const sortiert = board.edges.slice().sort((a,b)=>Number(a.role==="secondary")-Number(b.role==="secondary"));
    const boxen = new Map(board.nodes.map(box=>[box.id,box]));
    const logik = new Set((board.logicGroups || []).flatMap(gruppe=>gruppe.edgeIds));
    const zielbaum = !istNetz(board) && board.nodes.some(box=>box.classId==="goal" || box.role==="goal" || box.id==="GOAL");
    let rueckwege = new Set();
    if (istNetz(board)) rueckwege = wirkungsnetz(board).rueckwege;
    const staffelziele = new Set(sortiert.filter(k=>k.role!=="secondary" && boxen.get(k.from)?.astabstand).map(k=>k.to));
    const direkt = sortiert.filter(k=>!rueckwege.has(k.id) || k.via?.length);
    const anschluesse = verteileAnschluesse(boxen,direkt,zielbaum,staffelziele,board.upwardSecondary);
    for (const kante of sortiert) {
        if (rueckwege.has(kante.id) && !kante.via?.length) {
            const via = rueckweg(boxen.get(kante.from),boxen.get(kante.to),hindernisse,rahmen);
            edges.push({...kante,via});
            continue;
        }
        const anschluss = anschluesse.get(kante.id);
        if (anschluss.aufwaerts) {
            const weg = zielbaumweg(kante,anschluss,boxen,hindernisse,board.upwardSecondary);
            edges.push({...kante,...weg});
            continue;
        }
        if (!kante.via?.length && !logik.has(kante.id) && kante.type!=="conflict") {
            const bogen = verbindung(kante,anschluss,boxen,hindernisse);
            if (bogen && (kante.role!=="secondary" || anschluss.geteilt)) {
                edges.push({...kante,...bogen});
                continue;
            }
            if (anschluss.geteilt) {
                let auslauf = 8;
                if (istNetz(board)) auslauf = 16;
                const via = umwegAbAnschluss(anschluss,boxen.get(kante.from),boxen.get(kante.to),hindernisse,auslauf);
                edges.push({...kante,via});
                continue;
            }
        }
        let via = route(kante,hindernisse);
        if (!kante.via?.length) via = wenigerKreuzungen(via,kante,edges,hindernisse,rahmen);
        edges.push({...kante,via});
    }
    if (!zielbaum) {
        for (const gruppe of board.logicGroups || []) buendle(gruppe,edges,hindernisse,board.logicGroups);
    }
    // Erst jetzt stehen auch die Wege der später gezeichneten Nebenpfeile fest.
    const bild = {...board,edges,routed:true};
    if (staffelziele.size) nutzeFreiraum(bild,boxen,hindernisse,logik);
    return bild;
}

function rueckweg(von,nach,hindernisse,rahmen) {
    let seite = 1;
    if (mitte(von).x+mitte(nach).x<rahmen.links+rahmen.rechts) seite = -1;
    let spur = rahmen.rechts+18;
    if (seite<0) spur = rahmen.links-18;
    const start = {x:mitte(von).x+seite*von.width/2,y:mitte(von).y};
    const ende = {x:mitte(nach).x+seite*nach.width/2,y:mitte(nach).y};
    const aus = umgehe({...start,x:start.x+seite*16},{x:spur,y:start.y},hindernisse);
    const ein = umgehe({x:spur,y:ende.y},{...ende,x:ende.x+seite*16},hindernisse);
    return [start,...aus,...ein,ende];
}

function nutzeFreiraum(bild,boxen,hindernisse,logik) {
    const beschriftungen = bild.edges.filter(k=>k.text).map(pfeiltext);
    const belegt = [...hindernisse,...beschriftungen,...marken(bild,[])];
    for (const kante of bild.edges) {
        const quelle = boxen.get(kante.from);
        if (!quelle.astabstand || !kante.d || kante.role==="secondary" || logik.has(kante.id)) continue;
        erweitereSchwung(kante,quelle.astabstand,bild.edges,belegt);
    }
}

function erweitereSchwung(kante,astabstand,kanten,hindernisse) {
    const start = kante.via[0], ende = kante.via.at(-1);
    const hoehe = start.y-ende.y;
    if (hoehe<200 || hoehe<=astabstand+60 || Math.abs(start.x-ende.x)<20) return;
    const fremd = hindernisse.filter(k=>k.id!==kante.from && k.id!==kante.to)
        .map(k=>({x:k.x-5,y:k.y-5,width:k.width+10,height:k.height+10}));
    const andere = kanten.filter(k=>k!==kante);
    for (const anteil of [1,.85,.7,.55,.4,.25]) {
        if (hoehe*anteil<=astabstand) break;
        let beginn = start;
        if (anteil<1) beginn = {x:start.x,y:ende.y+hoehe*anteil};
        const segmente = zielbogen(beginn,ende,"y");
        if (anteil<1) segmente.unshift([start,beginn,beginn]);
        const bogen = bezier(start,...segmente);
        if (!bogenFrei(bogen,fremd) || andere.some(k=>kreuzt(bogen.via,k.via))) continue;
        Object.assign(kante,bogen);
        return;
    }
}

function kreuzt(weg,andere) {
    for (let i=1;i<weg.length;i++) {
        const a = weg[i-1], b = weg[i];
        const links = Math.min(a.x,b.x)-3, rechts = Math.max(a.x,b.x)+3;
        const oben = Math.min(a.y,b.y)-3, unten = Math.max(a.y,b.y)+3;
        for (let j=1;j<andere.length;j++) {
            const c = andere[j-1], d = andere[j];
            if (Math.max(c.x,d.x)<links || Math.min(c.x,d.x)>rechts) continue;
            if (Math.max(c.y,d.y)<oben || Math.min(c.y,d.y)>unten) continue;
            if (schnittpunkt(a,b,c,d) || beruehrt(a,b,c) || beruehrt(a,b,d) || beruehrt(c,d,a) || beruehrt(c,d,b)) return true;
        }
    }
    return false;
}

function beruehrt(a,b,p) {
    const dx = b.x-a.x, dy = b.y-a.y;
    const projektion = ((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy || 1);
    const t = Math.max(0,Math.min(1,projektion));
    return (p.x-a.x-t*dx)**2+(p.y-a.y-t*dy)**2<=9;
}

function verteileAnschluesse(boxen,kanten,zielbaum,staffelziele,querAufwaerts) {
    const anschluesse = new Map();
    for (const k of kanten) {
        const von = boxen.get(k.from),nach = boxen.get(k.to);
        const aufwaerts = zielbaum || staffelziele.has(k.to) || !!von.astabstand || (querAufwaerts && k.role==="secondary");
        let seite = "oben";
        if (!aufwaerts) seite = ausgangsseite(von,nach);
        anschluesse.set(k.id,{aufwaerts,seite});
    }
    for (const box of boxen.values()) {
        const aus = kanten.filter(k=>k.from===box.id);
        const ein = kanten.filter(k=>k.to===box.id);
        for (const [seite,gegenseite] of Object.entries({oben:"unten",unten:"oben",links:"rechts",rechts:"links"})) {
            const passend = k=>anschluesse.get(k.id).seite===seite;
            const horizontal = seite==="oben" || seite==="unten";
            function reihenfolge(k) {
                if (!horizontal) return mitte(boxen.get(k.to)).y;
                return ausgangsfolge(k,box,boxen);
            }
            function eingang(k) {
                if (!horizontal) return mitte(boxen.get(k.from)).y;
                return eingangsfolge(k,boxen);
            }
            verteileAufSeite(box,seite,aus.filter(passend).sort((a,b)=>reihenfolge(a)-reihenfolge(b)),"start",anschluesse);
            verteileAufSeite(box,gegenseite,ein.filter(passend).sort((a,b)=>eingang(a)-eingang(b)),"ende",anschluesse);
        }
    }
    return anschluesse;
}

function ausgangsseite(von,nach) {
    const a = mitte(von), b = mitte(nach);
    const freiY = Math.abs(b.y-a.y)-(von.height+nach.height)/2;
    const freiX = Math.abs(b.x-a.x)-(von.width+nach.width)/2;
    if (freiY>=18 && (freiX<=0 || Math.abs(b.x-a.x)<freiY*9)) {
        if (b.y<a.y) return "oben";
        return "unten";
    }
    if (freiX<18) return "";
    if (b.x<a.x) return "links";
    return "rechts";
}

function verteileAufSeite(box,seite,kanten,feld,anschluesse) {
    if (!kanten.length) return;
    const horizontal = seite==="oben" || seite==="unten";
    let laenge = box.height;
    if (horizontal) laenge = box.width;
    const schritt = Math.min(105,Math.max(0,laenge-26-2*einzug(box))/kanten.length);
    for (const [i,k] of kanten.entries()) {
        const anschluss = anschluesse.get(k.id);
        const versatz = (i-(kanten.length-1)/2)*schritt;
        const anteil = Math.abs(versatz)*2/laenge;
        let faktor = 1;
        if (box.shape==="ellipse") faktor = Math.sqrt(1-anteil**2);
        if (box.shape==="diamond") faktor = 1-anteil;
        if (!horizontal && box.shape==="hexagon") faktor = 1-anteil*2*einzug(box)/box.width;
        let lage = (1-faktor)/2;
        if (seite==="unten" || seite==="rechts") lage = (1+faktor)/2;
        const {x,y} = mitte(box);
        if (horizontal) anschluss[feld] = {x:x+versatz,y:box.y+lage*box.height};
        else anschluss[feld] = {x:box.x+lage*box.width,y:y+versatz};
        if (kanten.length>1) anschluss.geteilt = true;
    }
}

function umwegAbAnschluss({start,ende,seite},von,nach,hindernisse,auslauf) {
    let achse = "y",mass = "height";
    if (seite==="links" || seite==="rechts") {
        achse = "x";
        mass = "width";
    }
    const richtung = {oben:-1,unten:1,links:-1,rechts:1}[seite];
    function auslaufpunkt(punkt,box,vorzeichen) {
        let rand = box[achse];
        if (vorzeichen>0) rand += box[mass];
        return {...punkt,[achse]:rand+vorzeichen*auslauf};
    }
    const a = auslaufpunkt(start,von,richtung),b = auslaufpunkt(ende,nach,-richtung);
    return [start,...umgehe(a,b,hindernisse),ende];
}

function ausgangsfolge(kante,box,boxen) {
    // Der Hauptpfeil steigt zunächst senkrecht zwischen den Geschwistern auf.
    if (box.astabstand && kante.role!=="secondary") return mitte(box).x;
    return mitte(boxen.get(kante.to)).x;
}

function eingangsfolge(kante,boxen) {
    const box = boxen.get(kante.from);
    if (box.lesespur && kante.role!=="secondary")
        return box.lesespur.seite*(1e7+box.lesespur.index);
    return mitte(box).x;
}

function zielbaumweg(kante,{start,ende},boxen,hindernisse,aufwaerts) {
    const von = boxen.get(kante.from);
    if (!kante.via?.length && start.y>ende.y+12) {
        const fremd = hindernisse.filter(k=>k.id!==kante.from && k.id!==kante.to);
        if (von.astabstand && kante.role!=="secondary" && start.y>ende.y+von.astabstand) {
            const tor = {x:mitte(von).x,y:ende.y+von.astabstand};
            const eintritt = {x:tor.x,y:Math.max(tor.y,start.y-22)};
            const anlauf = (start.y-eintritt.y)/2;
            const bogen = bezier(start,[{x:start.x,y:start.y-anlauf},{x:tor.x,y:eintritt.y+anlauf},eintritt],
                [eintritt,tor,tor],...zielbogen(tor,ende,"y"));
            if (bogenFrei(bogen,fremd)) return bogen;
        }
        if (!von.lesespur || kante.role==="secondary") {
            const direkt = bezier(start,...zielbogen(start,ende,"y"));
            if (bogenFrei(direkt,fremd)) return direkt;
        } else {
            const aussen = astbogen(start,ende,von.lesespur);
            if (bogenFrei(aussen,fremd)) return aussen;
        }
    }
    // Ein seitlicher oder rückläufiger Weg darf die Anschlussrichtung nicht ändern.
    const oben = auslauf(start,-1,hindernisse);
    const unten = auslauf(ende,1,hindernisse);
    let weg = [oben,...kante.via || [],unten];
    if (!kante.via?.length) weg = umgehe(oben,unten,hindernisse,aufwaerts && kante.role==="secondary");
    return {via:[start,...weg,ende]};
}

function auslauf(punkt,richtung,hindernisse) {
    let laenge = 18;
    for (const k of hindernisse) {
        if (punkt.x<k.x || punkt.x>k.x+k.width) continue;
        let luecke = k.y-punkt.y;
        if (richtung<0) luecke = punkt.y-k.y-k.height;
        if (luecke>0) laenge = Math.min(laenge,luecke/2);
    }
    return {x:punkt.x,y:punkt.y+richtung*laenge};
}

function astbogen(start,ende,{seite,rand,index,tiefe}) {
    let spur = rand+seite*(10+index*5);
    if (tiefe) spur = rand+seite*(index*3-tiefe*5+5);
    const hub = Math.min(32,(start.y-ende.y)*.22);
    const unten = {x:spur,y:start.y-hub};
    const oben = {x:spur,y:ende.y+hub+10};
    return bezier(start,
        [{x:start.x,y:start.y-20},{x:spur,y:start.y-6},unten],
        [unten,oben,oben],
        [{x:spur,y:ende.y+8},{x:ende.x,y:ende.y+26},ende]);
}

function bogenFrei(bogen,fremd) {
    for (let i=1;i<bogen.via.length;i++) {
        if (fremd.some(box=>schneidetBox(bogen.via[i-1],bogen.via[i],box))) return false;
    }
    return true;
}

function verbindung(kante,anschluss,boxen,hindernisse) {
    const von = boxen.get(kante.from),nach = boxen.get(kante.to);
    if (!von || !nach) return;
    let bogen;
    if (von.lesespur && kante.role!=="secondary") bogen = seitlicherBogen(von,nach);
    else if (anschluss.seite) {
        let achse = "y";
        if (["links","rechts"].includes(anschluss.seite)) achse = "x";
        bogen = bezier(anschluss.start,...zielbogen(anschluss.start,anschluss.ende,achse));
    }
    if (!bogen) return;
    const fremd = hindernisse.filter(box=>box!==von && box!==nach);
    if (bogenFrei(bogen,fremd)) return bogen;
}

// Der gerade Auslauf hält die Pfeilspitze auch bei flachen Bögen auf dem Schaft.
function zielbogen(start,ende,achse) {
    const delta = ende[achse]-start[achse];
    const laenge = Math.sign(delta)*Math.min(12,Math.abs(delta)*.4);
    const fuss = {...ende,[achse]:ende[achse]-laenge};
    const hub = (delta-laenge)*.55;
    return [[{...start,[achse]:start[achse]+hub},{...fuss,[achse]:fuss[achse]-hub},fuss],
        [fuss,fuss,ende]];
}

function seitlicherBogen(von,nach) {
    const {seite,rand,index,tiefe} = von.lesespur;
    const start = {x:mitte(von).x+seite*von.width/2,y:mitte(von).y};
    const ende = {x:mitte(nach).x+seite*nach.width/2,y:Math.max(nach.y+10,mitte(nach).y+nach.height*.32-index*11)};
    let spur = rand+seite*(10+index*5);
    if (tiefe) spur = rand+seite*(index*3-tiefe*5);
    const radius = Math.min(42,(start.y-ende.y)*.32);
    const oben = {x:spur,y:ende.y+radius};
    const unten = {x:spur,y:start.y-radius};
    return bezier(start,
        [{x:spur,y:start.y},{x:spur,y:start.y-radius*.5},unten],
        [unten,oben,oben],
        [{x:spur,y:ende.y+radius*.2},{x:spur,y:ende.y},ende]);
}

// SVG und Prüfung verwenden dieselben Kontrollpunkte. Die Endtangente bestimmt die Pfeilrichtung.
function bezier(start,...segmente) {
    const via = [start];
    let d = `M${ort(start)}`;
    for (const [b,c,ziel] of segmente) {
        const a = via.at(-1);
        d += ` C${ort(b)} ${ort(c)} ${ort(ziel)}`;
        let schritte = 11;
        const gerade = (a.x===b.x && a.x===c.x && a.x===ziel.x) || (a.y===b.y && a.y===c.y && a.y===ziel.y);
        if (gerade) schritte = 1;
        for (let i=1;i<=schritte;i++) {
            const t = i/schritte, u = 1-t;
            const wert = achse=>u**3*a[achse]+3*u*u*t*b[achse]+3*u*t*t*c[achse]+t**3*ziel[achse];
            if (i===schritte) via.push(ziel);
            else via.push({x:wert("x"),y:wert("y")});
        }
    }
    return {d,via,tangente:segmente.at(-1)[1]};
}

function buendle(gruppe,kanten,knoten,gruppen) {
    const mitglieder = kanten.filter(k=>gruppe.edgeIds.includes(k.id));
    if (mitglieder.length<2) return;
    const ziel = knoten.find(box=>box.id===mitglieder[0].to);
    const zentrum = mitte(ziel);
    const zulaeufe = mitglieder.map(k=>k.via.at(-2));
    const seiten = [
        {haupt:"y",quer:"x",rand:ziel.y+ziel.height,vorzeichen:1,breite:ziel.width},
        {haupt:"y",quer:"x",rand:ziel.y,vorzeichen:-1,breite:ziel.width},
        {haupt:"x",quer:"y",rand:ziel.x+ziel.width,vorzeichen:1,breite:ziel.height},
        {haupt:"x",quer:"y",rand:ziel.x,vorzeichen:-1,breite:ziel.height}
    ];
    const seite = seiten.find(s=>zulaeufe.every(p=>(p[s.haupt]-s.rand)*s.vorzeichen>58));
    if (!seite || !["rect","roundRect","squareRect"].includes(ziel.shape)) return;
    const {haupt,quer,rand,vorzeichen,breite} = seite;
    const {lage,platz} = buendelplatz(gruppe,gruppen,kanten,ziel.id,quer,breite);
    const distanz = Math.min(20,(platz-6)/mitglieder.length);
    if (distanz<5) return;
    mitglieder.sort((a,b)=>a.via.at(-2)[quer]-b.via.at(-2)[quer]);
    const wege = [];
    for (const [i,k] of mitglieder.entries()) {
        const index = i-(mitglieder.length-1)/2;
        const ende = {[haupt]:rand,[quer]:zentrum[quer]+lage*platz+distanz*index};
        const tor = {[haupt]:rand+vorzeichen*54,[quer]:zentrum[quer]+lage*Math.max(90,platz)+20*index};
        const weg = [...k.via.slice(0,-1),tor,ende];
        const fremd = knoten.filter(box=>box!==ziel && box.id!==k.from);
        if (fremd.some(box=>schneidetBox(weg.at(-3),tor,box) || schneidetBox(tor,ende,box))) return;
        wege.push(weg);
    }
    for (const [i,k] of mitglieder.entries()) k.via = wege[i];
}

function buendelplatz(gruppe,gruppen,kanten,ziel,quer,breite) {
    const eingang = new Map(kanten.filter(k=>k.to===ziel).map(k=>[k.id,k]));
    const buendel = gruppen.filter(g=>eingang.has(g.edgeIds[0]));
    const mitte = g=>g.edgeIds.reduce((summe,id)=>summe+eingang.get(id).via[0][quer],0)/g.edgeIds.length;
    buendel.sort((a,b)=>mitte(a)-mitte(b));
    return {lage:buendel.indexOf(gruppe)-(buendel.length-1)/2,platz:breite/buendel.length};
}

function wenigerKreuzungen(weg,kante,bisher,knoten,rahmen) {
    const strecken = bisher.flatMap(k=>k.via.slice(1).map((p,i)=>[k.via[i],p]));
    function kosten(punkte) {
        let zahl = 0;
        for (let i=1;i<punkte.length;i++) {
            const a = punkte[i-1], b = punkte[i];
            zahl += Math.hypot(a.x-b.x,a.y-b.y);
            for (const [c,d] of strecken) {
                const punkt = schnittpunkt(a,b,c,d);
                if (!punkt) continue;
                zahl += 1e8;
                if ([a,b,c,d].some(p=>Math.hypot(p.x-punkt.x,p.y-punkt.y)<15)) zahl += 1e5;
            }
        }
        return zahl;
    }
    let best = kosten(weg);
    if (best<1e8) return weg;
    const a = mitte(knoten.find(k=>k.id===kante.from)), b = mitte(knoten.find(k=>k.id===kante.to));
    const andere = knoten.filter(k=>![kante.from,kante.to].includes(k.id)).map(k=>erweitere(k,3));
    let ergebnis = weg;
    function versuche(via) {
        const punkte = [a,...via,b];
        if (punkte.slice(1).some((p,i)=>andere.some(k=>schneidetBox(punkte[i],p,k)))) return;
        if (via.some(p=>knoten.some(k=>schneidetBox(p,p,k)))) return;
        const kandidat = route({...kante,via},knoten);
        const wert = kosten(kandidat);
        if (wert<best) {
            best = wert;
            ergebnis = kandidat;
        }
    }
    for (const versatz of [0,25,-25,70,-70,160,-160]) {
        const x = (a.x+b.x)/2+versatz, y = (a.y+b.y)/2+versatz;
        if (a.y!==b.y) versuche([{x,y:a.y},{x,y:b.y}]);
        if (a.x!==b.x) versuche([{x:a.x,y},{x:b.x,y}]);
    }
    if (kante.role==="secondary" && best>=1e8) {
        const offset = bisher.filter(k=>k.role==="secondary").length*9;
        for (const x of [rahmen.links-offset,rahmen.rechts+offset]) {
            for (const y of [rahmen.oben-offset,rahmen.unten+offset]) {
                versuche([{x,y:a.y},{x,y},{x:b.x,y}]);
                versuche([{x:a.x,y},{x,y},{x,y:b.y}]);
            }
        }
        for (const box of knoten) {
            for (const x of [box.x-14,box.x+box.width+14]) {
                if (a.y!==b.y) versuche([{x,y:a.y},{x,y:b.y}]);
            }
            for (const y of [box.y-14,box.y+box.height+14]) {
                if (a.x!==b.x) versuche([{x:a.x,y},{x:b.x,y}]);
            }
        }
    }
    return ergebnis;
}

export function route(kante,knoten) {
    const von = knoten.find(box=>box.id===kante.from);
    const nach = knoten.find(box=>box.id===kante.to);
    const andere = knoten.filter(box=>box!==von && box!==nach);
    const start = mitte(von);
    const ziel = mitte(nach);
    let punkte = [start,...kante.via || [],ziel];
    if (!kante.via?.length) punkte = umgehe(start,ziel,andere);
    const anfang = rand(von,start,punkte[1]);
    const ende = rand(nach,ziel,punkte.at(-2));
    return [anfang,...punkte.slice(1,-1),ende];
}

function mitte(box) {
    return {x:box.x+box.width/2,y:box.y+box.height/2};
}

function rand(box,zentrum,richtung) {
    const dx = richtung.x-zentrum.x;
    const dy = richtung.y-zentrum.y;
    const x = Math.abs(dx)*2/box.width;
    const y = Math.abs(dy)*2/box.height;
    let faktor = Math.max(x,y);
    if (box.shape==="ellipse") faktor = Math.hypot(x,y);
    if (box.shape==="diamond") faktor = x+y;
    const randbreite = einzug(box);
    if (randbreite) {
        let schnitt = box.height/2;
        if (box.shape==="octagon") schnitt = randbreite;
        const steigung = randbreite/schnitt;
        const grenze = box.width/2-randbreite+steigung*box.height/2;
        faktor = Math.max(faktor,(Math.abs(dx)+steigung*Math.abs(dy))/grenze);
    }
    if (!faktor) return zentrum;
    return {x:zentrum.x+dx/faktor,y:zentrum.y+dy/faktor};
}

function umgehe(start,ziel,andere,aufwaerts=false) {
    const weg = sucheWeg(start,ziel,andere,aufwaerts);
    if (weg.length) return weg;
    if (aufwaerts) return umgehe(start,ziel,andere);
    return [start,ziel];
}

function sucheWeg(start,ziel,andere,aufwaerts) {
    if (!andere.some(box=>schneidetBox(start,ziel,erweitere(box,5)))) return [start,ziel];
    for (const abstand of [12,2]) {
        const hindernisse = andere.map(box=>erweitere(box,abstand));
        const weg = kuerzesterWeg(start,ziel,hindernisse,aufwaerts);
        if (weg.length) return weg;
    }
    return [];
}

function erweitere(box,abstand) {
    return {x:box.x-abstand,y:box.y-abstand,width:box.width+2*abstand,height:box.height+2*abstand};
}

function ecken(box) {
    const {x,y,width,height} = erweitere(box,1);
    return [{x,y},{x:x+width,y},{x,y:y+height},{x:x+width,y:y+height}];
}

function kuerzesterWeg(start,ziel,hindernisse,aufwaerts) {
    if (aufwaerts) hindernisse = hindernisse.filter(box=>box.y<=start.y && box.y+box.height>=ziel.y);
    const offen = new Set([start,ziel]);
    const entdeckt = new Set();
    const kosten = new Map([[start,0]]);
    const vorher = new Map();
    while (offen.size) {
        const punkt = kuerzesteSchaetzung(offen,kosten,ziel);
        if (!punkt) break;
        if (punkt===ziel) return rekonstruiere(ziel,vorher);
        offen.delete(punkt);
        for (const naechster of offen) {
            if (aufwaerts && (naechster.y>punkt.y || naechster.y<ziel.y)) continue;
            const laenge = kosten.get(punkt)+Math.hypot(naechster.x-punkt.x,naechster.y-punkt.y);
            if (kosten.get(naechster)<=laenge) continue;
            let blockiert = false;
            for (const box of hindernisse) {
                if (!schneidetBox(punkt,naechster,box)) continue;
                blockiert = true;
                if (entdeckt.has(box)) continue;
                entdeckt.add(box);
                for (const ecke of ecken(box)) offen.add(ecke);
            }
            if (blockiert) continue;
            kosten.set(naechster,laenge);
            vorher.set(naechster,punkt);
        }
    }
    return [];
}

function kuerzesteSchaetzung(offen,kosten,ziel) {
    let auswahl;
    let minimum = Infinity;
    for (const punkt of offen) {
        if (!kosten.has(punkt)) continue;
        const laenge = kosten.get(punkt)+Math.hypot(punkt.x-ziel.x,punkt.y-ziel.y);
        if (laenge>=minimum) continue;
        minimum = laenge;
        auswahl = punkt;
    }
    return auswahl;
}

function rekonstruiere(ziel,vorher) {
    const weg = [ziel];
    while (vorher.has(weg[0])) weg.unshift(vorher.get(weg[0]));
    return weg;
}

export function kurve(punkte,knoten) {
    const teile = [`M${ort(punkte[0])}`];
    for (let i=1;i<punkte.length-1;i++) {
        const ecke = punkte[i];
        const frei = Math.min(...knoten.map(box=>abstand(ecke,box)));
        const radius = Math.min(24,frei*.9);
        const links = kuerze(ecke,punkte[i-1],radius);
        const rechts = kuerze(ecke,punkte[i+1],radius);
        teile.push(`L${ort(links)} Q${ort(ecke)} ${ort(rechts)}`);
    }
    return teile.join(" ")+` L${ort(punkte.at(-1))}`;
}

function abstand(p,box) {
    return Math.hypot(Math.max(0,box.x-p.x,p.x-box.x-box.width),Math.max(0,box.y-p.y,p.y-box.y-box.height));
}

function kuerze(a,b,radius) {
    const anteil = Math.min(.5,radius/(Math.hypot(b.x-a.x,b.y-a.y) || 1));
    return {x:a.x+(b.x-a.x)*anteil,y:a.y+(b.y-a.y)*anteil};
}

function ort(p) {
    return `${p.x} ${p.y}`;
}
