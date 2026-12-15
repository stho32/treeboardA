"use strict";
import {readFileSync} from "node:fs";

export function softwarequalitaet() {
    const inhalt = readFileSync("Dokumentation/Review/Softwarequalitaet.daten.js","utf8");
    const daten = JSON.parse(inhalt.slice(inhalt.indexOf("{"),inhalt.lastIndexOf("}")+1));
    const operations = Object.entries(daten).map(([id,{text}])=>{
        let classId = "condition";
        if (id==="GOAL") classId = "goal";
        if (id.startsWith("CSF")) classId = "factor";
        return {op:"addNode",id,classId,number:Number(id.split("#")[1]) || 1,text};
    });
    for (const [from,{eltern,quer}] of Object.entries(daten)) {
        if (eltern) operations.push({op:"addEdge",id:from+" → "+eltern,from,to:eltern,role:"primary"});
        for (const to of quer) operations.push({op:"addEdge",from,to,id:from+" → "+to,role:"secondary",stroke:"#9851bc"});
    }
    operations.push({op:"setSpacing",align:true,levelGap:145,x:{sameGroup:14,betweenGroups:52,betweenBranches:120}},{op:"relayout"});
    return operations;
}
