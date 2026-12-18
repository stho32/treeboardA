"use strict";
import {zeichne} from "./zeichnung.mjs";
import {aufwaertslayout,mitWegen,ruecklauf} from "./wege.mjs";
import {struktur} from "./baum.mjs";
import {autoLayout,baumdaten,layerAnsicht} from "./board/dokument.mjs";
import {baumnavigation,beruecksichtigeBezuege,layerKandidaten} from "./board/ast.mjs";
import {ausschnitt,layerEltern,layerPfad,gemeinsamerLayer,setzeLayer,geloeschteLayer} from "./board/layer.mjs";
import {bindeLayer,bindeLayerwahl,zeigeLayerpfad} from "./layer.mjs";
import {istNetz,istZielbaum,istZielknoten} from "./board/profile.mjs";
import {wirkungsnetz,netzausschnitt} from "./layout/netz.mjs";
import {istErgaenzung} from "./platz.mjs";
import {textgrenze} from "./text.mjs";
import {entferne} from "./gruppen.mjs";
import {entwirf} from "./board/operationen.mjs";
import {groesse} from "./board/grenzen.mjs";
import {geloeschteTags} from "./board/tags.mjs";
import {bindeTags,bindeFilter} from "./tags.mjs";
import {bindeBeschreibungstipp} from "./markdown.mjs";
import {zeigeVorschau} from "./vorschau.mjs";
import {bindeDialoge,oeffne} from "./werkzeuge.mjs";
import {bindeDruck} from "./druck.mjs";
import {bindeFreigabe} from "./freigabe.mjs";
import {bindeBeenden} from "./beenden.mjs";
import {bindeMinimap} from "./minimap.mjs";
import {bindeKnotenaktionen,knotenaktion} from "./edit.mjs";
import {neueId,kopiereAdresse} from "./browser.mjs";
import {bindePanel,bindeSuche,aktualisiereSuche,ebenenansicht,zeigeEbenen,waehleRegister,waehleModusPerTaste,waehleBewertung,speichereBewertung} from "./panel.mjs";

const feld = id=>document.getElementById(id);
const flaecheDomElement = feld("flaeche");
const eigenschaftenDomElement = document.querySelector("aside");
const verlauf = [];
const wiederholen = [];
const ansicht = {x:0,y:0,zoom:1};
const minimap = bindeMinimap(ansicht,zentrierePunkt);
const filter = bindeFilter(aktualisiere);
let treffer;
let board;
let gespeichert;
let zeigeTags;
let schliesseBeschreibungstipp;
let auswahl;
let werkzeug = "wahl";
let quelle;
let zug;
let letzterKlick;
let leertaste = false;
let schreiben;
let stand = 0;
let gesichert = 0;
let timer;
let markierung = [];
let vorschau;
let wartend;
let entscheidet = false;
let bildschirm = false;
let betrachter = true;
let vergleich;
let sichtbar;
let navigation;
let herkunft = new Map();
const bewertungsauswahl = new Set();
const offeneBewertungen = [];
let bewertungsspeicherung;
let eingeklappt = new Map();
let schrittweise = false;
const layer = {id:null,entwurf:false,pfad:[],zurueck:null};
const layerStaende = new Map();
const layerVerlauf = [];
let layerWechsel;
let layerVorVorschau;
let zeigeVerweise;

async function starte() {
    await document.fonts.load("1em Board");
    const antwort = await fetch("/api/board");
    if (!antwort.ok) throw Error("Board konnte nicht geladen werden.");
    board = await antwort.json();
    gespeichert = board;
    document.title = feld("name").textContent = decodeURIComponent(antwort.headers.get("X-Board-Name"));
    feld("dateiname").title = feld("dateiname").textContent = document.title;
    bindeFreigabe();
    bindeWerkzeuge();
    bindeEigenschaften();
    bindeAnsicht();
    bindeMenuefokus();
    feld("erneut").onclick = speichere;
    feld("kopie").onclick = sichereKopie;
    bindeZusammenarbeit(antwort.headers.get("X-Board-Local")==="true");
    const druckknoten = bindeDruck(druckstand);
    schliesseBeschreibungstipp = bindeBeschreibungstipp(()=>druckknoten() ?? sichtbar.nodes);
    bindePanel(aktualisiere,fokussiereZiel,weiterNachBewertung);
    zeigeTags = bindeTags({lesen:()=>vorschau?undefined:board,speichern:speichereDialog});
    zeigeVerweise = bindeLayer(layer,oeffneLayer,zeigeSuchtreffer,id=>knotenaktion("kind",id));
    bindeKnotenaktionen({lesen:bearbeitbaresBoard,anwenden,speichern:speichereDialog,zentriere:zentriereEdit,
        faltzustand,klappeAst,layer,layeraktion,fehler:zeigeFehler});
    bindeSuche(()=>(vorschau?.board || board).nodes,zeigeSuchtreffer);
    bindeDialoge({lesen:()=>({board,teil:ausgewaehlt(),auswahl:markierung,layerParentId:layer.id}),anwenden,zeige,
        gesichert:()=>stand===gesichert && !schreiben});
    feld("bildschirm").onclick = ()=>bildschirmmodus(!bildschirm);
    feld("quer").onchange = ()=>waehle();
    feld("alleZu").onclick = allesEinklappen;
    feld("weiter").onclick = naechsteEbene;
    feld("alleAuf").onclick = ()=>{
        eingeklappt.clear();
        if (schrittweise) {
            schrittweise = false;
            einpassen();
        } else aktualisiere();
    };
    feld("druckansicht").onclick = ()=>{
        feld("api").hidePopover();
        oeffne("drucken");
    };
    let fensterbreite = innerWidth;
    window.addEventListener("resize",()=>{
        ansicht.x += (innerWidth-fensterbreite)/2;
        fensterbreite = innerWidth;
        zeigeAnsicht();
    });
    window.onbeforeunload = ereignis=>{
        if (betrachter && !feld("druck").hidden && !vorschau) {
            history.replaceState({datei:document.title,revision:board.revision,hash:location.hash,
                quer:feld("quer").checked,ansicht,schrittweise,eingeklappt,layerId:layer.id,entwurf:layer.entwurf,
                layerStaende,layerVerlauf},"");
        }
        if (stand!==gesichert || zug || bewertungsspeicherung || document.querySelector("#knotenDialog[open],#tagDialog[open]")) ereignis.preventDefault();
    };
    const druckansicht = history.state;
    if (druckansicht) history.replaceState(null,"");
    if (druckansicht?.datei===document.title && druckansicht.revision===board.revision && druckansicht.hash===location.hash)
        stelleAnsichtWiederHer(druckansicht);
    else oeffneAnsicht();
    window.addEventListener("hashchange",()=>{
        // Die neue Ansicht ist schon auf die aktuelle Breite zentriert, auch wenn resize noch aussteht.
        fensterbreite = innerWidth;
        oeffneAnsicht();
    });
    feld("status").textContent = "Gespeichert";
}

function stelleAnsichtWiederHer(stand) {
    ordneMenue();
    feld("quer").checked = stand.quer;
    layer.id = stand.layerId ?? null;
    layer.entwurf = !!stand.entwurf;
    for (const [id,daten] of stand.layerStaende || []) layerStaende.set(id,daten);
    layerVerlauf.push(...stand.layerVerlauf || []);
    schrittweise = stand.schrittweise;
    for (const [id,anker] of stand.eingeklappt) eingeklappt.set(id,anker);
    bildschirmmodus(true);
    Object.assign(ansicht,stand.ansicht);
    zeigeAnsicht();
}

function oeffneAnsicht() {
    let register = location.hash.slice(1);
    if (register==="lagebild" && !istZielbaum(vorschau?.board || board)) register = "";
    waehleRegister(register);
    eingeklappt.clear();
    herkunft.clear();
    schrittweise = false;
    const hierarchie = location.hash==="#hierarchie";
    const gruppe = new URLSearchParams(location.hash.slice(1)).get("gruppe");
    feld("quer").checked = !hierarchie;
    betrachter = location.hash!=="#editor";
    document.body.classList.toggle("betrachter",betrachter);
    ordneMenue();
    bildschirmmodus(betrachter);
    if (location.hash==="#schrittweise") return allesEinklappen();
    if (register==="lagebild" && board.edges.length) {
        allesEinklappen();
        return naechsteEbene();
    }
    if (location.hash==="#aufwaerts") return einpassen();
    if (hierarchie) einpassen();
    else if (gruppe && board.nodes.some(k=>k.id===gruppe)) zeigeFamilie(gruppe);
    else startansicht();
}

function ordneMenue() {
    const menueDomElement = feld("api");
    if (menueDomElement.matches(":popover-open")) menueDomElement.hidePopover();
    menueDomElement.toggleAttribute("popover",betrachter);
    const zoomDomElement = document.querySelector("footer");
    if (betrachter) {
        feld("navigation").append(zoomDomElement);
        feld("navigation").after(feld("menue"));
    } else feld("hinweis").before(feld("menue"),zoomDomElement);
}

