"use strict";
import {vermesse} from "./text.mjs";
import {istNetz} from "../board/profile.mjs";
import {ordneNetz} from "./netz.mjs";
import {freiePlaetze,gruppenrahmen,halteRahmenFrei,istErgaenzung} from "./platz.mjs";
import {strichgrenzen} from "../board/zusaetze.mjs";

export function abstaende(board) {
    const standard = {sameGroup:5,betweenGroups:16,betweenBranches:36};
    return {x:{...standard,...board.spacing},y:{...standard,...board.spacingY},step:board.levelGap || 38};
}

export function setzeAbstand(board,{x,y,levelGap,align,sameGroup,betweenGroups,betweenBranches}) {
    const werte = abstaende(board);
    for (const [feld,wert] of Object.entries({sameGroup,betweenGroups,betweenBranches})) {
        if (wert!==undefined) werte.x[feld] = werte.y[feld] = wert;
    }
    board.spacing = {...werte.x,...x};
    board.spacingY = {...werte.y,...y};
    if (levelGap!==undefined) board.levelGap = levelGap;
    if (align!==undefined) board.align = align;
    if ([...Object.values(board.spacing),...Object.values(board.spacingY)].some(w=>!Number.isFinite(w) || w<0 || w>1000) ||
        !Number.isFinite(board.levelGap || 38) || (board.levelGap!==undefined && board.levelGap<16)) throw Error("Ungültige Abstände.");
}

// Erst das Hauptdiagramm setzen. Bezüge sind weder Eltern noch Höhenvorgaben.
export function mitErgaenzungen(original,layout) {
    const nodes = original.nodes.filter(n=>!istErgaenzung(n));
    const edges = original.edges.filter(k=>k.role!=="reference");
    const ids = new Set(nodes.map(n=>n.id));
    const groups = original.groups.filter(g=>g.nodeIds.every(id=>ids.has(id)));
    const bild = layout({...original,nodes,edges,groups});
    bild.groups = structuredClone(original.groups);
    const knoten = new Map(bild.nodes.map(n=>[n.id,n]));
    const kanten = new Map(bild.edges.map(k=>[k.id,k]));
    bild.nodes = original.nodes.map(n=>knoten.get(n.id) || structuredClone(n));
    bild.edges = original.edges.map(k=>kanten.get(k.id) || structuredClone(k));
    ordneErgaenzungen(bild);
    return bild;
}

export function ordneErgaenzungen(board) {
    const zusatz = board.nodes.filter(istErgaenzung);
    if (!zusatz.length) return halteRahmenFrei(board);
    const haupt = board.nodes.filter(n=>!istErgaenzung(n));
    const untenIds = new Set(zusatz.map(n=>n.id));
    const gruppen = board.groups.filter(g=>g.nodeIds.every(id=>!untenIds.has(id)));
    const untergruppen = board.groups.filter(g=>g.nodeIds.every(id=>untenIds.has(id)));
    if (gruppen.length+untergruppen.length!==board.groups.length)
        throw Error("Eine Gruppe muss vollständig im Hauptdiagramm oder im Ergänzungsbereich liegen.");
    const oben = {...board,nodes:haupt,groups:gruppen};
    halteRahmenFrei(oben);
    const mitte = new Map(haupt.map(n=>[n.id,n.x+n.width/2]));
    const grenzen = [...haupt,...gruppenrahmen(oben),...board.strokes.map(strichgrenzen)];
    const unten = Math.max(...grenzen.map(n=>n.y+n.height),0);
    const masse = abstaende(board);
    const y = unten+Math.max(96,2*masse.step);
    const abstand = Math.max(16,masse.x.betweenGroups);
    const einheiten = ergaenzungsgruppen(zusatz,untergruppen);
    const ziele = einheiten.map(e=>vermesseReihe(e,board.edges,mitte,y,abstand));
    verteileReihen(ziele.sort((a,b)=>a.x-b.x),abstand);
}

function ergaenzungsgruppen(zusatz,untergruppen) {
    const einheiten = new Map();
    for (const box of zusatz) {
        const gruppe = untergruppen.find(g=>g.nodeIds.includes(box.id));
        const id = gruppe?.id || box.id;
        if (!einheiten.has(id)) einheiten.set(id,{gruppe,teile:[]});
        einheiten.get(id).teile.push(box);
    }
    return [...einheiten.values()];
}

