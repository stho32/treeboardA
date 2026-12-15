#!/usr/bin/env node
"use strict";
import {existsSync,readFileSync} from "node:fs";
import {resolve} from "node:path";
import {oeffne} from "../server/datei.mjs";
import {entwirf} from "../board/operationen.mjs";
import {liesZielbaum,gleicheAb} from "../import/zielbaum.mjs";

const exitUnterschiede = 1;
const exitFehler = 2;

try {
    const {baumPfad,boardPfad,pruefen,anordnen} = liesArgumente(process.argv.slice(2));
    const baum = liesZielbaum(readFileSync(baumPfad,"utf8"));
    console.log(`${baum.kennung || "Zielbaum"}: ${baum.knoten.length} Knoten, ${baum.knoten.length-1+baum.querpfeile.length} Pfeile`);
    for (const warnung of baum.warnungen) console.log(`Warnung: ${warnung}`);
    if (pruefen) process.exitCode = pruefe(boardPfad,baum);
    else schreibe(boardPfad,baum,anordnen);
} catch (fehler) {
    console.error("Zielbaum-Import:",fehler.message);
    process.exitCode = exitFehler;
}

function liesArgumente(argumente) {
    const schalter = ["--pruefen","--anordnen"];
    const pfade = argumente.filter(wert=>!schalter.includes(wert));
    if (pfade.length!==2 || pfade.some(pfad=>pfad.startsWith("--")))
        throw Error('Aufruf: treeboard-zielbaum "Goal Tree … _v_final.md" "Treeboard ….json" [--pruefen] [--anordnen]');
    const [baumPfad,boardPfad] = pfade.map(pfad=>resolve(pfad));
    return {baumPfad,boardPfad,pruefen:argumente.includes("--pruefen"),anordnen:argumente.includes("--anordnen")};
}

function pruefe(boardPfad,baum) {
    if (!existsSync(boardPfad)) {
        console.log("Board fehlt.");
        return exitUnterschiede;
    }
    const {unterschiede} = gleicheAb(JSON.parse(readFileSync(boardPfad,"utf8")),baum);
    if (!unterschiede.length) {
        console.log("Board ist synchron.");
        return 0;
    }
    for (const unterschied of unterschiede) console.log(unterschied);
    return exitUnterschiede;
}

function schreibe(boardPfad,baum,anordnen) {
    const datei = oeffne(boardPfad);
    const warLeer = !datei.lesen().nodes.length;
    const {operationen,unterschiede} = gleicheAb(datei.lesen(),baum,{anordnen});
    if (!operationen.length) {
        console.log("Board ist synchron.");
        return;
    }
    datei.speichern(entwirfOhneUeberdeckung(datei.lesen(),operationen));
    if (warLeer) console.log("Board neu aufgebaut.");
    else for (const unterschied of unterschiede) console.log(`Abgeglichen – ${unterschied}`);
}

function entwirfOhneUeberdeckung(board,operationen) {
    try {
        return entwirf(board,{operations:operationen});
    } catch (fehler) {
        if (!fehler.issues) throw fehler;
        throw Error(`${fehler.message}. Nichts geschrieben – mit --anordnen wiederholen oder die Knoten im Board verschieben.`);
    }
}
