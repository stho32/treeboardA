"use strict";
import opentype from "opentype.js";

const schrift = opentype.loadSync(new URL("../node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf",import.meta.url));
const groesse = 16;
const breiten = {};
for (const code of Object.keys(schrift.tables.cmap.glyphIndexMap)) {
    const zeichen = String.fromCodePoint(Number(code));
    breiten[zeichen] = schrift.charToGlyph(zeichen).advanceWidth*groesse/schrift.unitsPerEm;
}
export const masse = {breiten,groesse};
