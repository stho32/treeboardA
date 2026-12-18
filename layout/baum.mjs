"use strict";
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

export function ordneBezuegeZu(board) {
    const zusatz = new Map(board.nodes.filter(istErgaenzung).map(n=>[n.id,{klasse:n.classId,ziele:new Set()}]));
    const eltern = new Map();
    for (const k of board.edges) {
        const quelle = zusatz.get(k.from);
        if (!quelle) {
            if (zusatz.has(k.to)) throw Error("Nur eine Ergänzung darf Kind einer Ergänzung sein.");
            if (k.role==="reference") delete k.role;
            continue;
        }
        if (quelle.ziele.has(k.to)) throw Error("Bereits mit diesem Knoten verknüpft.");
        quelle.ziele.add(k.to);
        if (!zusatz.has(k.to)) {
            k.role = "reference";
            continue;
        }
        if (k.role==="reference") {
            if (quelle.klasse!=="solution") throw Error("Nur eine Lösung darf auf eine Ergänzung verweisen.");
            continue;
        }
        if (eltern.has(k.from) || zyklus(k,eltern)) throw Error("Eine Ergänzung benötigt einen eindeutigen, kreisfreien Elternpfad.");
        eltern.set(k.from,k.to);
        k.role = "primary";
    }
    for (const id of eltern.keys()) {
        const {klasse,ziele} = zusatz.get(id);
        if (klasse==="annotation" && ziele.size>1) throw Error("Eine untergeordnete Annotation darf keinen eigenen Bezug haben.");
    }
}

export function eigenerErgaenzungsbereich(board) {
    // Im eigenen Layer ist die Lösung selbst die Wurzel, auch über freien Formen.
    if (board.layerRootId && !istNetz(board) && board.nodes.some(n=>n.id===board.layerRootId && istErgaenzung(n)))
        return false;
    return board.nodes.some(istErgaenzung);
}

// Erst das Hauptdiagramm setzen. Bezüge sind weder Eltern noch Höhenvorgaben.
export function mitErgaenzungen(original,layout) {
    const nodes = original.nodes.filter(n=>!istErgaenzung(n));
    const ids = new Set(nodes.map(n=>n.id));
    const edges = original.edges.filter(k=>ids.has(k.from) && ids.has(k.to));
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
    // Ein seitlicher Bezug braucht Platz für die Punkte vor der Pfeilspitze.
    let abstand = Math.max(16,masse.x.betweenGroups);
    if (board.edges.some(k=>k.role==="reference" && untenIds.has(k.to))) abstand = Math.max(32,abstand);
    const {eltern,kinder} = struktur(board);
    const einheiten = ergaenzungsgruppen(zusatz,untergruppen,eltern);
    const ziele = einheiten.map(e=>vermesseReihe(e,kinder,board.edges,mitte,y,abstand,masse.step));
    verteileReihen(ziele.sort((a,b)=>a.x-b.x),abstand);
}

// Eltern und Kinder zusammenhalten, auch wenn nur einzelne Knoten gruppiert sind.
function ergaenzungsgruppen(zusatz,untergruppen,eltern) {
    const einheit = new Map();
    const wurzeln = zusatz.filter(n=>!eltern.has(n.id));
    for (const {id} of wurzeln) einheit.set(id,{wurzeln:[],teile:[],gruppen:[]});
    for (const box of zusatz) {
        let id = box.id;
        while (eltern.has(id)) id = eltern.get(id);
        const familie = einheit.get(id);
        familie.teile.push(box);
        einheit.set(box.id,familie);
    }
    for (const gruppe of untergruppen) {
        const ziel = einheit.get(gruppe.nodeIds[0]);
        ziel.gruppen.push(gruppe);
        for (const id of gruppe.nodeIds) {
            const familie = einheit.get(id);
            if (familie===ziel) continue;
            ziel.teile.push(...familie.teile);
            ziel.gruppen.push(...familie.gruppen);
            for (const box of familie.teile) einheit.set(box.id,ziel);
        }
    }
    for (const {id} of wurzeln) einheit.get(id).wurzeln.push(id);
    return [...new Set(einheit.values())];
}

