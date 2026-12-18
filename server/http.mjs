"use strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {readFileSync} from "node:fs";
import {begutachte} from "../layout/review.mjs";
import {masse} from "../layout/schrift.mjs";
import {sitzung} from "./sitzung.mjs";
import {lanFreigabe} from "./lan.mjs";
import {validiere} from "./datei.mjs";
import {mitWegen} from "../layout/wege.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {vorlagen} from "../board/vorlagen.mjs";
import {aktivesProfil} from "../board/profile.mjs";
import {pruefkontext} from "../board/ebenen.mjs";
import {einstieg,openapi} from "./openapi.mjs";
import {maxAnfrage} from "../board/grenzen.mjs";
import {tagTreffer,verwendung} from "../board/tags.mjs";
import {findeKnoten} from "../board/klassen.mjs";
import {layerAnsicht} from "../board/dokument.mjs";

const projekt = new URL("../",import.meta.url);

export const routen = {
    "GET /api":()=>einstieg,
    "GET /api/":()=>einstieg,
    "GET /api/openapi.json":()=>openapi,
    "GET /api/docs":({antwort})=>dateiSenden(antwort,"Dokumentation/API.md","text/plain"),
    "GET /api/lan":({lan})=>lan.status(),
    "GET /api/board":({datei,antwort,lokal,query})=>{
        if (query.has("label")) return datei.lesen().nodes.filter(box=>box.label===query.get("label"));
        if (lokal) antwort.setHeader("X-Board-Local","true");
        antwort.setHeader("X-Board-Name",encodeURIComponent(datei.name));
        antwort.setHeader("X-Board-Access","write");
        return datei.lesen();
    },
    "GET /api/checks":({datei,query})=>pruefkontext(datei.lesen(),query.get("status")),
    "GET /api/tags":({datei})=>{
        const board = datei.lesen();
        return {revision:board.revision,tags:verwendung(board)};
    },
    "GET /api/nodes":({datei,query})=>{
        const board = datei.lesen();
        const ids = query.getAll("tagId");
        const bekannt = new Set(board.tags?.map(tag=>tag.id));
        if (new Set(ids).size!==ids.length || ids.some(id=>!bekannt.has(id))) throw Error("Unbekannte oder doppelte Tag-ID.");
        const knoten = tagTreffer(board.nodes,ids,query.get("operator") ?? "and");
        const q = query.get("q")?.trim();
        return {revision:board.revision,nodes:q?findeKnoten(knoten,q):knoten};
    },
    "GET /api/templates":()=>vorlagen(),
    "GET /api/rules":({datei})=>aktivesProfil(datei.lesen()),
    "GET /api/events":({datei,antwort,query})=>datei.verbinde(antwort,query.has("browser")),
    "PUT /api/board":({datei},daten)=>datei.speichern(daten),
    "POST /api/review":(_,daten)=>bericht(daten),
    "POST /api/changes":({datei},daten)=>datei.aendern(daten),
    "POST /api/reload":({datei})=>datei.neuLaden(),
    "POST /api/print-layout":({datei},daten)=>{
        const {teil,raender} = layerAnsicht(datei.lesen(),daten.layerParentId);
        return drucklayout({...teil,seitenraender:raender},daten);
    },
    "PUT /api/lan":async ({lan,antwort},daten)=>{
        if (daten?.address===null) lan.beende(antwort);
        else await lan.starte(daten?.address);
        return lan.status();
    },
    "POST /api/shutdown/ready":({datei},daten)=>{
        datei.quittiere(daten);
        return {};
    },
    "POST /api/shutdown":async ({datei,lan,server,antwort})=>{
        await datei.abschliessen(()=>{
            lan.beende(antwort);
            server.close();
            antwort.once("close",()=>server.closeAllConnections());
        });
        return {revision:datei.lesen().revision};
    }
};

export async function starte(datei,port=0,lanAdresse) {
    const gemeinsam = sitzung(datei);
    const server = createServer(empfange);
    server.listen(port,"127.0.0.1");
    await once(server,"listening");
    const lokalerPort = server.address().port;
    const lan = lanFreigabe(lokalerPort,empfange);
    if (lanAdresse!==undefined) {
        try {
            await lan.starte(lanAdresse);
        } catch (fehler) {
            server.close();
            server.closeAllConnections();
            throw fehler;
        }
    }
    return `http://127.0.0.1:${lokalerPort}`;

    async function empfange(anfrage,antwort) {
        try {
            await beantworte(anfrage,antwort,{datei:gemeinsam,lan,server});
        } catch (fehler) {
            let status = fehler.status || 400;
            let error = fehler.message;
            if (fehler.syscall) {
                status = 500;
                error = `Dateizugriff fehlgeschlagen (${fehler.code}).`;
            }
            sende(antwort,status,{error,revision:datei.lesen().revision,issues:fehler.issues});
        }
    }
}

