// 9.0 kwaliteitsfase: echte dienstregeling (GTFS), echte sporenaantallen grote stations, herbouwde stations, geluidsbank.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { buildWorld } from './simHarness.mjs';
import { generateTimetable, profilePos } from '../src/traffic/timetable.js';
import { STATION_TRACKS } from '../src/railway/stationTracks.js';
import { LANDMARKS, LANDMARK_ALIAS, landmarkFor } from '../src/stations/landmarks.js';
const rd = p => JSON.parse(fs.readFileSync(new URL('../' + p, import.meta.url)));

test('9.0 GTFS: Nederlandse routes hebben echte ritten met bron en echte tijden', () => {
  const nl = ['amsterdam-arnhem', 'rotterdam-amsterdam', 'utrecht-zwolle', 'zwolle-groningen'];
  for (const id of nl) { const tt = rd(`data/timetables/${id}.json`); assert.ok(tt.source && /OVapi/.test(tt.source.name), id + ': bronvermelding');
    const real = tt.lines.filter(l => l.source === 'gtfs-ovapi'); assert.ok(real.length >= 5, id + ': lijnen ' + real.length);
    const trips = real.flatMap(l => l.dirs.flatMap(d => d.trips)); assert.ok(trips.length >= 100, id + ': ritten ' + trips.length);
    for (const t of trips) { assert.ok(t.num > 0); for (let k = 1; k < t.t.length; k++) assert.ok((t.t[k][0] ?? t.t[k][1]) >= (t.t[k - 1][1] ?? t.t[k - 1][0]), id + ' ' + t.num + ': tijden oplopend'); } }
});
test('9.0 GTFS: gegenereerde ritten houden de echte aankomst- en vertrektijden aan (fysica-profiel per traject uitgerekt)', () => {
  const w = buildWorld('amsterdam-arnhem'); const tt = rd('data/timetables/amsterdam-arnhem.json');
  const runs = generateTimetable(w.ctx, tt, w.catalog, { seed: 7 }); const real = runs.filter(r => r.real); assert.ok(real.length > 100, 'echte ritten ' + real.length);
  const src = new Map(); for (const l of tt.lines) for (const d of l.dirs) for (const t of d.trips || []) src.set(l.product + ' ' + t.num + '@' + t.t[0][1], t);
  let checked = 0;
  for (const r of real.slice(0, 200)) { const t = src.get(r.id + '@' + r.stops[0].dep); if (!t) continue; checked++;
    for (let k = 1; k < r.stops.length; k++) { assert.equal(r.stops[k].arr, t.t[k][0] ?? t.t[k][1], r.id + ' aankomst');
      const p = profilePos(r, r.stops[k].arr - 0.5); assert.ok(p && Math.abs(p.s - r.stops[k].s) < 60, `${r.id}: op ${r.stops[k].name} bij aankomst (afwijking ${p && Math.round(p.s - r.stops[k].s)} m)`); } }
  assert.ok(checked > 50, 'gecontroleerde ritten ' + checked);
});
test('9.0 sporenplan: grote stations krijgen het echte aantal perronsporen', () => {
  const w = buildWorld('milano-bologna'); const mc = w.infra.stationById['milano-centrale']; assert.equal(mc.tracks.length, STATION_TRACKS['milano-centrale']);
  const nums = new Set(mc.tracks.map(t => t.no)); assert.equal(nums.size, mc.tracks.length, 'unieke spoornummers');
  for (const t of mc.tracks) { assert.ok(t.sA >= 0 && t.sD <= w.route.L || t.sD >= 0, 'waaier binnen de route'); if (t.platform) assert.ok(Math.abs(Math.abs(t.lat) - Math.abs(t.platform.lat0 + t.platform.lat1) / 2) < 7, 'spoor naast zijn perron'); }
  const pn = buildWorld('paris-lille').infra.stationById['paris-nord']; assert.equal(pn.tracks.length, 30);
});
test('9.0 stations: ≥ 100 individueel herbouwde echte stations, allemaal op het netwerk, geen dubbele tellingen', () => {
  const ids = new Set(); for (const f of fs.readdirSync(new URL('../data/routes/', import.meta.url))) { if (!f.endsWith('.json') || ['index.json', 'connections.json', 'journeys.json'].includes(f)) continue; const r = rd('data/routes/' + f); for (const s of r.stations || []) ids.add(String(s.id).split(':').pop()); }
  const keys = Object.keys(LANDMARKS); assert.ok(keys.length >= 100, 'stations ' + keys.length);
  for (const k of keys) assert.ok(ids.has(k) || Object.entries(LANDMARK_ALIAS).some(([a, b]) => b === k && ids.has(a)), k + ' ligt niet op het netwerk');
  for (const a of Object.keys(LANDMARK_ALIAS)) assert.ok(!LANDMARKS[a], a + ' is alias en mag niet apart geteld worden');
  assert.equal(landmarkFor({ id: 'koln-hbf' }), LANDMARKS['koln-hauptbahnhof'], 'alias wijst naar hetzelfde gebouw');
  // geen twee stations met exact dezelfde bouwbeschrijving (geen kopieën)
  const sig = new Map(); for (const k of keys) { const s = LANDMARKS[k].build.toString() === LANDMARKS[keys[0]].build.toString() && LANDMARKS[k].real ? LANDMARKS[k].real : null; if (s) { assert.ok(!sig.has(s), `${k} en ${sig.get(s)} hebben dezelfde beschrijving`); sig.set(s, k); } }
});
test('9.0 geluid: manifest met vrije licenties en bronvermelding voor elk fragment', { skip: !(fs.existsSync(new URL('../assets/audio/manifest.json', import.meta.url)) && rd('assets/audio/manifest.json').sounds.length) && 'nog geen geluidsfragmenten' }, () => {
  const m = rd('assets/audio/manifest.json'); assert.ok(m.sounds.length >= 8, 'geluiden ' + m.sounds.length);
  for (const s of m.sounds) { assert.ok(/^(CC0|Public domain|CC BY(-SA)? [34]\.0|CC0-1\.0|PD|CC-BY(-SA)?-[34]\.0)$/.test(s.license), s.id + ': licentie ' + s.license); // 9.6: ook SPDX-schrijfwijze van tools/assets/import_sounds.py assert.ok(/^https:\/\/commons\.wikimedia\.org\//.test(s.source), s.id + ': bron'); assert.ok(s.author, s.id + ': auteur');
    assert.ok(fs.existsSync(new URL('../assets/audio/' + s.file, import.meta.url)), s.id + ': bestand'); }
  const cr = fs.readFileSync(new URL('../assets/audio/CREDITS.md', import.meta.url), 'utf8'); for (const s of m.sounds) assert.ok(cr.includes('`' + s.id + '`') || cr.includes('**' + s.id + '**'), s.id + ' in CREDITS.md');
});
test('9.0: unieke treinvormen gemeten op geometrie (kleurvarianten tellen niet)', async () => {
  const { execFileSync } = await import('node:child_process');
  const out = JSON.parse(execFileSync(process.execPath, ['--import', './tests/three-loader.mjs', 'tools/trainmodels/uniq.mjs', '--json'], { cwd: new URL('..', import.meta.url).pathname, maxBuffer: 1 << 26 }).toString().trim().split('\n').slice(0, -1).join('\n'));
  assert.ok(out.uniqueHeadShapes >= 150 && out.trains >= 190, 'unieke kopvormen ' + out.uniqueHeadShapes);
  // treinen met een eigen vorm mogen niet samenvallen met hun vroegere basisfamilie
  const grp = id => out.sharedHead.find(g => g.includes(id)) || [id];
  for (const [a, b] of [['ns_virm', 'kiss'], ['nmbs_am96', 'coradia'], ['ns_icng', 'coradia'], ['lineas_hle13', 'br185'], ['sbb_re460', 'obb_railjet'], ['fs_etr1000', 'ice3'], ['avanti_390', 'ice411'], ['sj_x55', 'flirt']]) assert.ok(!grp(a).includes(b), a + ' valt samen met ' + b);
});
test('9.0: cabines – elke trein (behalve stoom) een indeling; ≥ 60 fysiek verschillende cabines', async () => {
  const { execFileSync } = await import('node:child_process');
  const lines = execFileSync(process.execPath, ['--import', './tests/three-loader.mjs', 'tools/trainmodels/uniq.mjs', '--json'], { cwd: new URL('..', import.meta.url).pathname, maxBuffer: 1 << 26 }).toString().trim().split('\n');
  const { cabs } = JSON.parse(lines[lines.length - 1]); assert.ok(cabs.uniqueCabs >= 60, 'unieke cabines ' + cabs.uniqueCabs);
  const { deriveCab } = await import('../src/trains/cabVariants.js'); const C = rd('data/trains.json');
  for (const t of C.trains) if (t.traction !== 'steam') { const V = deriveCab(t); assert.ok(V && V.consoles.length >= 1 && V.switches.length >= 4, t.id); }
});

