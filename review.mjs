"use strict";
import {createServer} from "node:http";
import {readFileSync} from "node:fs";
import {begutachte} from "./layout/review.mjs";

const dateien = new Map([
    ["/",["Zielbaum.html","text/html"]],
    ["/Zielbaum.js",["Zielbaum.js","text/javascript"]],
    ["/Softwarequalitaet.daten.js",["Softwarequalitaet.daten.js","text/javascript"]]
]);
const server = createServer(beantworte);
const port = Number(process.argv[2] || 0);
server.listen(port,"127.0.0.1",()=>console.log(`http://127.0.0.1:${server.address().port}`));

async function beantworte(anfrage,antwort) {
    const host = `127.0.0.1:${server.address().port}`;
    if (anfrage.headers.host !== host || (anfrage.headers.origin && anfrage.headers.origin !== `http://${host}`))
        return sende(antwort,403,{error:"Nur lokaler Zugriff."});
    if (anfrage.method==="GET" && dateien.has(anfrage.url)) {
        const [datei,typ] = dateien.get(anfrage.url);
        const inhalt = readFileSync(new URL(`./Dokumentation/Review/${datei}`,import.meta.url));
        antwort.writeHead(200,{"Content-Type":`${typ}; charset=utf-8`});
        antwort.end(inhalt);
        return;
    }
    if (anfrage.method!=="POST" || anfrage.url!=="/api/review")
        return sende(antwort,404,{error:"Erwartet POST /api/review."});
    if (anfrage.headers["content-type"]?.split(";")[0]!=="application/json")
        return sende(antwort,415,{error:"Erwartet application/json."});
    try {
        const daten = [];
        let groesse = 0;
        for await (const teil of anfrage) {
            groesse += teil.length;
            if (groesse>2_000_000) return sende(antwort,413,{error:"Mehr als 2 MB."});
            daten.push(teil);
        }
        const board = JSON.parse(Buffer.concat(daten).toString("utf8"));
        sende(antwort,200,begutachte(board));
    } catch (fehler) {
        sende(antwort,400,{error:fehler.message});
    }
}

function sende(antwort,status,inhalt) {
    antwort.writeHead(status,{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"});
    antwort.end(JSON.stringify(inhalt));
}
