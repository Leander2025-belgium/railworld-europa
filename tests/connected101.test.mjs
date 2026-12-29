// 10.1 Connected Europe 7.0: Kanaaltunnel, HS1 en doorgaande Eurostar-reizen (geen verzonnen spoor, geen fictieve overstappen)
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { RailNetwork, decodeLine, llDist } from '../src/world/network.js';
import { Route } from '../src/world/routeCore.js';
import { compat } from '../src/core/compat.js';
const J = (p) => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8'));

test('Kanaaltunnel: onderzeese randen verbinden bestaande GB- en FR-knopen, met echte Overture-geometrie', () => {
  const xm = J('data/world/network/XM.json'), gb = J('data/world/network/GB.json'), fr = J('data/world/network/FR.json');
  const nodesOf = (f) => new Set(f.edges.flatMap(e => [e.a, e.b])); const G = nodesOf(gb), F = nodesOf(fr);
  assert.equal(xm.edges.length, 2, 'twee tunnelbuizen (Running Tunnel North/South)');
  for (const e of xm.edges) {
    assert.ok((G.has(e.a) && F.has(e.b)) || (F.has(e.a) && G.has(e.b)), 'rand verbindt GB met FR');
    assert.match(e.n, /Channel Tunnel/); assert.match(e.src, /^overture:/); assert.ok(e.len > 26000 && e.len < 29000, 'onderzees deel ≈ 27 km: ' + e.len);
    const g = decodeLine(e.g, xm.q); let L = 0; for (let i = 0; i < g.length - 1; i++) L += llDist(g[i], g[i + 1]); assert.ok(Math.abs(L - e.len) < 50, 'lengte = geometrie');
    assert.ok(g.length > 20, 'gedetailleerde geometrie, geen rechte lijn');
  }
  const net = new RailNetwork([gb, fr, xm]); net.snapGaps(15);
  const C = (lon, lat) => net.candidates(lon, lat, 300, ['standard_gauge', 'unknown']);
  const r = net.route(C(1.1516, 51.0965), C(1.81144, 50.901912), { classes: ['standard_gauge', 'unknown'], startDirs: [1, -1], maxTurnDeg: 65 });
  assert.ok(r && r.cost > 45000 && r.cost < 70000, 'Folkestone-portaal → Calais-Fréthun routeerbaar door de tunnel: ' + (r && r.cost));
});

test('route london-lille: HS1 + Kanaaltunnel + LGV Nord, alleen stations met eigen perrons, 160 km/h in de tunnel', () => {
  const d = J('data/routes/london-lille.json'); const R = new Route(d);
  assert.deepEqual(d.stations.map(s => s.name), ['London St Pancras International', 'Stratford International', 'Ebbsfleet International', 'Ashford International', 'Calais-Fréthun', 'Lille-Europe']);
  assert.ok(R.L > 255000 && R.L < 275000, 'lengte ≈ 263 km: ' + R.L);
  const T = d.tunnels.map(t => t.len).sort((a, b) => b - a)[0]; assert.ok(T > 48000 && T < 51000, 'Kanaaltunnel ≈ 50 km in het spel: ' + T);
  const tun = d.tunnels.find(t => t.len === T); for (const s of [tun.sa + 3000, (tun.sa + tun.sb) / 2, tun.sb - 3000]) assert.ok(R.zoneAt(s).kmh <= 160, 'tunnel ≤ 160 km/h bij ' + s + ': ' + R.zoneAt(s).kmh);
  assert.ok(d.speedZonesSource && /OpenStreetMap/.test(d.speedZonesSource.source), 'echte OSM-maxspeed geïmporteerd');
  assert.deepEqual(J('data/routes/index.json').routes.find(r => r.id === 'london-lille').countries, ['GB', 'FR']);
  const idx = J('data/routes/index.json').routes.find(r => r.id === 'london-lille'); const T2 = J('data/trains.json').trains;
  assert.ok(compat(T2.find(t => t.id === 'eurostar'), idx).ok, 'Eurostar e320 (Class 374) toegelaten op HS1/Kanaaltunnel');
  assert.ok(compat(T2.find(t => t.id === 'eurostar_e300'), idx).ok, 'Eurostar e300 toegelaten');
  assert.ok(!compat(T2.find(t => t.id === 'gb_class395'), idx).ok, 'Class 395 (alleen HS1) niet door de tunnel naar Frankrijk');
});

