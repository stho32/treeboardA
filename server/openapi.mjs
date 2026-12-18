"use strict";
import {schemas,ref,auswahl,liste,objekt,text,id,revision,zahl,bool,punkt,rechteck,pruefstatus,layerParentId} from "./schemata.mjs";
import {maxAnfrage,maxBoard} from "../board/grenzen.mjs";

export const einstieg = {
    name:"Treeboard",apiVersion:"1",documentation:"/api/openapi.json",
    links:{board:"/api/board",changes:"/api/changes",tags:"/api/tags",nodes:"/api/nodes",checks:"/api/checks",rules:"/api/rules",templates:"/api/templates",events:"/api/events"}
};

const paths = {};
export const openapi = {
    openapi:"3.1.0",servers:[{url:"/"}],
    info:{title:"Treeboard",version:einstieg.apiVersion,description:"Eine Datei pro Server. Lokal und im freigegebenen privaten IPv4-Subnetz gleiche Schreibrechte. Host muss der Zieladresse samt Port entsprechen; Origin, falls gesetzt, derselben HTTP-Adresse. Alle GET-Routen unterstützen HEAD ohne Inhalt. Erst /api/board lesen, dann /api/changes mit der aktuellen revision als baseRevision senden. Details zu Feldern und Baumregeln: /api/docs."},
    paths,components:{schemas},"x-limits":{requestBytes:maxAnfrage,runtimeBoardBytes:maxBoard},
    "x-browser-actions":{
        "Erste Aussage, Form, Freitext":["addNode"],"Kind, neue Lösung":["addChild"],"Nachbar":["addSibling"],
        "Ast löschen":["removeBranch"],"Verknüpfung, bestehende Lösung":["addEdge"],
        "Layer anlegen":["moveBranchToLayer","addChild","addNode","addStroke"],"Layer auflösen":["dissolveLayer"],
        "Knoten, Pfeil, Farbe, Breite, Kennung, Beschreibung, Tag-Zuordnung":["update"],
        "Reihenfolge":["orderChildren"],"Gruppe":["group","update","ungroup"],"Einzelnes Element löschen":["remove"],
        "Prüfstatus und Hinweis":["setCheck"],"Stichtag und Lagebild":["addAssessment","update"],"Note und Begründung":["setAssessmentEntry"],
        "Notiz und Befund":["addNote","addFinding","reviewFinding"],"Darstellung":["setTreeType","insertTemplate","setClass","setNumberRange"],
        "Anordnung":["setSpacing","relayout"],"Linie und Freihand":["addStroke"],"Anmerkung mit Fußnote":["addFootnote","addAnnotation"],
        "UND/ODER und Spannung":["addLogicGroup","addTensionGroup"],"Tags verwalten":["addTag","update","removeTag"]
    }
};

const json = (schema,examples)=>({"application/json":{schema,examples}});
const parameter = (name,schema,description)=>({name,in:"query",schema,description});
const beispiel = value=>({value});
const konflikt = {stale:beispiel({error:"Veraltete Revision.",revision:8})};
const fehler = {
    400:"Ungültige Eingabe oder Überdeckung. Den Stapel korrigieren; keine Teiländerungen.",
    403:"Unzulässiger Host, Ursprung oder Zugriff über LAN.",
    404:"Unbekannte Route.",
    409:"Konflikt. Board erneut lesen, Änderungen abgleichen und neu bestätigen. Bei externer Dateiänderung zuerst neu laden.",
    413:`Maximal ${maxAnfrage} Byte pro Anfrage und ${maxBoard} Byte pro kompaktem Laufzeitboard (UTF-8, einschließlich Geometrie und Platz für die nächste Revision).`,415:"Content-Type application/json erforderlich.",500:"Dateizugriff fehlgeschlagen."
};
schemas.Error = objekt({error:text,revision,issues:liste(ref("Issue"))},["error"]);
schemas.Issue = objekt({type:auswahl("annotationHit","overlap","alignment","spacing","edgeHit","crossing"),severity:auswahl("error","warning"),
    ids:liste(id),overlapX:zahl,overlapY:zahl,actual:zahl,target:zahl,reason:text,point:punkt,bridgeEdge:id,bridge:bool,angle:zahl,clearance:zahl},
    ["type","severity","ids"]);
