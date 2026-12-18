"use strict";
import {mitWegen,kurve} from "./wege.mjs";
import {eigenerErgaenzungsbereich} from "./baum.mjs";
import {pruefe} from "./review.mjs";
import {istZielknoten} from "./board/profile.mjs";
import {eindeutigeEltern} from "./board/ast.mjs";

import {umbruch,zeilenhoehe,kopfzeile,aussenkopf,einzug,formfaktor,textbreite} from "./text.mjs";
import {masse} from "./schrift.mjs";
import {gruppenrahmen,istErgaenzung} from "./platz.mjs";
let zeichnungDomElement;

export function zeichne(board,auswahl,zielDomElement=document.querySelector("#zeichnung"),treffer,layer) {
    zeichnungDomElement = zielDomElement;
    zeichnungDomElement.setAttribute("font-size",masse.groesse);
    let bild = board;
    if (!board.routed) bild = mitWegen(board);
    const {edges:kanten} = bild;
    const {issues,crossings,marks} = pruefe(bild);
    const konflikte = issues.filter(befund=>befund.severity==="error");
    const betroffen = new Set(konflikte.flatMap(befund=>befund.ids));
    zeichnungDomElement.replaceChildren();
    zeichneBereiche(board);
    for (const kante of kanten) zeichnePfeil(kante,board.nodes,auswahl,betroffen);
    for (const kreuzung of crossings.filter(k=>k.bridge)) bruecke(kreuzung,kanten);
    const editieren = board.editieren && zielDomElement.id==="zeichnung";
    const eltern = editieren && eindeutigeEltern(board);
    for (const box of board.nodes) {
        const knotenDomElement = zeichneForm(box,auswahl,betroffen);
        if (box.description?.trim()) zeichneBeschreibungssymbol(knotenDomElement,box);
        if (board.faltbar && zielDomElement.id==="zeichnung") knotenDomElement.setAttribute("tabindex","-1");
        if (board.faltbar?.get(box.id)?.length) {
            const geschlossen = board.eingeklappt.has(box.id);
            if (board.modus==="normal" && zielDomElement.id==="zeichnung") aktiviereFaltung(knotenDomElement,box,geschlossen);
            if (geschlossen) zeichneFaltzeichen(knotenDomElement,box,editieren);
        }
        if (editieren || (board.bewerten && zielDomElement.id==="zeichnung"))
            aktiviereBox(knotenDomElement,box,editieren,eltern,board.bewerten,layer);
    }
    for (const strich of board.strokes) zeichneStrich(strich,auswahl);
    for (const marke of marks) zeichneMarke(marke);
    if (board.markierungen?.size) zeichneEbenen(board);
    if (editieren) for (const box of board.nodes) zeichneKnotenaktionen(box,layer);
    if (layer) for (const box of board.nodes) zeichneLayerzeichen(box,layer,auswahl);
    if (treffer) {
        const knoten = new Set(board.nodes.map(n=>n.id));
        for (const teil of zeichnungDomElement.querySelectorAll("[data-knoten],[data-ziel]")) {
            const id = teil.dataset.id ?? teil.dataset.ziel;
            if (knoten.has(id) && !treffer.has(id)) teil.setAttribute("opacity","0.5");
        }
    }
    return konflikte.length;
}

function zeichneBeschreibungssymbol(knotenDomElement,box) {
    // Die untere rechte Ecke des eingeschriebenen Textbereichs liegt auch bei Rauten und Ellipsen in der Form.
    const anteil = .5+.5/formfaktor(box);
    const x = box.x+box.width*anteil-einzug(box)-7;
    const y = box.y+box.height*anteil-7;
    // Nur eine bis in die Trefferfläche reichende Schlusszeile braucht etwas mehr Platz rechts.
    const zeilen = knotenDomElement.getElementsByClassName(box.grundbereich?"grundtext":"aussage");
    const letzte = zeilen[zeilen.length-1];
    const breite = textbreite(letzte.textContent)*(box.grundbereich?13/masse.groesse:1);
    if (box.x+(box.width+breite)/2>x-7) letzte.classList.add("vorBeschreibung");
    svg("use",{href:"#zeichen-beschreibung",x,y,"data-beschreibung":box.id,role:"img",
        "aria-label":"Beschreibung vorhanden"},knotenDomElement);
}

