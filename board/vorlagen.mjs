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
    evaporatingCloud:{
        name:"Evaporating Cloud",
        rollen:[["A","A · Gemeinsames Ziel",0,.5],["B","B · Bedürfnis",1,0],["C","C · Bedürfnis",1,1],
            ["D","D · Handlung",2,0],["D-prime","D′ · Alternative Handlung",2,1]],
        pfeile:[[0,1],[0,2],[1,3],[2,4],[3,4,"Konflikt"]]
    },
    proConCloud:{
        name:"ProConCloud",
        rollen:[["change","Ändern",0,0],["keep","Nicht ändern",0,2],["pro","Vorteile der Änderung",1,0],
            ["con","Nachteile der Änderung",1,1],["benefit","Vorteile des Status quo",1,2],["cost","Nachteile des Status quo",1,3],
            ["mitigate","Nachteile der Änderung beseitigen",2,1],["improve","Nachteile des Status quo beseitigen",2,3],
            ["separate","Trennen",2,0],["assumption","Annahme kippen",2,2]],
        pfeile:[[0,2],[0,3],[1,4],[1,5],[3,6],[5,7],[2,8],[4,9]]
    },
    futureRealityTree:{
        name:"Future Reality Tree",
        rollen:[["effect","Gewünschte Wirkung",.5,0],["intermediate","Zwischenwirkung",.5,1],
            ["intervention","Intervention",0,2],["cause","Weitere Ursache",1,2],
            ["negative","Negativer Ast",1.7,1],["counter","Gegenmaßnahme",2,2]],
        pfeile:[[2,1],[3,1],[1,0],[1,4],[5,4]]
    }
};

export function vorlagen() {
    return Object.entries(katalog).map(([key,{name,rollen,pfeile}])=>({key,name,roles:rollen.map(([rolle])=>rolle),edges:pfeile}));
}

export function erzeugeVorlage(board,{template,id,x,y=100,texts={}}) {
    if (!Object.hasOwn(katalog,template)) throw Error("Unbekannte Vorlage.");
    const {rollen,pfeile} = katalog[template];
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
    const kanten = pfeile.map(([a,b,text],index)=>{
        const kante = {op:"addEdge",id:`${id}:edge${index}`,from:knoten[a].id,to:knoten[b].id};
        if (text) Object.assign(kante,{text,type:"conflict",stroke:"#bf3434",role:"secondary"});
        return kante;
    });
    const operationen = [...knoten,...kanten];
    if (template==="futureRealityTree") operationen.push({op:"addLogicGroup",id:`${id}:and`,operator:"and",edgeIds:kanten.slice(0,2).map(k=>k.id)});
    return operationen;
}