function route(method,pfad,summary,schema,{body,parameters=[],headers,description,examples,antworten,typ}={}) {
    const content = typ ? {[typ]:{schema}} : json(schema,antworten);
    const responses = {200:{description:"Erfolg",content,headers}};
    for (const [status,grund] of Object.entries(fehler)) {
        if (!body && ["413","415"].includes(status)) continue;
        responses[status] = {description:grund,content:json(ref("Error"),status==="409"?konflikt:undefined)};
    }
    const eintrag = {summary,description,parameters,responses};
    if (body) eintrag.requestBody = {required:true,content:json(body,examples)};
    (paths[pfad] ??= {})[method] = eintrag;
}

for (const pfad of ["/api","/api/"]) route("get",pfad,"Einstieg und relative Links",objekt({
    name:{const:"Treeboard"},apiVersion:{const:"1"},documentation:text,links:objekt({},[],text)
},Object.keys(einstieg)),{antworten:{start:beispiel(einstieg)}});
route("get","/api/openapi.json","Maschinenlesbarer Vertrag",objekt({openapi:text,info:objekt({}),paths:objekt({}),components:objekt({})}));
route("get","/api/docs","Anleitung und Beispiele als Markdown",text,{typ:"text/plain"});
const leer = {version:1,revision:0,nodes:[],edges:[],groups:[],strokes:[]};
const stand = objekt({revision},["revision"]);
route("get","/api/board","Gespeichertes Laufzeitboard oder bei label eine Trefferliste",
    {oneOf:[ref("Board"),liste(ref("RuntimeNode"))]},{
        parameters:[parameter("label",text,"Exakte formatierte Kennung, z. B. NC #102a. Ohne Parameter auch Board-Header.")],
        headers:{"X-Board-Name":{schema:text,description:"URL-kodierter Dateiname"},"X-Board-Access":{schema:{const:"write"}},
            "X-Board-Local":{schema:{const:"true"},description:"Nur auf 127.0.0.1"}},
        antworten:{empty:beispiel(leer)}
    });
route("put","/api/board","Ganzes Board speichern",ref("Board"),{body:{allOf:[ref("BoardFile"),
    objekt({confirmTagRemovals:liste(objekt({id,usageCount:revision},["id","usageCount"])),
        confirmLayerRemovals:liste(objekt({id,memberCount:revision},["id","memberCount"]))})]},
    description:"Aktuelle revision erforderlich. Für Rückgängig oder Wiederholen den vollständigen Stand nach Abgleich mit der aktuellen Revision senden. Entfernen verwendeter Tags mit confirmTagRemovals bestätigen. Wegfall einer belegten Layer-Wurzel oder aller direkten Mitglieder mit confirmLayerRemovals bestätigen (Anzahl der direkt zugeordneten Knoten und Striche). Auch Laufzeitboards sind zulässig; Geometrie wird neu berechnet. Jede Speicherung beendet eine Vorschau."});
