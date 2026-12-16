#!/usr/bin/env node
"use strict";
import {resolve} from "node:path";
import {spawn} from "node:child_process";
import {parseArgs} from "node:util";
import {oeffne} from "../server/datei.mjs";
import {starte} from "../server/http.mjs";

try {
    const {values,positionals:pfade} = parseArgs({allowPositionals:true,options:{
        "no-browser":{type:"boolean"},lan:{type:"string"}
    }});
    if (pfade.length!==1 || !pfade[0] || pfade[0].startsWith("--"))
        throw Error('Aufruf: treeboard "Datei.json" [--no-browser] [--lan IPv4-Adresse]');
    const url = await starte(oeffneBoard(pfade[0]),Number(process.env.TREEBOARD_PORT || 0),values.lan);
    console.log(url);
    if (values.lan) console.log(`LAN (lesen und bearbeiten): http://${values.lan}:${new URL(url).port}`);
    if (!values["no-browser"]) zeige(url);
} catch (fehler) {
    console.error("Treeboard:",fehler.message);
    process.exitCode = 1;
}

function oeffneBoard(pfad) {
    try {
        return oeffne(resolve(pfad));
    } catch (fehler) {
        throw Error("Datei konnte nicht geöffnet werden. "+fehler.message);
    }
}

function zeige(url) {
    const programme = {darwin:"open",win32:"explorer.exe"};
    const browser = spawn(programme[process.platform] || "xdg-open",[url],{stdio:"ignore"});
    // Manche Starter warten bis zum Schließen des gesamten Browsers.
    browser.unref();
    browser.on("error",()=>console.error("Bitte die URL im Browser öffnen."));
    browser.on("exit",code=>{
        if (code) console.error("Bitte die URL im Browser öffnen.");
    });
}
