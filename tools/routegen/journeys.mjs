#!/usr/bin/env node
// Doorlopende reizen (6.0): stelt reizen samen uit bestaande routebestanden en controleert ze echt:
//  - elk overgangsstation bestaat in beide routes (zelfde UIC/Wikidata in data/routes/connections.json);
//  - het samengestelde tracé wordt gebouwd met routeCore (zelfde code als het spel);
//  - geen sprong bij de overgang (opeenvolgende spoorpunten < 25 m uit elkaar) en geen kopmaken (richtingsverandering < 100°);
//  - de spoorwijdte is gelijk.
// Uitvoer: data/routes/journeys.json. Reizen die een controle niet halen, worden NIET opgenomen en gemeld.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { composeJourney } from '../../src/world/continental.js';
import { Route, DS } from '../../src/world/routeCore.js';
import { compat } from '../../src/core/compat.js';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IDX = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/index.json'), 'utf8')).routes, TR = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trains.json'), 'utf8')).trains;
const R = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes', id + '.json'), 'utf8'));
const CONN = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/routes/connections.json'), 'utf8')).stations;
const same = (ra, sa, rb, sb) => Object.values(CONN).some(l => l.some(e => e.route === ra && e.station === sa) && l.some(e => e.route === rb && e.station === sb));
// [id, naam, [[route, from, to], ...]]
const PRESETS = [
  ['oostende-frankfurt', 'Oostende – Brussel – Luik – Keulen – Frankfurt', [['oostende-brussel', null, 'brussel-zuid'], ['brussel-koeln', 'brussel-zuid', 'koln-hauptbahnhof'], ['koeln-frankfurt', 'koln-hbf', null]]],
  ['oostende-koeln', 'Oostende – Brussel – Luik – Aken – Keulen', [['oostende-brussel', null, 'brussel-zuid'], ['brussel-koeln', 'brussel-zuid', null]]],
  ['oostende-amsterdam', 'Oostende – Brussel – Antwerpen – Rotterdam – Amsterdam', [['oostende-brussel', null, 'brussel-zuid'], ['brussel-antwerpen', 'brussel-zuid', 'antwerpen-centraal'], ['antwerpen-rotterdam', 'antwerpen-centraal', 'rotterdam-centraal'], ['rotterdam-amsterdam', 'rotterdam-centraal', null]]],
  ['amsterdam-brussel', 'Amsterdam – Rotterdam – Antwerpen – Brussel', [['rotterdam-amsterdam', null, 'rotterdam-centraal'], ['antwerpen-rotterdam', 'rotterdam-centraal', 'antwerpen-centraal'], ['brussel-antwerpen', 'antwerpen-centraal', null]]],
  ['oostende-lille', 'Oostende – Brugge – Gent – Kortrijk – Lille', [['oostende-brussel', null, 'gent-sint-pieters'], ['gent-kortrijk-lille', 'gent-sint-pieters', null]]],
  ['oostende-knokke', 'Oostende – Brugge – Knokke', [['oostende-brussel', null, 'brugge'], ['brugge-knokke', 'brugge', null]]],
  ['brussel-metz', 'Brussel – Namen – Luxemburg – Metz', [['brussel-namen-luxembourg', null, 'luxembourg'], ['luxembourg-metz', 'luxembourg', null]]],
  ['muenchen-innsbruck', 'München – Garmisch-Partenkirchen – Innsbruck', [['munchen-garmisch', null, 'garmisch-partenkirchen'], ['garmisch-innsbruck', 'garmisch-partenkirchen', null]]],
  // 6.0 onderzocht en bewust NIET opgenomen (zie docs/LIMITATIONS.md): München/Garmisch – Innsbruck – Brenner (kopmaken in Innsbruck Hbf is echt:
  // beide lijnen vertrekken westwaarts), Luxemburg – Troisvierges – Luik (bestaande route komt Troisvierges van de verkeerde kant binnen),
  // Gouvy – Luik – Brussel (compatibiliteit wordt per volledig routebestand bepaald; brussel-koeln eist 15 kV, dus enkel een ICE zou passen).
  ['hamburg-kobenhavn', 'Hamburg – Flensburg – Odense – København', [['hamburg-odense', null, 'odense'], ['kobenhavn-odense', 'odense', null]]],
  // 9.0: lange internationale reizen met de nieuwe routes (alleen opgenomen als alle controles slagen)
  ['oostende-muenchen', 'Oostende – Brussel – Keulen – Frankfurt – Würzburg – Nürnberg – München', [['oostende-brussel', null, 'brussel-zuid'], ['brussel-koeln', 'brussel-zuid', 'koln-hauptbahnhof'], ['koeln-frankfurt', 'koln-hbf', 'frankfurt-main-hbf'], ['frankfurt-nuernberg', 'frankfurt-main-hauptbahnhof', 'nurnberg-hauptbahnhof'], ['nuernberg-muenchen', 'nurnberg-hauptbahnhof', null]]],
  ['frankfurt-muenchen', 'Frankfurt – Würzburg – Nürnberg – München', [['frankfurt-nuernberg', null, 'nurnberg-hauptbahnhof'], ['nuernberg-muenchen', 'nurnberg-hauptbahnhof', null]]],
  ['muenchen-wien', 'München – Salzburg – Linz – Wien', [['muenchen-salzburg', null, 'salzburg-hauptbahnhof'], ['salzburg-wien', 'salzburg-hauptbahnhof', null]]],
  ['mannheim-wien', 'Mannheim – Stuttgart – Ulm – München – Salzburg – Wien', [['mannheim-stuttgart', null, 'stuttgart-hauptbahnhof'], ['stuttgart-ulm', 'stuttgart-hauptbahnhof', 'ulm-hauptbahnhof'], ['ulm-muenchen', 'ulm-hauptbahnhof', 'munchen-hauptbahnhof'], ['muenchen-salzburg', 'munchen-hauptbahnhof', 'salzburg-hauptbahnhof'], ['salzburg-wien', 'salzburg-hauptbahnhof', null]]],
  ['frankfurt-hannover', 'Frankfurt – Fulda – Kassel – Hannover', [['frankfurt-fulda', null, 'fulda'], ['fulda-hannover', 'fulda', null]]],
  ['berlin-dresden', 'Berlin – Leipzig – Dresden', [['berlin-leipzig', null, 'leipzig-hauptbahnhof'], ['leipzig-dresden', 'leipzig-hauptbahnhof', null]]],
  ['berlin-amersfoort', 'Berlin – Hannover – Osnabrück – Amersfoort', [['berlin-hannover', null, 'hannover-hauptbahnhof'], ['hannover-osnabrueck', 'hannover-hauptbahnhof', 'osnabruck-hauptbahnhof'], ['osnabrueck-amersfoort', 'osnabruck-hauptbahnhof', null]]],
  // 10.0 RC2 European Network 3.0: doorgaande internationale treinen over de nieuwe schakels (alleen opgenomen als alle controles slagen)
  ['amsterdam-koeln', 'Amsterdam – Utrecht – Arnhem – Oberhausen – Duisburg – Düsseldorf – Köln', [['amsterdam-arnhem', null, 'arnhem-centraal'], ['arnhem-duisburg', 'arnhem-centraal', 'duisburg-hauptbahnhof'], ['koeln-dortmund', 'duisburg-hauptbahnhof', 'koln-hauptbahnhof']]],
  ['berlin-praha', 'Berlin – Elsterwerda – Dresden – Bad Schandau – Děčín – Praha', [['berlin-dresden', null, 'dresden-hbf'], ['dresden-decin', 'dresden-hbf', 'decin-hlavni-nadrazi'], ['praha-decin', 'decin-hlavni-nadrazi', 'praha-hlavni-nadrazi']]],
  ['zuerich-milano', 'Zürich – Zug – Arth-Goldau – Gotthard-Basistunnel – Lugano – Milano', [['zuerich-arth-goldau', null, 'arth-goldau'], ['gotthard-basis', 'arth-goldau', null]]],
  ['paris-montpellier', 'Paris – Lyon – Valence TGV – Nîmes – Montpellier', [['paris-lyon', null, 'lyon-part-dieu'], ['lyon-montpellier', 'lyon-part-dieu', null]]],
  /* RC2+: Paris – Brussel als één trein via de boog van Fretin (geen kopmaken in Lille-Europe) */
  ['paris-brussel', 'Paris – TGV Haute-Picardie – Fretin – Brussel', [['paris-lille', null, 'tgv-haute-picardie'], ['haute-picardie-brussel', 'tgv-haute-picardie', null]]],
  ['frankfurt-basel', 'Frankfurt – Darmstadt – Mannheim – Karlsruhe – Freiburg – Basel', [['frankfurt-mannheim', null, 'mannheim-hbf'], ['mannheim-karlsruhe', 'mannheim-hauptbahnhof', 'karlsruhe-hauptbahnhof'], ['karlsruhe-basel', 'karlsruhe-hauptbahnhof', null]]],
  /* 10.1: Brussel → Paris rijdt in werkelijkheid via de boog van Fretin (niet via Lille-Europe, waar kopmaken nodig zou zijn); spiegel van paris-brussel */
  ['brussel-paris', 'Brussel – Fretin – TGV Haute-Picardie – Paris', [['haute-picardie-brussel', null, 'tgv-haute-picardie'], ['paris-lille', 'tgv-haute-picardie', null]]],
  /* 10.1 Connected Europe: Eurostar door de Kanaaltunnel (HS1 – Running Tunnel – LGV Nord), alleen opgenomen als alle controles slagen */
  ['london-brussel', 'London St Pancras – Kanaaltunnel – Lille-Europe – Brussel-Zuid', [['london-lille', null, 'lille-europe'], ['brussel-lille', 'lille-europe', null]]],
  ['brussel-london', 'Brussel-Zuid – Lille-Europe – Kanaaltunnel – London St Pancras', [['brussel-lille', null, 'lille-europe'], ['london-lille', 'lille-europe', null]]],
  ['london-paris', 'London St Pancras – Kanaaltunnel – Lille-Europe – Paris Nord', [['london-lille', null, 'lille-europe'], ['paris-lille', 'lille-europe', null]]],
  ['paris-london', 'Paris Nord – Lille-Europe – Kanaaltunnel – London St Pancras', [['paris-lille', null, 'lille-europe'], ['london-lille', 'lille-europe', null]]],
  ['amsterdam-london', 'Amsterdam – Rotterdam – Antwerpen – Brussel – Lille – Kanaaltunnel – London', [['rotterdam-amsterdam', null, 'rotterdam-centraal'], ['antwerpen-rotterdam', 'rotterdam-centraal', 'antwerpen-centraal'], ['brussel-antwerpen', 'antwerpen-centraal', 'brussel-zuid'], ['brussel-lille', 'brussel-zuid', 'lille-europe'], ['london-lille', 'lille-europe', null]]],
  ['london-amsterdam', 'London – Kanaaltunnel – Lille – Brussel – Antwerpen – Rotterdam – Amsterdam', [['london-lille', null, 'lille-europe'], ['brussel-lille', 'lille-europe', 'brussel-zuid'], ['brussel-antwerpen', 'brussel-zuid', 'antwerpen-centraal'], ['antwerpen-rotterdam', 'antwerpen-centraal', 'rotterdam-centraal'], ['rotterdam-amsterdam', 'rotterdam-centraal', null]]],
  ['paris-marseille', 'Paris – Lyon Part-Dieu – Avignon TGV – Marseille', [['paris-lyon', null, 'lyon-part-dieu'], ['lyon-marseille', 'lyon-part-dieu', null]]],
  ['perpignan-barcelona', 'Perpignan – Perthustunnel – Figueres – Girona – Barcelona', [['perpignan-figueres', null, 'figueres-vilafant'], ['figueres-barcelona', 'figueres-vilafant', null]]],
  ['paris-strasbourg', 'Paris-Est – LGV Est – Strasbourg', [['paris-lorraine', null, 'lorraine-tgv'], ['lorraine-strasbourg', 'lorraine-tgv', null]]],
  ['strasbourg-paris', 'Strasbourg – LGV Est – Paris-Est', [['lorraine-strasbourg', null, 'lorraine-tgv'], ['paris-lorraine', 'lorraine-tgv', null]]],
  ['paris-karlsruhe', 'Paris-Est – Strasbourg – Kehl – Karlsruhe', [['paris-lorraine', null, 'lorraine-tgv'], ['lorraine-strasbourg', 'lorraine-tgv', 'strasbourg'], ['strasbourg-karlsruhe', 'strasbourg', null]]],
  ['karlsruhe-paris', 'Karlsruhe – Kehl – Strasbourg – Paris-Est', [['strasbourg-karlsruhe', null, 'strasbourg'], ['lorraine-strasbourg', 'strasbourg', 'lorraine-tgv'], ['paris-lorraine', 'lorraine-tgv', null]]],
  /* 10.1 Connected Europe 7.0: Railjet München – Wien – Budapest rijdt in werkelijkheid zonder kopmaken door Wien Hbf (doorgangsstation) */
  ['muenchen-budapest', 'München – Salzburg – Linz – Wien – Győr – Budapest', [['muenchen-salzburg', null, 'salzburg-hauptbahnhof'], ['salzburg-wien', 'salzburg-hauptbahnhof', 'wien-hauptbahnhof'], ['wien-budapest', 'wien-hauptbahnhof', null]]],
  ['budapest-muenchen', 'Budapest – Győr – Wien – Linz – Salzburg – München', [['wien-budapest', null, 'wien-hauptbahnhof'], ['salzburg-wien', 'wien-hauptbahnhof', 'salzburg-hauptbahnhof'], ['muenchen-salzburg', 'salzburg-hauptbahnhof', null]]],
  ['basel-chur', 'Basel – Zürich – Chur', [['basel-zuerich', null, 'zurich-hauptbahnhof'], ['zuerich-chur', 'zurich-hb', null]]],
];
const out = [], rejected = [];
for (const [id, name, segs] of PRESETS) {
  try {
    for (let k = 1; k < segs.length; k++) if (!same(segs[k - 1][0], segs[k - 1][2], segs[k][0], segs[k][1])) throw new Error(`${segs[k - 1][2]} (${segs[k - 1][0]}) en ${segs[k][1]} (${segs[k][0]}) zijn geen zelfde station volgens connections.json`);
    const datas = segs.map(([r]) => R(r)); const J = composeJourney(segs.map(([r, from, to], k) => ({ data: datas[k], from, to })), { id: 'reis:' + id, name, trim: 400 });
    const route = new Route(J); const checks = [];
    for (const g of J.segments) if (g.until) {
      const s = route.stationById[g.until].s; let maxStep = 0; for (let x = s - 400; x < s + 400; x += DS) { const a = route.frame(x, {}), b = route.frame(x + DS, {}); maxStep = Math.max(maxStep, Math.hypot(b.x - a.x, b.z - a.z)); }
      let turn = route.heading(Math.min(route.L - 1, s + 350)) - route.heading(Math.max(0, s - 350)); while (turn > Math.PI) turn -= 2 * Math.PI; while (turn < -Math.PI) turn += 2 * Math.PI; turn = Math.abs(turn) * 180 / Math.PI;
      let kink = 0; for (let x = s - 300; x < s + 300; x += 10) { let d = route.heading(x + 30) - route.heading(x - 30); while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; kink = Math.max(kink, Math.abs(d) * 180 / Math.PI); }
      checks.push({ at: g.until, maxStepM: +maxStep.toFixed(2), turnDeg: +turn.toFixed(1), kink60mDeg: +kink.toFixed(1) }); if (kink > 20) throw new Error(`knik van ${kink.toFixed(0)}° over 60 m bij ${g.until}`);
      if (maxStep > 25) throw new Error(`sprong van ${maxStep.toFixed(1)} m bij ${g.until}`); if (turn > 100) throw new Error(`kopmaken nodig bij ${g.until} (${turn.toFixed(0)}°)`);
    }
    const cc = [...new Set(route.countries.map(c => c.cc))];
    const elev = []; for (let x = 0; x < route.L; x += 200) elev.push(route.elev(x)); const segIdx = segs.map(([r]) => IDX.find(i => i.id === r));
    const entry = { id: 'reis:' + id, journey: true, name, country: cc[0], from: route.stations[0].name, to: route.stations.at(-1).name, narrow: false, minElev: Math.round(Math.min(...elev)), maxElev: Math.round(Math.max(...elev)),
      minPlatform: Math.min(...segIdx.map(i => i?.minPlatform ?? 400)), start: route.stations.filter(st => st.cat >= 2 || J.segments.some(g => g.until === st.id)).map(st => ({ id: st.id, name: st.name, lat: st.lat, lon: st.lon, cat: st.cat })) };
    const pref = segIdx.map(i => i?.defaultTrain).filter(Boolean); entry.electrification = J.electrification; entry.protection = J.protection; entry.countries = cc;
    const ok = (t) => t && segIdx.every(i => i && compat(t, i).ok); entry.defaultTrain = (pref.map(id => TR.find(t => t.id === id)).find(ok) || TR.find(ok) || {}).id || null;
    if (!entry.defaultTrain) throw new Error('geen enkele trein is op alle segmenten toegelaten');
    out.push({ ...entry, segments: segs.map(([route, from, to]) => ({ route, from, to })), km: +(route.L / 1000).toFixed(1), stations: route.stations.length, countries: cc, gauge: J.gauge, electrification: J.electrification, protection: J.protection, junctions: checks, tunnels: route.tunnels.length, bridges: route.bridges.length });
    console.log(`ok  ${id.padEnd(20)} ${entry.defaultTrain.padEnd(12)} ${(route.L / 1000).toFixed(1).padStart(6)} km  ${route.stations.length} st  ${cc.join('→')}  ${checks.map(c => c.at + ' ' + c.turnDeg + '°, knik ' + c.kink60mDeg + '°').join(', ')}`);
  } catch (e) { rejected.push({ id, reason: e.message }); console.log(`NIET OPGENOMEN ${id}: ${e.message}`); }
}
fs.writeFileSync(path.join(ROOT, 'data/routes/journeys.json'), JSON.stringify({ generated: new Date().toISOString(), note: 'Doorlopende reizen: één tracé over meerdere routebestanden, gecontroleerd door tools/routegen/journeys.mjs', journeys: out, rejected }, null, 1));
console.log(`\n${out.length} reizen opgenomen, ${rejected.length} geweigerd.`);