function vermesseReihe({wurzeln,teile,gruppen},kinder,kanten,mitte,y,abstand,schritt) {
    const positionen = new Map();
    const boxen = new Map(teile.map(n=>[n.id,n]));
    const baum = {wurzeln,kinder};
    const imRahmen = new Set(gruppen.filter(g=>g.label?.trim()).flatMap(g=>g.nodeIds));
    const hoehen = baumreihen(baum,boxen).map(reihe=>{
        let hoehe = Math.max(...reihe.map(n=>n.height))+schritt;
        if (reihe.some(n=>imRahmen.has(n.id))) hoehe += 54;
        return hoehe;
    });
    ordneZielbaum(baum,boxen,positionen,()=>abstand,(_,tiefe)=>hoehen[tiefe],y);
    for (const box of teile) Object.assign(box,positionen.get(box.id));
    const umrisse = [...teile,...gruppenrahmen({nodes:teile,groups:gruppen})];
    const links = Math.min(...umrisse.map(n=>n.x));
    const breite = Math.max(...umrisse.map(n=>n.x+n.width))-links;
    for (const box of teile) box.x -= links;
    const punkte = kanten.filter(k=>boxen.has(k.from) && mitte.has(k.to)).map(k=>mitte.get(k.to));
    let x = 240;
    if (mitte.size) x = (Math.min(...mitte.values())+Math.max(...mitte.values()))/2;
    if (punkte.length) x = punkte.reduce((a,b)=>a+b,0)/punkte.length;
    return {teile,x,breite};
}

