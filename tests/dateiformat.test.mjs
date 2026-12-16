"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {oeffne} from "../server/datei.mjs";
import {sitzung} from "../server/sitzung.mjs";
import {entwirf} from "../board/operationen.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {mitWegen} from "../layout/wege.mjs";
import {pruefe} from "../layout/review.mjs";
import {softwarequalitaet} from "./softwarequalitaet.mjs";

function datei(t) {
    const ort = mkdtempSync(join(tmpdir(),"treeboard-format-"));
    t.after(()=>rmSync(ort,{recursive:true,force:true}));
    return join(ort,"Baum.json");
}

function ohneGeometrie(daten) {
    for (const box of daten.nodes) {
        for (const feld of ["x","y","width","height","fixed","astabstand","lesespur","lagegrund","grundbereich"])
            assert(!Object.hasOwn(box,feld),`${box.id}: ${feld} in der Datei`);
    }
    for (const kante of daten.edges) {
        for (const feld of ["via","d","tangente","fixed"]) assert(!Object.hasOwn(kante,feld),`${kante.id}: ${feld} in der Datei`);
    }
}

test("Alte Positionen und Wegpunkte beeinflussen weder die Zeichnung noch den nächsten Speicherstand",t=>{
    const pfad = datei(t);
    const alt = entwirf(oeffne(pfad).lesen(),{operations:[
        {op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"group",id:"ast",nodeIds:["t:factor1","t:condition1"],label:"Gruppe"},
        {op:"addStroke",id:"strich",stroke:"#abcdef",points:[{x:12,y:600},{x:70,y:620}]},
        {op:"addNote",id:"n",kind:"explanation",targetId:"t:goal",text:"Kontext"}
    ]});
    for (const box of alt.nodes) Object.assign(box,{x:9999,y:1234,width:1,height:1,lesespur:{rand:42},astabstand:99});
    alt.nodes[3].fixed = true;
    Object.assign(alt.edges[0],{via:[{x:88,y:7}],d:"M88 7",tangente:{x:1,y:1},fixed:true});
    const text = JSON.stringify(alt);
    writeFileSync(pfad,text);

    const offen = oeffne(pfad);
    const bild = offen.lesen();
    assert.equal(readFileSync(pfad,"utf8"),text);
    assert(bild.nodes.every(n=>n.x!==9999 && n.y!==1234 && n.width>1 && n.height>1));
    assert.equal(bild.nodes[3].fixed,undefined);
    assert.equal(bild.edges[0].via,undefined);
    assert(!pruefe(bild).issues.some(i=>i.type==="overlap"));
    const neu = offen.speichern(bild);
    const daten = JSON.parse(readFileSync(pfad,"utf8"));
    ohneGeometrie(daten);
    for (const name of ["strokes","notes","groups","numberRanges","classes"]) assert.deepEqual(daten[name],alt[name]);
    assert.deepEqual(neu,{...bild,revision:1});
    assert.deepEqual(oeffne(pfad).lesen(),neu);
    for (const mode of ["keep","layout"]) {
        const druck = drucklayout(daten,{mode});
        assert.deepEqual(drucklayout({...alt,revision:1},{mode}),druck);
        assert.deepEqual(druck.board.nodes,neu.nodes);
    }
});