async function beantworte(anfrage,antwort,dienst) {
    const {method,url,headers,socket} = anfrage;
    const host = `${socket.localAddress}:${socket.localPort}`;
    const lokal = socket.localAddress==="127.0.0.1" && socket.remoteAddress==="127.0.0.1";
    antwort.setHeader("Cache-Control","no-store");
    antwort.setHeader("Content-Security-Policy","default-src 'self'; frame-ancestors 'none'; object-src 'none'");
    antwort.setHeader("Cross-Origin-Resource-Policy","same-origin");
    antwort.setHeader("X-Content-Type-Options","nosniff");
    if (headers.host!==host || (headers.origin && headers.origin!==`http://${host}`))
        return sende(antwort,403,{error:"Unzulässiger Host oder Ursprung."});
    const lesen = method==="GET" || method==="HEAD";
    const [pfad,suche] = url.split(/\?(.*)/s);
    if (pfad==="/api/shutdown" && !lokal) return sende(antwort,403,{error:"Beenden ist nur lokal möglich."});
    const route = routen[`${lesen?"GET":method} ${pfad}`];
    if (!route && lesen) return liefere(pfad,antwort);
    if (!route) return sende(antwort,404,{error:"Unbekannte Operation."});
    if (!lesen && headers["content-type"]?.split(";")[0]!=="application/json")
        return sende(antwort,415,{error:"JSON erwartet."});
    const daten = lesen ? undefined : await liesJson(anfrage);
    const ergebnis = await route({...dienst,antwort,lokal,query:new URLSearchParams(suche)},daten);
    if (!antwort.headersSent) sende(antwort,200,ergebnis);
}

function bericht(daten) {
    if (daten.version===undefined) return begutachte(daten);
    const bild = validiere(daten);
    return begutachte({...bild,search:daten.search},mitWegen);
}

function liefere(url,antwort) {
    if (url==="/markdown-it.min.js") {
        try {
            return dateiSenden(antwort,import.meta.resolve("markdown-it/dist/markdown-it.min.js"),"text/javascript");
        } catch (fehler) {
            if (!["ERR_MODULE_NOT_FOUND","ENOENT"].includes(fehler.code)) throw fehler;
            return sende(antwort,503,{error:"markdown-it fehlt. Im Projektordner npm ci ausführen und Treeboard neu starten."});
        }
    }
    if (url==="/schrift.mjs" || url==="/layout/schrift.mjs") {
        antwort.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8"});
        antwort.end(`export const masse = ${JSON.stringify(masse)};`);
        return;
    }
    const dateien = new Map([
        ["/",["ui/index.html","text/html"]],
        ["/board.css",["ui/board.css","text/css"]],
        ["/favicon.ico",["ui/favicon.svg","image/svg+xml"]],
        ["/board.mjs",["ui/board.mjs","text/javascript"]],
        ["/edit.mjs",["ui/edit.mjs","text/javascript"]],
        ["/layer.mjs",["ui/layer.mjs","text/javascript"]],
        ["/markdown.mjs",["ui/markdown.mjs","text/javascript"]],
        ["/tags.mjs",["ui/tags.mjs","text/javascript"]],
        ["/vorschau.mjs",["ui/vorschau.mjs","text/javascript"]],
        ["/minimap.mjs",["ui/minimap.mjs","text/javascript"]],
        ["/browser.mjs",["ui/browser.mjs","text/javascript"]],
        ["/ebenen.mjs",["board/ebenen.mjs","text/javascript"]],
        ["/panel.mjs",["ui/panel.mjs","text/javascript"]],
        ["/freigabe.mjs",["ui/freigabe.mjs","text/javascript"]],
        ["/beenden.mjs",["ui/beenden.mjs","text/javascript"]],
        ["/gruppen.mjs",["board/gruppen.mjs","text/javascript"]],
        ["/zusaetze.mjs",["board/zusaetze.mjs","text/javascript"]],
        ["/marken.mjs",["layout/marken.mjs","text/javascript"]],
        ["/baum.mjs",["layout/baum.mjs","text/javascript"]],
        ["/netz.mjs",["layout/netz.mjs","text/javascript"]],
        ["/werkzeuge.mjs",["ui/werkzeuge.mjs","text/javascript"]],
        ["/druck.mjs",["ui/druck.mjs","text/javascript"]],
        ["/platz.mjs",["layout/platz.mjs","text/javascript"]],
        ["/zeichnung.mjs",["ui/zeichnung.mjs","text/javascript"]],
        ["/text.mjs",["layout/text.mjs","text/javascript"]],
        ["/schrift.ttf",["node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf","font/ttf"]],
        ["/review.mjs",["layout/review.mjs","text/javascript"]],
        ["/wege.mjs",["layout/wege.mjs","text/javascript"]]
    ]);
    for (const name of ["board/ast","board/dokument","board/grenzen","board/layer","board/tags","board/profile","layout/netz","board/vorlagen","board/klassen","board/operationen","board/gruppen","board/zusaetze","board/ebenen",
        "layout/baum","layout/platz","layout/review","layout/marken","layout/text","layout/wege","layout/druck"])
        dateien.set(`/${name}.mjs`,[`${name}.mjs`,"text/javascript"]);
    if (!dateien.has(url)) return sende(antwort,404,{error:"Nicht gefunden."});
    dateiSenden(antwort,...dateien.get(url));
}

function dateiSenden(antwort,pfad,typ) {
    const inhalt = readFileSync(new URL(pfad,projekt));
    antwort.writeHead(200,{"Content-Type":typ+"; charset=utf-8"});
    antwort.end(inhalt);
}

async function liesJson(anfrage) {
    const teile = [];
    let groesse = 0;
    for await (const teil of anfrage.iterator({destroyOnReturn:false})) {
        groesse += teil.length;
        if (groesse>maxAnfrage) {
            anfrage.resume();
            throw Object.assign(Error("Maximal 10 MiB pro Anfrage."),{status:413});
        }
        teile.push(teil);
    }
    return JSON.parse(Buffer.concat(teile).toString("utf8"));
}

function sende(antwort,status,inhalt) {
    antwort.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});
    antwort.end(JSON.stringify(inhalt));
}
