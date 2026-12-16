"use strict";

const feld = id=>document.getElementById(id);

export function bindeBeenden(strom,lokal,sichereStand) {
    const tasteDomElement = feld("beenden");
    const meldungDomElement = feld("endeFehler");
    tasteDomElement.hidden = !lokal;
    tasteDomElement.onclick = beendeSitzung;
    feld("endeFehlerZu").onclick = ()=>{meldungDomElement.hidden = true;};
    strom.addEventListener("closing",bestaetigeSpeicherung);
    strom.addEventListener("resume",weiterarbeiten);
    strom.addEventListener("shutdown",zeigeAbschluss);
    strom.addEventListener("error",weiterarbeiten);

    async function beendeSitzung() {
        if (feld("api").matches(":popover-open")) feld("api").hidePopover();
        meldungDomElement.hidden = true;
        tasteDomElement.disabled = true;
        document.body.inert = true;
        try {
            if (!await sichereStand()) throw Error("Bitte vor dem Beenden die offenen Änderungen speichern.");
            await sende("/api/shutdown",{});
            zeigeAbschluss();
            window.close();
        } catch (fehler) {
            weiterarbeiten();
            meldungDomElement.querySelector("span").textContent = fehler.message;
            meldungDomElement.hidden = false;
        }
    }

    async function bestaetigeSpeicherung(ereignis) {
        document.body.inert = true;
        try {
            const ready = await sichereStand();
            await sende("/api/shutdown/ready",{token:ereignis.data,ready});
        } catch (fehler) {
            // Bei einem gleichzeitigen Abbruch kann die Quittung zu spät eintreffen.
            if (strom.readyState!==EventSource.CLOSED) weiterarbeiten();
        }
    }

    function weiterarbeiten() {
        document.body.inert = false;
        tasteDomElement.disabled = false;
    }

    function zeigeAbschluss() {
        strom.close();
        window.onbeforeunload = null;
        for (const dialogDomElement of document.querySelectorAll("dialog[open]")) dialogDomElement.close();
        document.body.inert = false;
        document.body.classList.add("beendet");
        feld("beendet").hidden = false;
        document.title = "Treeboard beendet";
    }
}

async function sende(url,daten) {
    const antwort = await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(daten)});
    if (!antwort.ok) throw Error((await antwort.json()).error);
}
