"use strict";
import test from "node:test";
import assert from "node:assert/strict";
import {route,mitWegen,aufwaertslayout,ruecklauf} from "../layout/wege.mjs";
import {lesebaum} from "../layout/baum.mjs";
import {softwarequalitaet} from "./softwarequalitaet.mjs";
import {entwirf} from "../board/operationen.mjs";
import {pruefe} from "../layout/review.mjs";

test("S40: Aufwärtslayout vermeidet Rückläufe auch mitten in langen Querverbindungen",()=>{
    const operations = softwarequalitaet();
    operations.push({op:"setSpacing",align:false,levelGap:46,x:{sameGroup:10,betweenGroups:24,betweenBranches:64}},
        {op:"relayout",compactWidth:1314,upwardSecondary:true});
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations});
    const bild = mitWegen(board);
    const quer = bild.edges.filter(k=>k.role==="secondary");
    assert.equal(quer.length,12);
    for (const k of quer) {
        assert(k.via[0].y>k.via.at(-1).y,k.id);
        assert(k.via.every((p,i)=>!i || p.y<=k.via[i-1].y),k.id);
    }
    const bericht = pruefe(bild);
    assert.equal(bericht.errors,0);
    assert(!bericht.crossings.some(k=>k.ids.every(id=>!quer.some(q=>q.id===id))));
});

test("S40: die Vorschau ignoriert alte Fixierungen, respektiert Zyklen und schont das Original",()=>{
    const quelle = {id:"quelle",shape:"rect",x:0,y:0,width:100,height:60};
    const ziel = {...quelle,id:"ziel",x:300,y:200};
    const quer = {id:"quer",role:"secondary",from:"quelle",to:"ziel"};
    const board = {nodes:[quelle,ziel],edges:[quer],groups:[],strokes:[]};
    const frei = aufwaertslayout(board);
    assert(frei.nodes[0].y>ziel.y+ziel.height);
    assert.equal(quelle.y,0);
    assert(!mitWegen(frei).edges.some(ruecklauf));
    const hindernis = {...quelle,id:"hindernis",y:220};
    const eng = aufwaertslayout({...board,nodes:[quelle,ziel,hindernis]});
    assert.equal(eng.nodes[0].y,frei.nodes[0].y,"Der kürzere Pfeilauslauf passt in die Lücke über der Quelle.");
    assert.equal(pruefe(mitWegen(eng)).errors,0);
    assert(!mitWegen(eng).edges.some(ruecklauf));
    quelle.fixed = true;
    assert.equal(aufwaertslayout(board).nodes[0].y,frei.nodes[0].y);
    delete quelle.fixed;
    board.edges.push({id:"haupt",from:"ziel",to:"quelle"});
    assert.deepEqual(aufwaertslayout(board).nodes,board.nodes);
});

test("S39: lange Äste nutzen die freie Höhe und weichen Boxen und anderen Pfeilen aus",()=>{
    const ziel = {id:"GOAL",shape:"rect",x:300,y:0,width:100,height:60};
    const quelle = {...ziel,id:"quelle",x:0,y:660,astabstand:60};
    const ast = {id:"ast",from:"quelle",to:"GOAL"};
    const frei = mitWegen({nodes:[ziel,quelle],edges:[ast]});
    const mitte = bild=>bild.edges[0].via.find(p=>p.y<400);
    assert(mitte(frei).y>300 && mitte(frei).x>150);
    const sperre = {...ziel,id:"sperre",x:125,y:300,width:150,height:120};
    const eng = mitWegen({nodes:[ziel,quelle,sperre],edges:[ast]});
    assert.equal(pruefe(eng).errors,0);
    const oben = {...ziel,id:"oben",x:170,y:170};
    const unten = {...oben,id:"unten",y:500};
    const quer = {id:"quer",from:"unten",to:"oben"};
    const geteilt = mitWegen({nodes:[ziel,quelle,oben,unten],edges:[ast,quer]});
    assert.deepEqual(pruefe(geteilt).crossings,[]);
    assert.equal(pruefe(geteilt).errors,0);
    assert.notEqual(geteilt.edges[0].d,frei.edges[0].d);
});

test("S03: Umweg wächst mit dem Hindernis und verschwindet nach dem Verschieben",()=>{
    const a = {id:"a",shape:"ellipse",x:0,y:0,width:100,height:50};
    const b = {...a,id:"b",shape:"diamond",x:400};
    const c = {...a,id:"c",x:200,y:90};
    const nodes = [a,b,c];
    const kante = {id:"ab",from:"a",to:"b"};
    const direkt = route(kante,nodes);
    assert.deepEqual(direkt,[{x:100,y:25},{x:400,y:25}]);
    c.y = -10;
    for (const height of [60,120]) {
        c.height = height;
        const via = route(kante,nodes);
        assert(via.length>2);
        assert.deepEqual(pruefe({nodes,edges:[{...kante,via}]}).issues,[]);
        assert(Math.abs(Math.hypot((via[0].x-50)/50,(via[0].y-25)/25)-1)<1e-8);
        assert(Math.abs(Math.abs(via.at(-1).x-450)/50+Math.abs(via.at(-1).y-25)/25-1)<1e-8);
    }
    c.y = 90;
    assert.deepEqual(route(kante,nodes),direkt);
});