function aktiviereBox(knotenDomElement,box,editieren,eltern,modus,layer) {
    knotenDomElement.setAttribute("role","button");
    knotenDomElement.setAttribute("tabindex","0");
    let aktion = "Note und Begründung bearbeiten";
    if (editieren) {
        aktion = "Auswählen";
        let tasten = "E Delete C";
        if (layer?.id===box.id || layer?.eltern.has(box.id)) tasten = "E C";
        if (layer?.id!==box.id && eltern.has(box.id)) tasten += " N";
        knotenDomElement.setAttribute("aria-keyshortcuts",tasten);
    } else if (modus==="pruefmodus") {
        aktion = "Prüfstatus und Hinweis bearbeiten";
        knotenDomElement.setAttribute("aria-keyshortcuts","0 1 2 3 Enter Space");
    } else knotenDomElement.setAttribute("aria-keyshortcuts","0 1 2 3 4 5 6 Enter Space");
    knotenDomElement.setAttribute("aria-label",`${box.label || box.text}: ${aktion}`);
}

function zeichneKnotenaktionen(box,layer) {
    const {id,x,y,width,height} = box;
    zeichneAktion(id,"bearbeiten","Bearbeiten (E)",x+11,y-8);
    if (layer?.id!==id && !layer?.eltern.has(id)) zeichneAktion(id,"loeschen","Ast löschen (Entf)",x+width-11,y-8);
    zeichneAktion(id,"kind","Kind hinzufügen (C)",x+width/2,y+height+6);
}

function zeichneLayerzeichen(box,layer,auswahl) {
    const {id,x,y,width,height} = box;
    const name = box.label || box.text || id;
    if (layer.id!==id && layer.eltern.has(id))
        zeichen("oeffnen","layer",`Layer öffnen: ${name}`,x,y+height/2);
    const verweise = layer.verweise.get(id);
    if (verweise) zeichen("verweise","verweise",`Verbindungen zu anderen Layern: ${name} (${verweise.length})`,
        x+width,auswahl===id?y:y+height/2);

    function zeichen(aktion,symbol,titel,cx,cy) {
        const taste = svg("g",{"data-layer":aktion,"data-ziel":id,role:"button",tabindex:0,
            "aria-label":titel,transform:`translate(${cx} ${cy})`},zeichnungDomElement);
        svg("title",{},taste).textContent = titel;
        svg("rect",{x:-11,y:-11,width:22,height:22,rx:6},taste);
        svg("use",{href:`#zeichen-${symbol}`},taste);
    }
}

function zeichneAktion(id,aktion,titel,x,y) {
    const tasteDomElement = svg("g",{"data-aktion":aktion,"data-ziel":id,role:"button",tabindex:0,
        "aria-label":titel,transform:`translate(${x} ${y})`},zeichnungDomElement);
    svg("title",{},tasteDomElement).textContent = titel;
    svg("circle",{r:11},tasteDomElement);
    svg("use",{href:`#zeichen-${aktion}`},tasteDomElement);
}

function zeichneBereiche(board) {
    const rahmen = gruppenrahmen(board);
    for (const {id,x,y,width,height,label,labelY} of rahmen) {
        const gruppeDomElement = svg("g",{"data-gruppe":id,"pointer-events":"none"},zeichnungDomElement);
        svg("rect",{x,y,width,height,rx:14,fill:"none",stroke:"#687893","stroke-width":1.6,"stroke-dasharray":"7 5"},gruppeDomElement);
        svg("text",{x:x+width/2,y:labelY,"font-size":15,"font-weight":600},gruppeDomElement).textContent = label;
    }
    if (!eigenerErgaenzungsbereich(board)) return;
    const zusatz = board.nodes.filter(istErgaenzung);
    if (zusatz.length===board.nodes.length) return;
    const ids = new Set(zusatz.map(n=>n.id));
    const oben = board.nodes.filter(n=>!ids.has(n.id));
    const unten = zusatz.slice();
    for (const r of rahmen) {
        if (ids.has(r.nodeIds[0])) unten.push(r);
        else oben.push(r);
    }
    const alle = [...oben,...unten];
    const y = (Math.max(...oben.map(n=>n.y+n.height))+Math.min(...unten.map(n=>n.y)))/2;
    const x1 = Math.min(...alle.map(n=>n.x))-12;
    const x2 = Math.max(...alle.map(n=>n.x+n.width))+12;
    svg("line",{class:"trennlinie",x1,x2,y1:y,y2:y,stroke:"#748099","stroke-width":2,"stroke-dasharray":"12 8","pointer-events":"none"},zeichnungDomElement);
}

