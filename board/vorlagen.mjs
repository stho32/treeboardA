"use strict";

const katalog = {
    goalTree:{
        name:"Goal Tree",
        rollen:[
            ["goal","Gemeinsames Ziel",1,0,"goal"],
            ["factor1","Erster Erfolgsfaktor",.5,1,"factor"],["factor2","Zweiter Erfolgsfaktor",1.5,1,"factor"],
            ["condition1","Notwendige Bedingung",.5,2,"condition"],["condition2","Weitere Bedingung",1.5,2,"condition"]
        ],pfeile:[[1,0],[2,0],[3,1],[4,2]]
    },
    currentRealityTree:{
        name:"Current Reality Tree",
        rollen:[["effect","Unerwünschte Wirkung",0,0,"undesirableEffect"],["other","Weitere unerwünschte Wirkung",1,0,"undesirableEffect"],
            ["intermediate","Gemeinsame Zwischenwirkung",.5,1,"intermediate"],
            ["root","Wurzelursache",0,2,"rootCause"],["cause","Bestehende Bedingung",1,2,"reality"]],
        pfeile:[[3,2],[4,2],[2,0],[2,1]],und:[[0,1]]
    },
    futureRealityTree:{
        name:"Future Reality Tree",
        rollen:[["effect","Gewünschte Wirkung",0,0,"desirableEffect"],["intermediate","Zwischenwirkung",.5,2,"intermediate"],
            ["intervention","Intervention",0,3,"injection"],["cause","Bestehende Bedingung",1,3,"reality"],
            ["negative","Negative Nebenwirkung",1,1,"negativeEffect"],["counter","Gegenmaßnahme",2,1,"countermeasure"],
            ["mitigation","Nebenwirkung wird abgefangen",1.5,0,"desirableEffect"]],
        pfeile:[[2,1],[3,1],[1,0],[1,4],[5,6],[4,6]],und:[[0,1],[4,5]]
    },
    prerequisiteTree:{
        name:"Prerequisite Tree",
        rollen:[["target","Ziel",1,0,"target"],["objective1","Erstes Zwischenziel",0,1,"objective"],
            ["obstacle","Hindernis",1,1,"obstacle"],["objective2","Zweites Zwischenziel",2,1,"objective"],
            ["base","Gemeinsame Voraussetzung",1,2,"objective"]],
        pfeile:[[1,0],[3,0],[4,1],[4,3],[2,1,"line"]]
    },
    transitionTree:{
        name:"Transition Tree",
        rollen:[["need1","Bedarf",0,2,"need"],["reality","Ausgangslage",1,2,"reality"],["action1","Erste Aktion",2,2,"action"],
            ["need2","Weiterer Bedarf",0,1,"need"],["result1","Zwischenergebnis",1,1,"result"],
            ["action2","Zweite Aktion",2,1,"action"],["result2","Gewünschtes Ergebnis",1,0,"result"]],
        pfeile:[[0,4],[1,4],[2,4],[3,6],[4,6],[5,6]],und:[[0,1,2],[3,4,5]]
    }
};

export function vorlagen() {
    return Object.entries(katalog).map(([key,{name,rollen,pfeile}])=>({key,name,roles:rollen.map(([rolle])=>rolle),edges:pfeile}));
}

export function erzeugeVorlage(board,{template,id,x,y=100,texts={}}) {
    if (!Object.hasOwn(katalog,template)) throw Error("Unbekannte Vorlage.");
    const {rollen,pfeile,und=[]} = katalog[template];
    if (!id) {
        let nr = 1;
        while (board.nodes.some(box=>box.id.startsWith(`${template}-${nr}:`))) nr++;
        id = `${template}-${nr}`;
    }
    if (x===undefined) x = Math.max(0,...board.nodes.map(box=>box.x+box.width))+80;
    const knoten = rollen.map(([role,text,spalte,reihe,classId])=>{
        const box = {op:"addNode",id:`${id}:${role}`,role,text:texts[role] || text,
            x:x+spalte*300,y:y+reihe*190,maxWidth:225,classId};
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