function vermesseReihe({gruppe,teile},kanten,mitte,y,abstand) {
    let breite = 0;
    for (const box of teile) {
        box.x = breite;
        box.y = y;
        breite += box.width+abstand;
    }
    breite -= abstand;
    const [rahmen] = gruppenrahmen({nodes:teile,groups:[gruppe].filter(Boolean)});
    const punkte = kanten.filter(k=>teile.some(n=>n.id===k.from) && mitte.has(k.to)).map(k=>mitte.get(k.to));
    let x = 240;
    if (mitte.size) x = (Math.min(...mitte.values())+Math.max(...mitte.values()))/2;
    if (punkte.length) x = punkte.reduce((a,b)=>a+b,0)/punkte.length;
    return {teile,x,breite,platz:rahmen?.width || breite};
}

function verteileReihen(ziele,abstand) {
    // Bei gemeinsamem Ziel die Reihe symmetrisch um die Zielmitte verteilen.
    let rechts = -Infinity;
    let versatz = 0;
    for (const {teile,x,breite,platz} of ziele) {
        const zentrum = Math.max(x,rechts+abstand+platz/2);
        for (const box of teile) box.x += zentrum-breite/2;
        rechts = zentrum+platz/2;
        versatz += zentrum-x;
    }
    for (const {teile} of ziele) for (const box of teile) box.x -= versatz/ziele.length;
}

export function struktur(board) {
    const eltern = new Map();
    const kinder = new Map(board.nodes.map(box=>[box.id,[]]));
    const neben = [];
    const sortiert = board.edges.slice().sort((a,b)=>Number(b.role==="primary")-Number(a.role==="primary"));
    for (const k of sortiert) {
        if (k.role==="reference") continue;
        if (k.role==="secondary" || eltern.has(k.from) || zyklus(k,eltern)) {
            neben.push(k);
            continue;
        }
        eltern.set(k.from,k.to);
        kinder.get(k.to).push(k.from);
    }
    const wurzeln = board.nodes.filter(box=>!istErgaenzung(box) && !eltern.has(box.id)).map(box=>box.id);
    return {eltern,kinder,wurzeln,neben};
}

function zyklus(k,eltern) {
    let id = k.to;
    while (id) {
        if (id===k.from) return true;
        id = eltern.get(id);
    }
    return false;
}

export function vorschlagGruppen(board) {
    const {kinder,wurzeln} = struktur(board);
    function ast(id) {
        return [id,...kinder.get(id).flatMap(ast)];
    }
    let starts = wurzeln;
    if (starts.length===1 && kinder.get(starts[0]).length) starts = kinder.get(starts[0]);
    return starts.map(id=>{
        const nodeIds = ast(id);
        const edgeIds = board.edges.filter(k=>nodeIds.includes(k.from) && nodeIds.includes(k.to)).map(k=>k.id);
        return {id:`ast:${id}`,nodeIds,edgeIds,strength:"medium"};
    });
}