function bindeMenuefokus() {
    const menueDomElement = feld("api");
    let knotenId;
    feld("hauptmenue").onfocus = ereignis=>{
        if (menueDomElement.matches(":popover-open")) return;
        knotenId = ereignis.relatedTarget?.closest("[data-knoten]")?.dataset.id;
    };
    menueDomElement.onbeforetoggle = ereignis=>{
        if (ereignis.newState!=="closed" || !knotenId) return;
        // Ein Moduswechsel ersetzt die SVG-Elemente, während das Menü noch offen ist.
        if (document.activeElement.closest("#hauptmenue,#arbeitsmodus")) gezeichnetesTeil(knotenId)?.focus({preventScroll:true});
        knotenId = undefined;
    };
}

function knotenmitte(id) {
    const box = sichtbar.nodes.find(n=>n.id===id);
    if (box) return {x:box.x+box.width/2,y:box.y+box.height/2};
}

function layerStand(fokus) {
    return {ansicht:{...ansicht},breite:innerWidth,fokus,anker:knotenmitte(fokus),
        eingeklappt,schrittweise,herkunft,quer:feld("quer").checked};
}

// Ein Layerwechsel ist reine Navigation. Nur die vollständigen Board-Daten gelangen in den Änderungsverlauf.
function oeffneLayer(id,{entwurf=false,sprung=false,bisher}={}) {
    if (id===layer.id || zug || entscheidet || !feld("druck").hidden) return;
    if (id!==null && !layer.board.nodes.some(n=>n.id===id)) return;
    const fokus = document.activeElement.closest("[data-knoten]")?.dataset.id ||
        document.activeElement.closest("[data-layer]")?.dataset.ziel || auswahl || id;
    if (!layer.entwurf) layerStaende.set(layer.id,bisher || layerStand(fokus));
    const vorher = layerVerlauf.lastIndexOf(id);
    if (vorher>=0 && !sprung) layerVerlauf.length = vorher;
    else if (!layer.entwurf && (sprung || id!==layer.zurueck)) {
        layerVerlauf.push(layer.id);
        if (layerVerlauf.length>100) layerVerlauf.shift();
    }
    ladeLayer(id,entwurf);
    wechsle("wahl");
}

function ladeLayer(id,entwurf=false) {
    layer.id = id;
    layer.entwurf = entwurf;
    layerWechsel = layerStaende.get(id) || {};
    // Der Zeicheneditor zeigt den ganzen Layer, auch nach einem Wechsel aus der gefalteten Ansicht.
    eingeklappt = betrachter && layerWechsel.eingeklappt || new Map();
    schrittweise = betrachter && !!layerWechsel.schrittweise;
    herkunft = layerWechsel.herkunft || new Map();
    if (layerWechsel.quer!==undefined) feld("quer").checked = layerWechsel.quer;
    bewertungsauswahl.clear();
}

function aktualisiereLayer(original) {
    layer.board = original;
    layer.eltern = layerEltern(original);
    const vorhanden = id=>id===null || layer.eltern.has(id);
    if (!vorschau) {
        for (const id of layerStaende.keys()) if (!vorhanden(id)) layerStaende.delete(id);
    }
    if (vorschau && layer.id!==null && !layerVorVorschau && (!vorhanden(layer.id) || layer.entwurf)) {
        const fokus = document.activeElement.closest("[data-knoten]")?.dataset.id || layer.id;
        layerVorVorschau = structuredClone({id:layer.id,entwurf:layer.entwurf,stand:layerStand(fokus),verlauf:layerVerlauf});
    }
    if (!zug?.strich && layer.eltern.has(layer.id)) layer.entwurf = false;
    if (!vorhanden(layer.id)) {
        const wurzel = original.nodes.find(n=>n.id===layer.id);
        if (!layer.entwurf || !wurzel) {
            // Auflösung, Rückgängig oder Löschung in einem anderen Tab.
            const id = wurzel ? wurzel.layerParentId : layer.pfad.findLast(n=>vorhanden(n.id))?.id;
            ladeLayer(id ?? null);
            const index = layerVerlauf.lastIndexOf(layer.id);
            if (index>=0) layerVerlauf.length = index;
        }
    }
    // Eine Vorschau kann den vorigen Layer vorübergehend ausblenden. Nach einer
    // Auflösung kann hinter ihm erneut der gerade sichtbare Layer stehen.
    const vorher = layerVerlauf.findLastIndex(id=>id!==layer.id && vorhanden(id));
    if (!vorschau) layerVerlauf.length = vorher+1;
    layer.pfad = layerPfad(original,layer.id);
    layer.zurueck = vorher>=0 ? layerVerlauf[vorher] : layer.pfad.at(-2)?.id ?? null;
    Object.assign(layer,layerAnsicht(original,layer.id,feld("quer").checked,layer.eltern));
    if (feld("layerVerweise").open) zeigeVerweise(feld("layerVerweise").dataset.quelle);
}

function zeigeLayerwechsel() {
    const stand = layerWechsel;
    layerWechsel = undefined;
    const ziel = gezeichnetesTeil(stand.fokus) || gezeichnetesTeil(layer.id);
    ziel?.focus({preventScroll:true});
    if (!stand.ansicht) return passeZeichnungEin();
    Object.assign(ansicht,stand.ansicht);
    ansicht.x += (innerWidth-stand.breite)/2;
    // Nach Umbau oder Textänderung hat der Knoten auf dem Papier eine neue Position.
    // Der Rückweg soll ihn trotzdem am selben Ort im Fenster zeigen.
    const neu = knotenmitte(stand.fokus);
    if (stand.anker && neu) {
        ansicht.x += (stand.anker.x-neu.x)*ansicht.zoom;
        ansicht.y += (stand.anker.y-neu.y)*ansicht.zoom;
    } else if (stand.anker) return passeZeichnungEin();
    zeigeAnsicht();
}

function layeraktion(aktion,id) {
    if (aktion==="layerOeffnen") return oeffneLayer(id);
    if (aktion==="layerVerweise") return zeigeVerweise(id);
    if (!layer.bearbeitbar || zug || entscheidet || vorschau) return;
    try {
        const fokus = {vorher:id,nachher:id};
        if (aktion==="layerAufloesen") return anwenden([{op:"dissolveLayer",id}],fokus);
        if (aktion!=="layerAnlegen") return;
        // Auch eingeklappte Kinder gehören zum Ast. Nur ein Blatt startet ohne Änderung an der Datei.
        if (!layerKandidaten(board,id).length) return oeffneLayer(id,{entwurf:true});
        const bisher = layerStand(id);
        anwenden([{op:"moveBranchToLayer",id}],fokus);
        oeffneLayer(id,{bisher});
    } catch (fehler) {
        zeigeFehler(fehler.message);
    }
}

function zeigeFehler(text) {
    feld("hinweis").classList.add("fehler");
    feld("hinweis").textContent = text;
}

function wechsleZumZiel(id) {
    const original = vorschau?.board || board;
    const kante = original.edges.find(k=>k.id===id);
    const box = original.nodes.find(n=>n.id===(kante?.from ?? id)) || original.strokes.find(s=>s.id===id);
    if (!box || (!kante && box.id===layer.id)) return;
    let ziel = box.layerParentId ?? null;
    if (kante) {
        const gemeinsam = gemeinsamerLayer(box,original.nodes.find(n=>n.id===kante.to));
        if (gemeinsam!==undefined) ziel = gemeinsam;
    }
    if (ziel!==layer.id) oeffneLayer(ziel,{sprung:true});
}

function zeigeSuchtreffer(id) {
    wechsleZumZiel(id);
    if (!bildschirm && !vorschau) wechsle("wahl",id);
    else macheSichtbar(id);
    const knotenDomElement = gezeichnetesTeil(id);
    if (!knotenDomElement) return;
    if (!knotenDomElement.hasAttribute("tabindex")) knotenDomElement.setAttribute("tabindex","-1");
    knotenDomElement.focus({preventScroll:true});
    zentriere([sichtbar.nodes.find(n=>n.id===id)]);
}

function macheSichtbar(id) {
    if (sichtbar.nodes.some(box=>box.id===id)) return;
    wechsleZumZiel(id);
    if (sichtbar.nodes.some(box=>box.id===id)) return;
    oeffnePfade(new Set([id]),sichtbar.faltbar);
    aktualisiere();
}

function bearbeitbaresBoard() {
    if (sichtbar?.editieren && !zug && !entscheidet && feld("druck").hidden) return board;
}

function zentriereEdit(id) {
    if (!id) id = sichtbar.nodes[0]?.id;
    if (!id) return;
    macheSichtbar(id);
    gezeichnetesTeil(id)?.focus({preventScroll:true});
    zentriereKnoten(id);
}

