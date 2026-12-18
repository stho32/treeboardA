"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {entwirf} from "../board/operationen.mjs";
import {auswertung,notenAenderung} from "../board/ebenen.mjs";

const leer = {nodes:[],edges:[],groups:[],strokes:[]};
const aendere = (board,...operations)=>entwirf(board,{operations});
const basis = aendere(leer,...["GOAL","a","b","c"].map((id,i)=>({op:"addNode",id,x:200*i,y:200,text:id})),
    ...["a","b","c"].map(from=>({op:"addEdge",id:"p"+from,from,to:"GOAL"})),
    {op:"addEdge",id:"quer",role:"secondary",from:"a",to:"b"});
const stand = {op:"addAssessment",id:"heute",subject:"Werk",date:"2026-10-12",scale:"schulnoten",
    entries:[{targetId:"a",value:1},{targetId:"b",value:6}]};

test("Ein teilweise bewerteter Ast bleibt am Ziel erkennbar, auch wenn jedes direkte Kind eine Note hat",()=>{
    const board = aendere(basis,
        {op:"addNode",id:"d",text:"d"},{op:"addNode",id:"e",text:"e"},
        {op:"addEdge",id:"pd",from:"d",to:"b"},{op:"addEdge",id:"pe",from:"e",to:"b"},
        {...stand,entries:[{targetId:"a",note:"Noch offen"},{targetId:"c",value:2},{targetId:"d",value:2}]});
    const vorher = auswertung(board,board.assessments[0]);
    assert.equal(vorher.get("b").anzahlKinder,2);
    assert.equal(vorher.get("b").kinderOhneNote,1);
    assert.equal(vorher.get("b").note,2);
    assert.equal(vorher.get("GOAL").anzahlKinder,3);
    assert.equal(vorher.get("GOAL").kinderOhneNote,1);

    const neu = aendere(board,...notenAenderung(board,["a"],{value:2}));
    const nachher = auswertung(neu,neu.assessments[0]);
    assert.equal(nachher.get("GOAL").kinderOhneNote,0);
    assert.equal(nachher.get("b").kinderOhneNote,1);
    assert.equal(nachher.get("GOAL").teilbewertet,true);
    assert.equal(nachher.get("e").teilbewertet,false);
    assert.equal(nachher.get("GOAL").note,vorher.get("GOAL").note);

    const fertig = aendere(neu,...notenAenderung(neu,["e"],{value:2}));
    const vollstaendig = auswertung(fertig,fertig.assessments[0]);
    assert.equal(vollstaendig.get("b").teilbewertet,false);
    assert.equal(vollstaendig.get("GOAL").teilbewertet,false);
    assert.equal(vollstaendig.get("GOAL").note,2);
});

test("Sammelnoten ersetzen nur die Auswahl, die Null löscht keine Begründungen und erzeugt keine leeren Einträge",()=>{
    const board = aendere(basis,{...stand,entries:[...stand.entries,{targetId:"c",note:"Prüfen"}]});
    const ids = ["GOAL","a","c"];
    const neu = aendere(board,...notenAenderung(board,ids,{value:3}));
    const werte = auswertung(neu,neu.assessments[0]);
    assert.deepEqual(ids.map(id=>werte.get(id).note),[3,3,3]);
    assert.deepEqual(werte.get("b").eintrag,stand.entries[1]);
    const zurueck = aendere(neu,...notenAenderung(neu,ids,{value:undefined}));
    const danach = auswertung(zurueck,zurueck.assessments[0]);
    assert.equal(danach.get("GOAL").note,6);
    assert.equal(danach.get("c").eintrag.note,"Prüfen");
    assert.deepEqual(notenAenderung(zurueck,ids,{value:undefined}),[]);
});

test("Lagebilder lassen sich nur mit Schulnoten anlegen und fortschreiben",()=>{
    const board = aendere(basis,stand);
    for (const scale of ["ampel3","grade4","stufen5","stufen10"]) {
        assert.throws(()=>aendere(basis,{...stand,scale,entries:[]}),/schulnoten/);
        assert.throws(()=>aendere(board,{op:"update",id:stand.id,scale,entries:[]}),/schulnoten/);
    }
    assert.throws(()=>aendere(board,{op:"update",id:stand.id,entries:[{targetId:"a",value:"grün"}]}),/Bewertung/);
});

