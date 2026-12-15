"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {umbruch,textbreite,vermesse} from "../layout/text.mjs";

test("S35: Bindestriche bleiben am Zeilenende, manuelle Umbrüche bleiben erhalten",()=>{
    assert.deepEqual(umbruch("Die Code-Basis",textbreite("Die Code-")),["Die Code-","Basis"]);
    assert.deepEqual(umbruch("A-B-C-D\n\nEnde",textbreite("A-B-")),["A-B-","C-D","","Ende"]);
    assert.deepEqual(umbruch("Code-Basis",textbreite("Code-Basis")),["Code-Basis"]);
});

test("S35: eine schmale Box wächst für untrennbare Wörter und schrumpft beim Kürzen",()=>{
    const box = {shape:"rect",text:"Pflegeverantwortung ist zugewiesen",maxWidth:80};
    vermesse(box);
    assert.equal(box.width,Math.ceil(textbreite("Pflegeverantwortung"))+24);
    assert.deepEqual(umbruch(box.text,box.maxWidth),["Pflegeverantwortung","ist zugewiesen"]);
    box.text = "Pflege";
    vermesse(box);
    assert(box.width<104);
});
