"use strict";
import {istNetz,istZielbaum,istZielknoten,profil} from "./profile.mjs";
import {editKennung} from "./klassen.mjs";
import {struktur} from "../layout/baum.mjs";
import {wirkungsnetz} from "../layout/netz.mjs";
import {istErgaenzung} from "../layout/platz.mjs";
import {schuetzeLayer,setzeLayer} from "./layer.mjs";

export function eindeutigeEltern(board) {
    if (!istNetz(board)) {
        const {eltern} = struktur(board);
        const haupt = new Set(board.edges.filter(k=>k.role==="primary").map(k=>k.from));
        // Die Zeichenreihenfolge entscheidet bei mehreren gleichrangigen Pfeilen
        // über die Darstellung, aber nicht darüber, wo ein Nachbar entstehen soll.
        for (const {from,to,role} of board.edges) {
            if (role!=="primary" && (role || haupt.has(from))) continue;
            if (eltern.get(from)!==to) eltern.delete(from);
        }
        return eltern;
    }
    const eltern = new Map();
    for (const [id,ziele] of wirkungsnetz(board).ziele) {
        if (ziele.length===1) eltern.set(id,ziele[0]);
    }
    return eltern;
}

export function baumnavigation(bild,herkunft=new Map()) {
    const {kinder,ziele,wurzeln} = navigationsstruktur(bild);
    const boxen = new Map(bild.nodes.map(n=>[n.id,n]));
    const linksZuerst = (a,b)=>mitteX(boxen.get(a))-mitteX(boxen.get(b));
    let reihenfolge = linksZuerst;
    if (bild.columns) reihenfolge = (a,b)=>mitteY(boxen.get(a))-mitteY(boxen.get(b));
    for (const [id,reihe] of kinder) {
        if (istErgaenzung(boxen.get(id))) reihe.sort(linksZuerst);
        else reihe.sort(reihenfolge);
    }
    wurzeln.sort(reihenfolge);
    const zusatz = bild.nodes.filter(n=>istErgaenzung(n) && !ziele.get(n.id)?.length).map(n=>n.id).sort(linksZuerst);
    const start = bild.layerRootId || wurzeln[0] || zusatz[0];
    return {start,gehe};

    function gehe(id,taste) {
        if (taste==="Home") return start;
        if (taste==="End") return zusatz.at(-1) || bild.nodes.at(-1)?.id;
        if (!boxen.has(id)) return start;
        if (taste==="ArrowDown") return besuche(id,kinder.get(id)[0]) || id;
        const eltern = elternVon(id);
        if (taste==="ArrowUp") return eltern || id;
        const reihe = geschwister(id,eltern);
        const index = reihe.indexOf(id);
        if (taste==="ArrowLeft") return besuche(eltern,reihe[index-1]) || id;
        if (taste==="ArrowRight") return besuche(eltern,reihe[index+1]) || id;
        return id;
    }

    function geschwister(id,eltern) {
        if (eltern) return kinder.get(eltern);
        if (istErgaenzung(boxen.get(id))) return zusatz;
        return wurzeln;
    }

    // Eine geteilte Ursache gehört beim Rückweg zum gerade besuchten Ast.
    function besuche(eltern,kind) {
        if (ziele.get(kind)?.length>1) herkunft.set(kind,eltern);
        return kind;
    }

    function elternVon(id) {
        const moeglich = ziele.get(id);
        const zuletzt = herkunft.get(id);
        if (moeglich?.includes(zuletzt)) return zuletzt;
        return moeglich?.[0];
    }
}

function navigationsstruktur(bild) {
    if (istNetz(bild)) {
        const {kinder,ziele,spitzen} = wirkungsnetz(bild);
        // Mehrere Pfeile zwischen denselben Boxen sind nur ein Navigationsziel.
        for (const [id,ids] of kinder) {
            if (ids.length>1) kinder.set(id,[...new Set(ids)]);
        }
        const oben = new Set(spitzen);
        const wurzeln = bild.nodes.filter(n=>oben.has(n.id) && !istErgaenzung(n)).map(n=>n.id);
        return {kinder,ziele,wurzeln};
    }
    const edges = bild.edges.filter(k=>k.role!=="feedback");
    const {kinder,eltern,wurzeln} = struktur({...bild,edges});
    const ziele = new Map([...eltern].map(([id,ziel])=>[id,[ziel]]));
    return {kinder,ziele,wurzeln};
}

