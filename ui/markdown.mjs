"use strict";

let parser;
try {
    await import("./markdown-it.min.js");
    parser = window.markdownit({html:false,linkify:false});
    parser.validateLink = href=>/^https?:\/\//i.test(href) && URL.canParse(href);
} catch (fehler) {
    console.warn("Markdown-Vorschau nicht verfügbar. Beschreibungen erscheinen als Quelltext.",fehler);
}
const elemente = new Set(["p","strong","em","s","a","ul","ol","li","blockquote","h1","h2","h3","h4","h5","h6",
    "table","thead","tbody","tr","th","td"]);

// Nur bekannte Token als DOM erzeugen. HTML, Bildquellen, Styles und beliebige Attribute bleiben außen vor.
export function formatiere(ziel,quelle) {
    ziel.replaceChildren();
    if (!quelle) {
        ziel.textContent = "Noch keine Beschreibung.";
        return;
    }
    if (parser) zeichne(ziel,parser.parse(quelle,{}));
    else {
        const text = document.createElement("pre");
        text.textContent = quelle;
        ziel.append(text);
    }
}

function zeichne(eltern,token) {
    let ort = eltern;
    for (const t of token) {
        if (t.hidden) continue;
        if (t.type==="inline") zeichne(ort,t.children);
        else if (t.type==="softbreak") ort.append("\n");
        else if (t.type==="hardbreak" || t.type==="hr") ort.append(document.createElement(t.tag));
        else if (["code_inline","code_block","fence"].includes(t.type)) {
            const code = document.createElement("code");
            code.textContent = t.content;
            if (t.type==="code_inline") ort.append(code);
            else {
                const block = document.createElement("pre");
                block.append(code);
                ort.append(block);
            }
        } else if (elemente.has(t.tag) && t.nesting===1) {
            const teil = document.createElement(t.tag);
            if (t.tag==="a" && parser.validateLink(t.attrGet("href"))) {
                teil.href = t.attrGet("href");
                teil.target = "_blank";
                teil.rel = "noopener noreferrer";
            }
            if (t.tag==="ol" && t.attrGet("start")) teil.start = Number(t.attrGet("start"));
            ort.append(teil);
            ort = teil;
        } else if (elemente.has(t.tag) && t.nesting===-1) ort = ort.parentNode;
        else if (t.content) ort.append(t.content);
    }
}

export function beschreibung(bereich,quelle="") {
    bereich.replaceChildren(document.getElementById("beschreibungVorlage").content.cloneNode(true));
    const ansicht = bereich.querySelector(".markdown");
    const eingabe = bereich.querySelector("textarea");
    const stift = bereich.querySelector("button");
    if (!parser) {
        const hinweis = document.createElement("p");
        hinweis.textContent = "Markdown-Vorschau nicht verfügbar. Auf dem Rechner mit dem Board im Projektordner „npm ci“ ausführen und Treeboard neu starten.";
        ansicht.before(hinweis);
    }
    formatiere(ansicht,quelle);
    eingabe.value = quelle;
    stift.onclick = ()=>{
        if (!eingabe.hidden) formatiere(ansicht,eingabe.value);
        eingabe.hidden = !eingabe.hidden;
        ansicht.hidden = !eingabe.hidden;
        stift.querySelector("span").textContent = eingabe.hidden ? "Bearbeiten" : "Vorschau";
        stift.setAttribute("aria-label",eingabe.hidden ? "Beschreibung bearbeiten" : "Beschreibung anzeigen");
        if (!eingabe.hidden) eingabe.focus();
    };
    // Ein unveränderter Quelltext behält auch originale CRLF-Zeilenenden.
    return ()=>eingabe.value!==quelle.replace(/\r\n?/g,"\n") ? eingabe.value : quelle;
}

export function bindeBeschreibungstipp(leseKnoten) {
    const tipp = document.getElementById("beschreibungstipp");
    const inhalt = tipp.querySelector(".markdown");
    let symbol,timer;
    // Die Zeichnung wird häufig ersetzt, die Druckseiten enthalten Kopien derselben SVG-Elemente.
    for (const id of ["zeichnung","seiten"]) {
        const bereich = document.getElementById(id);
        bereich.addEventListener("pointerover",ereignis=>{
            const ziel = ereignis.target;
            if (ereignis.buttons || ereignis.pointerType==="touch" || !ziel.hasAttribute("data-beschreibung")) return;
            if (ziel===symbol) return clearTimeout(timer);
            schliesse();
            symbol = ziel;
            timer = setTimeout(zeige,300);
        });
        bereich.addEventListener("pointerout",ereignis=>{
            if (ereignis.target===symbol) verlasse();
        });
    }
    tipp.onpointerenter = ()=>clearTimeout(timer);
    tipp.onpointerleave = verlasse;
    document.getElementById("druck").addEventListener("scroll",schliesse);
    document.addEventListener("pointerdown",ereignis=>{
        if (!tipp.contains(ereignis.target)) schliesse();
    },true);
    window.addEventListener("blur",schliesse);
    return schliesse;

    function zeige() {
        if (!symbol.isConnected || !symbol.matches(":hover")) return schliesse();
        const box = leseKnoten().find(n=>n.id===symbol.dataset.beschreibung);
        if (!box?.description) return schliesse();
        formatiere(inhalt,box.description);
        const {left,right,top,bottom} = symbol.getBoundingClientRect();
        const unten = innerHeight-bottom;
        tipp.style.setProperty("--platz",Math.max(top,unten)-20+"px");
        tipp.hidden = false;
        inhalt.scrollTo(0,0);
        const {width,height} = tipp.getBoundingClientRect();
        tipp.style.left = Math.max(8,Math.min((left+right-width)/2,innerWidth-width-8))+"px";
        tipp.style.top = (unten<height+8 && top>unten ? top-height : bottom)+"px";
        symbol.setAttribute("aria-describedby",tipp.id);
    }

    function verlasse() {
        if (tipp.hidden) return schliesse();
        // Beim Wechsel vom kleinen Symbol in den scrollbaren Text kurz offen halten.
        timer = setTimeout(schliesse,120);
    }

    function schliesse() {
        if (!symbol) return;
        clearTimeout(timer);
        const offen = !tipp.hidden;
        symbol.removeAttribute("aria-describedby");
        symbol = undefined;
        tipp.hidden = true;
        inhalt.replaceChildren();
        return offen;
    }
}