// Die Leserichtung bleibt auch dann erhalten, wenn der Baum breiter als das Fenster ist.
export function lesebaum(original,breite) {
    if (istNetz(original)) return anordnen(original);
    if (original.nodes.some(istErgaenzung)) return mitErgaenzungen(original,teil=>lesebaum(teil,breite));
    const reihen = anordnen(original);
    if (!reihen.nodes.length) return reihen;
    const rechts = Math.max(...reihen.nodes.map(box=>box.x+box.width));
    const links = Math.min(...reihen.nodes.map(box=>box.x));
    if ((rechts-links)*.875<=breite || original.groups.length || original.nodes.some(box=>box.fixed)) return reihen;
    const baum = struktur(original);
    if (baum.wurzeln.length!==1) return reihen;
    const wurzel = baum.wurzeln[0];
    const zweige = baum.kinder.get(wurzel);
    if (!zweige.length) return reihen;
    const ziel = reihen.nodes.find(box=>box.id===wurzel);
    if (ziel.classId==="goal" || ziel.role==="goal" || ziel.id==="GOAL")
        return familienbaum(reihen,baum,wurzel,breite);
    const boxen = new Map(reihen.nodes.map(box=>[box.id,box]));
    const werte = abstaende(original);
    const trennung = Math.max(54,werte.x.betweenBranches);
    const mitte = Math.max(16,werte.x.betweenGroups);
    const spalte = Math.max(345,Math.floor((breite-48+trennung)/zweige.length)-trennung);
    const teil = (spalte-mitte)/2;
    const schritt = Math.max(46,werte.step);
    const gesamt = zweige.length*(spalte+trennung)-trennung;
    function setze(id,x,y,platz) {
        const box = boxen.get(id);
        box.maxWidth = Math.max(90,Math.floor(platz-24));
        vermesse(box);
        box.x = x-box.width/2;
        box.y = y;
        return box.y+box.height;
    }
    const oben = setze(wurzel,gesamt/2,0,Math.min(gesamt,430))+Math.max(86,schritt);
    const unterkante = Math.max(...zweige.map((id,i)=>setze(id,i*(spalte+trennung)+spalte/2,oben,Math.min(spalte,328))));
    for (const [index,id] of zweige.entries()) {
        const links = index*(spalte+trennung);
        const bahnen = [links+teil/2,links+spalte-teil/2].map(x=>({x,y:unterkante+Math.max(64,schritt),anzahl:0}));
        for (const kind of baum.kinder.get(id)) {
            let bahn = bahnen[0];
            if (bahnen[1].y<bahn.y) bahn = bahnen[1];
            let seite = -1;
            if (bahn===bahnen[1]) seite = 1;
            const rand = bahn.x+seite*teil/2;
            bahn.y = stapel(kind,bahn.x,bahn.y,seite,rand,bahn.anzahl,0)+Math.max(32,werte.y.betweenGroups);
            bahn.anzahl++;
        }
    }
    function stapel(id,x,y,seite,rand,index,tiefe) {
        const versatz = Math.min(tiefe*8,22);
        let ende = setze(id,x-seite*versatz/2,y,teil-versatz);
        if (index>0) boxen.get(id).lesespur = {seite,rand,index,tiefe};
        for (const [i,kind] of baum.kinder.get(id).entries()) {
            let luecke = schritt;
            if (i) luecke = Math.max(20,werte.y.sameGroup);
            ende = stapel(kind,x,ende+luecke,seite,rand,i,tiefe+1);
        }
        return ende;
    }
    return reihen;
}

function familienbaum(board,baum,wurzel,breite) {
    const boxen = new Map(board.nodes.map(box=>[box.id,box]));
    for (const box of boxen.values()) delete box.astabstand;
    const werte = abstaende(board);
    const logik = new Set((board.logicGroups || []).flatMap(g=>board.edges.filter(k=>g.edgeIds.includes(k.id)).map(k=>k.to)));
    board.align = false;
    const stege = new Map();
    const zweireihig = new Set();
    function familie(id,tiefe) {
        const box = boxen.get(id);
        if (breite!==undefined) {
            box.maxWidth = [406,290][tiefe] || Math.min(166,Math.max(136,Math.round(breite/9)));
            vermesse(box);
        }
        const ids = baum.kinder.get(id);
        const kinder = ids.map(kind=>familie(kind,tiefe+1));
        if (!kinder.length) return verbindeFamilie(box,boxen);
        const gruppe = staffele(kinder,tiefe,werte,baum.neben,boxen);
        if (gruppe.reihenfolge) {
            baum.kinder.set(id,gruppe.reihenfolge);
            zweireihig.add(id);
        }
        let steg = Math.max(32,Math.min(60,werte.step));
        if (tiefe<2) steg = Math.max(76,Math.min(136,gruppe.spanne*.09));
        if (logik.has(id)) steg = Math.max(86,steg);
        stege.set(id,steg);
        return verbindeFamilie(box,boxen,gruppe,steg);
    }
    let {flaechen} = familie(wurzel,0);
    if (baum.neben.length) {
        const positionen = new Map(flaechen.filter(f=>f.id).map(f=>[f.id,f]));
        const fluss = bestimmeFlusshoehen(baum,boxen,positionen,werte.step,zweireihig);
        flaechen = staffeleNachFluss(baum,boxen,stege,fluss,werte.x);
    }
    setzeFlaechen(flaechen,boxen);
    return board;
}