function zeichneEbenen(board) {
    const boxen = new Map(board.nodes.map(n=>[n.id,n]));
    for (const teilDomElement of zeichnungDomElement.querySelectorAll("[data-knoten],[data-kante]")) {
        const id = teilDomElement.dataset.id;
        const marken = board.markierungen.get(id);
        if (!marken) continue;
        const box = boxen.get(id);
        const lage = marken.find(m=>m.flaeche);
        if (lage) zeichneWaermekarte(teilDomElement,box,lage);
        const liste = marken.filter(m=>m!==lage);
        if (!liste.length) continue;
        const breiten = liste.map(markenbreite);
        const breite = breiten.reduce((summe,b)=>summe+b+2,0);
        let x,y;
        if (box) {
            x = box.x+box.width-breite;
            if (teilDomElement.querySelector("[data-beschreibung]")) x -= 14+einzug(box);
            y = box.y+box.height;
        } else {
            const pfadDomElement = teilDomElement.querySelector("path:nth-child(2)");
            const punkt = pfadDomElement.getPointAtLength(pfadDomElement.getTotalLength()/2);
            x = punkt.x-breite/2;
            y = punkt.y;
        }
        for (const [i,marke] of liste.entries()) {
            const width = breiten[i];
            zeichneEbenenmarke(id,marke,x,y);
            x += width+2;
        }
    }
}

function markenbreite(marke) {
    return marke.kurz.length*8+13;
}

function zeichneWaermekarte(knotenDomElement,box,lage) {
    knotenDomElement.classList.add("waermekarte");
    const formDomElement = knotenDomElement.firstElementChild;
    formDomElement.setAttribute("fill",lage.flaeche);
    formDomElement.setAttribute("stroke",lage.rahmenfarbe || lage.farbe);
    const breite = markenbreite(lage);
    const kopfDomElement = knotenDomElement.querySelector("text.kopf");
    let y = box.y;
    if (kopfDomElement) {
        kopfDomElement.previousElementSibling.setAttribute("fill",lage.kopf);
        y += 11;
    }
    zeichneEbenenmarke(box.id,lage,box.x+box.width-breite-3,y);
}

function zeichneEbenenmarke(id,marke,x,y) {
    const width = markenbreite(marke);
    const gruppeDomElement = svg("g",{"data-ebene":marke.ebene,"data-ziel":id,
        transform:`translate(${x} ${y})`},zeichnungDomElement);
    if (zeichnungDomElement.id==="zeichnung" && !marke.flaeche) {
        gruppeDomElement.setAttribute("role","button");
        gruppeDomElement.setAttribute("tabindex","0");
        gruppeDomElement.setAttribute("aria-label",`${id} · ${marke.titel}`);
    }
    svg("title",{},gruppeDomElement).textContent = marke.titel;
    svg("rect",{y:-9,width,height:18,rx:6,fill:marke.farbe,stroke:"white"},gruppeDomElement);
    svg("text",{x:width/2,y:0},gruppeDomElement).textContent = marke.kurz;
}

function bruecke({point,angle,bridgeEdge},kanten) {
    const farbe = kanten.find(k=>k.id===bridgeEdge).stroke;
    const gruppeDomElement = svg("g",{"data-bruecke":bridgeEdge,transform:`translate(${point.x} ${point.y}) rotate(${angle})`,"pointer-events":"none"},zeichnungDomElement);
    svg("path",{d:"M-8 0H-1.6 M1.6 0H8",stroke:"white","stroke-width":3},gruppeDomElement);
    const d = "M-8 0C-5 0 -6 -8 0 -8S5 0 8 0";
    svg("path",{d,stroke:"white","stroke-width":6,fill:"none"},gruppeDomElement);
    svg("path",{d,stroke:farbe,"stroke-width":2,fill:"none"},gruppeDomElement);
}

function zeichneStrich(strich,auswahl) {
    let stroke = strich.stroke;
    if (auswahl===strich.id) stroke = "#6554e3";
    const punkte = strich.points.map(p=>`${p.x},${p.y}`).join(" ");
    const gruppeDomElement = svg("g",{"data-id":strich.id},zeichnungDomElement);
    for (const [farbe,dicke] of [["transparent",14],[stroke,3]]) {
        svg("polyline",{points:punkte,stroke:farbe,"stroke-width":dicke,"stroke-linejoin":"round","stroke-linecap":"round",fill:"none"},gruppeDomElement);
    }
}

