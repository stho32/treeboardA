"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {findeKnoten} from "../board/klassen.mjs";

test("Die genaue ID steht vor längeren IDs und Erwähnungen im Text",()=>{
    const hinweis = {id:"frage",text:"Was fehlt bei NC #205?"};
    const teil = {id:"NC #205a",text:"Ergänzende Bedingung"};
    const ziel = {id:"NC #205",label:"NC 205",text:"Gemeinsame Bedingung"};
    const knoten = [hinweis,teil,ziel];
    assert.deepEqual(findeKnoten(knoten,"  nc #205 "),[ziel,teil,hinweis]);
    assert.deepEqual(findeKnoten(knoten,"NC205"),[ziel,teil]);
    assert.deepEqual(knoten,[hinweis,teil,ziel]);
});

test("Sichtbare Kennung, technische ID und mehrzeiliger Text führen zur selben Box",()=>{
    const box = {id:"team:condition1",label:"NC 01",text:"Änderungen\nfrüh prüfen"};
    const knoten = [box,{id:"team:condition2",label:"NC 02",text:"Bedingung"}];
    for (const begriff of ["nc 01","#01","TEAM:condition1","Änderungen  FRÜH"])
        assert.deepEqual(findeKnoten(knoten,begriff),[box]);
    for (const begriff of ["   ",".*","[","unbekannt"])
        assert.deepEqual(findeKnoten(knoten,begriff),[]);
});