function verbindeFamilie(box,boxen,gruppe,steg) {
    const flaechen = [{id:box.id,x:0,y:0,halb:box.width/2,hoehe:box.height}];
    if (!gruppe) return {flaechen,hoehe:box.height};
    const oben = box.height+steg;
    flaechen.push({x:0,y:box.height,halb:gruppe.spanne/2+6,hoehe:steg});
    for (const teil of gruppe.flaechen) {
        flaechen.push({...teil,x:teil.x-gruppe.mitte,y:teil.y+oben,auslauf:false});
        if (teil.auslauf) boxen.get(teil.id).astabstand = steg;
    }
    return {flaechen,hoehe:oben+gruppe.hoehe};
}

function staffeleNachFluss(baum,boxen,stege,fluss,abstand) {
    function familie(id) {
        const box = boxen.get(id);
        const ids = baum.kinder.get(id);
        if (!ids.length) return verbindeFamilie(box,boxen);
        const kinder = ids.map(familie);
        const steg = stege.get(id);
        const start = fluss.get(id)+box.height+steg;
        const versatz = ids.map(kind=>Math.max(0,fluss.get(kind)-start));
        let luecke = abstand.sameGroup;
        if (ids.some(kind=>baum.kinder.get(kind).length)) luecke = abstand.betweenGroups;
        if (baum.wurzeln.includes(id) && ids.some(kind=>baum.kinder.get(kind).length)) luecke = abstand.betweenBranches;
        return verbindeFamilie(box,boxen,packe(kinder,versatz,luecke),steg);
    }
    if (baum.wurzeln.length===1) return familie(baum.wurzeln[0]).flaechen;
    return packe(baum.wurzeln.map(familie),baum.wurzeln.map(()=>0),abstand.betweenBranches).flaechen;
}

function setzeFlaechen(flaechen,positionen) {
    const links = Math.min(...flaechen.map(f=>f.x-f.halb));
    for (const f of flaechen.filter(f=>f.id)) {
        const box = positionen.get(f.id);
        box.x = 30+f.x-f.halb-links;
        box.y = 30+f.y;
    }
}

// Ein tiefer stehender Teilbaum benötigt bis zu seinem Kopf nur einen
// schmalen Pfeilkorridor. Seine eigenen Kinder bleiben direkt bei ihm.
function staffele(kinder,tiefe,werte,neben,boxen) {
    const versatz = kinder.map(()=>0);
    const abstand = werte.x;
    let luecke = Math.min(14,abstand.sameGroup);
    if (kinder.some(k=>k.flaechen.length>1)) luecke = Math.min(30,abstand.betweenGroups);
    if (!tiefe) luecke = Math.min(72,abstand.betweenBranches);
    let beste = packe(kinder,versatz,luecke);
    if (kinder.length<2 || kinder.length>16) return beste;
    if (kinder.every(kind=>kind.flaechen.length===1))
        return blattreihen(kinder,neben,boxen,werte,luecke,beste) || beste;
    if (!tiefe) return beste;
    const stufen = new Set(kinder.map(k=>k.hoehe+24));
    for (let dy=80;dy<=480;dy+=40) stufen.add(dy);
    for (const [i,kind] of kinder.entries()) {
        if (kind.flaechen.length===1) continue;
        for (const stufe of stufen) {
            if (stufe>580) continue;
            const probe = versatz.slice();
            probe[i] = stufe;
            const kandidat = packe(kinder,probe,luecke);
            if (kandidat.kosten>=beste.kosten) continue;
            beste = kandidat;
            versatz[i] = stufe;
        }
    }
    return beste;
}

function blattreihen(kinder,neben,boxen,werte,luecke,einreihig) {
    if (kinder.length<4) return;
    const nachId = new Map(kinder.map(kind=>[kind.flaechen[0].id,kind]));
    const intern = neben.filter(k=>nachId.has(k.from) && nachId.has(k.to));
    let reihenfolge = [...nachId.keys()];
    let obereParitaet = 1;
    if (intern.length) {
        obereParitaet = 0;
        reihenfolge = ordneGeschwister(reihenfolge,intern,neben,boxen);
        if (!reihenfolge.length) return;
    }
    const folge = reihenfolge.map(id=>nachId.get(id));
    const oben = folge.filter((kind,i)=>i%2===obereParitaet);
    let lueckeY = Math.max(24,werte.y.sameGroup);
    if (intern.length) lueckeY = Math.max(lueckeY,Math.min(60,werte.step));
    const zweiteReihe = Math.max(...oben.map(kind=>kind.hoehe))+lueckeY;
    const hoehen = folge.map((kind,i)=>{
        if (i%2===obereParitaet) return 0;
        return zweiteReihe;
    });
    const gruppe = packe(folge,hoehen,luecke);
    if (gruppe.kosten>=einreihig.kosten) return;
    return {...gruppe,reihenfolge};
}