test("Staffelung, individuelle Textbreiten, Lagebild und beide Druckgrößen überstehen einen Neustart",t=>{
    const pfad = datei(t);
    const gemeinsam = sitzung(oeffne(pfad));
    const operations = [...softwarequalitaet(),{op:"setSpacing",levelGap:46,align:true},
        {op:"update",id:"GOAL",maxWidth:391},{op:"update",id:"NC #205",maxWidth:173},
        {op:"relayout",compactWidth:1314,upwardSecondary:true},
        {op:"addAssessment",id:"lage",date:"2026-12-16",scale:"schulnoten",entries:[{targetId:"NC #205",graded:true,value:2,note:"Nachweis"}]}];
    const vorschau = gemeinsam.aendern({baseRevision:0,mode:"preview",operations});
    assert.equal(JSON.parse(readFileSync(pfad,"utf8")).nodes.length,0);
    const bild = gemeinsam.aendern({baseRevision:0,previewId:vorschau.previewId});
    assert.deepEqual(bild,{...vorschau.board,revision:1});
    const daten = JSON.parse(readFileSync(pfad,"utf8"));
    ohneGeometrie(daten);
    assert.equal(daten.align,true,"Kompakte Staffelung darf die Vorgabe für bündige Ebenen nicht löschen.");
    assert.equal(daten.nodes.find(n=>n.id==="GOAL").maxWidth,391);
    assert.equal(daten.nodes.find(n=>n.id==="NC #205").maxWidth,173);
    assert.equal(daten.assessments[0].entries[0].note,"Nachweis");
    const neu = oeffne(pfad).lesen();
    assert.deepEqual(mitWegen(neu),mitWegen(bild));
    for (const mode of ["keep","layout"]) {
        for (const multiPage of [false,true]) {
            const plan = drucklayout(daten,{mode,multiPage});
            assert.equal(plan.pages.length>1,multiPage);
            assert.deepEqual(plan.board.nodes.map(n=>n.maxWidth),daten.nodes.map(n=>n.maxWidth));
            assert.deepEqual(drucklayout(neu,{mode,multiPage}),plan);
        }
    }
    assert.deepEqual(JSON.parse(readFileSync(pfad,"utf8")),daten);
});

test("Änderungen an Text und Pfeilreihenfolge ordnen auch ohne relayout neu an",t=>{
    const pfad = datei(t);
    const gemeinsam = sitzung(oeffne(pfad));
    const bild = gemeinsam.aendern({baseRevision:0,operations:[{op:"insertTemplate",template:"goalTree",id:"t"}]});
    const vorher = readFileSync(pfad,"utf8");
    const operations = [{op:"update",id:"t:factor1",text:"Wissensverteilungsverantwortlichkeitsvereinbarungen\nmit Nachweis"}];
    const {board,previewId} = gemeinsam.aendern({baseRevision:1,mode:"preview",operations});
    assert(board.nodes[3].y>bild.nodes[3].y);
    assert(board.nodes[1].x+board.nodes[1].width<board.nodes[2].x);
    assert.equal(readFileSync(pfad,"utf8"),vorher);
    gemeinsam.aendern({baseRevision:1,previewId});
    const daten = JSON.parse(readFileSync(pfad,"utf8"));
    ohneGeometrie(daten);
    daten.edges.reverse();
    writeFileSync(pfad,JSON.stringify(daten));
    const neu = gemeinsam.neuLaden();
    assert(neu.nodes[1].x>neu.nodes[2].x);
    assert.deepEqual(neu.nodes,oeffne(pfad).lesen().nodes);
    assert.deepEqual(JSON.parse(readFileSync(pfad,"utf8")),daten);
});

test("Alle Baumtypen setzen Gruppen und ehemals fixierte Knoten ohne Positionsvorgaben",t=>{
    const pfad = datei(t);
    for (const template of ["goalTree","currentRealityTree","futureRealityTree","prerequisiteTree","transitionTree"]) {
        const daten = JSON.parse(readFileSync(`Demos/${template[0].toUpperCase()+template.slice(1)}.json`,"utf8"));
        ohneGeometrie(daten);
        daten.nodes[0].fixed = true;
        daten.groups.push({id:"testgruppe",nodeIds:daten.nodes.slice(0,2).map(n=>n.id)});
        writeFileSync(pfad,JSON.stringify(daten));
        const offen = oeffne(pfad);
        const bild = offen.lesen();
        assert(bild.nodes.every(n=>[n.x,n.y,n.width,n.height].every(Number.isFinite)),template);
        assert(!pruefe(bild).issues.some(i=>i.type==="overlap"),template);
        assert.deepEqual(offen.speichern(bild),oeffne(pfad).lesen());
        ohneGeometrie(JSON.parse(readFileSync(pfad,"utf8")));
    }
});
