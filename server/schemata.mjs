"use strict";
import {formen} from "../layout/text.mjs";
import {kategorien,schwere,statusnamen} from "../board/ebenen.mjs";
import {vorlagen} from "../board/vorlagen.mjs";

export const ref = name=>({$ref:`#/components/schemas/${name}`});
export const liste = (items,regeln={})=>({type:"array",items,...regeln});
export const objekt = (properties,required=[],additionalProperties=true)=>({type:"object",properties,required,additionalProperties});
export const auswahl = (...werte)=>({type:"string",enum:werte});
export const text = {type:"string"}, zahl = {type:"number"}, bool = {type:"boolean"};
export const id = {...text,pattern:"\\S"};
export const revision = {type:"integer",minimum:0,maximum:Number.MAX_SAFE_INTEGER};
export const punkt = objekt({x:zahl,y:zahl},["x","y"]);
export const rechteck = objekt({...punkt.properties,width:zahl,height:zahl},["x","y","width","height"]);
export const pruefstatus = auswahl("checked","discuss","unchecked");
const farbe = {...text,pattern:"^#[a-fA-F0-9]{6}$"};
const datum = {...text,format:"date"};
const baumtyp = auswahl(...vorlagen().map(v=>v.key));
const abstand = {type:"number",minimum:0,maximum:1000};
const abstaende = objekt({sameGroup:{...abstand,default:5},betweenGroups:{...abstand,default:16},betweenBranches:{...abstand,default:36}});
const levelGap = {...zahl,minimum:16,default:38};
const compactWidth = {...zahl,minimum:320,maximum:4000};
const nummer = {classId:id,numberRangeId:id,number:revision,suffix:{...text,pattern:"^[a-z]?$"}};
const eingabe = {...nummer,number:{oneOf:[revision,{const:"auto"}],description:"Ohne Angabe automatisch, bei update bleibt die Nummer erhalten. Suffix nur bei manueller Nummer."}};
const beschreibung = {...text,description:"Markdown-Quelltext; leerer String löscht den Inhalt."};
export const layerParentId = {anyOf:[id,{type:"null"}],description:"ID der Layer-Wurzel. null für die Übersicht. Unabhängig vom fachlichen Elternpfeil."};
const tag = {name:id,description:beschreibung};
const metadata = {layerParentId,description:beschreibung,tagIds:liste(id,{uniqueItems:true,description:"Verweise auf tags; [] leert die Zuordnung."})};
const knoten = {shape:auswahl(...formen),text,fill:farbe,stroke:farbe,maxWidth:{...zahl,minimum:60,maximum:2000},role:text,color:farbe,...metadata};
const kante = {from:id,to:id,type:auswahl("arrow","line","conflict"),text,stroke:farbe,role:auswahl("primary","secondary","reference","feedback")};
const klasse = {name:id,color:{...farbe,default:"#d6dfff"},numberRangeId:id,symbol:{...text,default:""},showHeader:{...bool,default:true}};
const kreis = {prefix:id,separator:{...text,default:" "},digits:{type:"integer",minimum:1,maximum:12,default:2},start:{...revision,default:1},step:{...revision,minimum:1,default:1}};
const gruppe = {nodeIds:liste(id,{minItems:2,uniqueItems:true}),label:text};
const kontrolle = {targetId:id,status:pruefstatus,note:text};
const eintrag = {targetId:id,value:{type:["number","null"],minimum:1,maximum:6,multipleOf:0.1},note:text,evidence:text,due:datum,checked:datum,graded:bool};
const entscheidung = {status:auswahl(...Object.keys(statusnamen)),reason:{...text,description:"Bei rejected nicht leer."}};
const extras = {
    Annotation:["annotations",{targetId:id,type:auswahl("text","traffic","symbol"),anchor:auswahl("","left","right","top","bottom"),
        position:{...zahl,minimum:0,maximum:1,default:0.5},dx:zahl,dy:zahl,footnoteId:text,text,value:auswahl("check","question","warning","red","yellow","green")},["targetId"]],
    Footnote:["footnotes",{text:id},["text"]],
    Stroke:["strokes",{points:liste(punkt,{minItems:2}),stroke:farbe,layerParentId},["points","stroke"]],
    LogicGroup:["logicGroups",{operator:auswahl("and","or"),edgeIds:liste(id,{minItems:2,uniqueItems:true})},["operator","edgeIds"]],
    TensionGroup:["tensionGroups",{strength:auswahl("weak","medium","strong"),nodeIds:liste(id,{minItems:1}),edgeIds:liste(id)},["strength","nodeIds"]],
    Assessment:["assessments",{date:datum,subject:text,scale:{const:"schulnoten"},note:text,entries:liste(ref("AssessmentEntry"))},["date","scale","entries"]],
    Note:["notes",{targetId:id,kind:auswahl(...Object.keys(kategorien)),assessmentId:id,text:id},["targetId","kind","text"]],
    Finding:["findings",{targetId:id,severity:auswahl(...Object.keys(schwere)),criterion:id,question:id,counterexample:text,recommendation:text,proposal:text},["targetId","severity","criterion","question"]]
};
const mitId = (felder,pflicht=[])=>objekt({id,...felder},["id",...pflicht]);
const attribut = {label:text,header:text,headerColor:farbe};
const node = mitId({...knoten,...nummer,...attribut},["shape","text","fill","stroke","maxWidth"]);
const runtimeNode = objekt({...node.properties,...rechteck.properties},[...node.required,...rechteck.required]);
const board = {version:{const:1},revision,treeType:baumtyp,nodes:liste(ref("Node"),{maxItems:500}),
    edges:liste(ref("Edge"),{maxItems:600}),groups:liste(ref("Group")),checks:liste(ref("Check")),
    columns:bool,align:bool,compactWidth,upwardSecondary:bool,levelGap,spacing:abstaende,spacingY:abstaende,
    numberRanges:liste(ref("NumberRange")),classes:liste(ref("Class")),tags:liste(ref("Tag"))};