test('doorgaande Eurostar-reizen London ↔ Brussel/Paris/Amsterdam en Brussel → Paris via Fretin: één trein, echte overgangsstations', () => {
  const js = J('data/routes/journeys.json').journeys; const by = Object.fromEntries(js.map(j => [j.id, j]));
  const want = { 'reis:london-brussel': ['london-lille', 'brussel-lille'], 'reis:brussel-london': ['brussel-lille', 'london-lille'], 'reis:london-paris': ['london-lille', 'paris-lille'], 'reis:paris-london': ['paris-lille', 'london-lille'],
    'reis:amsterdam-london': ['rotterdam-amsterdam', 'antwerpen-rotterdam', 'brussel-antwerpen', 'brussel-lille', 'london-lille'], 'reis:london-amsterdam': ['london-lille', 'brussel-lille', 'brussel-antwerpen', 'antwerpen-rotterdam', 'rotterdam-amsterdam'],
    'reis:brussel-paris': ['haute-picardie-brussel', 'paris-lille'] };
  for (const [id, segs] of Object.entries(want)) { const j = by[id]; assert.ok(j, id); assert.deepEqual(j.segments.map(s => s.route), segs, id); assert.equal(j.defaultTrain, 'eurostar', id);
    for (let k = 1; k < j.segments.length; k++) assert.equal(j.segments[k - 1].to, j.segments[k].from, id + ': overgang op hetzelfde station'); }
  assert.ok(by['reis:london-paris'].km > 480 && by['reis:london-paris'].km < 500, 'London–Paris ≈ 492 km');
  assert.ok(by['reis:london-brussel'].km > 365 && by['reis:london-brussel'].km < 385, 'London–Brussel ≈ 374 km');
  assert.ok(!js.some(j => j.segments.some((s, k) => k && s.route === 'paris-lille' && j.segments[k - 1].route === 'brussel-lille')), 'geen Brussel–Paris met kopmaken in Lille-Europe');
});

test('10.1 doorgaande Eurostar-reizen: 160 km/h in de Kanaaltunnel (gedocumenteerde limiet van london-lille gaat mee in de reis)', async () => {
  const { composeJourney } = await import('../src/world/continental.js'); const js = J('data/routes/journeys.json').journeys;
  for (const id of ['reis:london-brussel', 'reis:brussel-london', 'reis:london-paris', 'reis:paris-london', 'reis:amsterdam-london', 'reis:london-amsterdam']) {
    const j = js.find(x => x.id === id); const D = composeJourney(j.segments.map(g => ({ data: J('data/routes/' + g.route + '.json'), from: g.from, to: g.to })), { id, name: j.name });
    const R = new Route(D); const T = R.tunnels.reduce((m, t) => (t.s1 - t.s0 > m.s1 - m.s0 ? t : m), R.tunnels[0]); assert.ok(T.s1 - T.s0 > 45000, id + ': Kanaaltunnel aanwezig');
    for (const f of [0.1, 0.5, 0.9]) { const s = T.s0 + f * (T.s1 - T.s0); assert.equal(R.lineLimit(s), 160, id + ': lijnsnelheid in de tunnel op ' + Math.round(s) + ' m'); }
    assert.ok(R.lineLimit(T.s0 - 8000) > 160 || R.lineLimit(T.s1 + 8000) > 160, id + ': buiten de tunnel blijft de hogesnelheidslimiet');
  }
});

test('10.1 nieuwe schakels: figueres-barcelona over de LAV (alleen LAV-stations), reizen Perpignan–Barcelona en Paris–Marseille', () => {
  const d = J('data/routes/figueres-barcelona.json'); assert.deepEqual(d.stations.map(s => s.name), ['Figueres Vilafant', 'Girona', 'Barcelona Sants']);
  const R = new Route(d); assert.ok(R.L > 125000 && R.L < 140000, 'Figueres–Barcelona ≈ 131 km: ' + R.L);
  const js = Object.fromEntries(J('data/routes/journeys.json').journeys.map(j => [j.id, j]));
  assert.deepEqual(js['reis:perpignan-barcelona'].segments.map(s => s.route), ['perpignan-figueres', 'figueres-barcelona']);
  assert.deepEqual(js['reis:paris-marseille'].segments.map(s => s.route), ['paris-lyon', 'lyon-marseille']);
  const cov = J('docs/network-101.json'); assert.ok(cov.links.length >= 25); assert.ok(cov.links.every(l => ['doorgaand', 'met echte overstap', 'geen verbinding', 'station niet in het spel'].includes(l.status)));
  assert.equal(cov.links.find(l => /Pancras/.test(l.a) && /Paris/.test(l.b)).status, 'doorgaand');
});