route("post","/api/reload","Datei neu laden und Vorschau verwerfen",ref("Board"),{body:objekt({})});
const previewId = {...text,format:"uuid"};
schemas.Preview = objekt({previewId,baseRevision:revision,board:ref("Board")},["previewId","baseRevision","board"]);
schemas.Changes = {oneOf:[
    objekt({baseRevision:revision,mode:{...auswahl("preview","apply"),default:"apply"},layout:{const:"bottom-up",default:"bottom-up"},
        operations:liste(ref("Operation"),{minItems:1,maxItems:1200})},["baseRevision","operations"],false),
    objekt({baseRevision:revision,mode:{const:"apply",default:"apply"},previewId},["baseRevision","previewId"],false),
    objekt({mode:{const:"discard"},previewId,baseRevision:revision},["mode","previewId"],false)
]};
const beispielId = "9aabbccc-eedd-4567-8210-0123456789ab";
route("post","/api/changes","Vorschau, Verwerfen oder atomare Übernahme",
    {oneOf:[ref("Preview"),ref("Board"),objekt({revision},["revision"],false)]},{
        body:ref("Changes"),description:"preview liefert Preview ohne Schreiben. Nur eine Vorschau je Sitzung. Ihre previewId für apply oder discard einsetzen. apply liefert Board mit genau einer neuen Revision, discard nur revision.",
        examples:{preview:beispiel({baseRevision:0,mode:"preview",operations:[{op:"addNode",id:"ziel",text:"Projekt startklar"}]}),
            apply:beispiel({mode:"apply",previewId:beispielId,baseRevision:0}),discard:beispiel({mode:"discard",previewId:beispielId}),
            taggedChild:beispiel({baseRevision:1,mode:"preview",operations:[{op:"addTag",id:"r",name:"Risiko"},
                {op:"addChild",id:"a",edgeId:"az",parentId:"ziel",text:"Abnahme steht",description:"**Offen**",tagIds:["r"]}]}),
            deleteTag:beispiel({baseRevision:2,operations:[{op:"removeTag",id:"r",confirmUsage:1}]})}
    });
route("get","/api/checks","Prüfstatus und direkte Verbindungen",objekt({revision,checks:liste(objekt({...schemas.Check.properties,label:text,text})),edges:liste(ref("Edge"))}),
    {parameters:[parameter("status",pruefstatus,"Ohne Filter alle Knoten, auch ungeprüfte.")]});
route("get","/api/tags","Gespeicherte Tags mit Verwendungsanzahl",objekt({revision,tags:liste(objekt({
    ...schemas.Tag.properties,usageCount:revision},["id","name","usageCount"]))},["revision","tags"]));
route("get","/api/nodes","Gespeicherte Treffer einschließlich eingeklappter Äste",objekt({revision,nodes:liste(ref("RuntimeNode"))},["revision","nodes"]),{
    parameters:[parameter("q",text,"In ID, Kennung, Aussage und Markdown suchen, unabhängig von Großschreibung."),
        {...parameter("tagId",liste(id,{uniqueItems:true}),"Je Tag wiederholen. Unbekannte oder doppelte IDs: 400."),style:"form",explode:true},
        parameter("operator",{...auswahl("and","or"),default:"and"},"Alle oder mindestens ein Tag. Ohne Tags keine Einschränkung.")]
});
route("get","/api/templates","Vorlagen mit Rollen und Verbindungen",liste(objekt({key:id,name:text,roles:liste(id),
    edges:liste({type:"array",prefixItems:[revision,revision,text],minItems:2,maxItems:3})})));
route("get","/api/rules","Aktives Profil",objekt({treeType:{type:["string","null"]},layout:text,arrangement:text,direction:text,
    connectors:liste(text),classes:liste(objekt({...schemas.Class.properties,prefix:text,shape:text})),numberRanges:liste(ref("NumberRange"))}));
schemas.Lan = objekt({url:{type:["string","null"]},interfaces:liste(objekt({name:text,address:{...text,format:"ipv4"}}))},["url","interfaces"]);
route("get","/api/lan","Aktive URL und verfügbare private IPv4-Adressen",ref("Lan"));
route("put","/api/lan","Freigabe starten oder mit null beenden",ref("Lan"),{body:objekt({address:{type:["string","null"],format:"ipv4"}},["address"]),
    description:"Eine angebotene Adresse auswählen. Vor dem Wechsel beenden. Auch im LAN möglich; parallele Freigabe oder belegter Port: 409."});