test("S105: Bewertungen ruhen beim Profilwechsel und bleiben beim Wechsel zurück erhalten",()=>{
    const zielbaum = aendere(basis,stand);
    for (const treeType of ["currentRealityTree","futureRealityTree","prerequisiteTree","transitionTree"]) {
        const wechsel = {op:"setTreeType",treeType};
        assert.throws(()=>aendere(basis,wechsel,stand),/Goal Tree/);
        const netz = aendere(zielbaum,wechsel);
        assert.throws(()=>aendere(netz,{op:"update",id:stand.id,entries:[]}),/Goal Tree/);
        const zurueck = aendere(netz,{op:"setTreeType",treeType:"goalTree"});
        assert.deepEqual(zurueck.assessments,zielbaum.assessments);
    }
});

test("S73: Zehntelnoten fließen in Schnitt, Verteilung und Lageindex ein",()=>{
    const bild = {...stand,entries:[{targetId:"a",value:2.3},{targetId:"b",value:3.5}]};
    const ziel = auswertung(aendere(basis,bild),bild).get("GOAL");
    assert.equal(ziel.note,2.9);
    assert.equal(ziel.index,62);
    assert.equal(ziel.kritisch,1);
    assert.deepEqual(ziel.verteilung,[{wert:2.3,anzahl:1},{wert:3.5,anzahl:1}]);
    for (const value of [0.9,6.1,2.35,"2.3"])
        assert.throws(()=>aendere(basis,{...bild,entries:[{targetId:"a",value}]}),/Bewertung/);
});

test("Der Lageindex verwendet den ungerundeten Notendurchschnitt",()=>{
    const bild = {...stand,entries:[{targetId:"a",value:2.3},{targetId:"b",value:2.4}]};
    const ziel = auswertung(aendere(basis,bild),bild).get("GOAL");
    assert.equal(ziel.note,2.4);
    assert.equal(ziel.index,73);
});

test("S54–60: Befunde und Notizen an Pfeilen, Statusverlauf und Schutz vor falschen Verweisen",()=>{
    const notiz = {op:"addNote",id:"text",kind:"workshop",text:"Rückfrage",targetId:"quer"};
    const befund = {op:"addFinding",id:"f",targetId:"quer",criterion:"Notwendigkeit",severity:"objection",question:"Ist a notwendig?"};
    const mit = aendere(basis,notiz,befund);
    assert.throws(()=>aendere(basis,{...notiz,targetId:"fehlt"}),/Ziel/);
    assert.throws(()=>aendere(mit,{op:"reviewFinding",id:"f",status:"rejected"}),/Begründung/);
    const entscheidung = aendere(mit,{op:"reviewFinding",id:"f",status:"rejected",reason:"Beleg vorhanden"},
        {op:"update",id:"text",text:"Geklärt"});
    assert.equal(entscheidung.findings[0].history.at(-1).reason,"Beleg vorhanden");
    assert.equal(entscheidung.notes[0].text,"Geklärt");
    assert.equal(auswertung(mit).get("GOAL").offen.length,1);
    assert.equal(auswertung(entscheidung).get("GOAL").offen.length,0);
    assert.equal(auswertung(entscheidung).get("GOAL").geprueft,1);
    assert.equal(aendere(entscheidung,{op:"remove",id:"text"}).notes.length,0);
    assert.deepEqual(entscheidung.nodes,basis.nodes);
});

test("S76: Pro Datei ein Lagebild, jede bewertete Bedingung genau einmal",()=>{
    const alt = {...stand,id:"alt",date:"2026-10-01",entries:[{targetId:"a",value:6},{targetId:"b",value:6}]};
    const board = aendere(basis,stand);
    assert.throws(()=>aendere(board,{...alt,subject:"Anderes Team"}),/Lagebild/);
    const werte = auswertung(board,stand);
    const ziel = werte.get("GOAL");
    assert.equal(ziel.index,50);
    assert.equal(ziel.note,3.5);
    assert.equal(ziel.kritisch,1);
    assert.equal(ziel.anzahl,3);
    assert.equal(ziel.bewertet,2);
    assert.equal(aendere(board,{op:"update",id:stand.id,date:alt.date}).assessments[0].date,alt.date);
    assert.equal(werte.get("c").index,null);
    assert.equal(werte.get("a").index,100);
    assert.equal(werte.get("b").index,0);
    assert.throws(()=>aendere(basis,{...stand,entries:[{targetId:"fehlt",value:6}]}),/Ziel/);
});
