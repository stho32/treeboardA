"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {entwirf} from "../board/operationen.mjs";
import {baumdaten,autoLayout} from "../board/dokument.mjs";
import {auswertung} from "../board/ebenen.mjs";
import {astLoeschen,baumnavigation} from "../board/ast.mjs";
import {layerEltern,layerPfad,layerAusschnitt,layerVerweise} from "../board/layer.mjs";
import {drucklayout} from "../layout/druck.mjs";
import {mitWegen} from "../layout/wege.mjs";
import {validiere} from "../server/datei.mjs";
import {softwarequalitaet} from "./softwarequalitaet.mjs";

const leer = {version:1,revision:0,nodes:[],edges:[],groups:[],strokes:[]};
const aendere = (board,...operations)=>entwirf(board,{operations});
const ids = board=>board.nodes.map(n=>n.id);
const layer = (board,id)=>board.nodes.find(n=>n.id===id).layerParentId;
const kind = (id,parentId,layerParentId)=>({op:"addChild",id,parentId,edgeId:id+"-p",text:id,layerParentId});

function beispiel() {
    return aendere(leer,{op:"setTreeType",treeType:"goalTree"},{op:"addNode",id:"ziel",classId:"goal"},
        kind("lieferung","ziel"),kind("qualität","ziel"),kind("bestand","lieferung","lieferung"),
        kind("transport","lieferung","lieferung"),kind("spedition","transport"),kind("menge","bestand","bestand"),
        {op:"addSibling",id:"meldung",siblingId:"menge",edgeId:"meldung-p",text:"Meldebestand"},
        {op:"addAssessment",id:"lage",date:"2026-12-18",scale:"schulnoten",entries:[
            {targetId:"menge",value:2},{targetId:"meldung",value:4}]},
        {op:"setCheck",targetId:"spedition",status:"discuss"});
}

test("Jeder Layer enthält seine Wurzel und direkte Mitglieder, unabhängig von der fachlichen Tiefe",()=>{
    const board = beispiel();
    assert.deepEqual(layerEltern(board),new Set(["lieferung","bestand"]));
    assert.deepEqual(layerPfad(board,"bestand").map(n=>n.id),["lieferung","bestand"]);
    assert.deepEqual(ids(layerAusschnitt(board)),["ziel","lieferung","qualität"]);
    const innen = layerAusschnitt(board,"lieferung");
    assert.deepEqual(ids(innen),["lieferung","bestand","transport","spedition"]);
    assert.equal(layer(board,"spedition"),"lieferung");
    assert.equal(layer(board,"meldung"),"bestand");
    assert.deepEqual(innen.edges.map(k=>k.id),["bestand-p","transport-p","spedition-p"]);
    assert.deepEqual(ids(layerAusschnitt(board,"bestand")),["bestand","menge","meldung"]);
    const nav = baumnavigation(autoLayout(innen));
    assert.equal(nav.start,"lieferung");
    assert.equal(nav.gehe("spedition","ArrowUp"),"transport");
    assert.equal(nav.gehe("lieferung","ArrowUp"),"lieferung");
    assert.equal(auswertung(board,board.assessments[0]).get("ziel").note,3);
    assert.deepEqual(validiere(baumdaten(board)),board);
    assert.equal(layerAusschnitt(leer),leer);
    assert.throws(()=>layerAusschnitt(board,"unbekannt"),/Layer/);
});

test("Verschachteln und Auflösen lassen fachliche Kanten, Nummern, Prüfungen und Bewertungen intakt",()=>{
    const original = beispiel();
    const einLayer = aendere(original,{op:"dissolveLayer",id:"lieferung"});
    assert.equal(layer(einLayer,"bestand"),undefined);
    assert.equal(layer(einLayer,"menge"),"bestand");
    assert.deepEqual(layerPfad(einLayer,"bestand").map(n=>n.id),["bestand"]);
    const neu = aendere(einLayer,{op:"moveBranchToLayer",id:"lieferung"});
    assert.deepEqual(baumdaten(neu),baumdaten(original));
    const flach = aendere(original,{op:"dissolveLayer",id:"bestand"},{op:"dissolveLayer",id:"lieferung"});
    assert.deepEqual(ids(layerAusschnitt(flach)),ids(original));
    assert(!flach.nodes.some(n=>"layerParentId" in n));
    assert.deepEqual(flach.assessments,original.assessments);
    assert.deepEqual(flach.edges,original.edges);
    const wieder = aendere(flach,{op:"moveBranchToLayer",id:"lieferung"},{op:"moveBranchToLayer",id:"bestand"});
    assert.deepEqual(baumdaten(wieder),baumdaten(original));
    assert.equal(layer(aendere(wieder,{op:"update",id:"menge",layerParentId:null}),"menge"),undefined);
});

