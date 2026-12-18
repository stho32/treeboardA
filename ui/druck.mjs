"use strict";
import {zeichne} from "./zeichnung.mjs";
import {drucklayout} from "./layout/druck.mjs";

const feld = id=>document.getElementById(id);
let druckstand;
let vorlage;
let seitenregel;

export function bindeDruck(leseAnsicht) {
    druckstand = leseAnsicht;
    let direkt = false;
    window.addEventListener("beforeprint",()=>{
        direkt = feld("druck").hidden;
        if (direkt) drucken();
    });
    window.addEventListener("afterprint",()=>{
        if (direkt) schliesseDruck();
        direkt = false;
    });
    // Die Seiten zeigen auch bei Live-Änderungen den Stand vom Öffnen der Druckansicht.
    return ()=>vorlage?.nodes;
}

export function drucken() {
    vorlage = druckstand();
    feld("druck").hidden = false;
    feld("druckleiste").onchange = aktualisiere;
    feld("zurueckZumBoard").onclick = schliesseDruck;
    feld("ausgeben").onclick = ()=>window.print();
    aktualisiere();
}

function schliesseDruck() {
    feld("druck").hidden = true;
    feld("seiten").replaceChildren();
    vorlage = undefined;
}

function aktualisiere() {
    feld("druckinfo").textContent = "Berechne Drucklayout …";
    feld("ausgeben").disabled = true;
    const optionen = {format:feld("format").value,orientation:feld("lage").value,mode:feld("modus").value,
        margin:Number(feld("rand").value),multiPage:feld("mehrseitig").checked};
    try {
        zeigePlan(drucklayout(vorlage,optionen));
        feld("ausgeben").disabled = false;
    } catch (fehler) {
        feld("seiten").replaceChildren();
        feld("druckinfo").textContent = fehler.message;
    }
}

function zeigePlan(plan) {
    const css = document.styleSheets[0];
    if (seitenregel!==undefined) css.deleteRule(seitenregel);
    seitenregel = css.insertRule(`@page {size:${plan.widthMm}mm ${plan.heightMm}mm;margin:0}`,css.cssRules.length);
    const hinweise = [{portrait:"Hochformat",landscape:"Querformat"}[plan.orientation],`${plan.pages.length} Seite(n)`,`${plan.fontPt.toFixed(1)} pt`];
    if (plan.fontPt<9) hinweise.push("Unter 9 pt – Mehrseitig wählen");
    if (plan.splitGroups.length) hinweise.push("Getrennt: "+plan.splitGroups.join(", "));
    if (plan.oversized.length) hinweise.push("Zu groß: "+plan.oversized.join(", "));
    if (plan.errors) hinweise.push(`${plan.errors} Layoutkonflikte`);
    feld("druckinfo").textContent = hinweise.join(" · ");
    const graphDomElement = svg("g",{});
    zeichne(plan.board,undefined,graphDomElement,vorlage.treffer);
    feld("seiten").replaceChildren(...plan.pages.map((seite,index)=>blatt(plan,seite,index,graphDomElement)));
}

function blatt(plan,seite,index,graphDomElement) {
    const faktor = 96/25.4;
    const rand = plan.margin*faktor;
    const breite = plan.widthMm*faktor;
    const hoehe = plan.heightMm*faktor;
    const papierDomElement = svg("svg",{class:"papier",width:plan.widthMm+"mm",height:plan.heightMm+"mm",viewBox:`0 0 ${breite} ${hoehe}`});
    const beginn = rand+plan.titelhoehe;
    if (plan.board.lagetitel) {
        const titelboxDomElement = svg("rect",{x:breite/2-164,y:rand+1,width:328,height:30,rx:9,fill:"white",stroke:"#c4cad8"});
        const titelDomElement = svg("text",{class:"lagetitel",x:breite/2,y:rand+16,"font-size":19,"font-weight":700});
        titelDomElement.textContent = plan.board.lagetitel;
        papierDomElement.append(titelboxDomElement,titelDomElement);
    }
    if (seite.width) {
        const width = seite.width*plan.scale,height = seite.height*plan.scale;
        const fensterDomElement = svg("svg",{x:(breite-width)/2,y:beginn,width,height,overflow:"hidden",
            viewBox:`${seite.x} ${seite.y} ${seite.width} ${seite.height}`});
        fensterDomElement.append(graphDomElement.cloneNode(true));
        papierDomElement.append(fensterDomElement);
        verweise(papierDomElement,seite,(breite-width)/2,beginn,plan.scale);
    }
    let oben = beginn+12;
    if (seite.height) oben += seite.height*plan.scale;
    for (const [i,text] of seite.notes.entries()) {
        const zeileDomElement = svg("text",{x:breite/2,y:oben+i*23,"font-size":15});
        zeileDomElement.textContent = text;
        papierDomElement.append(zeileDomElement);
    }
    if (plan.pages.length>1) {
        const nummerDomElement = svg("text",{x:breite/2,y:hoehe-rand-9,"font-size":12});
        nummerDomElement.textContent = `S. ${index+1}/${plan.pages.length}`;
        papierDomElement.append(nummerDomElement);
    }
    return papierDomElement;
}

function verweise(papierDomElement,seite,links,oben,zoom) {
    const belegt = [];
    for (const ref of seite.references) {
        const x = links+(ref.x-seite.x)*zoom, y = oben+(ref.y-seite.y)*zoom;
        let cx = Math.max(links+43,Math.min(links+seite.width*zoom-43,x));
        let cy = Math.max(oben+10,Math.min(oben+seite.height*zoom-10,y));
        const senkrecht = Math.abs(cx-x)>1;
        for (let i=0;i<belegt.length;i++) {
            if (!belegt.some(p=>Math.abs(p.cx-cx)<84 && Math.abs(p.cy-cy)<19)) break;
            if (senkrecht) cy += 19;
            else cx += 84;
        }
        belegt.push({cx,cy});
        papierDomElement.append(svg("line",{x1:x,y1:y,x2:cx,y2:cy,stroke:"#5545c9"}));
        papierDomElement.append(svg("rect",{x:cx-41,y:cy-9,width:82,height:18,rx:4,fill:"white",stroke:"#5545c9"}));
        const textDomElement = svg("text",{x:cx,y:cy,"font-size":11});
        textDomElement.textContent = `#${ref.number} von S. ${ref.from}`;
        if (ref.to) textDomElement.textContent = `#${ref.number} zu S. ${ref.to}`;
        papierDomElement.append(textDomElement);
    }
}
function svg(name,attribute) {
    const teilDomElement = document.createElementNS("http://www.w3.org/2000/svg",name);
    for (const [feld,wert] of Object.entries(attribute)) teilDomElement.setAttribute(feld,wert);
    return teilDomElement;
}