test('10.1 Journey Engine: RailPhone-planner onderscheidt interne routegrens (doorgaande reis) van echte overstap', async () => {
  const E = await import('../src/gameplay/europlanner.js'); const U = await import('../src/ui/europlanUI.js');
  const P = E.buildPlanner(J('data/network/europlan100.json')); assert.ok(P.journeys.length >= 24, 'reizen in het planner-netwerk');
  const j = E.journeys(P, E.findNode(P, 'London St Pancras International'), E.findNode(P, 'Brussel-Zuid'), 8 * 3600, 1)[0];
  assert.deepEqual(j.legs.filter(l => !l.walk).map(l => l.route), ['london-lille', 'brussel-lille']);
  const C = E.classifyChanges(P, j); assert.equal(C.length, 1); assert.equal(C[0].kind, 'journey'); assert.equal(C[0].id, 'reis:london-brussel'); assert.equal(C[0].at, 'Lille-Europe');
  const html = U.renderJourneys([j], P); assert.match(html, /routegrens in Lille-Europe/); assert.match(html, /Geen echte overstap/); assert.match(html, /0× echte overstap/);
  // een overstap tussen routes die geen doorgaande reis vormen blijft een echte overstap
  const fake = { legs: [{ route: 'oostende-brussel', toName: 'X', arr: 0 }, { route: 'london-lille', dep: 600 }] };
  assert.deepEqual(E.classifyChanges(P, fake).map(c => c.kind), ['transfer']);
  const walk = { legs: [{ route: 'london-lille', toName: 'X', arr: 0 }, { walk: true }, { route: 'brussel-lille', dep: 600 }] };
  assert.deepEqual(E.classifyChanges(P, walk).map(c => c.kind), ['transfer'], 'te voet = echte overstap');
});

// 10.1 §3.3: Paris-Est – Strasbourg – Offenburg (LGV Est fase 2 + Europabahn), stations uit gtfs.de (CC BY 4.0)
const noReversal = (d) => { const w = d.waypoints.filter(x => x.lat != null); let n = 0; const P = w.map(x => [x.lon * 73700, x.lat * 110540]);
  for (let i = 2; i < P.length - 2; i++) { const a = [P[i][0] - P[i - 2][0], P[i][1] - P[i - 2][1]], b = [P[i + 2][0] - P[i][0], P[i + 2][1] - P[i][1]]; const na = Math.hypot(...a), nb = Math.hypot(...b); if (na > 1 && nb > 1 && (a[0] * b[0] + a[1] * b[1]) / (na * nb) < -0.5) n++; } return n; };
