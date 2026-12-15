"use strict";

(() => {
    const reglerDomElement = document.querySelector(".regler");
    const baumDomElement = document.querySelector(".baum");
    const messung = document.createElement("canvas").getContext("2d");
    const druck = matchMedia("print");
    const felder = reglerDomElement.elements;
    const flaecheDomElement = document.querySelector(".flaeche");
    const statusDomElement = document.querySelector("#status");
    const pruefenDomElement = document.querySelector("#pruefen");
    const ansichtDomElement = document.querySelector(".ansicht");
    let pruefdaten;
    const aenderungen = new Map();
    let auswahl = "";
    let zoom = 1;
    const klassen = {
        GOAL: [22, 700, "#eae4ff", "#d8cdff", "#8768e8", "#5534af", "Ziel"],
        CSF: [18, 700, "#f3fcf8", "#c6efdf", "#52b394", "#206851", "Erfolgsfaktor"],
        NC: [16, 400, "#f3f9ff", "#dbeeff", "#77a7da", "#34669b", "Bedingung"]
    };

    function zeichne() {
        const abstand = [felder.innen, felder.gruppen, felder.zweige].map(feld => Math.min(120, Math.max(0, Number(feld.value))));
        if (felder.beispiel.value !== "projekt") {
            zeichneSoftwarebaum(abstand);
            return;
        }
        const [innen, gruppen, zweige] = abstand;
        const aeste = [
            ast("01", "Team steht", [["01", "Rollen geklärt"], ["02", "Teammitglieder benannt", innen]]),
            ast("02", "Plan steht", [["03", "Umfang abgestimmt"], ["04", felder.aussage.value, innen]]),
            ast("03", "Ressourcen gesichert *", [["05", "Kapazitäten bestätigt"], ["06", "Zugänge aktiv", gruppen]])
        ];
        if (!druck.matches) ergaenze(aeste[2], "07", "Budget freigegeben", innen);
        const hochformat = location.hash === "#hoch";
        const ziel = vermesse("GOAL", "01", "Projekt startklar");
        const breite = platziere(aeste, ziel, zweige, hochformat);
        const knoten = [ziel, ...aeste.flatMap(zweig => [zweig.kopf, ...zweig.kinder])];
        const unten = Math.max(...knoten.map(box => box.y + box.h));
        baumDomElement.setAttribute("viewBox", `0 0 ${breite} ${unten + 56}`);
        setzeZoom();
        baumDomElement.innerHTML = `${pfeilspitzen()}
            ${verbinde(aeste, ziel, hochformat)}
            ${knoten.map(zeichneBox).join("")}
            <text x="12" y="${unten + 42}" style="text-anchor:start;font-size:14px;fill:#485369">* Für den Start müssen Kapazitäten und Budget schriftlich bestätigt sein.</text>`;
    }

    function zeichneSoftwarebaum(abstand) {
        const beispiel = felder.beispiel.value;
        const vergleich = beispiel === "vergleich";
        const ausschnitt = ["GOAL","CSF #1","NC #102","NC #106","NC #103","NC #109","NC #110",
            "CSF #2","NC #227","NC #201","NC #202","NC #230"];
        let wurzel = beispiel;
        if (vergleich) wurzel = "GOAL";
        let ids = Object.keys(zielbaumDaten);
        if (vergleich) ids = ausschnitt;
        const knoten = [];
        const ebenen = [];
        let breite = ordneTeilbaum(wurzel, 0, ids, abstand, knoten, ebenen);
        const abstandY = [felder.innenY,felder.gruppenY,felder.zweigeY].map(feld=>Math.min(120,Math.max(0,Number(feld.value))));
        const steg = Math.min(120,Math.max(16,Number(felder.steg.value)));
        let unten = verteileHoehen(knoten,ebenen,steg,abstandY) + 52;
        const seitlich = !druck.matches && ansichtDomElement.value==="seitlich";
        if (seitlich) {
            const format = spaltenlayout(knoten,abstandY,steg);
            breite = format.breite;
            unten = format.hoehe;
        }
        const quer = querverbindungen(knoten);
        if (seitlich) nutzeSpielraum(knoten,quer,abstandY);
        const kanten = knoten.flatMap(box => box.kinder.map((kind, index) =>
            verbindeKind(box,kind,index,seitlich)));
        const masse = [];
        if (vergleich && !druck.matches && !seitlich) {
            const reihe = knoten.filter(box => box.tiefe === 3);
            for (const index of [1, 2, 3]) masse.push(masslinie(reihe[index-1], reihe[index], unten-26));
        }
        baumDomElement.setAttribute("viewBox", `-20 0 ${breite+40} ${unten+8}`);
        baumDomElement.innerHTML = pfeilspitzen() + kanten.join("") + knoten.map(zeichneBox).join("") + masse.join("");
        if (seitlich) zeichneNebenfluss(quer,knoten,steg);
        let aktiv = abstand;
        if (seitlich) aktiv = abstandY;
        pruefdaten = erzeugePruefdaten(knoten,aktiv,seitlich);
        const box = knoten.find(k => k.id === auswahl);
        let richtung = "Reihen · X";
        if (seitlich) richtung = "Spalten · Y";
        statusDomElement.textContent = `${richtung} · ${knoten.length} Knoten · ${auswahl}: ${box.b} × ${box.h} px`;
        if (ansichtDomElement.value==="bildschirm" || seitlich) {
            const platz = flaecheDomElement.clientWidth - 16;
            zoom = Math.min(1,platz/(breite+40));
            if (!seitlich) zoom = Math.min(zoom,flaecheDomElement.clientHeight/(unten+8));
            zoom = Math.max(.875,zoom);
        } else einpassen();
        setzeZoom();
    }

    function verteileHoehen(knoten,ebenen,steg,abstandY) {
        const gesetzt = [];
        const nachId = new Map(knoten.map(box=>[box.id,box]));
        let unten = 12;
        for (const box of knoten.slice().sort((a,b)=>a.tiefe-b.tiefe)) {
            const eltern = nachId.get(zielbaumDaten[box.id].eltern);
            box.y = 12;
            if (eltern) box.y = eltern.y + eltern.h + steg;
            for (const oben of gesetzt) {
                if (oben.tiefe===box.tiefe) continue;
                const abstandX = Math.abs(oben.x-box.x) - (oben.b+box.b)/2;
                if (felder.flucht.value==="gleich") box.y = Math.max(box.y,oben.y+ebenen[oben.tiefe]+steg);
                else if (abstandX<0) box.y = Math.max(box.y,oben.y+oben.h+vertikalerAbstand(oben,box,abstandY));
            }
            unten = Math.max(unten,box.y+box.h);
            gesetzt.push(box);
        }
        return unten;
    }

    function vertikalerAbstand(oben,unten,[innen,gruppen,zweige]) {
        if (zielbaumDaten[unten.id].eltern===oben.id) return innen;
        if (zweigVon(oben.id)!==zweigVon(unten.id)) return zweige;
        return gruppen;
    }

    function spaltenlayout(knoten,abstand,steg) {
        const anzahl = Math.max(...knoten.map(box=>box.tiefe))+1;
        const verfuegbar = (flaecheDomElement.clientWidth-56-(anzahl-1)*steg)/anzahl-22;
        const grenze = Math.max(130, Math.min(285,Math.floor(verfuegbar)));
        let links = 0;
        for (let tiefe=0; tiefe<anzahl; tiefe++) {
            const spalte = knoten.filter(box=>box.tiefe===tiefe);
            for (const box of spalte) {
                Object.assign(box,vermesse(box.klasse,box.nummer,textVon(box.id),grenze));
                box.x = links + box.b/2;
            }
            const rand = links + Math.max(...spalte.map(box=>box.b));
            for (const box of spalte) box.rand = rand;
            links = rand + steg;
        }
        const hoehe = staple(knoten[0],12,abstand);
        return {breite:links-steg,hoehe:hoehe+24};
    }

    function staple(box,oben,abstand) {
        let hoehe = 0;
        for (const [index,kind] of box.kinder.entries()) {
            if (index) hoehe += zielabstand(box.klasse,kind,box.kinder[index-1],abstand);
            hoehe += staple(kind,oben+hoehe,abstand);
        }
        const platz = Math.max(box.h,hoehe);
        box.y = oben + (platz-box.h)/2;
        return platz;
    }

    function verbindeKind(box,kind,index,seitlich) {
        const anteil = (index+1)/(box.kinder.length+1) - .5;
        if (!seitlich) return kurve(kind.x, kind.y, box.x + box.b*anteil, box.y + box.h + 2);
        const x = kind.x-kind.b/2;
        const y = kind.y+kind.h/2;
        const zielX = box.x+box.b/2+2;
        const zielY = box.y+box.h*(anteil+.5);
        const spur = .78 - Math.abs(anteil)*1.5;
        const mitte = box.rand + (x-box.rand)*spur;
        const radius = Math.min(16,Math.abs(y-zielY)/2,(x-mitte)*.9);
        const dy = Math.sign(zielY-y)*radius;
        return pfeil(`M${x} ${y} Q${mitte} ${y} ${mitte} ${y+dy} L${mitte} ${zielY-dy} Q${mitte} ${zielY} ${zielX} ${zielY}`);
    }

    function querverbindungen(knoten) {
        const nachId = new Map(knoten.map(box=>[box.id,box]));
        return knoten.flatMap(von=>zielbaumDaten[von.id].quer.filter(id=>nachId.has(id))
            .map(id=>({von,nach:nachId.get(id)})));
    }

    function nutzeSpielraum(knoten,quer,abstand) {
        // Nur freie Strecke innerhalb der eigenen Spalte nutzen, keine Rangwechsel.
        const mitte = box=>box.y+box.h/2;
        const ursprung = new Map(knoten.map(box=>[box,mitte(box)]));
        for (const box of knoten) {
            const partner = quer.filter(k=>k.von===box || k.nach===box)
                .flatMap(k=>[k.von,k.nach]).filter(k=>k!==box);
            if (!partner.length) continue;
            const spalte = knoten.filter(k=>k.tiefe===box.tiefe);
            const index = spalte.indexOf(box);
            const oben = spalte[index-1], unten = spalte[index+1];
            const anziehung = partner.reduce((sum,k)=>sum+Math.sign(ursprung.get(k)-ursprung.get(box)),0);
            const weg = 38 * anziehung / (5+partner.length);
            let min = box.y, max = box.y;
            if (oben) min = Math.min(min,oben.y+oben.h+abstandFuerPaar(oben,box,abstand));
            if (unten) max = Math.max(max,unten.y-box.h-abstandFuerPaar(box,unten,abstand));
            box.y = Math.min(max,Math.max(min,box.y+weg));
        }
    }

    function abstandFuerPaar(a,b,[innen,gruppen,zweige]) {
        if (zweigVon(a.id)!==zweigVon(b.id)) return zweige;
        if (zielbaumDaten[a.id].eltern!==zielbaumDaten[b.id].eltern) return gruppen;
        return innen;
    }

    function zeichneNebenfluss(quer,knoten,steg) {
        const wege = quer.map(({von,nach},index)=>{
            const zaehler = index%6;
            const spur = steg * (.16 + zaehler*.12);
            const richtung = Math.sign(nach.tiefe-von.tiefe) || -1;
            const start = anschluss(von,richtung,spur,0);
            let seite = -richtung;
            if (nach.tiefe===von.tiefe) seite = richtung;
            const ende = anschluss(nach,seite,steg-spur,3);
            const punkte = [start.rand,start.kanal];
            if (Math.abs(nach.tiefe-von.tiefe)>1) {
                const y = freieZeile(start.kanal,ende.kanal,knoten);
                punkte.push({x:start.kanal.x,y},{x:ende.kanal.x,y});
            }
            punkte.push(ende.kanal,ende.rand);
            return `<path d="${rundeEcken(punkte)}" stroke="#8764cd" stroke-width="1.5" stroke-dasharray="6 4" fill="none" marker-end="url(#p1)"><title>${von.id} → ${nach.id}</title></path>`;
        });
        baumDomElement.insertAdjacentHTML("beforeend",`<g class="quer">${wege.join("")}</g>`);
    }

    function anschluss(box,seite,spur,puffer) {
        const y = box.y+box.h*.28;
        const rand = {x:box.x+seite*(box.b/2+puffer),y};
        let x = box.x-box.b/2-spur;
        if (seite>0) x = box.rand+spur;
        return {rand,kanal:{x:Math.max(-15,x),y}};
    }

    function freieZeile(a,b,knoten) {
        const hindernisse = knoten.filter(k=>k.x+k.b/2>Math.min(a.x,b.x) && k.x-k.b/2<Math.max(a.x,b.x));
        const mitte = (a.y+b.y)/2;
        const zeilen = [mitte,...hindernisse.flatMap(k=>[k.y-6,k.y+k.h+6])];
        return zeilen.filter(y=>hindernisse.every(k=>y<=k.y-6 || y>=k.y+k.h+6))
            .sort((x,y)=>Math.abs(x-mitte)-Math.abs(y-mitte))[0];
    }

    function rundeEcken(punkte) {
        function gekuerzt(a,b) {
            const faktor = Math.min(.5,8/(Math.hypot(b.x-a.x,b.y-a.y)||1));
            return `${a.x+(b.x-a.x)*faktor} ${a.y+(b.y-a.y)*faktor}`;
        }
        let weg = `M${punkte[0].x} ${punkte[0].y}`;
        for (let i=1;i<punkte.length-1;i++) {
            const p = punkte[i];
            weg += ` L${gekuerzt(p,punkte[i-1])} Q${p.x} ${p.y} ${gekuerzt(p,punkte[i+1])}`;
        }
        return `${weg} L${punkte.at(-1).x} ${punkte.at(-1).y}`;
    }

    function erzeugePruefdaten(knoten,[sameGroup,betweenGroups,betweenBranches],seitlich) {
        const nodes = knoten.map(box=>({
            id:box.id,x:box.x-box.b/2,y:box.y,width:box.b,height:box.h,level:box.tiefe,
            group:zielbaumDaten[box.id].eltern,branch:zweigVon(box.id)
        }));
        const pfade = [...baumDomElement.querySelectorAll(":scope > path[marker-end]")];
        const querpfade = [...baumDomElement.querySelectorAll(".quer path")];
        const edges = [];
        for (const box of knoten) {
            for (const kind of box.kinder) {
                const pfadDomElement = pfade.shift();
                const via = stuetzpunkte(pfadDomElement);
                edges.push({id:`${kind.id} → ${box.id}`,from:kind.id,to:box.id,role:"primary",via});
            }
            for (const ziel of zielbaumDaten[box.id].quer) {
                if (!knoten.some(k=>k.id===ziel)) continue;
                const via = stuetzpunkte(querpfade.shift());
                edges.push({id:`${box.id} → ${ziel}`,from:box.id,to:ziel,role:"secondary",via});
            }
        }
        const align = seitlich || felder.flucht.value==="gleich";
        return {nodes,edges,spacing:{sameGroup,betweenGroups,betweenBranches},columns:seitlich,align};
    }

    function stuetzpunkte(pfadDomElement) {
        if (!pfadDomElement) return [];
        const laenge = pfadDomElement.getTotalLength();
        const punkte = [];
        function teile(start,ende,tiefe) {
            const a = pfadDomElement.getPointAtLength(start);
            const b = pfadDomElement.getPointAtLength(ende);
            if (tiefe<10 && ende-start-Math.hypot(a.x-b.x,a.y-b.y)>.05) {
                teile(start,(start+ende)/2,tiefe+1);
                teile((start+ende)/2,ende,tiefe+1);
            } else punkte.push({x:a.x,y:a.y});
        }
        teile(0,laenge,0);
        const ende = pfadDomElement.getPointAtLength(laenge);
        punkte.push({x:ende.x,y:ende.y});
        return punkte;
    }

    function zweigVon(id) {
        if (!id.startsWith("NC")) return id;
        return zweigVon(zielbaumDaten[id].eltern);
    }

    async function zeigePruefung() {
        const dialogDomElement = document.querySelector("dialog");
        const textDomElement = dialogDomElement.querySelector("pre");
        const linkDomElement = dialogDomElement.querySelector("a");
        const daten = JSON.stringify(pruefdaten);
        const adresse = URL.createObjectURL(new Blob([daten],{type:"application/json"}));
        linkDomElement.href = adresse;
        dialogDomElement.onclose = () => URL.revokeObjectURL(adresse);
        dialogDomElement.showModal();
        if (location.protocol==="file:") {
            textDomElement.textContent = "Für die Live-Prüfung im Projektordner starten:\nnode review.mjs\nDann die ausgegebene lokale URL öffnen.";
            return;
        }
        textDomElement.textContent = "Prüfung läuft …";
        try {
            const antwort = await fetch("/api/review",{method:"POST",headers:{"Content-Type":"application/json"},body:daten});
            const bericht = await antwort.json();
            if (!antwort.ok) throw Error(bericht.error);
            textDomElement.textContent = `${bericht.errors} Fehler, ${bericht.warnings} Hinweise, ${bericht.suggestions.length} geprüfte Vorschläge\n\n`+
                JSON.stringify({suggestions:bericht.suggestions,issues:bericht.issues,unresolved:bericht.unresolved},null,2);
        } catch (fehler) {
            textDomElement.textContent = `Prüfung fehlgeschlagen: ${fehler.message}`;
        }
    }

    function ordneTeilbaum(id, tiefe, ids, abstand, knoten, ebenen) {
        const [klasse, nummer = ""] = id.split(" ");
        const box = vermesse(klasse, nummer, textVon(id));
        Object.assign(box, {id, tiefe, kinder: []});
        knoten.push(box);
        ebenen[tiefe] = Math.max(ebenen[tiefe] || 0, box.h);
        let breite = 0;
        const beginn = knoten.length;
        const kinder = ids.filter(nr => zielbaumDaten[nr].eltern === id);
        for (const kind of kinder) {
            const start = knoten.length;
            const teilbreite = ordneTeilbaum(kind, tiefe + 1, ids, abstand, knoten, ebenen);
            const nachbarn = knoten.slice(beginn, start);
            const neu = knoten.slice(start);
            let versatz = 0;
            if (nachbarn.length) {
                const soll = zielabstand(klasse, knoten[start], box.kinder.at(-1), abstand);
                versatz = platzbedarf(nachbarn, neu, soll);
            }
            for (const teil of neu) teil.x += versatz;
            box.kinder.push(knoten[start]);
            breite = Math.max(breite, versatz + teilbreite);
        }
        const platz = Math.max(breite, box.b);
        for (const teil of knoten.slice(beginn)) teil.x += (platz - breite) / 2;
        box.x = platz / 2;
        return platz;
    }

    function platzbedarf(links, rechts, soll) {
        const rand = new Map();
        for (const box of links) {
            rand.set(box.tiefe, Math.max(rand.get(box.tiefe) || 0, box.x + box.b/2));
        }
        return Math.max(...rechts.filter(box => rand.has(box.tiefe))
            .map(box => rand.get(box.tiefe) + soll - (box.x - box.b/2)));
    }

    function zielabstand(klasse, rechts, links, [innen, gruppen, zweige]) {
        if (klasse === "GOAL") return zweige;
        if (rechts.kinder.length || links.kinder.length) return gruppen;
        return innen;
    }

    function masslinie(links, rechts, y) {
        const von = links.x + links.b/2;
        const bis = rechts.x - rechts.b/2;
        return `<path d="M${von} ${y-5}v10m0 -5H${bis}m0 -5v10" stroke="#7059c9" stroke-width="1.25" fill="none"/>
            <text x="${(von+bis)/2}" y="${y+21}" style="font:bold 13px Arial;fill:#6245c5">${bis-von} px</text>`;
    }

    function ast(nummer, titel, kinder) {
        const zweig = {kopf: vermesse("CSF", nummer, titel), kinder: [], breite: 0};
        for (const kind of kinder) ergaenze(zweig, ...kind);
        return zweig;
    }

    function ergaenze(zweig, nummer, text, abstand = 0) {
        const kind = vermesse("NC", nummer, text);
        kind.x = zweig.breite + abstand + kind.b / 2;
        zweig.breite += abstand + kind.b;
        zweig.kinder.push(kind);
    }

    function vermesse(klasse, nummer, text, spaltenbreite) {
        const [grad, gewicht] = klassen[klasse];
        const schrift = `${gewicht} ${grad}px Arial, sans-serif`;
        messung.font = schrift;
        let grenze = 148;
        if (nummer.startsWith("#")) grenze = 178;
        if (klasse === "CSF") grenze = 305;
        if (klasse === "GOAL") grenze = 475;
        if (spaltenbreite) grenze = spaltenbreite;
        const zeilen = text.split("\n").flatMap(absatz => umbrechen(absatz, grenze));
        const b = Math.ceil(Math.max(...zeilen.map(textbreite))) + 22;
        const zeilenhoehe = grad + 4;
        const kopf = `${klasse} ${nummer}`;
        messung.font = "700 12px Arial, sans-serif";
        const aussen = textbreite(kopf) + 10 > b;
        let kopfhoehe = 22;
        if (aussen) kopfhoehe = 0;
        const h = kopfhoehe + 14 + zeilen.length * zeilenhoehe;
        const lang = `${kopf} · ${klassen[klasse][6]}`;
        let beschriftung = kopf;
        if (textbreite(lang) + 12 <= b) beschriftung = lang;
        return {klasse, nummer, zeilen, b, h, zeilenhoehe, schrift, beschriftung, kopfhoehe};
    }

    function textbreite(text) {
        return messung.measureText(text).width;
    }

    function umbrechen(absatz, grenze) {
        const zeilen = [];
        let rest = absatz.trim();
        while (textbreite(rest) > grenze && rest.length > 1) {
            const zeichen = Array.from(rest);
            let ende = 1;
            while (ende < zeichen.length && textbreite(zeichen.slice(0, ende + 1).join("")) <= grenze) ende++;
            const leerstelle = zeichen.lastIndexOf(" ", ende);
            if (leerstelle > 0) ende = leerstelle;
            zeilen.push(zeichen.slice(0, ende).join(""));
            rest = zeichen.slice(ende).join("").trimStart();
        }
        return [...zeilen, rest];
    }

    function platziere(aeste, ziel, zweige, hochformat) {
        ziel.y = 12;
        let links = 12;
        for (const [index, zweig] of aeste.entries()) {
            const breite = Math.max(zweig.breite, zweig.kopf.b);
            let oben = 191;
            if (hochformat) {
                links = [85, 460, 92][index];
                oben = 205 + index * 270;
            }
            zweig.kopf.x = links + breite / 2;
            zweig.kopf.y = oben;
            for (const kind of zweig.kinder) {
                kind.x += links + (breite - zweig.breite) / 2;
                kind.y = oben + zweig.kopf.h + 118;
            }
            links += breite + zweige;
        }
        ziel.x = aeste[1].kopf.x;
        if (hochformat) {
            ziel.x = 390;
            return 794;
        }
        return links - zweige + 12;
    }

    function pfeilspitzen() {
        return `<style>
            text{font:14px Arial,sans-serif;fill:#25283a;stroke:none;text-anchor:middle}
            path,rect,ellipse{stroke-linejoin:round;stroke-linecap:round}
        </style>
        <defs>${["#656d81", "#7756e5"].map((farbe, index) =>
            `<marker id="p${index}" orient="auto" markerWidth="9" markerHeight="9" refX="8" refY="4.5"><path d="M2 1 8 4.5 2 8" stroke="${farbe}" fill="none" stroke-width="1.45"/></marker>`).join("")}</defs>`;
    }

    function verbinde(aeste, ziel, hochformat) {
        const [team, plan, mittel] = aeste;
        const kanten = [];
        for (const [index, zweig] of aeste.entries()) {
            const von = zweig.kopf;
            let x = ziel.x + (index - 1) * 55;
            if (hochformat && index === 1) x += 53;
            const y = ziel.y + ziel.h + 2;
            if (hochformat && index === 2) {
                kanten.push(pfeil(`M${von.x - 70} ${von.y} C-14 685 2 155 ${ziel.x-ziel.b/2-2} 42`));
                kanten.push(hinweis(118, 524, "ist erforderlich *"));
            } else {
                kanten.push(kurve(von.x, von.y, x, y));
                if (index === 0) kanten.push(hinweis((von.x+x)/2, (von.y+y)/2, "ermöglicht"));
                if (index === 2) kanten.push(hinweis((von.x+x)/2, (von.y+y)/2, "ist erforderlich *"));
            }
            for (const [platz, kind] of zweig.kinder.entries()) {
                const versatz = (platz - (zweig.kinder.length - 1) / 2) * Math.min(52, von.b / 3);
                kanten.push(kurve(kind.x, kind.y, von.x + versatz, von.y + von.h + 2, kind.nummer === "07"));
            }
        }
        const mitte = plan.kopf.x;
        const hoehe = plan.kinder[0].y - 58;
        kanten.push(`<ellipse cx="${mitte}" cy="${hoehe}" rx="${plan.breite / 3 + 14}" ry="18" fill="none" stroke="#288269" stroke-width="1.5"/>
            <text x="${mitte}" y="${hoehe + 5}" style="font-weight:bold;fill:#206851">UND</text>`);
        kanten.push(querverbindung(team, plan));
        return kanten.join("");
    }

    function querverbindung(team, plan) {
        const [links, rechts] = team.kinder;
        const x = (rechts.x + team.kopf.x + Math.min(26, team.kopf.b / 6)) / 2;
        const y = rechts.y - 58;
        const ende = plan.kopf.x - plan.kopf.b / 2 - 2;
        const unten = plan.kopf.y + plan.kopf.h / 2;
        const weg = `M${links.x + 22} ${links.y} Q${links.x + 30} ${y} ${x-14} ${y}
            c6 0 4 -14 14 -14 s8 14 14 14 C${ende - 22} ${y} ${ende - 54} ${unten} ${ende} ${unten}`;
        return `<path d="${weg}" fill="none" stroke="white" stroke-width="7"/>${pfeil(weg)}`;
    }

    function kurve(x, y, ende, oben, entwurf = false) {
        const bogen = (y - oben) * .59;
        return pfeil(`M${x} ${y} C${x} ${y-bogen} ${ende} ${oben+bogen} ${ende} ${oben}`, entwurf);
    }

    function pfeil(weg, entwurf = false) {
        let stil = 'stroke="#656d81" marker-end="url(#p0)"';
        if (entwurf) stil = 'stroke="#7756e5" stroke-dasharray="5 5" marker-end="url(#p1)"';
        return `<path d="${weg}" stroke-width="1.5" fill="none" ${stil}/>`;
    }

    function hinweis(x, y, text) {
        messung.font = "14px Arial, sans-serif";
        const b = textbreite(text) + 22;
        return `<rect x="${x-b/2}" y="${y-13}" width="${b}" height="26" rx="8" fill="white" stroke="#dce1ec" stroke-width="1"/>
            <text x="${x}" y="${y+5}">${text}</text>`;
    }

    function zeichneBox(box) {
        const {klasse, nummer, b, h, kopfhoehe} = box;
        const [, , grund, band, kontur, farbe] = klassen[klasse];
        let stil = `fill="${grund}" stroke="${kontur}"`;
        if (nummer === "07") stil = 'fill="#f5f2ff" stroke="#7756e5" stroke-dasharray="5 4"';
        let kopf = "";
        if (kopfhoehe) kopf = `<path d="M1 22V10Q1 1 10 1H${b-10}Q${b-1} 1 ${b-1} 10V22Z" fill="${band}" stroke="none"/>`;
        let ampel = "";
        if (klasse === "CSF" && nummer === "01") {
            ampel = `<g transform="translate(-14 30)" stroke="none"><rect x="-8" y="-20" width="16" height="40" rx="8" fill="#30394c"/><circle cy="-11" r="4" fill="#687182"/><circle r="4" fill="#687182"/><circle cy="11" r="5" fill="#50ed9d" stroke="white"/></g>`;
        }
        const zeilen = box.zeilen.map((text, index) => {
            const y = kopfhoehe + 7 + (index + .5) * box.zeilenhoehe;
            const inhalt = text.replaceAll("&", "&amp;").replaceAll("<", "&lt;");
            return `<text x="${b/2}" y="${y}" dominant-baseline="central" style="font:${box.schrift};white-space:pre">${inhalt}</text>`;
        });
        let kennung = klasse + nummer;
        if (box.id) kennung = box.id.replace(" #", "");
        return `<g id="${kennung}" transform="translate(${box.x-b/2} ${box.y})">
            <rect x=".5" y=".5" width="${b-1}" height="${h-1}" rx="${Math.min(10,b/2)}" stroke-width="1" ${stil}/>
            ${kopf}<text x="${b/2}" y="${kopfhoehe-6}" style="fill:${farbe};font:bold 12px Arial,sans-serif">${box.beschriftung}</text>
            ${zeilen.join("")}${ampel}</g>`;
    }

    function setzeZoom() {
        const {width, height} = baumDomElement.viewBox.baseVal;
        baumDomElement.style.width = `${width * zoom}px`;
        baumDomElement.style.height = `${height * zoom}px`;
        if (druck.matches) {
            baumDomElement.style.width = "100%";
            baumDomElement.style.height = "100%";
        }
        document.querySelector("footer section span").textContent = `${Math.round(zoom*100)} %`;
        flaecheDomElement.style.display = "flex";
    }

    function einpassen() {
        const {width, height} = baumDomElement.viewBox.baseVal;
        zoom = Math.min(1, flaecheDomElement.clientWidth / width, flaecheDomElement.clientHeight / height);
        setzeZoom();
    }

    function textVon(id) {
        if (aenderungen.has(id)) return aenderungen.get(id);
        if (id === "NC 04") return "Meilensteine festgelegt";
        return zielbaumDaten[id].text;
    }

    function waehle(id) {
        auswahl = id;
        document.querySelector("#auswahl").textContent = id;
        felder.aussage.value = textVon(id);
        zeichne();
    }

    function wechsleBeispiel() {
        const beispiel = felder.beispiel.value;
        const projekt = beispiel === "projekt";
        pruefenDomElement.disabled = projekt;
        ansichtDomElement.hidden = projekt;
        document.body.classList.toggle("daten", !projekt);
        let titel = "Softwarequalität · ZB00005";
        let id = beispiel;
        if (projekt) {
            titel = "Projektstart.json";
            id = "NC 04";
            statusDomElement.textContent = "UI-Entwurf · Zielbaum";
        }
        if (beispiel === "vergleich") id = "NC #106";
        document.querySelector("#datei").textContent = titel;
        waehle(id);
        if (projekt) einpassen();
        flaecheDomElement.scrollTo(0,0);
    }

    const [kleinerDomElement, groesserDomElement, einpassenDomElement] = document.querySelectorAll("footer section div");
    kleinerDomElement.onclick = () => { zoom = Math.max(.05, zoom / 1.25); setzeZoom(); };
    groesserDomElement.onclick = () => { zoom = Math.min(3, zoom * 1.25); setzeZoom(); };
    einpassenDomElement.onclick = () => {
        if (felder.beispiel.value==="projekt") return einpassen();
        ansichtDomElement.value = "gesamt";
        zeichne();
    };
    ansichtDomElement.onchange = () => {
        zeichne();
        flaecheDomElement.scrollTo(0,0);
    };
    window.addEventListener("resize",zeichne);
    baumDomElement.onclick = ereignis => {
        if (felder.beispiel.value === "projekt") return;
        const boxDomElement = ereignis.target.closest("g[id]");
        if (!boxDomElement) return;
        waehle(boxDomElement.id.replace(/(\d+)/, " #$1"));
        felder.aussage.focus();
    };
    reglerDomElement.oninput = ereignis => {
        if (ereignis.target === felder.beispiel) return wechsleBeispiel();
        if (ereignis.target === felder.aussage) aenderungen.set(auswahl, felder.aussage.value);
        zeichne();
    };
    reglerDomElement.onreset = () => {
        aenderungen.clear();
        requestAnimationFrame(wechsleBeispiel);
    };
    druck.onchange = zeichne;
    pruefenDomElement.onclick = zeigePruefung;
    window.onhashchange = zeichne;
    if (location.hash) felder.beispiel.value = "projekt";
    wechsleBeispiel();
})();