function zentriereTastaturfokus(ereignis) {
    if (feld("api").matches(":popover-open")) return;
    if (ereignis.target.matches(":focus-visible")) zentriereKnoten(ereignis.target.dataset.id);
}

function zentriereKnoten(id) {
    const mitte = knotenmitte(id);
    if (mitte) zentrierePunkt(mitte,true);
}

function zentrierePunkt({x,y},fokusfahrt=false) {
    ansicht.x = innerWidth/2-x*ansicht.zoom;
    ansicht.y = innerHeight/2-y*ansicht.zoom;
    zeigeAnsicht({fokusfahrt});
}

function fokussiereZiel(id) {
    wechsleZumZiel(id);
    const original = vorschau?.board || board;
    const kante = original.edges.find(k=>k.id===id);
    if (kante?.role==="secondary") feld("quer").checked = true;
    const ziele = new Set([id,kante?.from,kante?.to]);
    oeffnePfade(ziele,bestimmeNachfolger(layer.teil,layer.teil.edges));
    aktualisiere();
    const zielDomElement = gezeichnetesTeil(id);
    if (!zielDomElement) return;
    zielDomElement.classList.add("verfolgt");
    zentriere([zielDomElement.getBBox(),...sichtbar.nodes.filter(n=>ziele.has(n.id))]);
}

function oeffnePfade(ziele,nachfolger) {
    if (!eingeklappt.size) return;
    ergaenzeBezugspfade(layer.teil,ziele);
    for (const eltern of eingeklappt.keys()) {
        if ([...alleNachfolger(eltern,nachfolger)].some(kind=>ziele.has(kind))) eingeklappt.delete(eltern);
    }
    if (!eingeklappt.size) schrittweise = false;
}

function ergaenzeBezugspfade({nodes,edges},ziele) {
    const wege = new Map(nodes.filter(istErgaenzung).map(n=>[n.id,[]]));
    for (const k of edges) {
        const weiter = wege.get(k.from);
        if (!weiter) continue;
        if (k.role==="primary") weiter.unshift(k.to);
        else weiter.push(k.to);
    }
    // Zuerst dem Elternpfad folgen. Bei gegenseitigen Bezügen den nächsten Ausgang probieren.
    for (const id of [...ziele]) folge(id,new Set());

    function folge(id,besucht) {
        if (besucht.has(id)) return false;
        besucht.add(id);
        ziele.add(id);
        const weiter = wege.get(id);
        if (!weiter?.length) return true;
        return weiter.some(ziel=>folge(ziel,besucht));
    }
}

function gezeichnetesTeil(id) {
    return [...feld("zeichnung").querySelectorAll("[data-id]")].find(g=>g.dataset.id===id);
}

function zentriere(teile) {
    let breite = innerWidth;
    if (!eigenschaftenDomElement.hidden) breite = eigenschaftenDomElement.getBoundingClientRect().left;
    const x = Math.min(...teile.map(t=>t.x));
    const y = Math.min(...teile.map(t=>t.y));
    const width = Math.max(...teile.map(t=>t.x+t.width))-x;
    const height = Math.max(...teile.map(t=>t.y+t.height))-y;
    ansicht.zoom = Math.min(1.35,breite/(width+110),Math.max(100,innerHeight-280)/(height+40));
    ansicht.x = breite/2-(x+width/2)*ansicht.zoom;
    ansicht.y = innerHeight/2-(y+height/2)*ansicht.zoom;
    zeigeAnsicht({fokusfahrt:betrachter});
}

function zeigeFamilie(id) {
    macheSichtbar(id);
    const kinder = sichtbar.edges.filter(k=>k.to===id && k.role!=="secondary" && k.role!=="reference").map(k=>k.from);
    const familie = sichtbar.nodes.filter(k=>k.id===id || kinder.includes(k.id));
    const links = Math.min(...familie.map(k=>k.x));
    const rechts = Math.max(...familie.map(k=>k.x+k.width));
    const oben = Math.min(...familie.map(k=>k.y));
    const unten = Math.max(...familie.map(k=>k.y+k.height));
    ansicht.zoom = Math.min(1.5,innerWidth/(rechts-links+110),Math.max(100,innerHeight-210)/(unten-oben));
    ansicht.x = (innerWidth-(links+rechts)*ansicht.zoom)/2;
    ansicht.y = (innerHeight-(oben+unten)*ansicht.zoom)/2;
    zeigeAnsicht();
}

function anwenden(operations,fokus) {
    const vorher = board;
    board = entwirf(board,{operations});
    if (!sichtbar.editieren) waehle(auswahl);
    protokolliere(vorher,{fokus});
    if (!sichtbar.editieren && operations.some(s=>["insertTemplate","relayout","setTreeType"].includes(s.op))) startansicht();
}

function zeige(id) {
    wechsleZumZiel(id);
    waehle(id);
    const teilDomElement = gezeichnetesTeil(id);
    if (!teilDomElement) return;
    const {x,y,width,height} = teilDomElement.getBBox();
    Object.assign(ansicht,{x:(innerWidth-230)/2-x-width/2,y:innerHeight/2-y-height/2,zoom:1});
    zeigeAnsicht();
}

function bildschirmmodus(aktiv) {
    if (vorschau || zug) return;
    bildschirm = aktiv;
    document.body.classList.toggle("lesen",aktiv);
    feld("bildschirm").textContent = "Nur lesen";
    if (aktiv) feld("bildschirm").textContent = "Bearbeiten";
    document.querySelector("nav").inert = aktiv;
    feld("aktionen").disabled = aktiv;
    wechsle("wahl");
}

function druckstand() {
    // Beim Neuanordnen für Papier werden die Wege neu berechnet.
    const original = vorschau?.board || board;
    const ids = new Set(sichtbar.edges.map(k=>k.id));
    const edges = original.edges.filter(k=>ids.has(k.id));
    return structuredClone({...sichtbar,edges,routed:false,treffer,seitenraender:layer.raender});
}

function allesEinklappen() {
    eingeklappt.clear();
    schrittweise = true;
    const original = layer.teil;
    const kinder = bestimmeNachfolger(original,original.edges);
    for (const [id,ids] of kinder) {
        if (ids.length) eingeklappt.set(id,{id});
    }
    einpassen();
}

function naechsteEbene() {
    // Nur die vor dem Klick sichtbaren Knoten öffnen, nie deren neue Kinder.
    for (const knoten of sichtbar.nodes) eingeklappt.delete(knoten.id);
    if (!eingeklappt.size) schrittweise = false;
    einpassen();
}

function verdeckteNachfolger(nachfolger) {
    const verborgen = new Set();
    for (const id of eingeklappt.keys()) {
        for (const ziel of alleNachfolger(id,nachfolger)) verborgen.add(ziel);
    }
    return verborgen;
}

function alleNachfolger(id,nachfolger) {
    const erreicht = new Set([id]);
    for (const knoten of erreicht) {
        for (const kind of nachfolger.get(knoten) || []) erreicht.add(kind);
    }
    erreicht.delete(id);
    return erreicht;
}

function ordneAusschnitt(original,edges,verborgen,gruende) {
    const nodes = original.nodes.filter(n=>!verborgen.has(n.id));
    const pfeile = edges.filter(k=>!verborgen.has(k.from) && !verborgen.has(k.to));
    const teil = ausschnitt(original,nodes,pfeile);
    return mitWegen(richteQuerverbindungenAus(autoLayout(teil,gruende,layer.raender)));
}

function aktiviereKnoten(id) {
    if (sichtbar.modus==="normal") return klappeAst(id);
    if (sichtbar.editieren) return gezeichnetesTeil(id).focus({preventScroll:true});
    if (sichtbar.bewerten) {
        loeseBewertungsauswahl();
        return oeffneBewertung(id);
    }
}

function faltzustand(id) {
    return {faltbar:!!sichtbar.faltbar?.get(id)?.length,eingeklappt:eingeklappt.has(id)};
}

function klappeAst(id) {
    if (!faltzustand(id).faltbar) return;
    const anker = sichtbar.nodes.find(n=>n.id===id);
    const faltung = eingeklappt.get(id);
    if (faltung) eingeklappt.delete(id);
    else if (schrittweise && !istNetz(sichtbar)) {
        eingeklappt.set(id,{id});
        for (const kind of alleNachfolger(id,sichtbar.faltbar)) {
            if (sichtbar.faltbar.get(kind).length) eingeklappt.set(kind,{id:kind});
        }
    }
    else eingeklappt.set(id,{id});
    if (schrittweise) {
        if (!eingeklappt.size) schrittweise = false;
        return einpassen();
    }
    aktualisiere();
    // Nur den Ausschnitt verankern. Die Zeichnung hängt nicht von der Reihenfolge der Klicks ab.
    const neu = sichtbar.nodes.find(n=>n.id===id);
    if (!neu) return;
    let {dx=0,dy=0} = faltung || {};
    if (!faltung) {
        dx = anker.x-neu.x;
        dy = anker.y-neu.y;
        eingeklappt.set(id,{id,dx:-dx,dy:-dy});
    }
    ansicht.x += dx*ansicht.zoom;
    ansicht.y += dy*ansicht.zoom;
    zeigeAnsicht();
}