test('9.0 zijsporen: echte OSM-sporen naast de route, buiten stations, aansluitend op het hoofdspoor alleen via een wissel', async () => {
  const { Route } = await import('../src/world/routeCore.js'); let tot = 0, km = 0;
  for (const id of ['hamburg-hannover', 'amsterdam-leiden', 'koeln-frankfurt', 'basel-zuerich', 'paris-lyon']) {
    const d = rd(`data/routes/${id}.json`); assert.ok(Array.isArray(d.sidings) && /Overture/.test(d.sidingsSource), id + ': bron');
    const R = new Route(d); assert.ok(R.sidings.length > 0, id + ': geen zijsporen');
    for (const sd of R.sidings) { tot++; km += (sd.s1 - sd.s0) / 1000;
      for (let i = 0; i < sd.S.length; i++) { const a = Math.abs(sd.Lt[i]), end = i === 0 || i === sd.S.length - 1;
        assert.ok(a > 2.0 && a < 50, `${id} @${sd.S[i]}: lat ${sd.Lt[i]}`); if (i > 0) assert.ok(sd.S[i] > sd.S[i - 1], id + ': s niet stijgend'); if (!end && a < 4.5) assert.ok(sd.S[i] - sd.s0 < 95 || sd.s1 - sd.S[i] < 95, `${id} @${sd.S[i]}: binnen het hoofdspoor`); }
      for (const st of R.stations) assert.ok(sd.s1 < st.s - 380 || sd.s0 > st.s + 380, `${id}: zijspoor in stationszone ${st.id}`); }
  }
  assert.ok(tot > 300 && km > 60, `te weinig zijsporen: ${tot} / ${km.toFixed(1)} km`);
});