test("Goal Tree: jeder Pfeil verlässt oben die Quelle und erreicht das Ziel unten, auch bei Gegenrichtung",()=>{
    const box = (id,x,y)=>({id,x,y,width:120,height:60,shape:"rect"});
    const nodes = [box("GOAL",200,0),box("a",0,200),box("b",400,200),box("c",150,400)];
    const edges = ["GOAL","a","b","c"].map(to=>({id:"a-"+to,from:"a",to,role:"secondary"})).filter(k=>k.to!=="a");
    const bild = mitWegen({nodes,edges});
    pruefeAnschluesse(bild);
    const aus = bild.edges.map(k=>k.via[0].x).sort((a,b)=>a-b);
    const umgekehrt = edges.map(k=>({...k,from:k.to,to:k.from}));
    const ein = mitWegen({nodes,edges:umgekehrt}).edges.map(k=>k.via.at(-1).x).sort((a,b)=>a-b);
    assert.deepEqual(aus,ein);
    assert(aus[0]<30 && aus[2]>90);
});

test("S37: freie Rechtecke verteilen die Anschlüsse auf der gemeinsamen Seite",()=>{
    const box = (id,x,y)=>({id,x,y,width:150,height:90,shape:"rect"});
    const nodes = [box("a",200,300),box("b",400,0),box("c",0,0)];
    const edges = ["b","c"].map(to=>({id:to+"-pfeil",from:"a",to}));
    const [rechts,links] = mitWegen({nodes,edges}).edges;
    assert.deepEqual([links.via[0].x,rechts.via[0].x],[244,306]);
    for (const k of [links,rechts]) {
        assert.equal(k.via.at(-2).x,k.via.at(-1).x);
        assert(k.via.at(-2).y-k.via.at(-1).y>=10);
    }
});

test("S37: zwei Ausgänge bleiben auf der Kontur und teilen die Seite auch bei einem Hindernis",()=>{
    for (const shape of ["rect","ellipse","diamond"]) {
        const quelle = {id:"a",x:0,y:100,width:120,height:100,shape};
        const nodes = [quelle,{...quelle,id:"b",x:500,y:40},{...quelle,id:"c",x:500,y:160},
            {id:"hindernis",x:220,y:40,width:70,height:110,shape:"rect"}];
        const edges = ["b","c"].map(to=>({id:"nach-"+to,from:"a",to}));
        const bild = mitWegen({nodes,edges});
        assert.deepEqual(bild.edges.map(k=>k.via[0].y),[131.5,168.5]);
        for (const k of bild.edges) {
            const {x,y} = k.via[0];
            if (shape==="ellipse") assert(Math.abs(Math.hypot((x-60)/60,(y-150)/50)-1)<1e-8);
            if (shape==="diamond") assert(Math.abs((x-60)/60+Math.abs(y-150)/50-1)<1e-8);
        }
        assert.equal(pruefe(bild).errors,0);
    }
});

test("S30: acht Geschwister bleiben nebeneinander, auch bei asymmetrischen Teilbäumen",()=>{
    const operations = [{op:"addNode",id:"GOAL",text:"Ziel"}];
    for (let i=0;i<8;i++) {
        operations.push({op:"addNode",id:"k"+i,text:"Bedingung "+i+" mit einer längeren Aussage"},
            {op:"addEdge",id:"e"+i,from:"k"+i,to:"GOAL"});
    }
    for (let i=0;i<4;i++) operations.push({op:"addNode",id:"u"+i,text:"Unterbedingung "+i},
        {op:"addEdge",id:"p"+i,from:"u"+i,to:"k0"});
    const bild = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:[...operations,{op:"relayout"}]});
    const [ziel,...kinder] = bild.nodes.slice(0,9);
    const mitte = k=>k.x+k.width/2;
    assert.equal(new Set(kinder.map(k=>k.y)).size,1);
    assert.equal(mitte(ziel),(mitte(kinder[0])+mitte(kinder[7]))/2);
    assert(kinder[7].x+kinder[7].width-kinder[0].x>2000);
    assert.deepEqual(pruefe(mitWegen(bild)).crossings,[]);
});