function startansicht() {
    const {nodes,columns} = sichtbar;
    if (layer.id!==null) return einpassen();
    const ziel = nodes.find(istZielknoten);
    if (!ziel || columns) return einpassen();
    const breite = innerWidth-64;
    const links = Math.min(...nodes.map(box=>box.x));
    const rechts = Math.max(...nodes.map(box=>box.x+box.width));
    const mitte = ziel.x+ziel.width/2;
    ansicht.zoom = Math.max(.875,Math.min(1,breite/(2*Math.max(rechts-mitte,mitte-links)+40)));
    ansicht.x = innerWidth/2-mitte*ansicht.zoom;
    ansicht.y = 96-Math.min(...nodes.map(box=>box.y))*ansicht.zoom;
    zeigeAnsicht();
}

function richteQuerverbindungenAus(bild) {
    if (istNetz(bild) || bild.upwardSecondary) return bild;
    if (!bild.edges.some(k=>k.role==="secondary")) return bild;
    return aufwaertslayout(bild);
}

function bestimmeNachfolger(original,edges) {
    if (istNetz(original)) return wirkungsnetz(original).kinder;
    // Eine Querverbindung darf in der Präsentation keine Hierarchieebene überspringen.
    if (schrittweise) return struktur(original).kinder;
    const nachfolger = new Map(original.nodes.map(n=>[n.id,[]]));
    for (const k of edges) if (k.role!=="reference" && k.from!==original.layerRootId) nachfolger.get(k.to).push(k.from);
    return nachfolger;
}

function ansichtsLayout(original,gruende) {
    let edges = original.edges;
    if (!feld("quer").checked) edges = edges.filter(k=>k.role!=="secondary");
    let nachfolger,verborgen;
    if (istNetz(original)) {
        const netz = netzausschnitt({...original,edges},eingeklappt);
        nachfolger = netz.kinder;
        verborgen = netz.verborgen;
        if (eingeklappt.size) edges = netz.edges;
    } else {
        nachfolger = bestimmeNachfolger(original,edges);
        verborgen = verdeckteNachfolger(nachfolger);
    }
    if (verborgen.size && original.nodes.some(istErgaenzung)) {
        // Ein anderweitig sichtbarer Schritt steht bei geschlossenem Elternknoten für sich.
        edges = edges.filter(k=>k.role!=="primary" || !eingeklappt.has(k.to));
        beruecksichtigeBezuege({nodes:original.nodes,edges},verborgen);
    }
    if (original.layerRootId) verborgen.delete(original.layerRootId);
    let bild;
    if (original!==layer.board || verborgen.size || gruende?.size || edges!==original.edges)
        bild = ordneAusschnitt(original,edges,verborgen,gruende);
    else if (istNetz(original) || !original.edges.some(k=>k.role==="secondary")) bild = original;
    else {
        // Nur beim Zeichnen und Bewegen eines Strichs ändert sich das Board während des Zugs am selben Objekt.
        if (vergleich?.original!==original || zug?.strich || zug?.box?.points)
            vergleich = {original,bild:mitWegen(richteQuerverbindungenAus(original))};
        bild = vergleich.bild;
    }
    if (!betrachter) return bild;
    return {...bild,faltbar:nachfolger,eingeklappt};
}

function aktualisiere() {
    schliesseBeschreibungstipp();
    const original = vorschau?.board || board;
    aktualisiereLayer(original);
    zeigeTags();
    const fokus = document.querySelector("#zeichnung [data-knoten]:is(:focus,.menueziel)")?.dataset.id;
    if (feld("knotenmenue").matches(":popover-open")) feld("knotenmenue").hidePopover();
    if (!vorschau && eingeklappt.size) {
        const eltern = new Set(layer.teil.edges.filter(k=>k.role!=="reference").map(k=>k.to));
        for (const id of eingeklappt.keys()) if (!eltern.has(id)) eingeklappt.delete(id);
        if (!eingeklappt.size) schrittweise = false;
    }
    aktualisiereSuche(original.nodes);
    feld("querwahl").hidden = !original.edges.some(k=>k.role==="secondary");
    const bisherigerModus = sichtbar?.bewerten;
    const ebene = betrachter && ebenenansicht(original);
    sichtbar = ansichtsLayout(layer.teil,ebene.gruende);
    if (betrachter) {
        navigation = baumnavigation(sichtbar,herkunft);
        sichtbar.markierungen = zeigeEbenen(original,sichtbar,!!vorschau,ebene);
    }
    document.body.classList.toggle("editieren",!!sichtbar.editieren);
    layer.bearbeitbar = !vorschau && (!bildschirm || sichtbar.editieren);
    feld("loeschen").disabled = auswahl===layer.id || layer.eltern.has(auswahl);
    zeigeLayerpfad(layer,oeffneLayer,sichtbar.editieren);
    feld("alleZu").hidden = !betrachter || !layer.teil.edges.length;
    feld("alleZu").disabled = schrittweise && !sichtbar.edges.some(k=>k.role!=="secondary");
    feld("weiter").hidden = !schrittweise;
    feld("alleAuf").hidden = !eingeklappt.size;
    treffer = filter(board,original);
    const anzahl = zeichne(sichtbar,auswahl,feld("zeichnung"),treffer,layer);
    minimap.zeichne();
    if (bisherigerModus!==sichtbar.bewerten) bewertungsauswahl.clear();
    zeigeBewertungsauswahl();
    if (!sichtbar.bewerten) feld("notenFehler").hidden = true;
    for (const teilDomElement of document.querySelectorAll("#zeichnung [data-id]")) {
        const id = teilDomElement.dataset.id;
        if (betrachter && teilDomElement.hasAttribute("data-knoten")) {
            // Beim Neuzeichnen bleibt der Fokus am selben Knoten. Erst danach die Ansicht nachführen.
            if (id===fokus) teilDomElement.focus({preventScroll:true});
            teilDomElement.onfocus = zentriereTastaturfokus;
        }
        teilDomElement.classList.toggle("markiert",markierung.includes(id) && id!==auswahl);
        if (vorschau) markiereVorschlag(teilDomElement,id,vorschau.board);
    }
    feld("vorschau").hidden = !vorschau;
    feld("leer").hidden = !!vorschau || board.nodes.length>0 || (!sichtbar.editieren && board.strokes.length>0) || werkzeug!=="wahl";
    const verlaufGesperrt = !!vorschau || (bildschirm && !sichtbar.editieren);
    feld("zurueck").disabled = verlaufGesperrt || !verlauf.length;
    feld("vor").disabled = verlaufGesperrt || !wiederholen.length;
    feld("menue").hidden = !!vorschau && !betrachter;
    let hinweis = "";
    if (werkzeug==="pfeil") {
        hinweis = "Startform anklicken";
        if (quelle) hinweis = "Zielform anklicken";
    } else if (auswahl) hinweis = "Doppelklick: Text · Umschalt + Klick: Mehrfachauswahl";
    if (anzahl) hinweis = `${anzahl} Konflikte · Rot markiert`;
    if (bildschirm) hinweis = "Klick: Nachfolger ein-/ausklappen · Ziehen: Ansicht verschieben";
    if (betrachter) hinweis = "Links/rechts: Geschwister · Oben: Elternknoten · Unten: erstes Kind · Mittelklick: Fokus";
    if (schrittweise) hinweis = `${sichtbar.nodes.length} von ${layer.teil.nodes.length} Knoten sichtbar`;
    if (sichtbar.routed) {
        const ruecklaeufe = sichtbar.edges.filter(ruecklauf).length;
        if (ruecklaeufe===1) hinweis = "Eine Querverbindung mit Rücklauf";
        if (ruecklaeufe>1) hinweis = `${ruecklaeufe} Querverbindungen mit Rücklauf`;
    }
    if (sichtbar.bewerten) hinweis = feld(sichtbar.bewerten).labels[0].title;
    if (sichtbar.editieren) hinweis = "E: Bearbeiten · C: Kind · N: Nachbar · Entf: Ast löschen · Rechtsklick: Menü";
    if (layer.entwurf && sichtbar.editieren) hinweis = "Leerer Layer · C: erstes Kind hinzufügen · Zurück verwirft den leeren Layer";
    feld("hinweis").classList.remove("fehler");
    feld("hinweis").textContent = hinweis;
    if (layerWechsel) zeigeLayerwechsel();
}

