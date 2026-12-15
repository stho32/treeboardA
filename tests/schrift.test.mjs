"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import opentype from "opentype.js";

test("S02: lokale Schrift liefert proportionale Breiten, ungültige Schriftdaten scheitern",()=>{
    const schrift = opentype.loadSync(new URL("../node_modules/dejavu-fonts-ttf/ttf/DejaVuSans.ttf",import.meta.url));
    const breite = text=>schrift.getAdvanceWidth(text,16,{kerning:false});
    assert.equal(breite(""),0);
    assert(breite("WWW")>breite("iii")*2);
    assert.equal(breite("Ä"),schrift.charToGlyph("Ä").advanceWidth*16/schrift.unitsPerEm);
    assert.throws(()=>opentype.parse(new ArrayBuffer(16)),/Unsupported OpenType signature/);
});
