"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {umbruch,textbreite,vermesse,aussenkopf,kopfzeile} from "../layout/text.mjs";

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

test("Rechtecke sind mindestens so breit wie ihre Kennung, damit der Kopf im Kasten steht",()=>{
    const box = {shape:"rect",text:"Planer",maxWidth:146,label:"NC #2310",header:"NC #2310"};
    vermesse(box);
    assert.equal(aussenkopf(box),false);
    assert(box.width>=Math.ceil(textbreite("NC #2310")*.82)+8);
    assert.equal(kopfzeile(box),"NC #2310");
});

test("Mindestbreite richtet sich nach dem Label, das kopfzeile als Rückfall zeichnet",()=>{
    const box = {shape:"rect",text:"Tests",maxWidth:146,label:"NC #3300",header:"Bedingung · NC #3300"};
    vermesse(box);
    assert.equal(aussenkopf(box),false);
    assert.equal(kopfzeile(box),"NC #3300");
    assert.equal(box.width,Math.ceil(textbreite("NC #3300")*.82)+8);
});

test("Sechsecke rechnen den Einzug in die Mindestbreite ein",()=>{
    const box = {shape:"hexagon",text:"Planer",maxWidth:146,label:"NC #2310",header:"NC #2310"};
    vermesse(box);
    assert.equal(aussenkopf(box),false);
});

test("Ellipsen behalten ihren Außenkopf und ihre Breite",()=>{
    const box = {shape:"ellipse",text:"Planer",maxWidth:146,label:"NC #2310",header:"NC #2310"};
    vermesse(box);
    assert.equal(aussenkopf(box),true);
    assert.equal(box.width,Math.ceil((Math.ceil(textbreite("Planer"))+24-2)*Math.SQRT2));
});

test("Rechtecke mit langem Text behalten ihre Breite",()=>{
    const text = "Pflegeverantwortung ist zugewiesen";
    const box = {shape:"rect",text,maxWidth:400,label:"NC #2310",header:"NC #2310"};
    vermesse(box);
    assert.equal(box.width,Math.ceil(textbreite(text))+24-2);
});
