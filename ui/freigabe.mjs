"use strict";
import {kopiereAdresse} from "./browser.mjs";

const feld = id=>document.getElementById(id);

export function bindeFreigabe() {
    const dialogDomElement = feld("lan");
    const netzDomElement = feld("netzwerk");
    feld("freigabe").onclick = ()=>{
        const menueDomElement = feld("api");
        if (menueDomElement.matches(":popover-open")) menueDomElement.hidePopover();
        feld("lanAus").hidden = feld("lanAktiv").hidden = true;
        dialogDomElement.showModal();
        aktualisiere();
    };
    netzDomElement.onchange = ()=>{feld("freigeben").disabled = !netzDomElement.value;};
    feld("freigeben").onclick = ()=>aktualisiere(netzDomElement.value);
    feld("lanBeenden").onclick = ()=>aktualisiere(null);
    feld("linkKopieren").onclick = ()=>kopiereAdresse(feld("linkKopieren"),feld("lanLink").value);
    feld("lanZu").onclick = ()=>dialogDomElement.close();
}

async function aktualisiere(address) {
    const optionen = {};
    if (address!==undefined) {
        optionen.method = "PUT";
        optionen.headers = {"Content-Type":"application/json"};
        optionen.body = JSON.stringify({address});
    }
    feld("lanFehler").textContent = "";
    feld("lanBeenden").disabled = feld("freigeben").disabled = true;
    try {
        const antwort = await fetch("/api/lan",optionen);
        const stand = await antwort.json();
        if (!antwort.ok) throw Error(stand.error);
        if (address===null && feld("lanLink").value===location.origin) return feld("lan").close();
        zeigeFreigabe(stand);
    } catch (fehler) {
        feld("lanFehler").textContent = fehler.message;
    } finally {
        feld("lanBeenden").disabled = false;
        feld("freigeben").disabled = !feld("netzwerk").value;
    }
}

function zeigeFreigabe({url,interfaces}) {
    feld("lanAktiv").hidden = !url;
    feld("lanAus").hidden = !!url;
    feld("lanLink").value = url || "";
    if (url) return;
    const netzDomElement = feld("netzwerk");
    netzDomElement.replaceChildren();
    if (interfaces.length>1) netzDomElement.add(new Option("Netzwerk wählen",""));
    for (const {name,address} of interfaces) netzDomElement.add(new Option(`${address} · ${name}`,address));
    netzDomElement.disabled = !interfaces.length;
    if (!interfaces.length) feld("lanFehler").textContent = "Keine private IPv4-Adresse verfügbar.";
}
