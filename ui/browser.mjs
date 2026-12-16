"use strict";

// Über HTTP im LAN fehlen die Komfortfunktionen für UUIDs und Zwischenablage.
export function neueId() {
    if (crypto.randomUUID) return crypto.randomUUID();
    const bytes = crypto.getRandomValues(new Uint8Array(16));
    // Version und Variante einer UUIDv4.
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = Array.from(bytes,wert=>wert.toString(16).padStart(2,"0")).join("");
    return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join("-");
}

export async function kopiereAdresse(tasteDomElement,adresse) {
    const textDomElement = tasteDomElement.querySelector("span") || tasteDomElement;
    const beschriftung = textDomElement.textContent;
    try {
        if (navigator.clipboard) await navigator.clipboard.writeText(adresse);
        else kopiereAuswahl(tasteDomElement,adresse);
    } catch {
        window.prompt(beschriftung,adresse);
        return;
    }
    textDomElement.textContent = "Kopiert";
    tasteDomElement.disabled = true;
    setTimeout(()=>{
        textDomElement.textContent = beschriftung;
        tasteDomElement.disabled = false;
    },1500);
}

function kopiereAuswahl(tasteDomElement,adresse) {
    const eingabeDomElement = document.createElement("input");
    eingabeDomElement.readOnly = true;
    eingabeDomElement.value = adresse;
    tasteDomElement.after(eingabeDomElement);
    try {
        eingabeDomElement.select();
        if (!document.execCommand("copy")) throw Error("Kopieren nicht verfügbar.");
    } finally {
        eingabeDomElement.remove();
    }
}