// Externe Pfeile verlassen die Gruppe am Rand. Interne Pfeile steigen
// aus dem Zwischenraum direkt zur benachbarten Box der oberen Reihe.
function ordneGeschwister(ids,intern,neben,boxen) {
    const plaetze = Array(ids.length).fill(null);
    for (const k of neben) {
        if (!ids.includes(k.from) || ids.includes(k.to)) continue;
        let rand = 0;
        if (boxen.get(k.to).x>boxen.get(k.from).x) rand = ids.length-1;
        if (!plaetze[rand] && !plaetze.includes(k.from)) plaetze[rand] = k.from;
    }
    for (const {from,to} of intern) {
        const start = plaetze.findIndex((id,i)=>i%2===1 && (!id || id===from) &&
            [i+1,i-1].some(j=>plaetze[j]===null || plaetze[j]===to));
        if (start<0) return [];
        const ziel = [start+1,start-1].find(j=>plaetze[j]===null || plaetze[j]===to);
        plaetze[start] = from;
        plaetze[ziel] = to;
    }
    const frei = ids.filter(id=>!plaetze.includes(id));
    const folge = plaetze.map(id=>id || frei.shift());
    if (new Set(folge).size!==ids.length) return [];
    return folge;
}

function packe(kinder,versatz,luecke) {
    const flaechen = [];
    let spanne = 0;
    for (const [i,kind] of kinder.entries()) {
        const dy = versatz[i];
        const teile = kind.flaechen.map(f=>({...f,y:f.y+dy}));
        if (dy) {
            teile[0].auslauf = true;
            teile.push({x:0,y:0,halb:10,hoehe:dy});
        }
        let x = 0;
        for (const a of flaechen) {
            for (const b of teile) {
                if (a.y+a.hoehe+12<=b.y || b.y+b.hoehe+12<=a.y) continue;
                x = Math.max(x,a.x+a.halb+luecke+b.halb-b.x);
            }
        }
        for (const teil of teile) flaechen.push({...teil,x:x+teil.x});
        spanne = x;
    }
    const hoehe = Math.max(...flaechen.map(f=>f.y+f.hoehe));
    const breite = Math.max(...flaechen.map(f=>f.x+f.halb))-Math.min(...flaechen.map(f=>f.x-f.halb));
    const kosten = breite+.24*hoehe+.22*versatz.reduce((summe,y)=>summe+y,0);
    return {flaechen,spanne,mitte:spanne/2,hoehe,kosten};
}