function zeichneMarke(marke) {
    const {x,y,width,height} = marke;
    const gruppeDomElement = svg("g",{"data-marke":marke.id},zeichnungDomElement);
    const cx = x+width/2,cy = y+height/2;
    let stroke = "#6b6586";
    if (marke.conflict) stroke = "#dc2636";
    if (marke.operator) {
        svg("ellipse",{cx,cy,rx:width/2,ry:height/2,stroke,fill:"transparent","stroke-width":2},gruppeDomElement);
        beschrifte(gruppeDomElement,[{and:"UND",or:"ODER"}[marke.operator]],cx,cy,"beschriftung");
        return;
    }
    if (marke.type==="header") {
        gruppeDomElement.removeAttribute("data-marke");
        gruppeDomElement.dataset.ziel = marke.id;
        gruppeDomElement.setAttribute("pointer-events","none");
        svg("rect",{x,y,width,height,rx:4,fill:marke.color,stroke},gruppeDomElement);
        beschrifte(gruppeDomElement,marke.lines,x+8,cy,"kopf");
        return;
    }
    svg("rect",{x,y,width,height,rx:6,fill:"#fffbe7",stroke},gruppeDomElement);
    if (marke.type==="symbol" && marke.value==="check") {
        svg("path",{d:`M${cx-7} ${cy}l5 5 10-11`,stroke:"#126649","stroke-width":3,fill:"none"},gruppeDomElement);
        return;
    }
    if (marke.type==="traffic") {
        for (const [index,farbe] of ["red","yellow","green"].entries()) {
            let fill = "white";
            if (farbe===marke.value) fill = ["#ce2635","#efac04","#168347"][index];
            svg("circle",{cx:x+11+index*16,cy,r:6,stroke:"#373846",fill},gruppeDomElement);
            if (farbe===marke.value) svg("circle",{cx:x+11+index*16,cy,r:2,fill:"#151620"},gruppeDomElement);
        }
    } else beschrifte(gruppeDomElement,marke.lines,cx,cy,"notiz");
}

function aktiviereFaltung(knotenDomElement,box,geschlossen) {
    let aktion = "Nachfolger einklappen";
    if (geschlossen) aktion = "Nachfolger ausklappen";
    knotenDomElement.setAttribute("role","button");
    knotenDomElement.setAttribute("tabindex","0");
    knotenDomElement.setAttribute("aria-expanded",String(!geschlossen));
    knotenDomElement.setAttribute("aria-label",`${box.label || box.text}: ${aktion}`);
}

function zeichneFaltzeichen(knotenDomElement,box,editieren) {
    const x = box.x+box.width/2;
    const y = box.y+box.height+16;
    const zeichenDomElement = svg("g",{class:"faltzeichen"},knotenDomElement);
    if (editieren) zeichenDomElement.setAttribute("transform",`translate(${x-27} ${y-10}) scale(.55) translate(${-x} ${-y})`);
    svg("rect",{x:x-21,y:y-12,width:42,height:24,rx:9,fill:"#5545c9"},zeichenDomElement);
    svg("text",{x,y:y-4},zeichenDomElement).textContent = "...";
}

function zeichneForm(box,auswahl,betroffen) {
    const {x,y,width,height,id} = box;
    const gruppeDomElement = svg("g",{"data-id":id,"data-knoten":""},zeichnungDomElement);
    if (istZielknoten(box)) gruppeDomElement.classList.add("ziel");
    const cx = x+width/2;
    const cy = y+height/2;
    const stil = {stroke:box.stroke,fill:box.fill,"stroke-width":2};
    const rand = einzug(box);
    if (box.shape==="squareRect") svg("rect",{x,y,width,height,...stil},gruppeDomElement);
    if (rand) {
        let schnitt = height/2;
        if (box.shape==="octagon") schnitt = rand;
        const rechts = x+width, unten = y+height;
        const points = `${x+rand},${y} ${rechts-rand},${y} ${rechts},${y+schnitt} ${rechts},${unten-schnitt} `+
            `${rechts-rand},${unten} ${x+rand},${unten} ${x},${unten-schnitt} ${x},${y+schnitt}`;
        svg("polygon",{points,...stil},gruppeDomElement);
    }
    if (["rect","roundRect"].includes(box.shape)) svg("rect",{x,y,width,height,rx:6,...stil},gruppeDomElement);
    if (box.shape==="ellipse") svg("ellipse",{cx,cy,rx:width/2,ry:height/2,...stil},gruppeDomElement);
    if (box.shape==="diamond") svg("polygon",{points:`${cx},${y} ${x+width},${cy} ${cx},${y+height} ${x},${cy}`,...stil},gruppeDomElement);
    if (box.shape==="text") svg("rect",{x,y,width,height,fill:"transparent"},gruppeDomElement);
    let versatz = 0;
    let zeilenabstand = zeilenhoehe;
    if (box.header && !aussenkopf(box)) {
        zeilenabstand = 20;
        versatz = 11;
        svg("rect",{x:x+1+rand,y:y+1,width:width-2-2*rand,height:21,rx:4,fill:box.headerColor},gruppeDomElement);
        beschrifte(gruppeDomElement,[kopfzeile(box)],x+8+rand,y+11,"kopf");
    }
    if (box.grundbereich) {
        versatz -= box.grundbereich.zusatz/2;
        zeichneGrund(gruppeDomElement,box.grundbereich,cx,cy);
    }
    beschrifte(gruppeDomElement,umbruch(box.text,box.maxWidth),cx,cy+versatz,"aussage",zeilenabstand);
    if (auswahl!==id && !betroffen.has(id)) return gruppeDomElement;
    let stroke = "#6554e3";
    if (betroffen.has(id)) stroke = "#d13445";
    svg("rect",{x:x-5,y:y-5,width:width+10,height:height+10,fill:"none",stroke,"stroke-dasharray":"5 3"},gruppeDomElement);
    if (auswahl===id) svg("rect",{class:"griff",x:x+width,y:cy-6,width:10,height:12,fill:"white",stroke},gruppeDomElement);
    return gruppeDomElement;
}