function ausgewaehlt() {
    return [...board.nodes,...board.edges,...board.strokes].find(teil=>teil.id===auswahl);
}

function waehle(id) {
    auswahl = id;
    const gruppe = board.groups.find(g=>g.nodeIds.includes(id));
    markierung = gruppe?.nodeIds.slice() || [];
    if (!gruppe && id) markierung = [id];
    feld("aufloesen").hidden = !gruppe;
    feld("gruppenname").parentElement.hidden = !gruppe;
    feld("gruppenname").value = gruppe?.label || "";
    feld("gruppieren").hidden = true;
    const teil = ausgewaehlt();
    eigenschaftenDomElement.hidden = !teil || werkzeug!=="wahl";
    if (teil) {
        let art = "Pfeil";
        if (teil.points) art = "Strich";
        feld("art").textContent = {rect:"Rechteck",roundRect:"Rechteck",squareRect:"Rechteck",hexagon:"Sechseck",octagon:"Achteck",ellipse:"Ellipse",diamond:"Raute",text:"Freitext"}[teil.shape] || art;
        feld("text").parentElement.hidden = !!teil.points;
        feld("kennung").hidden = !teil.shape;
        if (!betrachter) bindeLayerwahl(board,!teil.from && teil,feld("editorLayer"));
        feld("logik").hidden = feld("rolle").hidden = !teil.from || teil.role==="reference";
        feld("rueckweg").hidden = feld("rolle").hidden || !istNetz(board);
        feld("rueckweg").textContent = "Als Rückkopplung";
        if (teil.role==="feedback") feld("rueckweg").textContent = "Rückkopplung lösen";
        feld("rolle").textContent = "Als Nebenpfeil";
        if (teil.role==="secondary") feld("rolle").textContent = "Als Hauptpfeil";
        feld("anmerkung").hidden = !!teil.points;
        feld("breite").hidden = feld("fuellung").hidden = !teil.shape;
        for (const name of ["text","fill","stroke","maxWidth"]) {
            if (teil[name]!==undefined) feld(name).value = teil[name];
        }
    }
    aktualisiere();
}

function bindeWerkzeuge() {
    feld("gruppieren").onclick = ()=>gruppiere(true);
    feld("aufloesen").onclick = ()=>gruppiere(false);
    for (const tasteDomElement of document.querySelectorAll("[data-werkzeug]"))
        tasteDomElement.onclick = ()=>wechsle(tasteDomElement.dataset.werkzeug);
    feld("anfang").onclick = ()=>{
        if (betrachter) return knotenaktion("anfang");
        erstelle("rect");
    };
    flaecheDomElement.onpointerdown = beginne;
    flaecheDomElement.onpointermove = ziehe;
    flaecheDomElement.onpointerup = ()=>beende(false);
    flaecheDomElement.onpointercancel = ()=>beende(true);
    feld("loeschen").onclick = loesche;
    feld("zurueck").onclick = ()=>wechsleStand(verlauf,wiederholen);
    feld("vor").onclick = ()=>wechsleStand(wiederholen,verlauf);
    window.onkeydown = taste;
    window.onkeyup = ereignis=>{
        if (ereignis.code==="Space") leertaste = false;
    };
    window.onblur = ()=>{leertaste = false;};
}

function erweitereAuswahl(id) {
    if (ausgewaehlt()?.from && board.edges.some(k=>k.id===id)) {
        if (markierung.includes(id) && id!==auswahl) markierung = markierung.filter(k=>k!==id);
        else if (!markierung.includes(id)) markierung.push(id);
        return aktualisiere();
    }
    if (!ausgewaehlt()?.shape || !board.nodes.some(box=>box.id===id)) return waehle(id);
    if (board.groups.some(g=>g.nodeIds.includes(id) || g.nodeIds.includes(auswahl))) return waehle(id);
    if (markierung.includes(id) && id!==auswahl) markierung = markierung.filter(teil=>teil!==id);
    else if (!markierung.includes(id)) markierung.push(id);
    feld("gruppieren").hidden = markierung.length<2;
    aktualisiere();
}

function markiereZurBewertung(id) {
    if (!bewertungsauswahl.delete(id)) bewertungsauswahl.add(id);
    gezeichnetesTeil(id)?.focus({preventScroll:true});
    zeigeBewertungsauswahl();
}

function loeseBewertungsauswahl() {
    if (!bewertungsauswahl.size) return;
    bewertungsauswahl.clear();
    zeigeBewertungsauswahl();
}

function zeigeBewertungsauswahl() {
    const anzeigeDomElement = feld("auswahlzahl");
    anzeigeDomElement.hidden = true;
    if (!sichtbar.bewerten) return;
    const ids = new Set(sichtbar.nodes.map(n=>n.id));
    for (const id of bewertungsauswahl) if (!ids.has(id)) bewertungsauswahl.delete(id);
    for (const knotenDomElement of feld("zeichnung").querySelectorAll("[data-knoten]"))
        knotenDomElement.setAttribute("aria-pressed",String(bewertungsauswahl.has(knotenDomElement.dataset.id)));
    anzeigeDomElement.hidden = !bewertungsauswahl.size;
    anzeigeDomElement.textContent = `${bewertungsauswahl.size} Knoten ausgewählt · Esc: aufheben`;
}

function gruppiere(bilden) {
    const vorher = structuredClone(board);
    if (bilden) board.groups.push({id:neueId(),nodeIds:markierung.slice(),label:"Gruppe"});
    else board.groups = board.groups.filter(g=>!g.nodeIds.includes(auswahl));
    waehle(auswahl);
    merke(vorher);
}

function taste(ereignis) {
    if (document.body.inert || !feld("beendet").hidden) return;
    if (ereignis.key==="Escape" && schliesseBeschreibungstipp()) return;
    if (document.querySelector("dialog[open]") || !feld("druck").hidden) return;
    if (ereignis.altKey) {
        if (betrachter && !zug && !entscheidet) waehleModusPerTaste(ereignis);
        return;
    }
    const name = ereignis.key.toLowerCase();
    const mitSteuerung = ereignis.ctrlKey || ereignis.metaKey;
    if (mitSteuerung && name==="f" && !ereignis.shiftKey && !zug) {
        ereignis.preventDefault();
        return feld("suchen").click();
    }
    if (bildschirm) {
        if (ereignis.target.closest("[popover]")) return;
        if (mitSteuerung && bearbeitbaresBoard()) return verlaufstaste(ereignis,name);
        if (betrachter && !zug && !vorschau) navigiereBaum(ereignis);
        if (!betrachter && ereignis.key==="Escape") bildschirmmodus(false);
        return;
    }
    if (vorschau || entscheidet) return;
    if (ereignis.key==="Escape") {
        ereignis.target.blur();
        beende(true);
        wechsle("wahl");
        return;
    }
    if (ereignis.target.matches("input,textarea,select") || zug) return;
    if (mitSteuerung) return verlaufstaste(ereignis,name);
    if (name===" ") {
        ereignis.preventDefault();
        leertaste = true;
    }
    if (name==="delete" || name==="backspace") loesche();
    const kuerzel = {v:"wahl",r:"rect",e:"ellipse",d:"diamond",p:"pfeil"};
    if (Object.hasOwn(kuerzel,name)) wechsle(kuerzel[name]);
}

function verlaufstaste(ereignis,name) {
    if (!["z","y"].includes(name)) return;
    ereignis.preventDefault();
    if (name==="y" || ereignis.shiftKey) wechsleStand(wiederholen,verlauf);
    else wechsleStand(verlauf,wiederholen);
}

function wechsle(neu,id) {
    quelle = undefined;
    werkzeug = neu;
    flaecheDomElement.classList.toggle("hand",neu==="hand");
    flaecheDomElement.classList.toggle("zeichnen",!["hand","wahl"].includes(neu));
    for (const tasteDomElement of document.querySelectorAll("[data-werkzeug]"))
        tasteDomElement.setAttribute("aria-pressed",String(neu===tasteDomElement.dataset.werkzeug));
    waehle(id);
}

