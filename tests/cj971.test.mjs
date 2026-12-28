// 9.7.1 Continuous Journey 2.0, Destination Intelligence en Railway Geometry 4.0 (unit-niveau; e2e: tests/e2e/cj971.cjs)
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { planThrough, splitForLoaded, journeyEntry, normName, stationsNamed } from '../src/gameplay/through.js';
import { serviceInfo, serviceLine } from '../src/gameplay/serviceInfo.js';
import { auditRoute, auditCenterline } from '../src/world/geometry.js';
import { Route } from '../src/world/routeCore.js';
import { DriveReport } from '../src/gameplay/scoring.js';
import { Startup } from '../src/gameplay/coldStart.js';
import { PaxLedger } from '../src/passengers/ledger.js';
const rd = (p) => JSON.parse(fs.readFileSync(new URL('../data/' + p, import.meta.url)));
const ctx = { termini: rd('termini.json').stations, conn: rd('routes/connections.json'), index: rd('routes/index.json').routes, trains: rd('trains.json').trains, load: async (id) => rd('routes/' + id + '.json') };

test('9.7.1 namen: Hauptbahnhof/Hbf/HB en UIC-groep (Brussel-Zuid = Bruxelles-Midi)', () => {
  assert.equal(normName('Zürich HB'), normName('Zürich Hauptbahnhof')); assert.equal(normName('München Hauptbahnhof'), 'munchen hbf');
  const bx = stationsNamed(ctx.conn, ctx.index, 'Bruxelles-Midi'); assert.ok(bx.some(e => e.route === 'oostende-brussel' && e.station === 'brussel-zuid'));
});
test('9.7.1 Köln–Frankfurt → München: twee delen, kopmaken in Frankfurt (Main) Hbf, naadloos Frankfurt–Nürnberg–München', async () => {
  const r = await planThrough(ctx, { route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, lastStop: 'frankfurt-main-hbf', dest: 'München Hbf', trainId: 'ice3' });
  assert.equal(r.reachable, true); assert.equal(r.legs.length, 2); assert.match(r.playableEnd, /München/);
  assert.equal(r.legs[0].id, 'koeln-frankfurt'); assert.equal(r.legs[0].to, 'frankfurt-main-hbf');
  assert.equal(r.legs[1].kind, 'journey'); assert.equal(r.legs[1].reverseAtStart, true); assert.deepEqual(r.legs[1].segments.map(g => g.route), ['frankfurt-nuernberg', 'nuernberg-muenchen']);
  assert.ok(r.reversals[0].deg > 150, 'Frankfurt Hbf is een kopstation: rijrichting keert');
});
test('9.7.1 samengestelde internationale rit Oostende → München (ICE 3M): BE → DE, één keerpunt', async () => {
  const r = await planThrough(ctx, { route: 'oostende-brussel', from: 'oostende', dir: 1, dest: 'München Hbf', trainId: 'ice406' });
  assert.equal(r.reachable, true); assert.equal(r.reversals.length, 1);
  assert.deepEqual(r.legs[0].segments.map(g => g.route), ['oostende-brussel', 'brussel-koeln', 'koeln-frankfurt']);
  // het spel is al op oostende-brussel geladen: het eerste deel wordt opgesplitst (overgang in Brussel-Zuid zonder keren)
  const s = splitForLoaded(r, 'oostende-brussel'); assert.equal(s.legs.length, 3); assert.equal(s.legs[0].id, 'oostende-brussel'); assert.equal(s.legs[1].reverseAtStart, false); assert.equal(s.legs[2].reverseAtStart, true);
  assert.match(s.legs[1].id, /^reis:auto:brussel-koeln@brussel-zuid>koln-hauptbahnhof\+koeln-frankfurt@/);
  const E = journeyEntry(s.legs[1], ctx.index, 'ice406'); assert.equal(E.journey, true); assert.deepEqual(E.segments.map(g => g.route), ['brussel-koeln', 'koeln-frankfurt']); assert.ok(E.countries.includes('BE') && E.countries.includes('DE'));
});
test('9.7.1 geen verzonnen verbinding: Nürnberg → Salzburg is eerlijk onbereikbaar (tracé door kopstation München)', async () => {
  const r = await planThrough(ctx, { route: 'nuernberg-muenchen', from: 'nurnberg-hauptbahnhof', dir: 1, dest: 'Salzburg Hbf', trainId: null });
  assert.equal(r.reachable, false); assert.match(r.reason, /kopstation/); assert.equal(r.legs.length, 1); assert.match(r.playableEnd, /München/);
  const u = await planThrough(ctx, { route: 'koeln-frankfurt', from: 'koln-hbf', dir: 1, dest: 'Nergensdorf', trainId: null });
  assert.equal(u.reachable, false); assert.match(u.reason, /niet op een speelbare route/);
});
test('9.7.1 Destination Intelligence: één bron (eindbestemming, speelbaar deel, overgang, gewijzigde bestemming)', () => {
  const stops = [{ station: 'a', name: 'Köln Hbf' }, { station: 'b', name: 'Frankfurt (Main) Hbf', dep: null }];
  const run = { id: 'ICE 119', line: 'ICE', origin: 'Köln Hbf', dest: 'München Hbf', stops, throughNext: true };
  const g = { playerRun: run, playerTrain: { run, nextStop: stops[1] }, through: { legIdx: 0, plan: { reachable: true, playableEnd: 'München Hauptbahnhof', legs: [{ id: 'koeln-frankfurt' }, { id: 'reis:auto:x', reverseAtStart: true, endName: 'München Hauptbahnhof' }] } } };
  const si = serviceInfo(g); assert.equal(si.finalDest, 'München Hbf'); assert.equal(si.sectionEnd, 'Frankfurt (Main) Hbf'); assert.equal(si.transition.kind, 'reverse'); assert.equal(si.reachable, true); assert.equal(si.nextStop.name, 'Frankfurt (Main) Hbf'); assert.deepEqual(si.leg, { i: 1, n: 2 });
  const tx = (k, v) => k + (v ? JSON.stringify(v) : ''); assert.match(serviceLine(si, tx), /thr.transition Frankfurt/);
  // zonder plan en met een bestemming buiten de route: eerlijk 'niet speelbaar'
  const r2 = { ...run, throughNext: false, destPlanned: 'Basel SBB', dest: 'Mannheim Hbf', stops: [stops[0], { station: 'm', name: 'Mannheim Hbf' }] };
  const s2 = serviceInfo({ playerRun: r2 }); assert.equal(s2.changed, true); assert.equal(s2.transition, null);
  const s3 = serviceInfo({ playerRun: { ...run, throughNext: false } }); assert.equal(s3.reachable, false); assert.match(serviceLine(s3, tx), /svc.notPlayable/);
});
test('9.7.1 reizigers bij een overgang: geen eindpunt (niemand moet uitstappen), nieuwe reizigers mogen verder reizen', () => {
  const st = { a: { id: 'a', name: 'A', cat: 3, passenger: true }, b: { id: 'b', name: 'B', cat: 3, passenger: true } };
  const L = new PaxLedger({ ctx: { infra: { stationById: st } }, runs: [], time: 0 });
  const t = { id: 'ICE 1', run: { stops: [{ station: 'a' }, { station: 'b' }], throughNext: true }, stopIdx: 0 };
  let beyond = 0; const r = () => Math.random(); for (let k = 0; k < 400; k++) if (L.pickDest(t, 0, r) === -1) beyond++;
  assert.ok(beyond > 0, 'reist verder dan dit deel'); t.run.throughNext = false; for (let k = 0; k < 100; k++) assert.notEqual(L.pickDest(t, 0, r), -1);
  const pax = [{ d: 'b' }, { d: null }]; assert.equal(L.alightingAt({ pax }, 'b', false).length, 1);
});
test('9.7.1 rapport en bediening lopen door: DriveReport snapshot/restore, warme start na kopmaken vraagt een remproef', () => {
  const sim = { odometer: 1000, phys: { energyIn: 0, energyRegen: 0, comfortPenalty: 0 }, spec: { phys: { massT: 400 } } };
  const a = new DriveReport(sim, 'driver'); a.stop('Siegburg/Bonn', 40, 1); a.ev('pzb', 'x'); const snap = a.snapshot(); assert.equal(snap.sim, undefined);
  const b = new DriveReport({ ...sim, odometer: 5000 }, 'driver'); b.restore(snap); assert.equal(b.stops.length, 1); assert.equal(b.pzb, 1); assert.equal(b.startOdo, 1000); assert.equal(b.sim.odometer, 5000);
  const s = new Startup('realistic', 'electric'); s.warm(true); assert.equal(s.brakeTest, 'todo'); assert.equal(s.powered, true);
  const s2 = new Startup('realistic', 'electric'); s2.warm(false); assert.equal(s2.brakeTest, 'done'); assert.ok(s2.tractionAllowed({ mainSwitch: true, panto: true }));
});
test('9.7.1 Geometry 4.0: detector vindt de keerlus in de brondata Köln–Frankfurt; het gebouwde tracé eindigt correct aan het stootjuk', () => {
  const d = rd('routes/koeln-frankfurt.json'); const a = auditRoute(d);
  assert.ok(a.issues.some(i => i.type === 'keerlus' && i.km < 2), 'brondata: keerlus vóór Köln Hbf'); assert.ok(a.score < 100);
  const R = new Route(d), c = auditCenterline(R); const F = R.stations[R.stations.length - 1];
  assert.equal(c.issues.filter(i => i.type === 'keerlus' || i.type === 'doorloopTunnel').length, 0, 'na het laden: geen keerlus en geen doorlooptunnel');
  assert.equal(F.terminus, 'tail'); assert.ok(F.bufferS > F.s && R.L - F.s < 300, 'perron vóór het stootjuk'); assert.ok(c.score >= 0 && c.score <= 100);
  for (const t of R.tunnels) assert.ok(!(t.s0 < F.s + 150 && t.s1 > F.s - 150), 'Frankfurt Hbf ligt niet in de S-Bahn-tunnel');
});
test('9.7.1 Timetable 6.0: dynamische ETA – voorspeld vs. gereden door de AI-machinist, geen "2,7 km maar een uur later"', async () => {
  const { buildWorld, buildTraffic } = await import('./simHarness.mjs'); const { estimateStops, runTimes } = await import('../src/gameplay/eta.js'); const { limitAt } = await import('../src/traffic/driverAI.js');
  const ratios = [];
  for (const id of ['koeln-frankfurt', 'hamburg-hannover']) {
    const w = buildWorld(id); const { tr } = buildTraffic(w, 9 * 3600); const game = { time: tr.time, ctx: w.ctx, infra: w.infra };
    const cands = tr.trains.filter(t => !t.run.freight && t.state === 'run' && t.nextStop).slice(0, 6), E = new Map();
    for (const t of cands) { const e = estimateStops(game, t, (s) => limitAt(w.ctx, t, s)).find(x => x.arr != null); if (!e) continue; E.set(t, { e, idx: t.stopIdx, t0: tr.time });
      const dist = Math.abs(w.infra.stationById[e.station].s - t.sFront); if (dist < 5000) assert.ok(e.arr - tr.time < 600, `${t.id}: ${Math.round(dist)} m maar ETA +${Math.round(e.arr - tr.time)} s`);
      const nx = t.run.stops[e.i]; if (e.dep != null && nx.dep != null) assert.ok(e.dep >= nx.dep, 'nooit vroeger vertrekken dan gepland'); }
    const act = new Map(); for (let k = 0; k < 7200 && act.size < E.size; k++) { tr.step(0.5); for (const [t, x] of E) if (!act.has(t) && (t.state === 'dwell' || t.stopIdx > x.idx)) act.set(t, tr.time); }
    for (const [t, x] of E) if (act.has(t)) ratios.push((x.e.arr - x.t0) / (act.get(t) - x.t0));
  }
  assert.ok(ratios.length >= 8, 'genoeg treinen gemeten: ' + ratios.length); const within = ratios.filter(r => Math.abs(r - 1) <= 0.2).length;
  assert.ok(within / ratios.length >= 0.75, `ETA binnen 20 %: ${within}/${ratios.length} (${ratios.map(r => r.toFixed(2)).join(' ')})`);
  // rijtijd neemt toe met de afstand en daalt met een hogere toegestane snelheid
  const spec = rd('trains.json').trains.find(t => t.id === 'ice3'); const a = runTimes({ spec, s0: 0, v0: 0, dir: 1, marks: [10000, 20000], limit: () => 300 }), b = runTimes({ spec, s0: 0, v0: 0, dir: 1, marks: [10000, 20000], limit: () => 160 });
  assert.ok(a[1] > a[0] && b[0] > a[0] && b[1] > a[1]);
});
test('9.7.1 Speed 6.1-audit: geen enkele hoofdcorridor boven zijn gedocumenteerde maximumsnelheid (geen willekeurige verhogingen)', async () => {
  const { auditSpeed, SPEED_REF } = await import('../tools/speed/audit971.mjs');
  for (const id of Object.keys(SPEED_REF)) { const r = auditSpeed(id, rd('routes/' + id + '.json'));
    assert.ok(!r.issues.some(i => i.type === 'bovenReferentie'), id + ': ' + JSON.stringify(r.issues)); assert.ok(r.maxLine >= 100, id + ' max ' + r.maxLine);
    for (const k of Object.keys(r.kmBySource)) assert.ok(['osm', 'profile', 'curve', 'station', 'end', 'editor', 'default'].includes(k), 'bron ' + k); }
});
test('9.7.1 HUD 7.1: vier niveaus, apparaatklasse, panelen blijven op het scherm, opslag per apparaat', async () => {
  const H = await import('../src/ui/hudLayout.js');
  assert.deepEqual(H.HUD_LEVELS, ['beginner', 'standard', 'expert', 'immersive']);
  assert.equal(H.hudLevelOf({ difficulty: 'beginner' }), 'beginner'); assert.equal(H.hudLevelOf({ difficulty: 'expert' }), 'standard'); assert.equal(H.hudLevelOf({ hudLevel: 'immersive', difficulty: 'beginner' }), 'immersive'); assert.equal(H.hudLevelOf({ hudLevel: 'bogus' }), 'standard');
  let l = 'beginner'; const seen = []; for (let i = 0; i < 4; i++) { seen.push(l); l = H.nextLevel(l); } assert.deepEqual(seen, H.HUD_LEVELS); assert.equal(l, 'beginner');
  assert.equal(H.deviceClass(844, 390, true), 'phone'); assert.equal(H.deviceClass(1024, 768, true), 'tablet'); assert.equal(H.deviceClass(1366, 768, false), 'desktop'); assert.equal(H.deviceClass(1024, 560, false), 'tablet'); assert.equal(H.deviceClass(1920, 1080, false), 'desktop');
  const c = H.clampPanel({ x: 5000, y: -50, scale: 9, op: 0.33 }, 1280, 720, 300, 500); assert.equal(c.x, 1220); assert.equal(c.y, 0); assert.equal(c.scale, H.SCALE_MAX); assert.equal(c.op, 1);
  const c2 = H.clampPanel({ x: -900, y: 9000, scale: 0.1 }, 1280, 720, 300, 500); assert.equal(c2.x, -240); assert.equal(c2.y, 692); assert.equal(c2.scale, H.SCALE_MIN);
  assert.equal(H.clampPanel({}, 1280, 720, 300, 500).x, null); // standaardpositie blijft CSS
  const mem = new Map(); globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: (k) => mem.delete(k) };
  try { H.saveLayout('desktop', { left: { x: 40, y: 60, scale: 1.2, op: 0.7, col: false }, right: H.defaultPanel() });
    assert.equal(H.loadLayout('desktop').left.scale, 1.2); assert.equal(H.loadLayout('phone').left.x, null);
    H.resetLayout('desktop'); assert.equal(H.loadLayout('desktop').left.scale, 1); } finally { delete globalThis.localStorage; }
});
test('9.7.1 één versiebron: package.json = game = platformserver = desktop = website; SW controleert SHA (geen cachemenging)', async () => {
  const { execFileSync } = await import('node:child_process'); const J = (f) => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
  const V = J('package.json').version; assert.equal(V, '10.0.2'); // 10.0.2: modulegraaf-/verbindingslimiethotfix op 10.0.1
  assert.match(execFileSync(process.execPath, [new URL('../tools/version-sync.mjs', import.meta.url).pathname, '--check']).toString(), /alles gelijk/);
  const { VERSION } = await import('../src/core/version.js'); assert.equal(VERSION, V);
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.ok(html.includes(`<meta name="rw-version" content="${V}">`)); assert.ok(!/9\.7\.[01]|>9\.7</.test(html.replace(new RegExp(V.replace(/\./g, '\\.'), 'g'), '')));
  assert.equal(J('platform-server/package.json').version, V); assert.equal(J('platform/desktop/package.json').version, V); assert.equal(J('website/build.json').version, V.replace(/\.0$/, '')); // website toont de korte versie (version-sync)
  const cfgSrc = fs.readFileSync(new URL('../platform-server/src/config.mjs', import.meta.url), 'utf8'); assert.ok(/version: PKG_VERSION/.test(cfgSrc) && !/version: '\d/.test(cfgSrc)); // serverversie komt uit zijn package.json
  const sw = fs.readFileSync(new URL('../sw.js', import.meta.url), 'utf8'); assert.ok(sw.includes("crypto.subtle.digest('SHA-256'") && sw.includes('x-sha256'));
  /* 10.0 RC: geen vaste versienummers meer in het diagnoserapport (F4), de serverbanner en de coverage-kop */
  const uiSrc = fs.readFileSync(new URL('../src/ui/ui.js', import.meta.url), 'utf8'); assert.ok(/return \{ version: VERSION, time:/.test(uiSrc) && !/version: '\d/.test(uiSrc));
  const srvSrc = fs.readFileSync(new URL('../server.mjs', import.meta.url), 'utf8'); assert.ok(srvSrc.includes('RailWorld Europe ${PKG_VERSION}') && !/RailWorld Europe \d/.test(srvSrc));
  assert.ok(!/RailWorld Europe \d/.test(fs.readFileSync(new URL('../tools/coverage.mjs', import.meta.url), 'utf8')));
  assert.ok(fs.readFileSync(new URL('../website/nl/index.html', import.meta.url), 'utf8').includes('v' + V.replace(/\.0$/, '') + '</p>'));
});
test('9.7.1 Tunnels 4.0: geen stationsgebouw aan een tunnelmond (Best, Delft Campus, Campocologno)', async () => {
  const { portalFreeX } = await import('../src/stations/stations.js');
  // gebouw 54 m rond x=-14; portaal 20 m vóór het station → verschuiven naar de andere kant
  const T = [{ s0: 1020, s1: 2900 }]; const x = portalFreeX(T, 1000, 1, -14, 54, 150); assert.ok(x != null && x < -14);
  const lo = 1000 + x - 27, hi = 1000 + x + 27; assert.ok(1020 > hi + 25 || 1020 < lo - 25);
  assert.equal(portalFreeX(T, 1000, 1, -14, 54, 20), null); // te kort perron → geen gebouw
  assert.equal(portalFreeX([{ s0: 0, s1: 5000 }], 1000, 1, -14, 54, 150), -14); // ondergronds station ongewijzigd
  assert.equal(portalFreeX([{ s0: 3000, s1: 4000 }], 1000, 1, -14, 54, 150), -14); // ver weg: ongewijzigd
  const { Route } = await import('../src/world/routeCore.js'); let n = 0;
  for (const id of ['breda-eindhoven', 'utrecht-eindhoven', 'rotterdam-amsterdam', 'bernina']) { const R = new Route(rd('routes/' + id + '.json'));
    for (const st of R.stations) { if ((st.style || 'halt') === 'halt') continue; for (const sg of [1, -1]) { const x = portalFreeX(R.tunnels, st.s, sg, -14, 54, (st.platformLen || 200) / 2); if (x == null) { n++; continue; }
      const a = Math.min(st.s + sg * (x - 27), st.s + sg * (x + 27)) - 25, b = Math.max(st.s + sg * (x - 27), st.s + sg * (x + 27)) + 25; const under = R.tunnels.some(t => t.s0 <= a + 25 && t.s1 >= b - 25);
      assert.ok(under || !R.tunnels.some(t => (t.s0 >= a && t.s0 <= b) || (t.s1 >= a && t.s1 <= b)), id + ' ' + st.id); } } }
});
test('9.7.1 Overhead line 4.0: rechte rijdraad tussen steunpunten blijft binnen het pantograafbereik', async () => {
  const { Route } = await import('../src/world/routeCore.js'); const O = await import('../src/railway/ocs.js');
  let spans = 0, over = 0;
  for (const id of ['koeln-frankfurt', 'munchen-garmisch', 'innsbruck-brenner', 'oostende-brussel', 'bern-interlaken']) { const R = new Route(rd('routes/' + id + '.json')); const S = O.ocsSupports(R);
    assert.equal(S.s[0], 0); assert.ok(Math.abs(S.s[S.s.length - 1] - R.L) < 1e-6, id + ' eindigt op L');
    for (let i = 1; i < S.s.length; i++) { const a = S.s[i] - S.s[i - 1]; assert.ok(a <= O.OCS.maxSpan + 1e-6 && (a >= O.OCS.minSpan - 1e-6 || i === S.s.length - 1), id + ' veld ' + a); assert.ok(Math.abs(S.d[i]) <= O.OCS.maxOffset + 1e-9); }
    for (let i = 0; i + 1 < S.s.length; i++) { spans++; if (O.maxWireDeviation(R, i) > 0.42) over++; }
    // stukgrenzen: elk stuk krijgt dezelfde steunpunten (deterministisch, één lijst per route)
    const a = O.supportsIn(R, 1000, 2000), b = O.supportsIn(R, 2000, 3000); assert.ok(S.s[a[a.length - 1]] >= 2000 && S.s[b[0]] >= 2000 && a[a.length - 1] === b[0]); }
  assert.ok(over / spans < 0.005, `${over}/${spans} velden buiten ±0,42 m`);
  // krappe boog (R≈300 m) → korte velden; rechte baan → lange velden
  const R = new Route(rd('routes/munchen-garmisch.json')); const S = O.ocsSupports(R); const L = S.s.slice(1).map((v, i) => v - S.s[i]); assert.ok(Math.min(...L.slice(0, -1)) < 50 && Math.max(...L) >= 60);
});
test('9.7.1 M7 (test 14): zittende reizigers op gemodelleerde stoelen, beide dekken, zichtbare bezetting = echte bezetting (register 128/rijtuig, model 88)', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}) }), width: 0, height: 0, style: {} }) };
  const { carTemplate } = await import('../src/trains/builder.js'); const { buildInterior } = await import('../src/trains/interior.js'); const { installTrainPax } = await import('../src/passengers/trainPax.js'); const { carPlan } = await import('../src/passengers/ledger.js');
  const TR = rd('trains.json'); const tr = TR.trains.find(t => t.id === 'nmbs_m7'); tr.carLengths = TR.carLengths; const T = carTemplate('m7', tr); T.glb ??= { windows: [] }; const I = buildInterior(T, tr, 1);
  const _plan = carPlan(tr), plan = _plan.find(p => p.ci === 1), cap = plan.seats, n = I.seats.length; assert.ok(cap > n, `register ${cap} > model ${n}`);
  const game = { traffic: { ledger: {} }, crowd: { spawn: (o) => ({ ...o }), remove() {} }, infra: { stationById: {} }, player: {} }; installTrainPax(game);
  const mk = (k) => Array.from({ length: k }, (_, i) => ({ id: 'p' + i, car: 1, seat: (i * 37) % cap, state: 'seated', seed: i, age: 1, lug: null }));
  // 77 van 128 bezet (60 %): ~60 % van de modelstoelen zichtbaar bezet, op beide dekken, geen dubbele stoelen, stabiel; er blijven vrije stoelen
  let sim = { pax: mk(77), _plan, nextStop: null, state: 'run', phys: { v: 20 }, paxVer: 1 }, c = { doors: [], body: {} };
  game.syncCarPax({ sim }, c, I, 1); const seated = c.npcs.filter(n => n.pose === 'sit');
  assert.ok(Math.abs(seated.length / n - 77 / cap) < 0.08, `zichtbaar ${seated.length}/${n} vs echt 77/${cap}`); assert.equal(seated.length + c.unseated, 77);
  assert.equal(new Set(seated.map(n => n.seat)).size, seated.length, 'geen dubbele stoelen'); assert.ok(new Set(seated.map(n => n.seat.y.toFixed(2))).size >= 2, 'beide dekken');
  const upY = Math.max(...I.seats.map(q => q.y)); assert.ok(I.seats.some(q => !q.occupied && q.y === upY), 'vrije stoel op het bovendek voor de speler');
  const before = new Map(seated.map(n => [n.pax.id, n.seat])); sim.paxVer = 2; game.syncCarPax({ sim }, c, I, 1); for (const n of c.npcs) assert.equal(before.get(n.pax.id), n.seat, 'zelfde stoel');
  // vol rijtuig (128 > 88): alle gemodelleerde stoelen bezet, de rest geteld, nooit twee op één stoel
  const I2 = buildInterior(T, tr, 1), c2 = { doors: [], body: {} }; game.syncCarPax({ sim: { ...sim, pax: mk(cap) } }, c2, I2, 1); const s2 = c2.npcs.filter(n => n.pose === 'sit');
  assert.equal(s2.length, n); assert.equal(new Set(s2.map(n => n.seat)).size, n); assert.equal(c2.unseated, cap - n);
  // uitstappen: een zichtbare reiziger die het rijtuig verlaat, geeft zijn stoel vrij; een nieuwe reiziger op dezelfde registerplaats krijgt hem
  const I3 = buildInterior(T, tr, 1), c3 = { doors: [], body: {} }; const pax = mk(cap); game.syncCarPax({ sim: { ...sim, pax } }, c3, I3, 1);
  const vis = pax.find(p => c3.seatOf.has(p.id)), freed = c3.seatOf.get(vis.id); const rest = pax.filter(p => p !== vis);
  game.syncCarPax({ sim: { ...sim, pax: rest } }, c3, I3, 1); assert.ok(!c3.seatTaken.has(freed));
  game.syncCarPax({ sim: { ...sim, pax: [...rest, { ...vis, id: 'new' }] } }, c3, I3, 1); assert.equal(c3.seatOf.get('new'), freed); assert.equal(c3.npcs.filter(n => n.pose === 'sit').length, n);
});
test('9.7.1 tunnels: nooduitgangen om de 500 m en vluchtwegborden wijzen naar de dichtstbijzijnde uitgang', async () => {
  const { tunnelExits, escapeTo } = await import('../src/world/structures.js');
  const t = { s0: 1000, s1: 3480 }; assert.deepEqual(tunnelExits(t), [1500, 2000, 2500, 3000]); assert.deepEqual(tunnelExits({ s0: 0, s1: 550 }), []);
  assert.deepEqual(escapeTo(t, 1100), { dir: -1, dist: 100, exit: 1000, portal: true }); assert.equal(escapeTo(t, 1300).dir, 1); assert.equal(escapeTo(t, 1300).exit, 1500);
  assert.equal(escapeTo(t, 3300).exit, 3480); assert.equal(escapeTo(t, 3300).portal, true);
  // nergens meer dan 250 m tot een uitgang
  for (let s = t.s0; s <= t.s1; s += 5) assert.ok(escapeTo(t, s).dist <= 250);
});
test('9.7.1 samengestelde dienstregeling: haltes in rijrichting, segmentlijnen eindigen aan een binnengrens, GTFS-tijden mee gefilterd', async () => {
  const { composeJourney, composeTimetable } = await import('../src/world/continental.js');
  const spec = [['rotterdam-amsterdam', 'amsterdam-centraal', 'rotterdam-centraal'], ['antwerpen-rotterdam', 'rotterdam-centraal', 'antwerpen-centraal'], ['brussel-antwerpen', 'antwerpen-centraal', 'brussel-zuid']];
  const J = composeJourney(spec.map(([r, from, to]) => ({ data: rd('routes/' + r + '.json'), from, to })), { id: 'reis:test', name: 't' });
  const R = new Route(J), sOf = new Map(R.stations.map(s => [s.id, s.s]));
  const T = composeTimetable(J, spec.map(([r]) => rd('timetables/' + r + '.json')), { trains: ['ns_icng'] });
  let n = 0, gtfs = 0;
  for (const L of T.lines) for (const d of L.dirs) { n++;
    const ss = d.stops.map(id => sOf.get(id)); assert.ok(ss.every(Number.isFinite), L.id);
    for (let i = 1; i < ss.length; i++) assert.ok(d.dir * (ss[i] - ss[i - 1]) > 0, `${L.id} dir ${d.dir}: haltes niet in rijrichting`);
    const k = spec.findIndex(([r]) => L.id.startsWith(r + ':')); if (k < 0) continue; // doorgaande EC
    const startsInside = d.dir > 0 ? k > 0 : k < spec.length - 1, endsInside = d.dir > 0 ? k < spec.length - 1 : k > 0;
    if (startsInside) assert.notEqual(d.start, 'edge', L.id); if (endsInside) assert.ok(d.end !== 'edge' && d.noCont, L.id);
    for (const tr of d.trips || []) { gtfs++; assert.equal(tr.t.length, d.stops.length, L.id + ' GTFS-tijden'); } }
  assert.ok(n > 20 && gtfs > 0, `${n} lijnrichtingen, ${gtfs} GTFS-ritten`);
});
