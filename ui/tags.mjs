"use strict";
import {verwendung,tagTreffer} from "./board/tags.mjs";
import {neueId} from "./browser.mjs";
import {beschreibung} from "./markdown.mjs";

const feld = id=>document.getElementById(id);

export function bindeFilter(aktualisiere) {
    const dialog = feld("filterDialog");
    const liste = feld("filterListe");
    const aktiv = feld("filterAktiv");
    const auswahl = new Set();
    let vorher;
    feld("tagFilter").onclick = aktiv.onclick = ()=>{
        if (feld("api").matches(":popover-open")) feld("api").hidePopover();
        dialog.showModal();
    };
    feld("filterZu").onclick = ()=>dialog.close();
    feld("filterReset").onclick = ()=>{
        auswahl.clear();
        dialog.querySelector("[name=filterOperator][value=and]").checked = true;
        aktualisiere();
    };
    dialog.onchange = ({target})=>{
        if (target.type==="checkbox") {
            if (target.checked) auswahl.add(target.value);
            else auswahl.delete(target.value);
        }
        aktualisiere();
    };
    return (board,original)=>{
        // Die Vorschau darf die Auswahl des gespeicherten Boards nicht verwerfen.
        const vorhanden = new Set(board.tags?.map(t=>t.id));
        if (board!==original) for (const tag of original.tags || []) vorhanden.add(tag.id);
        for (const id of auswahl) if (!vorhanden.has(id)) auswahl.delete(id);
        const tags = original.tags || [];
        if (vorher!==original.tags) {
            vorher = original.tags;
            liste.replaceChildren();
            for (const {id,name} of tags) {
                const label = document.createElement("label");
                const feld = document.createElement("input");
                feld.type = "checkbox";
                feld.value = id;
                label.append(feld,name);
                liste.append(label);
            }
        }
        if (!tags.length) liste.textContent = "Noch keine Tags vorhanden.";
        for (const box of liste.querySelectorAll("input")) box.checked = auswahl.has(box.value);
        const operator = dialog.querySelector("input[type=radio]:checked").value;
        const ids = tags.filter(t=>auswahl.has(t.id)).map(t=>t.id);
        const treffer = tagTreffer(original.nodes,ids,operator);
        const anzahl = `${treffer.length} von ${original.nodes.length}`;
        feld("filterAnzahl").textContent = `${anzahl} Knoten passen`;
        aktiv.hidden = !ids.length;
        aktiv.textContent = `Tag-Filter · ${anzahl}`;
        aktiv.title = tags.filter(t=>auswahl.has(t.id)).map(t=>t.name).join(operator==="and"?" UND ":" ODER ");
        feld("tagFilter").setAttribute("aria-pressed",String(!!ids.length));
        if (ids.length) return new Set(treffer.map(n=>n.id));
    };
}

function taste(titel,inhalt,aktion) {
    const taste = document.createElement("button");
    taste.type = "button";
    taste.setAttribute("aria-label",titel);
    taste.textContent = inhalt;
    taste.onclick = aktion;
    return taste;
}

export function zuordnung({tags=[]},knoten) {
    const ids = new Set(knoten.tagIds);
    const auswahl = feld("tagHinzufuegen");
    feld("knotenTags").hidden = !tags.length;
    auswahl.onchange = ()=>{
        if (auswahl.value) ids.add(auswahl.value);
        zeige();
    };
    zeige();
    return ()=>[...ids];

    function zeige() {
        const zugeordnet = feld("zugeordnet");
        zugeordnet.replaceChildren();
        auswahl.replaceChildren(new Option("+ Hinzufügen",""));
        for (const tag of tags) {
            if (!ids.has(tag.id)) auswahl.add(new Option(tag.name,tag.id));
            else zugeordnet.append(taste(`${tag.name} entfernen`,`${tag.name} ×`,()=>{
                ids.delete(tag.id);
                zeige();
                auswahl.focus();
            }));
        }
        auswahl.hidden = ids.size===tags.length;
    }
}