test("S31: kompakte Familien nutzen Höhe, NC 320 hält seine drei Kinder nah",()=>{
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:softwarequalitaet()});
    const breite = bild=>Math.max(...bild.nodes.map(k=>k.x+k.width))-Math.min(...bild.nodes.map(k=>k.x));
    const bild = lesebaum(board,1376);
    assert(breite(bild)<breite(board)*.75);
    const eltern = bild.nodes.find(k=>k.id==="NC #320");
    const kinder = bild.nodes.filter(k=>["NC #300","NC #324","NC #310"].includes(k.id));
    assert.equal(kinder.length,3);
    for (const kind of kinder) {
        const luecke = kind.y-eltern.y-eltern.height;
        assert(luecke>=32 && luecke<=60);
    }
    const haupt = mitWegen({...bild,edges:bild.edges.filter(k=>k.role!=="secondary")});
    assert.equal(pruefe(haupt).crossings.length,0);
    assert.equal(pruefe(mitWegen(bild)).errors,0);
});

test("S32: auch die zwölf Querverbindungen steigen auf, ohne die Hauptäste zu kreuzen",()=>{
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:softwarequalitaet()});
    for (const bild of [board,lesebaum(board,1314)]) {
        const boxen = new Map(bild.nodes.map(k=>[k.id,k]));
        for (const k of bild.edges) {
            const ziel = boxen.get(k.to);
            assert(boxen.get(k.from).y>ziel.y+ziel.height,k.id);
        }
        const bericht = pruefe(mitWegen(bild));
        assert.equal(bericht.errors,0);
        const neben = new Set(bild.edges.filter(k=>k.role==="secondary").map(k=>k.id));
        assert.equal(neben.size,12);
        assert(bericht.crossings.every(k=>k.ids.some(id=>neben.has(id))));
    }
});

test("S33: fünf Bedingungen von NC #205 stehen versetzt, schmaler und mit freien Pfeilwegen",()=>{
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:softwarequalitaet()});
    for (const breite of [810,1314,1500]) {
        const bild = mitWegen(lesebaum(board,breite));
        const pfeile = bild.edges.filter(k=>k.to==="NC #205");
        const kinder = bild.nodes.filter(n=>pfeile.some(k=>k.from===n.id));
        assert.equal(kinder.length,5);
        assert.equal(new Set(kinder.map(k=>k.y)).size,2);
        const platz = Math.max(...kinder.map(k=>k.x+k.width))-Math.min(...kinder.map(k=>k.x));
        assert(platz<kinder.reduce((summe,k)=>summe+k.width,0)*.8);
        assert(pfeile.every(k=>k.d));
        const bericht = pruefe(bild);
        assert.equal(bericht.errors,0);
        assert(!bericht.crossings.some(k=>k.ids.some(id=>pfeile.some(p=>p.id===id))));
    }
});

test("S34: Geschwister mit Querverbindung teilen sich zwei Reihen unter NC #311",()=>{
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:softwarequalitaet()});
    for (const breite of [810,1314,1500]) {
        const bild = mitWegen(lesebaum(board,breite));
        const pfeile = bild.edges.filter(k=>k.to==="NC #311");
        const kinder = bild.nodes.filter(n=>pfeile.some(k=>k.from===n.id));
        const reihen = new Set(kinder.map(k=>k.y));
        assert.equal(reihen.size,2);
        for (const y of reihen) assert(kinder.filter(k=>k.y===y).length>=2);
        const quelle = kinder.find(k=>k.id==="NC #312");
        const ziel = kinder.find(k=>k.id==="NC #313");
        assert(quelle.y>ziel.y+ziel.height);
        const platz = Math.max(...kinder.map(k=>k.x+k.width))-Math.min(...kinder.map(k=>k.x));
        assert(platz<kinder.reduce((summe,k)=>summe+k.width,0)*.8);
        const bericht = pruefe(bild);
        assert.equal(bericht.errors,0);
        assert(!bericht.crossings.some(k=>k.ids.some(id=>pfeile.some(p=>p.id===id))));
    }
});

test("S36: relayout staffelt freie Gruppen ohne Vorlage, besondere Kennungen oder Breitenvorgabe",()=>{
    const operations = [{op:"addNode",id:"freigabe",text:"Freigabe"}];
    for (const id of ["analyse","entwurf","bau","test","abnahme"]) {
        operations.push({op:"addNode",id,text:"Ergebnis aus "+id+" liegt vor"},
            {op:"addEdge",id:"von-"+id,from:id,to:"freigabe"});
    }
    const ordne = align=>entwirf({nodes:[],edges:[],groups:[],strokes:[]},{
        operations:[...operations,{op:"setSpacing",align},{op:"relayout"}]});
    const breite = bild=>Math.max(...bild.nodes.map(k=>k.x+k.width))-Math.min(...bild.nodes.map(k=>k.x));
    for (const mitQuer of [false,true]) {
        if (mitQuer) operations.push({op:"addEdge",id:"quer",from:"bau",to:"test",role:"secondary"});
        const bild = ordne(false);
        const kinder = bild.nodes.slice(1);
        assert.equal(new Set(kinder.map(k=>k.y)).size,2);
        assert(breite(bild)<breite(ordne(true))*.8);
        const bericht = pruefe(mitWegen(bild));
        assert.equal(bericht.errors,0);
        assert.deepEqual(bericht.crossings,[]);
        if (mitQuer) assert(kinder[2].y>kinder[3].y+kinder[3].height);
        else assert.equal(new Set(ordne(true).nodes.slice(1).map(k=>k.y)).size,1);
        assert.deepEqual(entwirf(bild,{operations:[{op:"relayout"}]}),bild);
    }
});