const pflicht = ["version","revision","nodes","edges","groups","strokes"];
const operationen = {
    addTag:[{id,...tag},["id","name"],"Name muss nach Trimmen, Unicode-Normalisierung und Kleinschreibung eindeutig sein."],
    removeTag:[{id,confirmUsage:revision},["id"],"Bei Verwendung confirmUsage mit usageCount aus /api/tags und dessen revision als baseRevision senden. Entfernt alle Zuordnungen."],
    addChild:[{id,parentId:id,edgeId:id,text:id,...nummer,...metadata},["id","parentId","edgeId","text"],"Neuer Knoten unter parentId. Ohne layerParentId im selben Layer wie der Elternknoten. Für dessen inneren Layer layerParentId gleich parentId setzen. Für eine neue Lösung classId solution."],
    addSibling:[{id,siblingId:id,edgeId:id,text:id,...nummer,...metadata},["id","siblingId","edgeId","text"],"Direkt hinter siblingId einfügen. Eindeutiger Elternknoten erforderlich. Standard: Layer des Geschwisters."],
    moveBranchToLayer:[{id},["id"],"Eigene Nachfolger im selben Layer in den Layer von id verschieben. Verschachtelte Layer bleiben erhalten."],
    dissolveLayer:[{id},["id"],"Direkte Mitglieder des Layers von id in den äußeren Layer verschieben. Löscht keine Inhalte."],
    removeBranch:[{id},["id"],"Ast samt abhängigen Verweisen löschen. Geteilte Ursachen und weiterhin benötigte Ergänzungen bleiben."],
    setAssessmentEntry:[{targetId:id,value:eintrag.value,note:text},["targetId","value"],"Goal Tree mit Lagebild. null setzt die Note zurück, fehlende note erhält die Begründung. checked wird der Stichtag."],
    addNode:[{id,...knoten,...eingabe,afterId:id,x:zahl,y:zahl,fixed:bool,shape:{...knoten.shape,default:"rect"},
        text:{...text,default:""},fill:{...farbe,default:"#edeaff"},stroke:{...farbe,default:"#5545c9"},maxWidth:{...knoten.maxWidth,default:280}},
        ["id"],"Klassen können die Standardform vorgeben. x und y nur gemeinsam, Geometrie wird neu berechnet."],
    addEdge:[{id,...kante,afterId:id,type:{...kante.type,default:"arrow"},text:{...text,default:""},stroke:{...farbe,default:"#39435a"}},
        ["id","from","to"],"Quelle zum Ziel. Zusätzlicher Lösungsbezug: role reference."],
    orderChildren:[{id,nodeIds:gruppe.nodeIds},["id","nodeIds"],"Reihenfolge der Hauptpfeile zum Elternknoten id."],
    group:[{id,...gruppe},["id","nodeIds"]],
    ungroup:[{id},["id"]],
    remove:[{id},["id"],"Entfernt ein Element einschließlich seiner abhängigen Pfeile. Gruppen über ungroup lösen."],
    setCheck:[kontrolle,["targetId","status"],"Ohne note bleibt der Prüfhinweis erhalten."],
    reviewFinding:[{id,...entscheidung},["id","status"]],
    setTreeType:[{treeType:baumtyp},["treeType"]],
    insertTemplate:[{id,template:baumtyp,texts:objekt({},[],text),layerParentId},["template"],"id ist das optionale Präfix. texts nach Rolle aus /api/templates."],
    setClass:[{id,...klasse},["id"],"Neue Klasse braucht name und numberRangeId. Standardfarbe #d6dfff, leeres Symbol, showHeader true."],
    setNumberRange:[{id,...kreis},["id"],"Neuer Kreis braucht prefix. Standardseparator: Leerzeichen."],
    setSpacing:[{...abstaende.properties,x:abstaende,y:abstaende,levelGap,align:bool},[]],
    relayout:[{columns:{...bool,default:false},compactWidth:{oneOf:[compactWidth,{const:false}]},upwardSecondary:bool},[],"Breite nur ohne columns; false beendet Staffelung."]
};
export const schemas = {
    Tag:mitId(tag,["name"]),
    Node:node,RuntimeNode:runtimeNode,Edge:mitId(kante,["from","to","text","stroke"]),Group:mitId(gruppe,["nodeIds"]),
    Check:objekt(kontrolle,["targetId","status"]),AssessmentEntry:objekt(eintrag,["targetId"]),
    Class:mitId(klasse,Object.keys(klasse)),NumberRange:mitId({...kreis,next:revision},[...Object.keys(kreis),"next"])
};
const aktualisierbar = [{...knoten,...eingabe},kante,{label:text},tag];
for (const [name,[feld,inhalt,benoetigt]] of Object.entries(extras)) {
    schemas[name] = mitId(inhalt,benoetigt);
    board[feld] = liste(ref(name),name==="Assessment"?{maxItems:1}:{});
    operationen["add"+name] = [{id,...inhalt},["id",...benoetigt]];
    if (name!=="Finding") aktualisierbar.push(inhalt);
}
Object.assign(schemas.Finding.properties,{status:entscheidung.status,
    history:liste(objekt({...entscheidung,date:{...text,format:"date-time"}},["date","status"]),{minItems:1})});