test('route lorraine-strasbourg: LGV Est met Saverne-tunnel (≈ 4 km), Strasbourg op de echte plaats, geen keerpunt', () => {
  const d = J('data/routes/lorraine-strasbourg.json'); const R = new Route(d);
  assert.deepEqual(d.stations.map(s => s.name), ['Lorraine TGV', 'Strasbourg']);
  assert.ok(R.L > 130000 && R.L < 150000, 'lengte ≈ 140 km: ' + R.L);
  const T = Math.max(...d.tunnels.map(t => t.len)); assert.ok(T > 3800 && T < 4400, 'Saverne-tunnel ≈ 4 km: ' + T);
  const st = d.stations[1]; assert.ok(llDist([st.lon, st.lat], [7.734067, 48.58534]) < 150, 'Strasbourg ≤ 150 m van de gtfs.de-halte');
  assert.equal(noReversal(d), 0); assert.ok(!J('data/timetables/lorraine-strasbourg.json').lines.some(l => l.freight), 'geen goederentreinen op de LGV');
});
test('route strasbourg-karlsruhe: weg van TGV/ICE Paris–Stuttgart (Kehl, Appenweierer Kurve), systeemwissel FR/DE, geen keerpunt', () => {
  const d = J('data/routes/strasbourg-karlsruhe.json'); const R = new Route(d); const N = d.stations.map(s => s.name);
  assert.equal(N[0], 'Strasbourg'); assert.equal(N[N.length - 1], 'Karlsruhe Hbf'); for (const n of ['Kehl', 'Rastatt']) assert.ok(N.includes(n), n);
  assert.ok(!N.includes('Appenweier') && !N.includes('Offenburg'), 'over de Appenweierer Kurve, niet door Appenweier/Offenburg');
  assert.ok(R.L > 80000 && R.L < 92000, 'lengte ≈ 84 km (plus doorloop): ' + R.L);
  assert.deepEqual(J('data/routes/index.json').routes.find(r => r.id === 'strasbourg-karlsruhe').countries, ['FR', 'DE']);
  assert.equal(noReversal(d), 0); const tt = J('data/timetables/strasbourg-karlsruhe.json'); assert.ok(tt.lines.every(l => l.trains.every(t => ['tgv_pos', 'ice406'].includes(t)) || l.freight));
});
test('reizen paris-strasbourg en paris-karlsruhe; dekking Paris-Est – Offenburg met echte overstap', () => {
  const j = J('data/routes/journeys.json'); const arr = j.journeys || j;
  for (const id of ['reis:paris-strasbourg', 'reis:paris-karlsruhe', 'reis:karlsruhe-paris']) assert.ok(arr.find(x => x.id === id), id); const cov = J('docs/network-101.json').links.find(l => l.a === "Paris Gare de l'Est" && l.b === 'Offenburg');
  assert.equal(cov.status, 'met echte overstap');
});
test('route denhaag-gouda: Den Haag Centraal (kopstation) – Zoetermeer – Gouda, haltes volgens NS-GTFS, IC zonder tussenstop', () => {
  const d = J('data/routes/denhaag-gouda.json'); const R = new Route(d);
  assert.deepEqual(d.stations.map(s => s.name), ['Den Haag Centraal', 'Voorburg', 'Den Haag Ypenburg', 'Zoetermeer', 'Zoetermeer Oost', 'Lansingerland-Zoetermeer', 'Gouda']);
  assert.ok(R.L > 28000 && R.L < 36000, 'lengte ≈ 28 km (plus doorloop): ' + R.L);
  assert.ok(llDist([d.stations[0].lon, d.stations[0].lat], [4.3243, 52.0807]) < 300, 'Den Haag C op de echte plaats');
  assert.equal(noReversal(d), 0);
  const tt = J('data/timetables/denhaag-gouda.json'); const ic = tt.lines.find(l => l.id === 'IC');
  assert.deepEqual(ic.dirs[0].stops, ['den-haag-centraal', 'gouda']); assert.equal(ic.every, 15); assert.ok(!tt.lines.some(l => l.freight));
  const idx = J('data/routes/index.json').routes.find(r => r.id === 'denhaag-gouda'); const T2 = J('data/trains.json').trains;
  for (const t of ['ns_virm', 'ns_icm', 'ns_sng', 'ns_slt']) assert.ok(compat(T2.find(x => x.id === t), idx).ok, t + ' toegelaten (1,5 kV DC, ATB)');
});

// 10.1: de doorgaande lijn van een reis draagt het product van de trein die ze rijdt (RC2: altijd 'EC', ook voor Eurostar/TGV/ICE)
test('doorgaande reizen: productcode volgt de trein (Eurostar = EST, TGV, ICE, Railjet)', async () => {
  const { throughProduct } = await import('../src/world/continental.js');
  const fs = await import('fs'); const TR = new Map(JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains.map(t => [t.id, t]));
  const J = JSON.parse(fs.readFileSync('data/routes/journeys.json', 'utf8')).journeys; const P = (id) => { const j = J.find(x => x.id === id); return throughProduct(TR.get(j.defaultTrain), j.countries).product; };
  assert.equal(P('reis:london-paris'), 'EST'); assert.equal(P('reis:amsterdam-london'), 'EST'); assert.equal(P('reis:paris-brussel'), 'EST');
  assert.equal(P('reis:paris-montpellier'), 'TGV'); assert.equal(P('reis:paris-karlsruhe'), 'TGV'); assert.equal(P('reis:perpignan-barcelona'), 'TGV');
  assert.equal(P('reis:frankfurt-muenchen'), 'ICE'); assert.equal(P('reis:muenchen-wien'), 'RJ'); assert.equal(P('reis:berlin-praha'), 'EC');
  assert.equal(P('reis:oostende-knokke'), 'IC');
  for (const j of J) { const p = throughProduct(TR.get(j.defaultTrain), j.countries); assert.ok(/^(EST|TGV|ICE|RJ|EC|IC|RE)$/.test(p.product), j.id + ' ' + p.product); }
});
