"use strict";

export const maxBoard = 8*1024*1024;
export const maxAnfrage = 10*1024*1024;
const utf8 = new TextEncoder();

export function groesse(board) {
    return utf8.encode(JSON.stringify(board)).length;
}

export function pruefeGroesse(board) {
    // Beim Sprung z. B. von 99 auf 100 muss die nächste Revision noch Platz haben.
    const bytes = groesse({...board,revision:Number.MAX_SAFE_INTEGER});
    if (bytes>maxBoard) throw Object.assign(Error("Das Laufzeitboard überschreitet 8 MiB. Bitte Inhalte kürzen."),{status:413});
}
