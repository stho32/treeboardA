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