function zeichneGrund(gruppeDomElement,{zeilen,breite,hoehe,zusatz},cx,cy) {
    const y = cy+(hoehe-zusatz)/2;
    const x = cx-breite/2+3;
    svg("rect",{x,y,width:breite-6,height:zusatz-3,rx:4,fill:"white",opacity:.42,"pointer-events":"none"},gruppeDomElement);
    svg("path",{d:`M${x+5} ${y}h${breite-16}`,stroke:"#53617a","stroke-opacity":.55,"stroke-dasharray":"4 3","pointer-events":"none"},gruppeDomElement);
    beschrifte(gruppeDomElement,zeilen,cx,y+zusatz/2-1,"grundtext",17);
}

function zeichnePfeil(kante,knoten,auswahl,betroffen) {
    const gruppeDomElement = svg("g",{"data-id":kante.id,"data-kante":""},zeichnungDomElement);
    if (kante.role==="secondary") gruppeDomElement.setAttribute("data-neben","");
    const d = kante.d || kurve(kante.via,knoten);
    let stroke = kante.stroke;
    if (auswahl===kante.id) stroke = "#6653df";
    if (betroffen.has(kante.id)) stroke = "#d13445";
    svg("path",{class:"trefferflaeche",d,stroke:"transparent","stroke-width":16,fill:"none"},gruppeDomElement);
    const pfadDomElement = svg("path",{d,stroke,"stroke-width":2,fill:"none"},gruppeDomElement);
    if (kante.role==="secondary" || kante.type==="conflict") pfadDomElement.setAttribute("stroke-dasharray","7 4");
    if (kante.role==="reference") {
        pfadDomElement.setAttribute("stroke-dasharray","1 6");
        pfadDomElement.setAttribute("stroke-linecap","round");
    }
    const ende = kante.via.at(-1);
    const davor = kante.tangente || kante.via.at(-2);
    const winkel = Math.atan2(ende.y-davor.y,ende.x-davor.x)*180/Math.PI;
    if (kante.type==="arrow" || !kante.type) {
        const faktor = Math.min(1,Math.hypot(ende.x-davor.x,ende.y-davor.y)/11);
        svg("path",{class:"spitze",d:"M-11 -5 Q-5 -3 -1.5 0 Q-5 3 -11 5 M-11 0 H-1.5",fill:"none",stroke,
            "stroke-width":2,"stroke-linejoin":"round","stroke-linecap":"round",
            transform:`translate(${ende.x} ${ende.y}) rotate(${winkel}) scale(${faktor})`},gruppeDomElement);
    }
    if (!kante.text) return;
    const mitte = pfadDomElement.getPointAtLength(pfadDomElement.getTotalLength()/2);
    beschrifte(gruppeDomElement,umbruch(kante.text,220),mitte.x,mitte.y,"beschriftung");
}

function beschrifte(gruppeDomElement,zeilen,x,mitte,klasse,abstand=zeilenhoehe) {
    for (const [index,zeile] of zeilen.entries()) {
        const y = mitte+(index-(zeilen.length-1)/2)*abstand;
        svg("text",{x,y,class:klasse},gruppeDomElement).textContent = zeile;
    }
}

function svg(name,attribute,elternDomElement) {
    const teilDomElement = document.createElementNS("http://www.w3.org/2000/svg",name);
    for (const [schluessel,wert] of Object.entries(attribute)) teilDomElement.setAttribute(schluessel,wert);
    elternDomElement.append(teilDomElement);
    return teilDomElement;
}