export function anordnen(original,{columns=false,width=0,kompakt=false}={}) {
    if (original.nodes.some(istErgaenzung)) return mitErgaenzungen(original,teil=>anordnen(teil,{columns,width,kompakt}));
    const board = structuredClone(original);
    for (const box of board.nodes) {
        delete box.lesespur;
        delete box.astabstand;
    }
    if (istNetz(board)) return ordneNetz(board,abstaende(board));
    board.columns = columns;
    if (board.align===undefined) board.align = false;
    const baum = struktur(board);
    for (const kante of baum.neben) {
        if (!kante.role) kante.role = "secondary";
    }
    const achse = achsen(columns);
    const masse = abstaende(board);
    const fix = new Set(board.groups.flatMap(g=>g.nodeIds));
    const boxen = new Map(board.nodes.map(box=>[box.id,box]));
    const reihen = [];
    function erfasse(id,tiefe) {
        if (!reihen[tiefe]) reihen[tiefe] = [];
        reihen[tiefe].push(boxen.get(id));
        for (const kind of baum.kinder.get(id)) erfasse(kind,tiefe+1);
    }
    for (const id of baum.wurzeln) erfasse(id,0);
    const unbeweglich = box=>fix.has(box.id) || box.fixed;
    if (columns && width && reihen.length) {
        const grenze = Math.max(130,Math.floor((width-50+masse.step)/reihen.length-masse.step-25));
        for (const box of board.nodes.filter(box=>!unbeweglich(box))) {
            box.maxWidth = Math.min(box.maxWidth,grenze);
            vermesse(box);
        }
    }
    const breiten = reihen.map(reihe=>Math.max(...reihe.map(box=>box[achse.tiefe])));
    const positionen = new Map();
    const gruppen = board.tensionGroups || vorschlagGruppen(board);
    const logikZiele = new Set((board.logicGroups || []).flatMap(gruppe=>board.edges.filter(k=>gruppe.edgeIds.includes(k.id)).map(k=>k.to)));
    const abstand = abstandsfunktion(baum,gruppen,masse[achse.quer]);
    function verteile(ids,anfang,oben,tiefe) {
        let ende = anfang;
        for (const [index,id] of ids.entries()) {
            if (index) ende += abstand(ids[index-1],id);
            const box = boxen.get(id);
            let laenge = box[achse.tiefe];
            if (board.align || columns) laenge = breiten[tiefe];
            const start = ende;
            const kinder = baum.kinder.get(id);
            let steg = ebenenabstand(id,kinder,gruppen,masse.step,board.align || columns);
            if (logikZiele.has(id) || ((columns || board.align) && reihen[tiefe].some(teil=>logikZiele.has(teil.id))))
                steg = Math.max(86,steg);
            const tief = oben+laenge+steg;
            ende = verteile(kinder,start,tief,tiefe+1);
            const platz = Math.max(ende-start,box[achse.breite]);
            if (kinder.length && platz>ende-start) {
                for (const kind of kinder) verschiebeAst(kind,(platz-ende+start)/2);
            }
            positionen.set(id,{[achse.quer]:start+(platz-box[achse.breite])/2,[achse.haupt]:oben});
            ende = start+platz;
        }
        return ende;
    }
    function verschiebeAst(id,weg) {
        positionen.get(id)[achse.quer] += weg;
        for (const kind of baum.kinder.get(id)) verschiebeAst(kind,weg);
    }
    const zielbaum = !columns && board.nodes.some(box=>box.classId==="goal" || box.role==="goal" || box.id==="GOAL");
    if (kompakt && zielbaum && baum.wurzeln.length===1 && !board.nodes.some(unbeweglich) && !board.strokes.length)
        return familienbaum(board,baum,baum.wurzeln[0]);
    if (zielbaum) {
        const stege = reihen.map(reihe=>{
            if (reihe.some(box=>logikZiele.has(box.id))) return Math.max(86,masse.step);
            return masse.step;
        });
        const hoehen = breiten.map((hoehe,i)=>hoehe+stege[i]);
        ordneZielbaum(baum,boxen,positionen,abstand,hoehen,board.align,box=>{
            const steg = ebenenabstand(box.id,baum.kinder.get(box.id),gruppen,masse.step,false);
            if (logikZiele.has(box.id)) return Math.max(86,steg);
            return steg;
        });
    } else verteile(baum.wurzeln,30,30,0);
    let gestaffelt = false;
    if (!columns && !board.nodes.some(unbeweglich))
        gestaffelt = ordneBlattgruppen(baum,boxen,positionen,masse,board.align,zielbaum);
    const gesetzt = [...board.nodes.filter(unbeweglich),...board.strokes.map(strichgrenzen)];
    for (const box of reihen.flat().filter(box=>!unbeweglich(box))) {
        const ziel = positionen.get(box.id);
        if (gesetzt.some(k=>ueberlappt(k,{...box,...ziel}))) {
            const [platz] = freiePlaetze(gesetzt,{...box,anchor:ziel,bounds:{x:-1e7,y:-1e7,width:2e7,height:2e7}},5);
            if (platz) Object.assign(ziel,{x:platz.x,y:platz.y});
        }
        Object.assign(box,ziel);
        gesetzt.push(box);
    }
    if (!zielbaum && !gestaffelt) richteNebenflussAus(baum.neben,boxen,gesetzt,achse,unbeweglich,abstand);
    halteRahmenFrei(board);
    return board;
}

