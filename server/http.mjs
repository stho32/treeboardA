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
    if (url==="/api/shutdown" && !lokal) return sende(antwort,403,{error:"Beenden ist nur lokal möglich."});
    if (method==="GET" || method==="HEAD") {
        if (url==="/api/lan") return sende(antwort,200,dienst.lan.status());
        if (lokal && url==="/api/board") antwort.setHeader("X-Board-Local","true");
        return liefere(url,antwort,dienst.datei);
    }
    return bearbeite(anfrage,antwort,dienst);
}

async function bearbeite(anfrage,antwort,{datei,lan,server}) {
    const {method,url,headers} = anfrage;
    const freigeben = method==="PUT" && url==="/api/lan";
    const speichern = method==="PUT" && url==="/api/board";
    const pruefen = method==="POST" && url==="/api/review";
    const aendern = method==="POST" && url==="/api/changes";
    const laden = method==="POST" && url==="/api/reload";
    const drucken = method==="POST" && url==="/api/print-layout";
    const beenden = method==="POST" && url==="/api/shutdown";
    const quittieren = method==="POST" && url==="/api/shutdown/ready";
    if (!freigeben && !speichern && !pruefen && !aendern && !laden && !drucken && !beenden && !quittieren)
        return sende(antwort,404,{error:"Unbekannte Operation."});
    if (headers["content-type"]?.split(";")[0]!=="application/json")
        return sende(antwort,415,{error:"JSON erwartet."});
    const daten = await liesJson(anfrage);
    if (quittieren) {
        datei.quittiere(daten);
        return sende(antwort,200,{});
    }
    if (beenden) {
        await datei.abschliessen(()=>{
            lan.beende(antwort);
            server.close();
            antwort.once("close",()=>server.closeAllConnections());
        });
        return sende(antwort,200,{revision:datei.lesen().revision});
    }
    if (freigeben) {
        if (daten?.address===null) lan.beende(antwort);
        else await lan.starte(daten?.address);
        return sende(antwort,200,lan.status());
    }
    if (drucken) return sende(antwort,200,drucklayout(datei.lesen(),daten));
    if (pruefen) return sende(antwort,200,bericht(daten));
    if (aendern) return sende(antwort,200,datei.aendern(daten));
    if (laden) return sende(antwort,200,datei.neuLaden());
    sende(antwort,200,datei.speichern(daten));
}

function bericht(daten) {
    if (daten.version===undefined) return begutachte(daten);
    const bild = validiere(daten);
    return begutachte({...bild,search:daten.search},mitWegen);
}

function liefere(url,antwort,datei) {
    if (url==="/api/checks" || url.startsWith("/api/checks?")) {
        const status = new URL(url,"http://localhost").searchParams.get("status");
        return sende(antwort,200,pruefkontext(datei.lesen(),status));
    }
    if (url==="/api/templates") return sende(antwort,200,vorlagen());
    if (url==="/api/rules") return sende(antwort,200,aktivesProfil(datei.lesen()));
    if (url.startsWith("/api/board?label=")) {
        const label = new URL(url,"http://localhost").searchParams.get("label");
        return sende(antwort,200,datei.lesen().nodes.filter(box=>box.label===label));
    }
    if (url==="/api/events" || url==="/api/events?browser") return datei.verbinde(antwort,url==="/api/events?browser");
    if (url==="/schrift.mjs" || url==="/layout/schrift.mjs") {
        antwort.writeHead(200,{"Content-Type":"text/javascript; charset=utf-8"});
        antwort.end(`export const masse = ${JSON.stringify(masse)};`);
        return;
    }
    if (url==="/api/board") {
        antwort.setHeader("X-Board-Name",encodeURIComponent(datei.name));
        antwort.setHeader("X-Board-Access","write");
        return sende(antwort,200,datei.lesen());
    }
    const dateien = new Map([
        ["/",["ui/index.html","text/html"]],
        ["/board.css",["ui/board.css","text/css"]],
        ["/favicon.ico",["ui/favicon.svg","image/svg+xml"]],
        ["/board.mjs",["ui/board.mjs","text/javascript"]],
        ["/edit.mjs",["ui/edit.mjs","text/javascript"]],
        ["/minimap.mjs",["ui/minimap.mjs","text/javascript"]],
        ["/browser.mjs",["ui/browser.mjs","text/javascript"]],
        ["/ebenen.mjs",["board/ebenen.mjs","text/javascript"]],
        ["/panel.mjs",["ui/panel.mjs","text/javascript"]],
        ["/freigabe.mjs",["ui/freigabe.mjs","text/javascript"]],
        ["/beenden.mjs",["ui/beenden.mjs","text/javascript"]],
        ["/api/docs",["Dokumentation/API.md","text/plain"]],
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
    for (const name of ["board/ast","board/dokument","board/profile","layout/netz","board/vorlagen","board/klassen","board/operationen","board/gruppen","board/zusaetze","board/ebenen",
        "layout/baum","layout/platz","layout/review","layout/marken","layout/text","layout/wege","layout/druck"])
        dateien.set(`/${name}.mjs`,[`${name}.mjs`,"text/javascript"]);
    if (!dateien.has(url)) return sende(antwort,404,{error:"Nicht gefunden."});
    const [pfad,typ] = dateien.get(url);
    const inhalt = readFileSync(new URL("../"+pfad,import.meta.url));
    antwort.writeHead(200,{"Content-Type":typ+"; charset=utf-8"});
    antwort.end(inhalt);
}

async function liesJson(anfrage) {
    const teile = [];
    let groesse = 0;
    for await (const teil of anfrage) {
        groesse += teil.length;
        if (groesse>2_000_000) throw Object.assign(Error("Maximal 2 MB."),{status:413});
        teile.push(teil);
    }
    return JSON.parse(Buffer.concat(teile).toString("utf8"));
}

function sende(antwort,status,inhalt) {
    antwort.writeHead(status,{"Content-Type":"application/json; charset=utf-8"});
    antwort.end(JSON.stringify(inhalt));
}
