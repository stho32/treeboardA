"use strict";

const feld = id=>document.getElementById(id);

export function bindeMinimap(ansicht,zentriere) {
    const wahlDomElement = feld("minimapWahl");
    const karteDomElement = feld("minimap");
    const ausschnittDomElement = feld("ausschnitt");
    let vorgabe;
    let grenzen;
    let zug;
    wahlDomElement.onchange = ()=>{
        vorgabe = wahlDomElement.checked;
        zeigeAusschnitt();
    };
    karteDomElement.onpointerdown = beginne;
    karteDomElement.onpointermove = verschiebe;
    karteDomElement.onpointerup = ereignis=>{
        if (zug?.id!==ereignis.pointerId) return;
        if (!zug.bewegt) zentriere(zug.start);
        zug = undefined;
    };
    karteDomElement.onlostpointercapture = ()=>{zug = undefined;};
    return {zeichne,zeigeAusschnitt};

    function zeichne() {
        const zeichnungDomElement = feld("zeichnung");
        const {x,y,width,height} = zeichnungDomElement.getBBox();
        grenzen = {x,y,width,height};
        const rand = Math.max(width,height)*.035;
        if (width && height) karteDomElement.setAttribute("viewBox",`${x-rand} ${y-rand} ${width+2*rand} ${height+2*rand}`);
        const bildDomElement = feld("minibild");
        bildDomElement.replaceChildren();
        // Nur fertige Konturen kopieren. Die Texte, Tasten und Ereignisse bleiben im großen Bild.
        const umrisse = "[data-gruppe] rect,.trennlinie,[data-kante]>path:nth-child(2),[data-knoten]>:first-child,polyline:last-child";
        for (const formDomElement of zeichnungDomElement.querySelectorAll(umrisse)) {
            const kopieDomElement = formDomElement.cloneNode(false);
            const gruppeDomElement = formDomElement.parentElement;
            if (gruppeDomElement.hasAttribute("data-knoten")) {
                kopieDomElement.dataset.box = gruppeDomElement.dataset.id;
                if (gruppeDomElement.hasAttribute("opacity")) kopieDomElement.setAttribute("opacity",gruppeDomElement.getAttribute("opacity"));
                if (kopieDomElement.getAttribute("fill")==="transparent") kopieDomElement.setAttribute("fill","#cbd2e5");
            }
            bildDomElement.append(kopieDomElement);
        }
        zeigeAusschnitt();
    }

    function zeigeAusschnitt() {
        if (!grenzen) return;
        const {x,y,width,height} = grenzen;
        let anzeigen = width>innerWidth || height>innerHeight;
        if (vorgabe!==undefined) anzeigen = vorgabe;
        wahlDomElement.disabled = !width || !height;
        wahlDomElement.checked = !wahlDomElement.disabled && anzeigen;
        feld("uebersicht").hidden = !wahlDomElement.checked;
        if (!wahlDomElement.checked) return;
        const links = begrenze(-ansicht.x/ansicht.zoom,x,x+width);
        const rechts = begrenze((innerWidth-ansicht.x)/ansicht.zoom,x,x+width);
        const oben = begrenze(-ansicht.y/ansicht.zoom,y,y+height);
        const unten = begrenze((innerHeight-ansicht.y)/ansicht.zoom,y,y+height);
        ausschnittDomElement.setAttribute("x",links);
        ausschnittDomElement.setAttribute("y",oben);
        ausschnittDomElement.setAttribute("width",Math.max(1,rechts-links));
        ausschnittDomElement.setAttribute("height",Math.max(1,unten-oben));
    }

    function punkt({clientX,clientY}) {
        const ort = new DOMPoint(clientX,clientY).matrixTransform(karteDomElement.getScreenCTM().inverse());
        const {x,y,width,height} = grenzen;
        return {x:begrenze(ort.x,x,x+width),y:begrenze(ort.y,y,y+height)};
    }

    function beginne(ereignis) {
        if (zug || ereignis.button!==0) return;
        ereignis.preventDefault();
        karteDomElement.setPointerCapture(ereignis.pointerId);
        const start = punkt(ereignis);
        zug = {id:ereignis.pointerId,start,dx:0,dy:0};
        if (ereignis.target===ausschnittDomElement) {
            zug.dx = (innerWidth/2-ansicht.x)/ansicht.zoom-start.x;
            zug.dy = (innerHeight/2-ansicht.y)/ansicht.zoom-start.y;
        }
    }

    function verschiebe(ereignis) {
        if (zug?.id!==ereignis.pointerId) return;
        const ort = punkt(ereignis);
        zug.bewegt = true;
        zentriere({x:ort.x+zug.dx,y:ort.y+zug.dy});
    }
}

function begrenze(wert,von,bis) {
    return Math.max(von,Math.min(wert,bis));
}
