"use strict";
import {once} from "node:events";
import {createServer} from "node:http";
import {BlockList} from "node:net";
import {networkInterfaces} from "node:os";

export function lanFreigabe(port,empfange) {
    let server;
    let url = null;
    return {status,starte,beende};

    function status() {
        const interfaces = lanNetze(networkInterfaces()).map(({name,address})=>({name,address}));
        return {url,interfaces};
    }

    async function starte(adresse) {
        if (server) konflikt("Bitte zuerst die laufende LAN-Freigabe beenden.");
        const adapter = lanNetze(networkInterfaces()).find(eintrag=>eintrag.address===adresse);
        if (!adapter) throw Error("Eine private IPv4-Adresse dieses Rechners ist für die LAN-Freigabe erforderlich.");
        server = createServer((anfrage,antwort)=>{
            if (!adapter.netz.check(anfrage.socket.remoteAddress)) {
                antwort.writeHead(403);
                return antwort.end();
            }
            empfange(anfrage,antwort);
        });
        try {
            server.listen(port,adresse);
            await once(server,"listening");
        } catch (fehler) {
            server = undefined;
            if (fehler.code==="EADDRINUSE") konflikt(`Der LAN-Port ${port} ist auf ${adresse} bereits belegt.`);
            throw Error(`LAN-Freigabe auf ${adresse} fehlgeschlagen (${fehler.code}).`);
        }
        url = `http://${adresse}:${port}`;
    }

    function beende(antwort) {
        if (!server) return;
        if (!url) konflikt("Die LAN-Freigabe wird gerade gestartet.");
        const bisher = server;
        url = null;
        server = undefined;
        bisher.close();
        // Auch die Antwort auf „Freigabe beenden“ kann über die LAN-Verbindung laufen.
        if (antwort.destroyed) bisher.closeAllConnections();
        else antwort.once("close",()=>bisher.closeAllConnections());
    }
}

function konflikt(text) {
    throw Object.assign(Error(text),{status:409});
}

export function lanNetze(adapter) {
    const netze = [];
    for (const [name,adressen] of Object.entries(adapter)) {
        for (const {address,family,internal,cidr} of adressen) {
            if (internal || family!=="IPv4" || !cidr) continue;
            const praefix = Number(cidr.split("/")[1]);
            if (!istPrivatesNetz(address,praefix)) continue;
            const netz = new BlockList();
            netz.addSubnet(address,praefix);
            netze.push({name,address,netz});
        }
    }
    return netze;
}

function istPrivatesNetz(adresse,praefix) {
    const [erstes,zweites] = adresse.split(".").map(Number);
    if (erstes===10) return praefix>=8;
    if (erstes===172 && zweites>=16 && zweites<=31) return praefix>=12;
    return erstes===192 && zweites===168 && praefix>=16;
}
