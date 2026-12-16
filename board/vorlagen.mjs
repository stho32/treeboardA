"use strict";

const katalog = {
    goalTree:{
        name:"Goal Tree",
        rollen:[
            ["goal","Gemeinsames Ziel","goal"],
            ["factor1","Erster Erfolgsfaktor","factor"],["factor2","Zweiter Erfolgsfaktor","factor"],
            ["condition1","Notwendige Bedingung","condition"],["condition2","Weitere Bedingung","condition"]
        ],pfeile:[[1,0],[2,0],[3,1],[4,2]]
    },
    currentRealityTree:{
        name:"Current Reality Tree",
        rollen:[["effect","Unerwünschte Wirkung","undesirableEffect"],["other","Weitere unerwünschte Wirkung","undesirableEffect"],
            ["intermediate","Gemeinsame Zwischenwirkung","intermediate"],
            ["root","Wurzelursache","rootCause"],["cause","Bestehende Bedingung","reality"]],
        pfeile:[[3,2],[4,2],[2,0],[2,1]],und:[[0,1]]
    },
    futureRealityTree:{
        name:"Future Reality Tree",
        rollen:[["effect","Gewünschte Wirkung","desirableEffect"],["intermediate","Zwischenwirkung","intermediate"],
            ["intervention","Intervention","injection"],["cause","Bestehende Bedingung","reality"],
            ["negative","Negative Nebenwirkung","negativeEffect"],["counter","Gegenmaßnahme","countermeasure"],
            ["mitigation","Nebenwirkung wird abgefangen","desirableEffect"]],
        pfeile:[[2,1],[3,1],[1,0],[1,4],[5,6],[4,6]],und:[[0,1],[4,5]]
    },
    prerequisiteTree:{
        name:"Prerequisite Tree",
        rollen:[["target","Ziel","target"],["objective1","Erstes Zwischenziel","objective"],
            ["obstacle","Hindernis","obstacle"],["objective2","Zweites Zwischenziel","objective"],
            ["base","Gemeinsame Voraussetzung","objective"]],
        pfeile:[[1,0],[3,0],[4,1],[4,3],[2,1,"line"]]
    },
    transitionTree:{
        name:"Transition Tree",
        rollen:[["need1","Bedarf","need"],["reality","Ausgangslage","reality"],["action1","Erste Aktion","action"],
            ["need2","Weiterer Bedarf","need"],["result1","Zwischenergebnis","result"],
            ["action2","Zweite Aktion","action"],["result2","Gewünschtes Ergebnis","result"]],
        pfeile:[[0,4],[1,4],[2,4],[3,6],[4,6],[5,6]],und:[[0,1,2],[3,4,5]]
    }
};

export function vorlagen() {
    return Object.entries(katalog).map(([key,{name,rollen,pfeile}])=>({key,name,roles:rollen.map(([rolle])=>rolle),edges:pfeile}));
}

export function erzeugeVorlage(board,{template,id,texts={}}) {
    if (!Object.hasOwn(katalog,template)) throw Error("Unbekannte Vorlage.");
    const {rollen,pfeile,und=[]} = katalog[template];
    if (!id) {
        let nr = 1;
        while (board.nodes.some(box=>box.id.startsWith(`${template}-${nr}:`))) nr++;
        id = `${template}-${nr}`;
    }
    const knoten = rollen.map(([role,text,classId])=>{
        const box = {op:"addNode",id:`${id}:${role}`,role,text:texts[role] || text,maxWidth:225,classId};
        if (role==="negative") box.fill = "#ffdada";
        if (role==="counter") box.fill = "#c8f4dc";
        return box;
    });
    const kanten = pfeile.map(([a,b,type="arrow"],index)=>({
        op:"addEdge",id:`${id}:edge${index}`,from:knoten[a].id,to:knoten[b].id,type
    }));
    const operationen = [...knoten,...kanten];
    for (const [index,gruppe] of und.entries()) operationen.push({
        op:"addLogicGroup",id:`${id}:and${index}`,operator:"and",edgeIds:gruppe.map(i=>kanten[i].id)
    });
    return operationen;
}