function beginne(ereignis) {
    halteFokusfahrtAn();
    if (ereignis.target.closest("[data-ebene],[data-aktion],[data-layer]")) return;
    if (zug || entscheidet || ereignis.button>1) return;
    const {clientX,clientY,target} = ereignis;
    const id = target.closest("[data-id]")?.dataset.id;
    const hand = !!(vorschau || bildschirm) || leertaste || werkzeug==="hand" || ereignis.button===1;
    const marke = target.closest("[data-marke]")?.dataset.marke;
    if (!hand && marke && werkzeug==="wahl") {
        if (board.logicGroups?.some(g=>g.id===marke)) return oeffne("logik",marke);
        if (board.annotations?.find(a=>a.id===marke)?.footnoteId) return oeffne("noten");
        return oeffne("anmerkung",marke);
    }
    if (!hand && ["linie","stift"].includes(werkzeug)) {
        flaecheDomElement.setPointerCapture(ereignis.pointerId);
        const start = punkt(clientX,clientY);
        const strich = {id:neueId(),stroke:"#39435a",points:[start,start]};
        setzeLayer(strich,layer.id);
        // Der provisorische Strich darf die Mitgliederzahl der gespeicherten Revision nicht ändern.
        zug = {strich,vorher:board};
        board = {...board,strokes:[...board.strokes,strich]};
        return;
    }
    if (!hand && werkzeug==="wahl" && ereignis.shiftKey && id) return erweitereAuswahl(id);
    if (!hand && werkzeug==="pfeil") return verbinde(id);
    if (!hand && werkzeug!=="wahl") return erstelle(werkzeug);
    const griff = target.classList.contains("griff");
    if (!hand && !griff && !ausgewaehlt()?.points && doppelklick(id,ereignis)) {
        ereignis.preventDefault();
        bearbeite();
        return;
    }
    if (!hand) waehle(id);
    if (!hand && !griff && !ausgewaehlt()?.points) return;
    flaecheDomElement.setPointerCapture(ereignis.pointerId);
    zug = {hand,griff,clientX,clientY,ansicht:{...ansicht},vorher:structuredClone(board),box:{...ausgewaehlt()}};
    if (!betrachter) return;
    if (ereignis.button===1) {
        ereignis.preventDefault();
        zug.nurFokus = true;
        if (target.closest("[data-knoten]")) zug.knotenziel = id;
    } else if (target.closest("[data-knoten][role=button]")) {
        zug.knotenziel = id;
        zug.mehrfach = sichtbar.bewerten && (ereignis.ctrlKey || ereignis.metaKey || ereignis.shiftKey);
    } else if (!id && sichtbar.bewerten) zug.leer = true;
}

// Das Neuzeichnen der Auswahl ersetzt das ursprüngliche SVG-Klickziel.
function doppelklick(id,{clientX,clientY,timeStamp}) {
    const alt = letzterKlick;
    letzterKlick = {id,clientX,clientY,timeStamp};
    return id && id===auswahl && alt?.id===id && timeStamp-alt.timeStamp<450 &&
        Math.hypot(clientX-alt.clientX,clientY-alt.clientY)<5;
}

function ziehe(ereignis) {
    if (!zug) return;
    if (zug.strich) {
        const p = punkt(ereignis.clientX,ereignis.clientY);
        if (werkzeug==="linie") zug.strich.points[1] = p;
        else zug.strich.points.push(p);
        return aktualisiere();
    }
    const dx = ereignis.clientX-zug.clientX;
    const dy = ereignis.clientY-zug.clientY;
    if (zug.hand) {
        if ((zug.knotenziel || zug.leer) && Math.hypot(dx,dy)<4) return;
        delete zug.knotenziel;
        delete zug.leer;
        ansicht.x = zug.ansicht.x+dx;
        ansicht.y = zug.ansicht.y+dy;
        zeigeAnsicht();
        return;
    }
    const box = ausgewaehlt();
    if (box.points) {
        box.points = zug.box.points.map(p=>({x:p.x+dx/ansicht.zoom,y:p.y+dy/ansicht.zoom}));
    } else if (zug.griff) {
        box.maxWidth = textgrenze(zug.box,zug.box.width+dx/ansicht.zoom);
        feld("maxWidth").value = box.maxWidth;
        board = autoLayout(board);
    }
    aktualisiere();
}

function beende(abbruch) {
    if (!zug) return;
    const {hand,vorher,box,strich,knotenziel,nurFokus,mehrfach,leer} = zug;
    zug = undefined;
    if (!abbruch && leer) loeseBewertungsauswahl();
    if (!abbruch && knotenziel) {
        if (nurFokus) gezeichnetesTeil(knotenziel)?.focus({preventScroll:true});
        else if (mehrfach) markiereZurBewertung(knotenziel);
        else aktiviereKnoten(knotenziel);
    }
    if (hand) return verarbeiteWartendes();
    if (abbruch) {
        board = {...vorher,revision:board.revision};
        waehle(auswahl);
    } else if (strich) {
        wechsle("wahl",strich.id);
        merke(vorher);
    } else if (JSON.stringify(box)!==JSON.stringify(ausgewaehlt())) merke(vorher);
    verarbeiteWartendes();
}

function erstelle(shape) {
    schliesseAb({op:"addNode",id:neueId(),shape,text:"Aussage",layerParentId:layer.id});
}

function verbinde(id) {
    if (!board.nodes.some(box=>box.id===id) || id===quelle) return;
    if (!quelle) {
        quelle = id;
        waehle(id);
        return;
    }
    const kante = {op:"addEdge",id:neueId(),from:quelle,to:id};
    if (board.treeType==="prerequisiteTree" && board.nodes.find(n=>n.id===quelle)?.classId==="obstacle") kante.type = "line";
    schliesseAb(kante);
}

function schliesseAb(schritt) {
    const vorher = board;
    try {
        board = entwirf(board,{operations:[schritt]});
    } catch (fehler) {
        feld("hinweis").textContent = fehler.message;
        return;
    }
    wechsle("wahl",schritt.id);
    protokolliere(vorher);
    const teilDomElement = gezeichnetesTeil(schritt.id);
    if (teilDomElement) {
        const ortRect = teilDomElement.getBoundingClientRect();
        const rechts = eigenschaftenDomElement.getBoundingClientRect().left;
        if (ortRect.top<84 || ortRect.bottom>innerHeight-80 || ortRect.left<20 || ortRect.right>rechts-20)
            zeige(schritt.id);
    }
    bearbeite();
}

function bearbeite() {
    feld("text").focus();
    feld("text").select();
}

function loesche() {
    if (!auswahl) return;
    if (auswahl===layer.id || layer.eltern.has(auswahl))
        return zeigeFehler("Die Layer-Wurzel ist geschützt. Zuerst den Layer verlassen oder auflösen.");
    const vorher = board;
    board = structuredClone(board);
    entferne(board,auswahl);
    waehle();
    merke(vorher);
}

function bindeEigenschaften() {
    feld("editorLayer").onchange = ereignis=>{
        const id = auswahl;
        const layerParentId = ereignis.target.value || null;
        try {
            anwenden([{op:"update",id,layerParentId}]);
            zeige(id);
        } catch (fehler) {
            waehle(id);
            zeigeFehler(fehler.message);
        }
    };
    for (const eingabeDomElement of eigenschaftenDomElement.querySelectorAll("input,textarea")) {
        let begonnen = false;
        eingabeDomElement.onblur = ()=>{
            begonnen = false;
            if (!eingabeDomElement.validity.valid || (eingabeDomElement.type==="number" && !eingabeDomElement.value))
                waehle(auswahl);
        };
        eingabeDomElement.oninput = ()=>{
            if (!eingabeDomElement.validity.valid) return;
            let wert = eingabeDomElement.value;
            if (eingabeDomElement.type==="number") {
                if (!wert) return;
                wert = Number(wert);
            }
            const vorher = structuredClone(board);
            if (eingabeDomElement.id==="gruppenname") board.groups.find(g=>g.nodeIds.includes(auswahl)).label = wert;
            else ausgewaehlt()[eingabeDomElement.id] = wert;
            merke(vorher,begonnen);
            begonnen = true;
        };
    }
}

function merke(vorher,fortsetzung=false) {
    try {
        board = autoLayout(board);
    } catch (fehler) {
        board = vorher;
        waehle(auswahl);
        feld("hinweis").textContent = fehler.message;
        return;
    }
    protokolliere(vorher,{fortsetzung});
}

function protokolliere(vorher,{fortsetzung=false,fokus}={}) {
    if (!fortsetzung) merkeStand(verlauf,vorher,fokus);
    wiederholen.length = 0;
    geaendert();
}

function merkeStand(liste,board,fokus) {
    liste.push({board,fokus,bytes:groesse(board)});
    let bytes = liste.reduce((summe,e)=>summe+e.bytes,0);
    while (liste.length>1 && (liste.length>100 || bytes>32*1024*1024)) bytes -= liste.shift().bytes;
}

function wechsleStand(von,nach) {
    if (!von.length) return;
    const {board:gespeichert,fokus} = von.pop();
    merkeStand(nach,board,fokus);
    board = {...gespeichert,revision:board.revision};
    if (sichtbar.editieren) {
        geaendert();
        if (von===verlauf) return zentriereEdit(fokus?.vorher);
        return zentriereEdit(fokus?.nachher);
    }
    wechsle("wahl");
    geaendert();
}

function geaendert() {
    stand++;
    aktualisiere();
    feld("status").textContent = "Ungespeichert";
    clearTimeout(timer);
    timer = setTimeout(speichere,220);
}

