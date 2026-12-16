"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {baumnavigation} from "../board/ast.mjs";
import {entwirf} from "../board/operationen.mjs";
import {softwarequalitaet} from "./softwarequalitaet.mjs";

function box(id,x,y,classId) {
    return {id,x,y,width:60,height:30,classId};
}

test("Die sichtbare Reihenfolge gilt nur innerhalb der Familie, auch bei versetzten Kindern",()=>{
    const bild = {
        nodes:[box("rechts",600,80),box("fremd",610,160),box("ziel",300,0),box("links",0,200),box("mitte",200,80)],
        edges:[
            {from:"rechts",to:"ziel"},{from:"links",to:"ziel"},{from:"mitte",to:"ziel"},
            {from:"fremd",to:"links"},{from:"fremd",to:"rechts",role:"secondary"}
        ]
    };
    const {gehe} = baumnavigation(bild);
    assert.equal(gehe("rechts","Home"),"ziel");
    assert.equal(gehe("ziel","ArrowDown"),"links");
    assert.equal(gehe("links","ArrowRight"),"mitte");
    assert.equal(gehe("mitte","ArrowRight"),"rechts");
    assert.equal(gehe("rechts","ArrowRight"),"rechts");
    assert.equal(gehe("rechts","ArrowDown"),"rechts");
    assert.equal(gehe("fremd","ArrowUp"),"links");
    assert.equal(gehe("links","ArrowLeft"),"links");
    assert.equal(gehe("ziel","ArrowUp"),"ziel");
});

test("Bei Ziel links stehen die Geschwister untereinander, die Tasten behalten ihre Bedeutung",()=>{
    const {gehe} = baumnavigation({columns:true,
        nodes:[box("ziel",0,60),box("unten",120,120),box("oben",120,0)],
        edges:[{from:"unten",to:"ziel"},{from:"oben",to:"ziel"}]});
    assert.equal(gehe("ziel","ArrowDown"),"oben");
    assert.equal(gehe("oben","ArrowRight"),"unten");
    assert.equal(gehe("unten","ArrowUp"),"ziel");
});

test("Ende erreicht die eigene Reihe der Ergänzungen, Bezüge zählen nicht als Kinder",()=>{
    const {gehe} = baumnavigation({
        nodes:[box("frage",180,150,"annotation"),box("idee",20,150,"solution"),box("ziel",40,0)],
        edges:[{from:"idee",to:"ziel",role:"reference"}]
    });
    assert.equal(gehe("ziel","ArrowDown"),"ziel");
    assert.equal(gehe("ziel","End"),"frage");
    assert.equal(gehe("frage","ArrowLeft"),"idee");
    assert.equal(gehe("idee","ArrowLeft"),"idee");
    assert.equal(gehe("idee","Home"),"ziel");
});

test("Geteilte Ursachen behalten den Weg über die gewählte Wirkung, auch beim Geschwisterwechsel",()=>{
    const {gehe} = baumnavigation({treeType:"currentRealityTree",
        nodes:[box("a",0,0),box("b",400,0),box("eigen",0,80),box("geteilt",200,80),box("andere",400,80)],
        edges:[{from:"geteilt",to:"a"},{from:"geteilt",to:"b"},{from:"eigen",to:"a"},
            {from:"andere",to:"b"},{from:"a",to:"geteilt",role:"feedback"}]});
    assert.equal(gehe("a","ArrowRight"),"b");
    assert.equal(gehe("b","ArrowDown"),"geteilt");
    assert.equal(gehe("geteilt","ArrowLeft"),"geteilt");
    assert.equal(gehe("geteilt","ArrowRight"),"andere");
    assert.equal(gehe("andere","ArrowLeft"),"geteilt");
    assert.equal(gehe("geteilt","ArrowUp"),"b");
    assert.equal(gehe("a","ArrowDown"),"eigen");
    assert.equal(gehe("eigen","ArrowRight"),"geteilt");
    assert.equal(gehe("geteilt","ArrowUp"),"a");
    assert.equal(gehe("geteilt","ArrowDown"),"geteilt");
});

test("Mehrere Pfeile derselben Ursache blockieren nicht den nächsten Knoten",()=>{
    const {gehe} = baumnavigation({treeType:"futureRealityTree",
        nodes:[box("ziel",100,0),box("a",0,80),box("b",200,80)],
        edges:[{from:"a",to:"ziel"},{from:"a",to:"ziel"},{from:"b",to:"ziel"}]});
    assert.equal(gehe("a","ArrowRight"),"b");
    assert.equal(gehe("b","ArrowLeft"),"a");
});

test("Softwarequalität: Ab der Wurzel erreichen Abstieg und Rechts alle 58 Knoten mit eindeutigem Rückweg",()=>{
    const bild = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:[
        ...softwarequalitaet(),{op:"setSpacing",align:false},{op:"relayout",compactWidth:1314}
    ]});
    const {gehe} = baumnavigation(bild);
    const erreicht = new Set(["GOAL"]);
    for (const id of erreicht) {
        const rechts = gehe(id,"ArrowRight");
        if (rechts!==id) assert.equal(gehe(rechts,"ArrowLeft"),id);
        erreicht.add(rechts);
        erreicht.add(gehe(id,"ArrowDown"));
    }
    assert.equal(erreicht.size,58);
    for (const {from,to} of bild.edges.filter(k=>k.role==="primary")) {
        assert(erreicht.has(from),from);
        assert.equal(gehe(from,"ArrowUp"),to,from);
    }
});