export function bindeTags({lesen,speichern}) {
    const liste = feld("tagListe");
    const verwaltung = feld("tagVerwaltung");
    const editor = feld("tagDialog");
    const frage = feld("tagLoeschen");
    let grundlage,loeschziel;
    feld("tagsVerwalten").onclick = ()=>{
        if (feld("api").matches(":popover-open")) feld("api").hidePopover();
        verwaltung.showModal();
        aktualisiere();
    };
    feld("tagZu").onclick = ()=>verwaltung.close();
    feld("tagNeu").onclick = ()=>bearbeite();
    feld("tagAbbrechen").onclick = ()=>editor.close();
    feld("tagBehalten").onclick = ()=>frage.close();
    for (const dialog of [editor,frage]) dialog.oncancel = ereignis=>{
        if (dialog.inert) ereignis.preventDefault();
    };
    editor.onkeydown = ereignis=>{
        if (ereignis.key!=="Enter" || (!ereignis.ctrlKey && !ereignis.metaKey) || ereignis.isComposing) return;
        ereignis.preventDefault();
        if (!ereignis.repeat) feld("tagFormular").requestSubmit();
    };
    return aktualisiere;

    function aktualisiere() {
        const board = lesen();
        feld("tagsVerwalten").disabled = !board;
        if (!verwaltung.open) return;
        feld("tagNeu").disabled = !board;
        if (editor.open && board!==grundlage) feld("tagFehler").textContent = "Board geändert. Entwurf vor dem erneuten Öffnen sichern.";
        if (!board) {
            liste.textContent = "Bitte zuerst die Vorschau abschließen.";
            if (frage.open) frage.close();
            return;
        }
        const tags = verwendung(board);
        liste.replaceChildren();
        if (!tags.length) liste.textContent = "Noch keine Tags vorhanden.";
        for (const tag of tags) {
            const zeile = document.createElement("div");
            const name = document.createElement("strong");
            name.textContent = tag.name;
            const anzahl = document.createElement("small");
            anzahl.textContent = `${tag.usageCount} Knoten`;
            zeile.append(name,anzahl,taste(`${tag.name} bearbeiten`,"Bearbeiten",()=>bearbeite(tag)),
                taste(`${tag.name} löschen`,"Löschen",()=>bestaetige(board,tag)));
            liste.append(zeile);
        }
        if (frage.open && board!==loeschziel.board) {
            const neu = tags.find(t=>t.id===loeschziel.id);
            if (neu) bestaetige(board,neu,true);
            else frage.close();
        }
    }

    function bestaetige(board,{id,name,usageCount},erneut=false) {
        loeschziel = {board,id};
        feld("tagFrage").textContent = usageCount
            ? `„${name}“ ist ${usageCount} Knoten zugeordnet. Tag und ${usageCount} ${usageCount===1?"Zuordnung":"Zuordnungen"} löschen?`
            : `Unbenutzten Tag „${name}“ löschen?`;
        feld("tagLoeschFehler").textContent = erneut ? "Board geändert. Bitte die neue Anzahl prüfen und erneut bestätigen." : "";
        feld("tagBestaetigen").onclick = ()=>sende(frage,"tagLoeschFehler",board,{op:"removeTag",id,confirmUsage:usageCount});
        if (!frage.open) frage.showModal();
        feld("tagBehalten").focus();
    }

    function bearbeite(tag) {
        grundlage = lesen();
        feld("tagEditTitel").textContent = tag ? "Tag bearbeiten" : "Neuer Tag";
        feld("tagName").value = tag?.name ?? "";
        feld("tagFehler").textContent = "";
        const quelle = beschreibung(feld("tagBeschreibung"),tag?.description);
        feld("tagFormular").onsubmit = ereignis=>{
            ereignis.preventDefault();
            const operation = {op:tag?"update":"addTag",id:tag?.id ?? neueId(),name:feld("tagName").value.trim()};
            if (quelle()!==(tag?.description ?? "")) operation.description = quelle();
            sende(editor,"tagFehler",grundlage,operation);
        };
        editor.showModal();
        editor.scrollTop = 0;
        feld("tagName").select();
    }

    async function sende(dialog,meldung,board,operation) {
        if (dialog.inert) return;
        dialog.inert = true;
        try {
            await speichern(board,[operation]);
            dialog.close();
        } catch (fehler) {
            feld(meldung).textContent = fehler.message;
        } finally {
            dialog.inert = false;
        }
    }
}