test('9.0 wissels: elke stationswissel krijgt wisselliggers, tongen, puntstuk en geleiderails', async () => {
  const { turnout, trackLatFn } = await import('../src/railway/trackMesh.js'); const { MAIN_LAT } = await import('../src/world/routeCore.js');
  const W = await buildWorld('hamburg-hannover'); const R = W.route; let n = 0;
  for (const st of W.infra.stations.slice(0, 6)) for (const tr of st.tracks.filter(t => !t.main)) {
    const calls = { box: 0, beam: 0 }; const B = { box: () => calls.box++, beam: () => calls.beam++, add: () => {} };
    const ok = turnout(B, R, { x: 0, z: 0 }, trackLatFn(tr), tr.dir * MAIN_LAT, tr.sA, Math.sign(tr.sB - tr.sA));
    assert.equal(ok, 1, tr.id + ': geen puntstuk gevonden'); assert.ok(calls.box > 20 && calls.beam >= 6, tr.id + ' ' + JSON.stringify(calls)); n++; }
  assert.ok(n >= 4, 'te weinig wissels getest: ' + n);
});

test('9.0 omlopende wissels: tongpunten bewegen 11,5 cm zijwaarts, de juiste kant op, volgens rijweg/bezetting', async () => {
  const THREE = await import('three'); const { turnout, trackLatFn } = await import('../src/railway/trackMesh.js'); const { MAIN_LAT } = await import('../src/world/routeCore.js');
  const { updatePoints, THROW_S } = await import('../src/railway/points.js'); const { Batch } = await import('../src/rendering/geo.js');
  const W = await buildWorld('hamburg-hannover'); const R = W.route; let n = 0;
  for (const st of W.infra.stations.slice(0, 5)) for (const tr of st.tracks.filter(t => !t.main)) {
    const m = tr.dir * MAIN_LAT, lf = trackLatFn(tr), sw = tr.sA, dirn = Math.sign(tr.sB - tr.sA), sg = Math.sign(lf(sw + dirn * 40) - m);
    const bl = { group: new THREE.Group(), list: [] }; assert.equal(turnout(new Batch(), R, { x: 0, z: 0 }, lf, m, sw, dirn, bl), 1);
    assert.equal(bl.list.length, 2); const P = { st, tr, k: 0, blades: bl.list };
    const tipLat = (piv) => { piv.updateMatrixWorld(true); let sum = 0, n = 0; const v = new THREE.Vector3(); // gemiddelde dwarspositie van alle hoekpunten van de tongpunt
      piv.traverse(o => { if (!o.isMesh) return; const a = o.geometry.attributes.position; for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld); const q = R.nearest(v.x, v.z, 30); if (q && Math.abs(q.s - sw) < 0.6) { sum += q.lat; n++; } } }); return sum / n; };
    const ilk = { rt: () => null, trackOcc: new Map() }; updatePoints(P, [], ilk, 0.01);
    const c0 = tipLat(bl.list.find(b => b.userData.curved)), s0 = tipLat(bl.list.find(b => !b.userData.curved));
    ilk.trackOcc.set(tr.id, new Set(['x'])); for (let i = 0; i < 11; i++) { updatePoints(P, [], ilk, THROW_S / 5); if (i >= 5) assert.equal(P.k, 1, 'blijft om liggen (stap ' + i + ')'); }
    const c1 = tipLat(bl.list.find(b => b.userData.curved)), s1 = tipLat(bl.list.find(b => !b.userData.curved));
    // afbuigend: gebogen tong sluit (beweegt -sg), rechte tong opent (beweegt -sg)
    assert.ok(Math.abs(Math.abs(c1 - c0) - 0.115) < 0.012 && Math.sign(c1 - c0) === -sg, tr.id + ' gebogen ' + (c1 - c0) + ' sg ' + sg);
    assert.ok(Math.abs(Math.abs(s1 - s0) - 0.115) < 0.012 && Math.sign(s1 - s0) === -sg, tr.id + ' recht ' + (s1 - s0));
    n++; }
  assert.ok(n >= 3, 'te weinig wissels: ' + n);
});