function verteileReihen(ziele,abstand) {
    // Bei gemeinsamem Ziel die Reihe symmetrisch um die Zielmitte verteilen.
    let rechts = -Infinity;
    let versatz = 0;
    for (const {teile,x,breite} of ziele) {
        const zentrum = Math.max(x,rechts+abstand+breite/2);
        for (const box of teile) box.x += zentrum-breite/2;
        rechts = zentrum+breite/2;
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
        // Auch bei einer abweichenden fachlichen Zuordnung bleibt die Layer-Wurzel oben.
        if (k.role==="reference" || k.from===board.layerRootId) continue;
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

// Auch eine freie Form oder ein Ast mit Elternpfeil nach außen steht unter der
// Layer-Wurzel. Diese Anordnung erzeugt weder fachliche Pfeile noch Löschbezüge.
function anordnungsbaum(board) {
    const baum = struktur(board);
    const id = board.layerRootId;
    if (!id || !baum.kinder.has(id)) return baum;
    for (const box of board.nodes) {
        if (box.id===id || baum.eltern.has(box.id)) continue;
        baum.kinder.get(id).push(box.id);
        baum.eltern.set(box.id,id);
    }
    baum.wurzeln = [id];
    return baum;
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
    if (eigenerErgaenzungsbereich(original)) return mitErgaenzungen(original,teil=>lesebaum(teil,breite));
    const reihen = anordnen(original);
    if (!reihen.nodes.length) return reihen;
    const rechts = Math.max(...reihen.nodes.map(box=>box.x+box.width));
    const links = Math.min(...reihen.nodes.map(box=>box.x));
    if ((rechts-links)*.875<=breite || original.groups.length || original.strokes.length) return reihen;
    const baum = anordnungsbaum(original);
    if (baum.wurzeln.length!==1) return reihen;
    const wurzel = baum.wurzeln[0];
    if (!baum.kinder.get(wurzel).length) return reihen;
    return familienbaum(reihen,baum,wurzel);
}

function familienbaum(board,baum,wurzel) {
    const boxen = new Map(board.nodes.map(box=>[box.id,box]));
    for (const box of boxen.values()) delete box.astabstand;
    const werte = abstaende(board);
    const logik = new Set((board.logicGroups || []).flatMap(g=>board.edges.filter(k=>g.edgeIds.includes(k.id)).map(k=>k.to)));
    const stege = new Map();
    const zweireihig = new Set();
    function familie(id,tiefe) {
        const box = boxen.get(id);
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

function baumreihen({wurzeln,kinder},boxen) {
    const reihen = [];
    function erfasse(id,tiefe) {
        if (!reihen[tiefe]) reihen[tiefe] = [];
        reihen[tiefe].push(boxen.get(id));
        for (const kind of kinder.get(id)) erfasse(kind,tiefe+1);
    }
    for (const id of wurzeln) erfasse(id,0);
    return reihen;
}

export function anordnen(original,{columns=false}={}) {
    if (eigenerErgaenzungsbereich(original)) return mitErgaenzungen(original,teil=>anordnen(teil,{columns}));
    const board = structuredClone(original);
    for (const box of board.nodes) delete box.astabstand;
    if (istNetz(board)) {
        const netz = ordneNetz(board,abstaende(board));
        halteRahmenFrei(netz);
        return netz;
    }
    board.columns = columns;
    if (board.align===undefined) board.align = false;
    const baum = anordnungsbaum(board);
    for (const kante of baum.neben) {
        if (!kante.role) kante.role = "secondary";
    }
    const achse = achsen(columns);
    const masse = abstaende(board);
    const boxen = new Map(board.nodes.map(box=>[box.id,box]));
    const reihen = baumreihen(baum,boxen);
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
    const zielbaum = !columns && (!!board.layerRootId || board.nodes.some(box=>box.classId==="goal" || box.role==="goal" || box.id==="GOAL"));
    if (zielbaum) {
        const stege = reihen.map(reihe=>{
            if (reihe.some(box=>logikZiele.has(box.id))) return Math.max(86,masse.step);
            return masse.step;
        });
        const hoehen = breiten.map((hoehe,i)=>hoehe+stege[i]);
        ordneZielbaum(baum,boxen,positionen,abstand,(box,tiefe)=>{
            if (board.align) return hoehen[tiefe];
            const steg = ebenenabstand(box.id,baum.kinder.get(box.id),gruppen,masse.step,false);
            if (logikZiele.has(box.id)) return box.height+Math.max(86,steg);
            return box.height+steg;
        });
    } else verteile(baum.wurzeln,30,30,0);
    let gestaffelt = false;
    if (!columns) gestaffelt = ordneBlattgruppen(baum,boxen,positionen,masse,board.align,zielbaum);
    const gesetzt = board.strokes.map(strichgrenzen);
    for (const box of reihen.flat()) {
        const ziel = positionen.get(box.id);
        if (gesetzt.some(k=>ueberlappt(k,{...box,...ziel}))) {
            const [platz] = freiePlaetze(gesetzt,{...box,anchor:ziel,bounds:{x:-1e7,y:-1e7,width:2e7,height:2e7}},5);
            if (platz) Object.assign(ziel,{x:platz.x,y:platz.y});
        }
        Object.assign(box,ziel);
        gesetzt.push(box);
    }
    if (!zielbaum && !gestaffelt) richteNebenflussAus(baum.neben,boxen,gesetzt,achse,abstand);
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
function ordneZielbaum(baum,boxen,positionen,abstand,schritthoehe,oben=30) {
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
        const schritt = schritthoehe(box,tiefe);
        for (const kind of baum.kinder.get(id)) setze(kind,x,y+schritt,tiefe+1);
    }

    const rand = nebeneinander(baum.wurzeln);
    const ursprung = 30-Math.min(...rand.map(zeile=>zeile.links));
    for (const id of baum.wurzeln) setze(id,ursprung,oben,0);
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

function richteNebenflussAus(neben,boxen,gesetzt,achse,abstand) {
    const {quer,haupt,breite,tiefe} = achse;
    for (const box of boxen.values()) {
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
