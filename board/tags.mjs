"use strict";

export function pruefeMetadaten({tags=[],nodes},belegt) {
    if (!Array.isArray(tags)) throw Error("tags muss eine Liste sein.");
    const ids = new Set(), namen = new Set();
    for (const tag of tags) {
        if (typeof tag?.id!=="string" || !tag.id.trim() || belegt.has(tag.id) || ids.has(tag.id))
            throw Error("Tag-ID fehlt oder ist bereits vergeben.");
        ids.add(tag.id);
        if (typeof tag.name!=="string" || !tag.name.trim()) throw Error("Tag-Name fehlt.");
        const name = tag.name.trim().normalize().toLowerCase();
        if (namen.has(name)) throw Error(`Tag „${tag.name}“ ist bereits vorhanden.`);
        namen.add(name);
        pruefeBeschreibung(tag);
    }
    for (const box of nodes) {
        pruefeBeschreibung(box);
        if (box.tagIds===undefined) continue;
        if (!Array.isArray(box.tagIds) || new Set(box.tagIds).size!==box.tagIds.length || box.tagIds.some(id=>!ids.has(id)))
            throw Error(`Ungültige oder doppelte Tag-Zuordnung: ${box.id}`);
    }
}

function pruefeBeschreibung(teil) {
    if (teil.description!==undefined && typeof teil.description!=="string") throw Error("Beschreibung muss Text sein.");
}

export function verwendung({tags=[],nodes}) {
    const anzahl = new Map(tags.map(tag=>[tag.id,0]));
    for (const box of nodes)
        for (const id of box.tagIds || []) anzahl.set(id,anzahl.get(id)+1);
    return tags.map(tag=>({...tag,usageCount:anzahl.get(tag.id)}));
}

export function aendereTag(board,{op,id,...felder},original) {
    const tag = board.tags?.find(t=>t.id===id);
    if (op==="removeTag") {
        if (!tag) throw Error("Tag fehlt.");
        // Die bestätigte Anzahl gilt für die gelesene Revision, auch wenn vorherige
        // Schritte dieses Stapels bereits einzelne Knoten entfernt haben.
        const anzahl = original.nodes.filter(n=>n.tagIds?.includes(id)).length;
        const boxen = board.nodes.filter(n=>n.tagIds?.includes(id));
        pruefeBestaetigung(tag.name,anzahl,felder.confirmUsage);
        for (const n of boxen) n.tagIds = n.tagIds.filter(wert=>wert!==id);
        board.tags = board.tags.filter(t=>t!==tag);
        return;
    }
    if (Object.keys(felder).some(feld=>!["name","description"].includes(feld))) throw Error("Ungültiges Tag-Feld.");
    if (typeof felder.name==="string") felder.name = felder.name.trim();
    if (op==="addTag") {
        if (tag) throw Error("Doppelte Tag-ID.");
        (board.tags ??= []).push({id,...felder});
    } else Object.assign(tag,felder);
}

export function pruefeBestaetigung(name,anzahl,bestaetigt) {
    if ((anzahl || bestaetigt!==undefined) && bestaetigt!==anzahl)
        throw Error(`„${name}“ ist ${anzahl} Knoten zugeordnet. Zum Löschen die aktuelle Anzahl bestätigen.`);
}

export function geloeschteTags(vorher,nachher) {
    const behalten = new Set(nachher.tags?.map(t=>t.id));
    return verwendung(vorher).filter(t=>t.usageCount && !behalten.has(t.id));
}

export function tagTreffer(nodes,tagIds,operator="and") {
    if (!["and","or"].includes(operator)) throw Error("Tag-Operator muss and oder or sein.");
    if (!tagIds.length) return nodes;
    const methode = operator==="and" ? "every" : "some";
    return nodes.filter(n=>tagIds[methode](id=>n.tagIds?.includes(id)));
}