function mitteX(box) {
    return box.x+box.width/2;
}

function mitteY(box) {
    return box.y+box.height/2;
}

export function nachbarAnfuegen(board,id,daten) {
    const elternId = eindeutigeEltern(board).get(id);
    if (!elternId) throw Error("Ein Nachbar braucht einen eindeutigen Elternknoten.");
    const neben = board.nodes.find(n=>n.id===id);
    const pfeil = board.edges.find(k=>k.from===id && k.to===elternId && k.role!=="secondary" && k.role!=="feedback");
    if (!pfeil) throw Error("Hauptpfeil zum Elternknoten fehlt.");
    const layerParentId = daten.layerParentId===undefined ? neben.layerParentId ?? null : daten.layerParentId;
    const operations = kindAnfuegen(board,elternId,{classId:neben.classId || "",...daten,layerParentId});
    // Im Baum bestimmt die Pfeilfolge die Reihenfolge, im Netz die Knotenfolge.
    const [kind,verbindung] = operations;
    kind.afterId = id;
    verbindung.afterId = pfeil.id;
    // Explizite Hauptpfeile kämen vor allen impliziten der Vorlage.
    if (!pfeil.role) delete verbindung.role;
    return operations;
}

export function vorgabeKlasse(board,eltern) {
    if (eltern && istErgaenzung(eltern)) return eltern.classId;
    if (istNetz(board)) return profil(board.treeType).classes[0].id;
    if (!istZielbaum(board)) return "";
    if (!eltern) return "goal";
    if (istZielknoten(eltern)) return "factor";
    return "condition";
}

export function kindAnfuegen(board,elternId,{id,kantenId,text,classId,numberRangeId,number,suffix,description,tagIds,layerParentId}) {
    const eltern = board.nodes.find(n=>n.id===elternId);
    if (!eltern) throw Error("Elternknoten fehlt.");
    if (classId===undefined) classId = vorgabeKlasse(board,eltern);
    if (istErgaenzung(eltern) && !istErgaenzung({classId})) throw Error("Unter einer Ergänzung sind nur Lösungen und Annotationen möglich.");
    if (classId==="solution" && !istErgaenzung(eltern) && !istZielbaum(board)) throw Error("Lösungen nur im Goal Tree anfügen.");
    const kennung = editKennung(board,{classId,numberRangeId,number,suffix},eltern);
    const kind = {op:"addNode",id,text,...kennung};
    setzeLayer(kind,layerParentId===undefined ? eltern.layerParentId : layerParentId);
    if (description!==undefined) kind.description = description;
    if (tagIds!==undefined) kind.tagIds = tagIds;
    const muster = board.nodes.find(n=>n.classId===classId);
    if (muster) Object.assign(kind,{fill:muster.fill,stroke:muster.stroke,maxWidth:muster.maxWidth});
    const pfeil = {op:"addEdge",id:kantenId,from:id,to:elternId,role:"primary"};
    if (board.treeType==="prerequisiteTree" && classId==="obstacle") pfeil.type = "line";
    const operations = [kind,pfeil];
    if (!istErgaenzung(kind) || istErgaenzung(eltern)) erhalteEigeneNote(board,elternId,operations);
    return operations;
}

function erhalteEigeneNote(board,elternId,operations) {
    const stand = board.assessments?.[0];
    const note = stand?.entries.find(e=>e.targetId===elternId);
    if (note?.value==null || note.graded) return;
    // Mit dem ersten Kind wird das bewertete Blatt zum inneren Knoten.
    const entries = stand.entries.map(e=>{
        if (e===note) return {...e,graded:true};
        return e;
    });
    operations.push({op:"update",id:stand.id,entries});
}