test("Die Layer-Wurzel bleibt der Einstieg, auch bei freien Formen und einem abweichenden Elternpfeil",()=>{
    const board = aendere(leer,{op:"addNode",id:"a"},{op:"addNode",id:"b"},
        {op:"addNode",id:"frei",layerParentId:"b"},{op:"update",id:"a",layerParentId:"b"},
        {op:"addEdge",id:"ba",from:"b",to:"a",role:"primary"},kind("kind","b","b"));
    const teil = layerAusschnitt(board,"b");
    const bild = autoLayout(teil);
    const nav = baumnavigation(bild);
    assert.equal(nav.start,"b");
    assert.equal(nav.gehe("frei","Home"),"b");
    assert.equal(nav.gehe("b","ArrowUp"),"b");
    assert.equal(nav.gehe("b","ArrowDown"),"kind");
    assert.deepEqual(bild.edges,board.edges);
    for (const ansicht of [bild,autoLayout({...teil,columns:true}),autoLayout({...teil,compactWidth:320}),
        drucklayout(teil,{mode:"keep"}).board,drucklayout(teil,{mode:"layout"}).board]) {
        const wurzel = ansicht.nodes.find(n=>n.id==="b");
        for (const n of ansicht.nodes.filter(n=>n!==wurzel))
            assert(ansicht.columns ? n.x>wurzel.x+wurzel.width : n.y>wurzel.y+wurzel.height,n.id);
        assert.deepEqual(ansicht.edges.map(k=>k.id),board.edges.map(k=>k.id));
    }
    assert.equal(baumnavigation(board).gehe("b","ArrowUp"),"a");
    assert(!("layerRootId" in baumdaten(bild)));
    const pfeil = mitWegen(bild).edges.find(k=>k.id==="kind-p");
    assert.equal(pfeil.via[0].y,bild.nodes.find(n=>n.id==="kind").y);
    assert.equal(pfeil.via.at(-1).y,bild.nodes.find(n=>n.id==="b").y+bild.nodes.find(n=>n.id==="b").height);
});

test("Eigene Lösungen wechseln mit ihrem Ast, geteilte Schritte behalten ihre anderen Bezüge",()=>{
    const vorher = aendere(beispiel(),{...kind("loesung","transport"),classId:"solution"},
        kind("schritt","loesung"),{...kind("gemeinsam","spedition"),classId:"solution"},
        {op:"addEdge",id:"anderswo",from:"gemeinsam",to:"qualität",role:"reference"});
    const neu = aendere(vorher,{op:"moveBranchToLayer",id:"transport"});
    assert.deepEqual(ids(layerAusschnitt(neu,"transport")),["transport","spedition","loesung","schritt"]);
    assert.equal(layer(neu,"gemeinsam"),"lieferung");
    assert.deepEqual(neu.edges,vorher.edges);
    assert.deepEqual(layerVerweise(neu).get("gemeinsam").map(v=>v.ziel.id),["spedition","qualität"]);
    const innen = aendere(neu,{op:"moveBranchToLayer",id:"loesung"});
    const bild = autoLayout(layerAusschnitt(innen,"loesung"));
    assert.deepEqual(ids(bild),["loesung","schritt"]);
    assert.equal(baumnavigation(bild).gehe("loesung","ArrowDown"),"schritt");
    assert.deepEqual(ids(drucklayout(bild).board),ids(bild));
    const mitForm = aendere(innen,{op:"addNode",id:"form",text:"Freier Text",shape:"text",layerParentId:"loesung"});
    const ansicht = autoLayout(layerAusschnitt(mitForm,"loesung"));
    for (const stand of [ansicht,drucklayout(ansicht,{mode:"layout"}).board]) {
        const [wurzel,schritt,form] = stand.nodes;
        assert(wurzel.y+wurzel.height<Math.min(schritt.y,form.y));
        assert.deepEqual(stand.edges.map(k=>k.id),["schritt-p"]);
    }
});

test("Vorlagen, Striche und explizite Zuordnungen berücksichtigen den gewählten Layer",()=>{
    const neu = aendere(leer,{op:"addNode",id:"wurzel"},{op:"insertTemplate",template:"goalTree",id:"t",layerParentId:"wurzel"},
        kind("a","t:factor1","t:factor1"),kind("b","a",null),
        {op:"addSibling",id:"c",text:"C",siblingId:"b",edgeId:"c-p"},
        {op:"addStroke",id:"s",layerParentId:"b",stroke:"#113355",points:[{x:1,y:1},{x:2,y:2}]});
    assert.deepEqual(ids(layerAusschnitt(neu)),["wurzel","b","c"]);
    assert.equal(layerAusschnitt(neu,"wurzel").nodes.length,6);
    assert.equal(layerAusschnitt(neu,"b").strokes.length,1);
    assert.throws(()=>aendere(neu,{op:"remove",id:"b"}),/Layer/);
    assert.throws(()=>aendere(neu,{op:"update",id:"s",layerParentId:"fehlt"}),/Layer/);
    const ohne = aendere(neu,{op:"dissolveLayer",id:"b"});
    assert.equal(layerAusschnitt(ohne).strokes[0].id,"s");
    assert.equal(ohne.strokes[0].layerParentId,undefined);
});