test("S32: ein Kreis dreht den Hauptfluss nicht um",()=>{
    const operations = [{op:"insertTemplate",template:"goalTree",id:"t"},
        {op:"addEdge",id:"zurueck",from:"t:goal",to:"t:condition1",role:"secondary"},{op:"relayout"}];
    const bild = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations});
    assert(bild.nodes[0].y<bild.nodes[1].y && bild.nodes[1].y<bild.nodes[3].y);
    assert.equal(bild.nodes[0].y,30);
});

test("Softwarequalität: kreuzungsfreie Hierarchie und feste Anschlussseiten",()=>{
    const board = entwirf({nodes:[],edges:[],groups:[],strokes:[]},{operations:softwarequalitaet()});
    const haupt = board.edges.filter(k=>k.role!=="secondary");
    const baum = mitWegen({...board,edges:haupt});
    assert.equal(baum.edges.filter(k=>k.d).length,57);
    assert.deepEqual(pruefe(baum).crossings,[]);
    pruefeAnschluesse(mitWegen(board));
    for (const breite of [1376,810]) {
        const bild = mitWegen(lesebaum(board,breite));
        assert.equal(bild.edges.length,69);
        pruefeAnschluesse(bild);
        assert.deepEqual(pruefe(bild).issues.filter(b=>b.severity==="error"),[]);
    }
});

function pruefeAnschluesse({nodes,edges}) {
    for (const k of edges) {
        const von = nodes.find(n=>n.id===k.from),nach = nodes.find(n=>n.id===k.to);
        assert.equal(k.via[0].y,von.y,k.id);
        assert(k.via[1].y<von.y,k.id);
        assert.equal(k.via.at(-1).y,nach.y+nach.height,k.id);
        assert(k.via.at(-2).y>nach.y+nach.height,k.id);
    }
    for (const box of nodes) {
        const xs = edges.filter(k=>k.from===box.id).map(k=>k.via[0].x).sort((a,b)=>a-b);
        if (!xs.length) continue;
        assert(Math.abs((xs[0]+xs.at(-1))/2-box.x-box.width/2)<1e-6);
        for (let i=1;i<xs.length;i++) assert(Math.abs(xs[i]-xs[i-1]-Math.min(105,(box.width-26)/xs.length))<1e-6);
    }
}

test("S107: Das Board merkt sich die Staffelbreite, bis sie ausdrücklich abgeschaltet wird",()=>{
    const leer = {nodes:[],edges:[],groups:[],strokes:[]};
    const breite = bild=>Math.max(...bild.nodes.map(k=>k.x+k.width))-Math.min(...bild.nodes.map(k=>k.x));
    const orte = bild=>bild.nodes.map(k=>[k.id,k.x,k.y]);
    const gestaffelt = entwirf(leer,{operations:[...softwarequalitaet(),{op:"relayout",compactWidth:1376}]});
    assert.equal(gestaffelt.compactWidth,1376);

    const erneut = entwirf(gestaffelt,{operations:[{op:"relayout"}]});
    assert.deepEqual(orte(erneut),orte(gestaffelt),"Ein Anordnen ohne Angabe staffelt wie zuvor.");
    assert.equal(erneut.compactWidth,1376);

    const spalten = entwirf(gestaffelt,{operations:[{op:"relayout",columns:true}]});
    assert.equal(spalten.compactWidth,1376,"Ziel links setzt die Staffelung nur für diesen Lauf aus.");
    assert.throws(()=>entwirf(gestaffelt,{operations:[{op:"relayout",columns:true,compactWidth:1376}]}),/Kompakte Anordnung/);

    const flach = entwirf(gestaffelt,{operations:[{op:"relayout",compactWidth:false}]});
    assert.equal(flach.compactWidth,undefined);
    assert(breite(gestaffelt)<breite(flach)*.8,`${breite(gestaffelt)} gegen ${breite(flach)}`);
    assert.deepEqual(orte(entwirf(flach,{operations:[{op:"relayout"}]})),orte(flach));
});