export function astLoeschen(board,id) {
    const {knoten,elternId} = bestimmeAst(board,id);
    beruecksichtigeBezuege(board,knoten,id);
    schuetzeLayer(board,knoten);
    const layer = board.nodes.find(n=>n.id===id)?.layerParentId ?? null;
    if (board.nodes.some(n=>knoten.has(n.id) && (n.layerParentId ?? null)!==layer))
        throw Error("Der Ast enthält Knoten in anderen Layern. Bitte zuerst die Layer-Zuordnung prüfen.");
    const betroffeneIds = new Set(knoten);
    for (const k of board.edges) {
        if (knoten.has(k.from) || knoten.has(k.to)) betroffeneIds.add(k.id);
    }
    const operations = entferneBewertungen(board,knoten);
    for (const eintrag of [...board.notes || [],...board.findings || []]) {
        if (betroffeneIds.has(eintrag.targetId)) operations.push({op:"remove",id:eintrag.id});
    }
    // Ältere Dateien verraten den Baumtyp nur über den Zielknoten.
    const ziele = board.nodes.filter(istZielknoten);
    if (!board.treeType && ziele.length && ziele.every(ziel=>knoten.has(ziel.id)))
        operations.push({op:"setTreeType",treeType:"goalTree"});
    for (const id of knoten) operations.push({op:"remove",id});
    const bezug = board.edges.find(k=>k.role==="reference" && k.from===id && !knoten.has(k.to));
    return {operations,elternId:elternId || bezug?.to};
}

export function astInLayer(board,id) {
    const mitglieder = layerKandidaten(board,id);
    if (!mitglieder.length) throw Error("Der Ast hat in diesem Layer keine eigenen Nachfolger.");
    for (const n of mitglieder) setzeLayer(n,id);
}

export function layerKandidaten(board,id) {
    const wurzel = board.nodes.find(n=>n.id===id);
    if (!wurzel) throw Error("Knoten fehlt.");
    // Ein bereits eingebetteter Layer wandert mit seiner Wurzel mit.
    const lokal = new Set(board.nodes.filter(n=>(n.layerParentId ?? null)===(wurzel.layerParentId ?? null)).map(n=>n.id));
    const {knoten} = bestimmeAst(board,id,lokal);
    // Die Wurzel gehört für diese Prüfung zum Ast: So folgen auch ausschließlich
    // hier verwendete Lösungen, während geteilte Lösungen erreichbar bleiben.
    beruecksichtigeBezuege(board,knoten,id);
    return board.nodes.filter(n=>n.id!==id && lokal.has(n.id) && knoten.has(n.id));
}

function bestimmeAst(board,id,lokal) {
    const knoten = new Set([id]);
    if (istNetz(board)) {
        const {kinder,ziele} = wirkungsnetz(board);
        for (const ziel of knoten) {
            for (const kind of kinder.get(ziel)) {
                if ((!lokal || lokal.has(kind)) && ziele.get(kind).every(z=>knoten.has(z))) knoten.add(kind);
            }
        }
        return {knoten,elternId:ziele.get(id)[0]};
    }
    const {eltern,kinder} = struktur(board);
    for (const ziel of knoten) {
        for (const kind of kinder.get(ziel)) if (!lokal || lokal.has(kind)) knoten.add(kind);
    }
    return {knoten,elternId:eltern.get(id)};
}

export function beruecksichtigeBezuege({nodes,edges},entfaellt,loeschziel) {
    const zusatz = new Set(nodes.filter(istErgaenzung).map(n=>n.id));
    const abhaengige = new Map(nodes.map(n=>[n.id,[]]));
    for (const k of edges) {
        if (zusatz.has(k.from)) abhaengige.get(k.to).push(k.from);
    }
    // Auch indirekt betroffene Ergänzungen ermitteln, unabhängig von der Pfeilreihenfolge.
    for (const id of entfaellt) {
        for (const kind of abhaengige.get(id)) entfaellt.add(kind);
    }
    // Nur ein Weg von außerhalb rettet den Teilbaum, kein gegenseitiger Bezug im Ast.
    const bleibt = new Set(nodes.filter(n=>!entfaellt.has(n.id)).map(n=>n.id));
    for (const id of bleibt) {
        for (const kind of abhaengige.get(id)) {
            if (kind!==loeschziel && entfaellt.delete(kind)) bleibt.add(kind);
        }
    }
}

function entferneBewertungen(board,knoten) {
    const stand = board.assessments?.[0];
    if (!stand) return [];
    const entries = stand.entries.filter(e=>!knoten.has(e.targetId));
    if (entries.length===stand.entries.length) return [];
    return [{op:"update",id:stand.id,entries}];
}