function ordneBlattgruppen(baum,boxen,positionen,masse,buendig,zielbaum) {
    const stege = new Map();
    const zweireihig = new Set();
    for (const [id,ids] of baum.kinder) {
        if (!ids.length) continue;
        const oben = positionen.get(ids[0]).y;
        stege.set(id,oben-positionen.get(id).y-boxen.get(id).height);
        if (buendig || ids.length<4 || ids.length>16 || ids.some(kind=>baum.kinder.get(kind).length)) continue;
        const kinder = ids.map(kind=>verbindeFamilie(boxen.get(kind),boxen));
        const luecke = masse.x.sameGroup;
        const reihe = packe(kinder,ids.map(()=>0),luecke);
        const gruppe = blattreihen(kinder,baum.neben,boxen,masse,luecke,reihe);
        if (!gruppe) continue;
        zweireihig.add(id);
        baum.kinder.set(id,gruppe.reihenfolge);
        for (const teil of gruppe.flaechen.filter(f=>f.id)) positionen.get(teil.id).y = oben+teil.y;
    }
    if (!zweireihig.size && (!zielbaum || !baum.neben.length)) return false;
    const fluss = bestimmeFlusshoehen(baum,boxen,positionen,masse.step,zweireihig);
    if (zweireihig.size || (baum.wurzeln.length===1 && [...fluss].some(([id,y])=>y>positionen.get(id).y)))
        setzeFlaechen(staffeleNachFluss(baum,boxen,stege,fluss,masse.x),positionen);
    else for (const [id,y] of fluss) positionen.get(id).y = y;
    return zweireihig.size>0;
}

// Hauptpfeile behalten den lokalen Abstand. Zusätzliche Abhängigkeiten
// dürfen die Quelle nach unten ziehen, aber keinen Kreis erzwingen.
function bestimmeFlusshoehen(baum,boxen,positionen,steg,zweireihig=new Set()) {
    const ziele = new Map([...boxen.keys()].map(id=>[id,[]]));
    for (const [kind,eltern] of baum.eltern) {
        const abstand = positionen.get(kind).y-positionen.get(eltern).y;
        ziele.get(kind).push({id:eltern,abstand});
    }
    function erreicht(id,gesucht,besucht) {
        if (id===gesucht) return true;
        if (besucht.has(id)) return false;
        besucht.add(id);
        return ziele.get(id).some(z=>erreicht(z.id,gesucht,besucht));
    }
    for (const {from,to} of baum.neben) {
        if (erreicht(to,from,new Set())) continue;
        const abstand = boxen.get(to).height+Math.min(60,steg);
        ziele.get(from).push({id:to,abstand});
    }
    // Eine äußere Abhängigkeit darf beide Reihen gemeinsam nach unten
    // verschieben, statt einen einzelnen Pfeilkorridor zu blockieren.
    for (const {from,to} of baum.neben) {
        const gruppe = baum.eltern.get(from);
        if (!zweireihig.has(gruppe) || erreicht(to,gruppe,new Set())) continue;
        const nachbar = baum.neben.some(k=>k.to===to && baum.eltern.get(k.from)===baum.eltern.get(gruppe));
        let versatz = positionen.get(from).y-positionen.get(gruppe).y;
        if (nachbar) versatz = 0;
        ziele.get(gruppe).push({id:to,abstand:boxen.get(to).height+Math.min(60,steg)-versatz});
    }
    const hoehen = new Map();
    function hoehe(id) {
        if (hoehen.has(id)) return hoehen.get(id);
        let y = positionen.get(id).y;
        for (const ziel of ziele.get(id)) y = Math.max(y,hoehe(ziel.id)+ziel.abstand);
        hoehen.set(id,y);
        return y;
    }
    for (const id of boxen.keys()) hoehe(id);
    return hoehen;
}

// Pro Ebene zählt nur der äußere Rand des Teilbaums. Freiraum unter einem
// kurzen Ast kann so der Nachbar nutzen, ohne dessen Geschwister zu stapeln.
function ordneZielbaum(baum,boxen,positionen,abstand,hoehen,buendig,steg) {
    const versatz = new Map();
    function nebeneinander(ids) {
        const rand = [];
        for (const [index,id] of ids.entries()) {
            const kinder = baum.kinder.get(id);
            const kontur = nebeneinander(kinder);
            const halb = boxen.get(id).width/2;
            kontur.unshift({links:-halb,rechts:halb});
            let x = 0;
            if (index) {
                const luecke = abstand(ids[index-1],id);
                for (let i=0;i<Math.min(rand.length,kontur.length);i++)
                    x = Math.max(x,rand[i].rechts+luecke-kontur[i].links);
            }
            versatz.set(id,x);
            for (const [i,zeile] of kontur.entries()) {
                if (!rand[i]) rand[i] = {links:x+zeile.links,rechts:x+zeile.rechts};
                else rand[i].rechts = x+zeile.rechts;
            }
        }
        if (!ids.length) return rand;
        const mitte = versatz.get(ids.at(-1))/2;
        for (const id of ids) versatz.set(id,versatz.get(id)-mitte);
        return rand.map(({links,rechts})=>({links:links-mitte,rechts:rechts-mitte}));
    }

    function setze(id,elternX,y,tiefe) {
        const box = boxen.get(id);
        const x = elternX+versatz.get(id);
        positionen.set(id,{x:x-box.width/2,y});
        let schritt = box.height+steg(box);
        if (buendig) schritt = hoehen[tiefe];
        for (const kind of baum.kinder.get(id)) setze(kind,x,y+schritt,tiefe+1);
    }

    const rand = nebeneinander(baum.wurzeln);
    const ursprung = 30-Math.min(...rand.map(zeile=>zeile.links));
    for (const id of baum.wurzeln) setze(id,ursprung,30,0);
}