function speichere() {
    if (schreiben || stand===gesichert) return schreiben;
    if (zug) {
        timer = setTimeout(speichere,150);
        return;
    }
    schreiben = schreibeStand().finally(()=>{
        schreiben = undefined;
        verarbeiteWartendes();
    });
    return schreiben;
}

async function schreibeStand() {
    const nummer = stand;
    feld("status").textContent = "Speichert …";
    try {
        const datenstand = baumdaten(board);
        // Wiederholen einer bestätigten Löschung überträgt die Zuordnungen der aktuellen Revision.
        const entfernt = geloeschteTags(gespeichert,board);
        if (entfernt.length) datenstand.confirmTagRemovals = entfernt.map(({id,usageCount})=>({id,usageCount}));
        // Mehrere schnelle Rückgängig-Schritte können Wurzel und erstes Mitglied zusammen entfernen.
        const layer = geloeschteLayer(gespeichert,board);
        if (layer.length) datenstand.confirmLayerRemovals = layer;
        const antwort = await fetch("/api/board",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify(datenstand)});
        const daten = await antwort.json();
        if (!antwort.ok) throw Error(daten.error);
        board.revision = daten.revision;
        gespeichert = daten;
        gesichert = nummer;
        feld("fehler").hidden = true;
        if (stand===gesichert) feld("status").textContent = "Gespeichert";
        else timer = setTimeout(speichere,100);
        return true;
    } catch (fehler) {
        feld("status").textContent = "Nicht gespeichert";
        feld("fehler").hidden = false;
        feld("fehler").querySelector("span").textContent = fehler.message;
        return false;
    }
}

// Erst nach bestätigtem Schreiben schließen: 409, Größenlimit und Dateifehler lassen den Entwurf offen.
async function speichereDialog(grundlage,operations,fokus) {
    if (entscheidet || zug || vorschau || grundlage!==board) throw Error("Board geändert. Dialog neu öffnen.");
    entwirf(board,{operations});
    while (schreiben || stand!==gesichert) {
        clearTimeout(timer);
        if (!await speichere()) throw Error("Vorherige Änderung konnte nicht gespeichert werden.");
    }
    if (grundlage!==board || vorschau) throw Error("Board geändert. Dialog neu öffnen.");
    entscheidet = true;
    feld("status").textContent = "Speichert …";
    try {
        const body = JSON.stringify({baseRevision:board.revision,operations});
        const antwort = await fetch("/api/changes",{method:"POST",headers:{"Content-Type":"application/json"},body});
        const daten = await antwort.json();
        if (!antwort.ok) throw Error(antwort.status===409 ? "Board geändert. "+daten.error : daten.error);
        merkeStand(verlauf,board,fokus);
        wiederholen.length = 0;
        board = gespeichert = daten;
        if (betrachter && !sichtbar.editieren) feld("edit").click();
        else aktualisiere();
    } finally {
        entscheidet = false;
        feld("status").textContent = "Gespeichert";
        verarbeiteWartendes();
    }
}

async function sichereStand() {
    if (zug || entscheidet || document.querySelector("#knotenDialog[open],#tagDialog[open],#tagLoeschen[open],#dialog[open],#ebenen[open],#bewertung[open]")) return false;
    if (feld("knotensuche").open && !feld("suchbezug").hidden) return false;
    if (bewertungsspeicherung && !await bewertungsspeicherung) return false;
    if (!feld("notenFehler").hidden) return false;
    // Eine weitere Eingabe während eines PUT hat bereits einen neueren Stand erzeugt.
    while (schreiben || stand!==gesichert) {
        clearTimeout(timer);
        if (!await speichere()) return false;
    }
    return true;
}

function bindeZusammenarbeit(lokal) {
    const strom = new EventSource("/api/events?browser");
    bindeBeenden(strom,lokal,sichereStand);
    strom.onmessage = ereignis=>{
        wartend = JSON.parse(ereignis.data);
        verarbeiteWartendes();
    };
    strom.onopen = ()=>{feld("verbindung").hidden = true;};
    strom.onerror = ()=>{feld("verbindung").hidden = false;};
    feld("adresse").onclick = ()=>kopiereAdresse(feld("adresse"),location.origin+"/api");
    feld("annehmen").onclick = ()=>entscheide("apply");
    feld("verwerfen").onclick = ()=>entscheide("discard");
    feld("laden").onclick = ()=>entscheide("reload");
}

function verarbeiteWartendes() {
    if (!wartend || schreiben || entscheidet || zug || stand!==gesichert) return;
    const {board:neu,preview} = wartend;
    wartend = undefined;
    if (neu.revision<board.revision) return;
    const geaendert = neu.revision>board.revision;
    if (!geaendert && !preview && !vorschau) return;
    const warLeer = !board.nodes.length;
    if (geaendert) {
        verlauf.length = wiederholen.length = 0;
        if (!betrachter && neu.revision===board.revision+1) merkeStand(verlauf,board);
        board = gespeichert = neu;
        if (feld("knotenDialog").open) feld("knotenFehler").textContent = "Board geändert. Entwurf vor dem erneuten Öffnen sichern.";
    }
    zeigeVorschau(board,preview,vorschau);
    vorschau = preview;
    if (!preview && layerVorVorschau) {
        if (!geaendert) {
            const {id,entwurf,stand,verlauf} = layerVorVorschau;
            layerStaende.set(id,stand);
            layerVerlauf.splice(0,layerVerlauf.length,...verlauf);
            ladeLayer(id,entwurf);
        }
        layerVorVorschau = undefined;
    }
    document.querySelector("nav").inert = !!preview || !!bildschirm;
    wechsle("wahl");
    if (warLeer) startansicht();
}

function markiereVorschlag(teilDomElement,id,sichtbar) {
    const alt = [...board.nodes,...board.edges,...board.strokes].find(teil=>teil.id===id);
    const neu = [...sichtbar.nodes,...sichtbar.edges,...sichtbar.strokes].find(teil=>teil.id===id);
    teilDomElement.classList.toggle("vorschlag",JSON.stringify(alt)!==JSON.stringify(neu));
}

async function entscheide(mode) {
    if (entscheidet || schreiben) return;
    let url = "/api/changes";
    if (mode==="reload") {
        if (!confirm("Lokalen Entwurf verwerfen und Datei neu laden?")) return;
        clearTimeout(timer);
        url = "/api/reload";
    }
    entscheidet = true;
    try {
        const body = JSON.stringify({mode,baseRevision:board.revision,previewId:vorschau?.previewId});
        const antwort = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body});
        const daten = await antwort.json();
        if (!antwort.ok) throw Error(daten.error);
        if (mode==="reload") {
            board = gespeichert = daten;
            gesichert = stand;
            verlauf.length = wiederholen.length = 0;
            vorschau = null;
            document.querySelector("nav").inert = false;
            feld("status").textContent = "Gespeichert";
            wechsle("wahl");
            einpassen();
        } else if (!wartend) {
            let neu = board;
            if (mode==="apply") neu = daten;
            wartend = {board:neu,preview:null};
        }
        feld("fehler").hidden = true;
    } catch (fehler) {
        feld("fehler").hidden = false;
        feld("fehler").querySelector("span").textContent = fehler.message;
    } finally {
        entscheidet = false;
        verarbeiteWartendes();
    }
}

function sichereKopie() {
    const linkDomElement = document.createElement("a");
    linkDomElement.href = URL.createObjectURL(new Blob([JSON.stringify(baumdaten(board),null,2)],{type:"application/json"}));
    linkDomElement.download = "Treeboard-Kopie.json";
    linkDomElement.click();
    setTimeout(()=>URL.revokeObjectURL(linkDomElement.href),1000);
}

function zeigeNachbarn(id) {
    const rollen = new Map([[id,"fokus"]]);
    for (const k of sichtbar.edges) {
        if (k.to===id) {
            rollen.set(k.id,"nachfolger");
            rollen.set(k.from,"nachfolger");
        }
        if (k.from===id) {
            rollen.set(k.id,"vorgaenger");
            rollen.set(k.to,"vorgaenger");
        }
    }
    for (const teilDomElement of feld("zeichnung").querySelectorAll("[data-knoten],[data-kante],[data-bruecke]")) {
        const rolle = rollen.get(teilDomElement.dataset.id || teilDomElement.dataset.bruecke);
        if (rolle) teilDomElement.classList.add(rolle);
    }
}

function navigiereBaum(ereignis) {
    if (ereignis.ctrlKey || ereignis.metaKey || ereignis.shiftKey || ereignis.isComposing) return;
    if (ereignis.target.closest("input:not([type=checkbox]),textarea,select,[contenteditable]")) return;
    if (ereignis.key==="Escape") return loeseBewertungsauswahl();
    const bewertung = direktbewertung(sichtbar.bewerten,ereignis.key);
    if (bewertung) return bewerteDirekt(ereignis,bewertung);
    if (!["ArrowLeft","ArrowRight","ArrowUp","ArrowDown","Home","End"].includes(ereignis.key)) return;
    ereignis.preventDefault();
    const id = ereignis.target.closest("[data-knoten]")?.dataset.id;
    geheImBaum(id,ereignis.key);
}