test("Fehlende, eigene und zyklische Layer-Parents sowie versteckte Löschungen werden abgefangen",()=>{
    const board = beispiel();
    const vorher = structuredClone(board);
    for (const layerParentId of ["",false,42,"falsch","lieferung-p","lieferung","menge"]) {
        assert.throws(()=>aendere(board,{op:"update",id:"lieferung",layerParentId}),/Layer/);
        const daten = baumdaten(board);
        daten.nodes[1].layerParentId = layerParentId;
        assert.throws(()=>validiere(daten),/Layer/);
    }
    for (const id of ["lieferung","bestand"]) {
        for (const op of ["remove","removeBranch"]) assert.throws(()=>aendere(board,{op,id}),/Layer/);
    }
    assert.throws(()=>astLoeschen(board,"ziel"),/Layer/);
    assert.throws(()=>aendere(board,{op:"dissolveLayer",id:"menge"}),/Layer/);
    assert.throws(()=>aendere(board,{op:"moveBranchToLayer",id:"menge"}),/Nachfolger/);
    const fremd = aendere(board,{op:"update",id:"spedition",layerParentId:"bestand"});
    assert.throws(()=>astLoeschen(fremd,"transport"),/anderen Layern/);
    assert.deepEqual(board,vorher);
});

test("Druck filtert Pfeile, Rahmen, Anmerkungen, Fußnoten und Freihandstriche vor der Anordnung",()=>{
    const board = aendere(beispiel(),
        {op:"group",id:"gruppe",nodeIds:["menge","meldung"],label:"Details"},
        {op:"addFootnote",id:"f",text:"Nur innen"},
        {op:"addAnnotation",id:"hinweis",targetId:"menge",footnoteId:"f",text:"Hinweis"},
        ...[null,"bestand"].map(layerParentId=>({op:"addStroke",id:"linie-"+layerParentId,layerParentId,
            stroke:"#113355",points:[{x:10,y:610},{x:110,y:610}]})));
    const vorher = structuredClone(board);
    for (const mode of ["layout","keep"]) {
        for (const id of [null,"lieferung","bestand"]) {
            const teil = layerAusschnitt(board,id);
            const druck = drucklayout(teil,{mode,multiPage:true}).board;
            assert.deepEqual(ids(druck),ids(teil));
            for (const feld of ["groups","footnotes","annotations"]) assert.equal(druck[feld].length,id==="bestand"?1:0);
            assert.deepEqual(druck.strokes.map(s=>s.id),id==="lieferung"?[]:["linie-"+id]);
            assert(druck.edges.every(k=>ids(teil).includes(k.from) && ids(teil).includes(k.to)));
        }
    }
    assert.deepEqual(board,vorher);
    const aufgeloest = aendere(board,{op:"dissolveLayer",id:"bestand"});
    assert.equal(aufgeloest.strokes[1].layerParentId,"lieferung");
});

test("Softwarequalität: alle 58 Knoten und 57 Hauptpfeile sind erreichbar, zwei Querverbindungen führen nach außen",()=>{
    const alt = aendere(leer,...softwarequalitaet());
    const neu = aendere(alt,{op:"moveBranchToLayer",id:"CSF #2"},{op:"moveBranchToLayer",id:"NC #205"});
    const ansichten = [null,"CSF #2","NC #205"].map(id=>layerAusschnitt(neu,id));
    assert.deepEqual(ansichten.map(t=>t.nodes.length),[34,20,6]);
    assert.deepEqual(new Set(ansichten.flatMap(ids)),new Set(ids(alt)));
    const pfeile = ansichten.flatMap(t=>t.edges);
    assert.equal(pfeile.filter(k=>k.role==="primary").length,57);
    assert.equal(pfeile.length,67);
    const verweise = layerVerweise(neu);
    assert.deepEqual(verweise.get("NC #205").map(v=>v.ziel.id),["NC #106","NC #310"]);
    assert.equal(verweise.get("NC #106")[0].ziel.id,"NC #205");
    assert.equal(layerVerweise(neu,false).size,0);
    assert.deepEqual(neu.edges,alt.edges);
});