function ebenenabstand(id,kinder,gruppen,standard,buendig) {
    if (buendig) return standard;
    const gruppe = gruppen.find(g=>g.nodeIds.includes(id) && kinder.some(k=>g.nodeIds.includes(k)));
    if (gruppe?.strength==="strong") return Math.max(16,standard*.75);
    if (gruppe?.strength==="weak") return standard*1.35;
    return standard;
}

export function ergaenzeEbenen(board) {
    if (board.columns===undefined) return board;
    const {wurzeln,kinder} = struktur(board);
    const nodes = board.nodes.map(box=>({...box}));
    const nachId = new Map(nodes.map(box=>[box.id,box]));
    function zuordnen(id,level,branch,group) {
        const box = nachId.get(id);
        const gruppe = board.tensionGroups?.find(g=>g.nodeIds.includes(id));
        Object.assign(box,{level,branch:gruppe?.id || branch,group});
        for (const kind of kinder.get(id)) {
            let zweig = branch;
            if (!level) zweig = kind;
            let mini = id;
            if (kinder.get(kind).length) mini = kind;
            zuordnen(kind,level+1,zweig,mini);
        }
    }
    for (const id of wurzeln) zuordnen(id,0,id,id);
    return {...board,nodes};
}

function achsen(columns) {
    if (columns) return {quer:"y",haupt:"x",breite:"height",tiefe:"width"};
    return {quer:"x",haupt:"y",breite:"width",tiefe:"height"};
}

function abstandsfunktion(baum,gruppen,werte) {
    return (a,b)=>{
        const gemeinsam = gruppen.find(g=>g.nodeIds.includes(a) && g.nodeIds.includes(b));
        if (!gemeinsam && (baum.wurzeln.includes(baum.eltern.get(a)) || baum.eltern.get(a)!==baum.eltern.get(b)))
            return werte.betweenBranches;
        let mass = werte.sameGroup;
        if (baum.kinder.get(a)?.length || baum.kinder.get(b)?.length) mass = werte.betweenGroups;
        return mass*({weak:1.6,medium:1,strong:.65}[gemeinsam?.strength] || 1);
    };
}

function ueberlappt(a,b) {
    return a.x<b.x+b.width && a.y<b.y+b.height && b.x<a.x+a.width && b.y<a.y+a.height;
}

function richteNebenflussAus(neben,boxen,gesetzt,achse,fest,abstand) {
    const {quer,haupt,breite,tiefe} = achse;
    for (const box of boxen.values()) {
        if (fest(box)) continue;
        const partner = neben.filter(k=>k.from===box.id || k.to===box.id)
            .map(k=>boxen.get([k.from,k.to].find(id=>id!==box.id)));
        if (!partner.length) continue;
        const zug = partner.reduce((sum,k)=>sum+k[quer]+k[breite]/2-box[quer]-box[breite]/2,0);
        let weg = Math.max(-35,Math.min(35,zug/(5+partner.length)));
        for (const k of gesetzt) {
            if (k===box || k[haupt]>=box[haupt]+box[tiefe] || box[haupt]>=k[haupt]+k[tiefe]) continue;
            const luecke = abstand(box.id,k.id);
            if (k[quer]<box[quer]) weg = Math.max(weg,Math.min(0,k[quer]+k[breite]+luecke-box[quer]));
            else weg = Math.min(weg,Math.max(0,k[quer]-box[quer]-box[breite]-luecke));
        }
        box[quer] += weg;
    }
}