function geheImBaum(id,taste) {
    const start = id || navigation.start;
    if (taste==="ArrowDown" && eingeklappt.has(start)) {
        // Erst nach der Neuanordnung steht fest, welches Kind ganz links liegt.
        eingeklappt.delete(start);
        if (!eingeklappt.size) schrittweise = false;
        aktualisiere();
    }
    const ziel = navigation.gehe(start,taste);
    if (ziel) gezeichnetesTeil(ziel)?.focus({preventScroll:true});
    return ziel;
}

function direktbewertung(modus,taste) {
    if (modus==="pruefmodus" && /^[0-3]$/.test(taste))
        return {status:{0:"unchecked",1:"checked",2:"discuss",3:"unchecked"}[taste]};
    if (modus!=="lagebild" || !/^[0-6]$/.test(taste)) return;
    if (taste==="0") return {value:undefined};
    return {value:Number(taste)};
}

function bewerteDirekt(ereignis,bewertung) {
    const ids = bewertungsziele(ereignis.target);
    if (!ids.length) return;
    ereignis.preventDefault();
    if (ereignis.repeat) return;
    offeneBewertungen.push({ids,bewertung});
    if (!bewertungsspeicherung) bewertungsspeicherung = speichereDirekt().finally(()=>{bewertungsspeicherung = undefined;});
}

function bewertungsziele(zielDomElement) {
    if (bewertungsauswahl.size) return [...bewertungsauswahl];
    if (zielDomElement.matches("#zeichnung [data-knoten]:focus")) return [zielDomElement.dataset.id];
    if (document.querySelector(":popover-open")) return [];
    const unterMausDomElement = feld("zeichnung").querySelector(`[data-knoten]:hover,[data-ebene="${sichtbar.bewerten}"]:hover`);
    if (!unterMausDomElement) return [];
    return [unterMausDomElement.dataset.id || unterMausDomElement.dataset.ziel];
}

async function speichereDirekt() {
    const fehlerDomElement = feld("notenFehler");
    fehlerDomElement.hidden = true;
    // Folgeeingaben brauchen die bestätigte Revision.
    let grundlage = board;
    try {
        while (offeneBewertungen.length) {
            const {ids,bewertung} = offeneBewertungen[0];
            grundlage = await speichereBewertung(grundlage,ids,bewertung);
            offeneBewertungen.shift();
            uebernimmBewertung(grundlage);
        }
        return true;
    } catch (fehler) {
        const ausstehend = offeneBewertungen.map(({ids,bewertung})=>
            `${ids.join(", ")}: ${bewertung.status || bewertung.value || "zurücksetzen"}`).join(" · ");
        fehlerDomElement.textContent = `Nicht gespeichert (${ausstehend}): ${fehler.message}`;
        fehlerDomElement.hidden = false;
        offeneBewertungen.length = 0;
        return false;
    }
}

async function oeffneBewertung(id) {
    if (bewertungsspeicherung) {
        await bewertungsspeicherung;
        if (!sichtbar.bewerten || document.activeElement.dataset.id!==id) return;
    }
    waehleBewertung(id);
}

function weiterNachBewertung(id,richtung,gespeichert) {
    if (gespeichert) {
        feld("notenFehler").hidden = true;
        uebernimmBewertung(gespeichert);
    }
    if (!sichtbar.bewerten || !board.nodes.some(n=>n.id===id)) return;
    // Das verzögerte close-Ereignis nach Esc darf einem inzwischen gewählten Knoten nicht den Fokus nehmen.
    const fokus = document.activeElement.closest("[data-knoten]")?.dataset.id;
    if (!richtung && !gespeichert && fokus && fokus!==id) return;
    const weiter = geheImBaum(id,richtung);
    if (richtung && weiter && weiter!==id) waehleBewertung(weiter);
}

function uebernimmBewertung(gespeichert) {
    // Die HTTP-Antwort kann vor dem Live-Update eintreffen.
    if (gespeichert.revision<=board.revision || wartend?.board.revision>=gespeichert.revision) return;
    wartend = {board:gespeichert,preview:null};
    verarbeiteWartendes();
}

function bindeAnsicht() {
    feld("zeichnung").addEventListener("keydown",ereignis=>{
        if (ereignis.key!=="Enter" && ereignis.key!==" ") return;
        const knotenDomElement = ereignis.target.closest("[data-knoten][role=button]");
        if (!knotenDomElement || ereignis.repeat) return;
        ereignis.preventDefault();
        aktiviereKnoten(knotenDomElement.dataset.id);
    });
    feld("zeichnung").addEventListener("pointerover",ereignis=>{
        if (zug) return;
        const knotenDomElement = ereignis.target.closest("[data-knoten]");
        if (knotenDomElement) return zeigeNachbarn(knotenDomElement.dataset.id);
        const kanteDomElement = ereignis.target.closest("[data-kante]");
        if (!kanteDomElement) return;
        const quelle = vorschau?.board || board;
        const kante = quelle.edges.find(k=>k.id===kanteDomElement.dataset.id);
        for (const teilDomElement of feld("zeichnung").querySelectorAll("[data-id]")) {
            if ([kante.from,kante.to,kante.id].includes(teilDomElement.dataset.id))
                teilDomElement.classList.add("verfolgt");
        }
    });
    feld("zeichnung").addEventListener("pointerout",ereignis=>{
        for (const teilDomElement of feld("zeichnung").querySelectorAll(".verfolgt,.vorgaenger,.nachfolger,.fokus"))
            teilDomElement.classList.remove("verfolgt","vorgaenger","nachfolger","fokus");
    });
    feld("passen").onclick = einpassen;
    feld("kleiner").onclick = ()=>zoome(ansicht.zoom/1.2);
    feld("groesser").onclick = ()=>zoome(ansicht.zoom*1.2);
    feld("zoom").onclick = ()=>zoome(1);
    flaecheDomElement.addEventListener("wheel",ereignis=>{
        ereignis.preventDefault();
        halteFokusfahrtAn();
        if (bildschirm && !ereignis.ctrlKey) {
            ansicht.x -= ereignis.deltaX;
            ansicht.y -= ereignis.deltaY;
            return zeigeAnsicht();
        }
        zoome(ansicht.zoom*Math.exp(-ereignis.deltaY*.001),ereignis.clientX,ereignis.clientY);
    },{passive:false});
}

function punkt(x,y) {
    return {x:(x-ansicht.x)/ansicht.zoom,y:(y-ansicht.y)/ansicht.zoom};
}

function zoome(zoom,x=innerWidth/2,y=innerHeight/2) {
    const ort = punkt(x,y);
    ansicht.zoom = Math.max(.01,Math.min(6,zoom));
    ansicht.x = x-ort.x*ansicht.zoom;
    ansicht.y = y-ort.y*ansicht.zoom;
    zeigeAnsicht();
}

function einpassen() {
    if (!(vorschau?.board || board).nodes.length && !board.strokes.length) return;
    waehle();
    passeZeichnungEin();
}

function passeZeichnungEin() {
    const {x,y,width,height} = feld("zeichnung").getBBox();
    if (!width && !height) return;
    ansicht.zoom = Math.min(1,(innerWidth-80)/width,Math.max(40,innerHeight-320)/height);
    ansicht.x = innerWidth/2-(x+width/2)*ansicht.zoom;
    ansicht.y = innerHeight/2-(y+height/2)*ansicht.zoom;
    zeigeAnsicht();
}

function halteFokusfahrtAn() {
    if (!flaecheDomElement.classList.contains("fokusfahrt")) return;
    const zeichnungDomElement = feld("zeichnung");
    if (!zeichnungDomElement.getAnimations().length) return;
    // Die Maus übernimmt den sichtbaren Zwischenstand, während ansicht bereits das Ziel enthält.
    const {a,e,f} = zeichnungDomElement.getCTM();
    Object.assign(ansicht,{x:e,y:f,zoom:a});
    zeigeAnsicht();
}

function zeigeAnsicht({fokusfahrt=false}={}) {
    schliesseBeschreibungstipp();
    const {x,y,zoom} = ansicht;
    const transformation = `translate(${x} ${y}) scale(${zoom})`;
    flaecheDomElement.classList.toggle("fokusfahrt",fokusfahrt);
    feld("zeichnung").setAttribute("transform",transformation);
    feld("raster").setAttribute("patternTransform",transformation);
    feld("zoom").textContent = Math.round(zoom*100)+" %";
    minimap.zeigeAusschnitt();
}

starte().catch(fehler=>{feld("status").textContent = fehler.message;});
