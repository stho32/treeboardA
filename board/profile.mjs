"use strict";

const ziel = [
    ["goal","Ziel","GOAL","#cec6ff"],["factor","Erfolgsfaktor","CSF","#ade6d5"],["condition","Bedingung","NC","#c1d9ff"]
];
const zusatz = [["solution","Lösung","L","#a1e2c2"],["annotation","Annotation","A","#ffdf97"]];
const realitaet = ["reality","Bestehende Realität","REAL","#c1d9ff","roundRect"];
const zwischenwirkung = ["intermediate","Zwischenwirkung","IE","#e1dcff","roundRect"];
const profile = {
    goalTree:{layout:"hierarchy",klassen:ziel},
    currentRealityTree:{layout:"causal",klassen:[
        ["rootCause","Wurzelursache","RC","#ffcf97","roundRect"],realitaet,zwischenwirkung,
        ["undesirableEffect","Unerwünschte Wirkung","UDE","#ffb5b5","roundRect"]
    ]},
    futureRealityTree:{layout:"causal",klassen:[
        ["injection","Eingriff","INJ","#a1e2c2","hexagon"],realitaet,zwischenwirkung,
        ["desirableEffect","Gewünschte Wirkung","DE","#a6ebc6","roundRect"],
        ["negativeEffect","Negative Nebenwirkung","NE","#ffb5b5","roundRect"],
        ["countermeasure","Gegenmaßnahme","CM","#ffdf97","hexagon"]
    ]},
    prerequisiteTree:{layout:"prerequisites",klassen:[
        ["target","Ziel","OBJ","#cec6ff","squareRect"],["objective","Zwischenziel","IO","#ade6d5","squareRect"],
        ["obstacle","Hindernis","OBS","#ffb5b5","octagon"]
    ]},
    transitionTree:{layout:"steps",klassen:[
        ["need","Bedarf","NEED","#ffdf97"],realitaet,["action","Aktion","ACT","#cec6ff"],
        ["result","Erwartete Wirkung","EE","#a1e2c2","roundRect"]
    ]}
};

export function profil(treeType) {
    if (!Object.hasOwn(profile,treeType)) throw Error("Unbekannter Baumtyp.");
    const {layout,klassen} = profile[treeType];
    const classes = [...klassen,...zusatz].map(([id,name,prefix,color,shape="rect"])=>({
        id,name,prefix,color,shape,numberRangeId:prefix.toLowerCase()
    }));
    let arrangement = "bottom-up";
    if (treeType==="goalTree") arrangement = "top-down";
    return {treeType,layout,classes,arrangement,direction:"bottom-up",connectors:["arrow","line","and","or"]};
}

export function aktivesProfil(board) {
    if (!board.treeType) return {treeType:null,classes:[],numberRanges:[]};
    const daten = profil(board.treeType);
    if (board.treeType==="goalTree" && board.columns) daten.arrangement = "left-to-right";
    for (const art of daten.classes) {
        Object.assign(art,board.classes?.find(k=>k.id===art.id));
        const kreis = board.numberRanges?.find(k=>k.id===art.numberRangeId);
        if (kreis) art.prefix = kreis.prefix;
    }
    return {...daten,numberRanges:board.numberRanges || []};
}

export function istNetz(board) {
    return !!board.treeType && board.treeType!=="goalTree";
}

export function istZielbaum(board) {
    if (board.treeType) return board.treeType==="goalTree";
    return board.nodes.some(istZielknoten);
}

export function istZielknoten(box) {
    return box.classId==="goal" || box.role==="goal" || box.id==="GOAL";
}