test('9.0 tunnels: buis met textuurcoördinaten en roetkleuren, dienstpaden, nissen en verlichting worden gebouwd', async () => {
  const ctx = new Proxy(function () {}, { get: (t, k) => k === 'data' ? new Uint8ClampedArray(4 * 256 * 256) : ctx, apply: () => ctx, set: () => true });
  globalThis.document ??= { createElement: () => ({ getContext: () => ctx, width: 0, height: 0, style: {} }) };
  const THREE = await import('three'); const { buildTunnels } = await import('../src/world/structures.js');
  const W = await buildWorld('koeln-frankfurt'); const R = W.route; assert.ok(R.tunnels.length > 5, 'tunnels');
  const t = R.tunnels.find(x => x.s1 - x.s0 > 400); const calls = { box: 0, beam: 0 }; const B = { box: () => calls.box++, beam: () => calls.beam++, add: () => {} };
  const group = new THREE.Group(), dyn = { _B: B, disposables: [] }; buildTunnels(W, { s0: t.s0 - 50, s1: t.s0 + 600, bx: 0, bz: 0 }, group, dyn);
  const tube = group.children.find(m => m.isMesh && !m.isInstancedMesh); assert.ok(tube, 'buis'); const g = tube.geometry;
  assert.ok(g.getAttribute('color') && g.getAttribute('uv'), 'kleur + uv'); assert.equal(g.getAttribute('color').count, g.getAttribute('position').count);
  for (const v of g.getAttribute('position').array) assert.ok(Number.isFinite(v));
  assert.ok(calls.beam > 40 && calls.box > 5, JSON.stringify(calls)); assert.ok(group.children.some(m => m.isInstancedMesh), 'lampen');
});
