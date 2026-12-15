#!/usr/bin/env node
"use strict";
import {resolve} from "node:path";
import {spawn} from "node:child_process";
import {oeffne} from "../server/datei.mjs";
import {starte} from "../server/http.mjs";

try {
    const argumente = process.argv.slice(2);
    const pfade = argumente.filter(wert=>wert!=="--no-browser");
    if (pfade.length!==1 || !pfade[0] || pfade[0].startsWith("--"))
        throw Error('Aufruf: whiteboard "Datei.json" [--no-browser]');
    const url = await starte(oeffne(resolve(pfade[0])),Number(process.env.WHITEBOARD_PORT || 0));
    console.log(url);
    if (!argumente.includes("--no-browser")) zeige(url);
} catch (fehler) {
    console.error("Whiteboard: Datei konnte nicht geöffnet werden.",fehler.message);
    process.exitCode = 1;
}

function zeige(url) {
    const programme = {darwin:"open",win32:"explorer.exe"};
    const browser = spawn(programme[process.platform] || "xdg-open",[url],{stdio:"ignore"});
    browser.on("error",()=>console.error("Bitte die URL im Browser öffnen."));
    browser.on("exit",code=>{
        if (code) console.error("Bitte die URL im Browser öffnen.");
    });
}