schemas.Finding.required.push("status","history");
schemas.BoardFile = objekt(board,pflicht);
schemas.Board = objekt({...board,nodes:liste(ref("RuntimeNode"),{maxItems:500})},pflicht);
operationen.update = [{id},["id"],"Nur geänderte Felder der jeweiligen Elementart angeben. Listen werden ersetzt."];
const varianten = [];
for (const [op,[werte,benoetigt,description]] of Object.entries(operationen)) {
    const name = "Op_"+op;
    const schema = objekt({op:{const:op},...werte},["op",...benoetigt],false);
    if (description) schema.description = description;
    // z. B. „role“ bezeichnet bei Knoten und bei Pfeilen unterschiedliche Dinge.
    if (op==="update") {
        schema.additionalProperties = true;
        schema.anyOf = aktualisierbar.map(felder=>objekt({op:{const:op},id,...felder},[],false));
    }
    schemas[name] = schema;
    varianten.push(ref(name));
}
schemas.Operation = {oneOf:varianten,discriminator:{propertyName:"op",mapping:Object.fromEntries(
    Object.keys(operationen).map(op=>[op,ref("Op_"+op).$ref]))}};
schemas.Op_addNode.dependentRequired = {x:["y"],y:["x"]};
schemas.Op_reviewFinding.if = {properties:{status:{const:"rejected"}}};
schemas.Op_reviewFinding.then = {properties:{reason:id},required:["reason"]};
schemas.Op_addAssessment.description = "Nur im Goal Tree, höchstens ein Lagebild. Innere Knoten mit eigener Note brauchen graded:true.";
schemas.Op_addLogicGroup.description = "Verschiedene Pfeile zum selben Ziel, jeder Pfeil in höchstens einer Logikgruppe.";
schemas.Op_addFinding.description = "Startstatus open, bei severity pass automatisch passed. Statusänderungen über reviewFinding.";
schemas.Op_group.description = "Mindestens zwei freie Knoten desselben Bereichs. Gruppenname über update mit label.";