schemas.Event = objekt({board:ref("Board"),preview:{oneOf:[ref("Preview"),{type:"null"}]}},["board","preview"]);
route("get","/api/events","Live-Änderungen als Server-Sent Events",text,{typ:"text/event-stream",
    parameters:[{...parameter("browser",text,"?browser nur für Clients, die closing quittieren."),allowEmptyValue:true}],
    description:"Initial und bei Änderungen data: JSON gemäß Event. closing: Token als Text (nur Browser); resume: {} nach Abbruch; shutdown: {} vor Verbindungsende."});
route("post","/api/shutdown","Nur lokal: Sitzung nach Browserquittungen beenden",stand,{body:objekt({}),
    description:"LAN: 403. Bei Abbruch, ausstehender Speicherung oder fehlender Quittung nach 10 Sekunden: 409, Sitzung bleibt offen."});
route("post","/api/shutdown/ready","Browser bestätigt closing",objekt({}),{body:objekt({token:id,ready:bool},["token","ready"])});
const search = objekt({width:zahl,height:zahl,anchor:punkt,bounds:rechteck},["width","height","anchor","bounds"]);
const mass = {type:"number",minimum:-1e7,maximum:1e7};
const laenge = {type:"number",exclusiveMinimum:0,maximum:1e7};
const geometrie = objekt({nodes:liste(objekt({id,x:mass,y:mass,width:laenge,height:laenge},["id",...rechteck.required]),{maxItems:500}),
    edges:liste(objekt({id,from:id,to:id,via:liste(objekt({x:mass,y:mass},["x","y"]),{maxItems:128})},["id","from","to"]),{maxItems:600}),
    groups:liste(ref("Group")),search},["nodes"]);
geometrie.not = {required:["version"]};
const luecken = liste(objekt({ids:liste(id),gap:zahl}));
const marke = objekt({id,...rechteck.properties,conflict:bool,type:text,color:text,operator:text,value:text,lines:liste(text)});
const vorschlag = objekt({for:text,ids:liste(id),operations:liste(objekt({op:text,id,x:zahl,y:zahl,via:liste(punkt)})),
    after:objekt({errors:revision,warnings:revision})});
schemas.Review = objekt({valid:bool,errors:revision,warnings:revision,issues:liste(ref("Issue")),marks:liste(marke),
    crossings:liste(ref("Issue")),nodeGaps:luecken,groupGaps:luecken,suggestions:liste(vorschlag),
    unresolved:liste(objekt({type:text,ids:liste(id),reason:text})),freeRects:liste(rechteck,{maxItems:20})});
route("post","/api/review","Layout ohne Speicherung prüfen",ref("Review"),{
    body:{anyOf:[{allOf:[ref("BoardFile"),objekt({search})]},geometrie]},
    description:"Bei Version 1 automatische Anordnung. Ohne version reine Geometrie mit maximal 2400 Strecken und optionalen Korrekturvorschlägen."});
const papier = {format:{...auswahl("A0","A1","A2","A3","A4","A5"),default:"A4"},
    orientation:{...auswahl("auto","portrait","landscape"),default:"auto"},margin:{...zahl,minimum:0,default:10,description:"mm; zweimal Rand plus 40 mm höchstens die kurze Seite."}};
const seite = objekt({...rechteck.properties,nodeIds:liste(id),notes:liste(text),
    references:liste(objekt({...punkt.properties,number:revision,from:revision,to:revision}))});
route("post","/api/print-layout","Drucklayout des gespeicherten Boards",objekt({...papier,widthMm:zahl,heightMm:zahl,titelhoehe:zahl,
    scale:zahl,fontPt:zahl,pages:liste(seite),board:ref("Board"),splitGroups:liste(id),oversized:liste(id),
    errors:revision,crossings:revision,issues:liste(ref("Issue"))}),
    {body:objekt({...papier,layerParentId,mode:{...auswahl("keep","layout"),default:"keep"},multiPage:{...bool,default:false}}),
        description:"Standard: Übersicht. Für einen inneren Layer dessen layerParentId übergeben. Die Faltung eines Browsers bleibt lokal."});
