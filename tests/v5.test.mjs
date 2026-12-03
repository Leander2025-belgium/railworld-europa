// v5-tests: compatibiliteit trein/route, alle treinen bouwbaar zonder NaN (regressie ICE-interieur), assetmanifest
// (bestanden, SHA-256, licenties), overstapgraaf, nieuwe routes (Paris Nord bovengronds), grafische profielen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import crypto from 'crypto';
import { compat, trainVolts, routeSystems } from '../src/core/compat.js';
import { Route } from '../src/world/routeCore.js';
import { PROFILES } from '../src/core/settings.js';

const TR = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const T = (id) => TR.trains.find(t => t.id === id);
const IDX = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes; const RI = (id) => IDX.find(r => r.id === id);

// ---------- compatibiliteit ----------
test('compat: ICE 3 (1-systeem, 15 kV) mag niet naar Brussel; ICE 406 (4-systeem) wel', () => {
  const a = compat(T('ice3'), RI('brussel-koeln')); assert.equal(a.ok, false); assert.ok(a.problems.some(p => p.key === 'volt'));
  assert.equal(compat(T('ice406'), RI('brussel-koeln')).ok, true);
});
test('compat: normaalspoor op de Albulalijn geblokkeerd (spoorwijdte), RhB-trein toegelaten; sandbox heft blokkade op', () => {
  const a = compat(T('ice4'), RI('albula')); assert.equal(a.ok, false); assert.ok(a.problems.some(p => p.key === 'gauge'));
  assert.equal(compat(T('rhb_allegra'), RI('albula')).ok, true); assert.equal(compat(T('ice4'), RI('albula'), { sandbox: true }).ok, true);
});
test('compat: TGV Duplex op de LGV Nord toegelaten, NMBS AM96 niet op Albula', () => {
  assert.equal(compat(T('tgv_duplex'), RI('paris-lille')).ok, true); assert.equal(compat(T('nmbs_am96'), RI('albula')).ok, false);
});
test('compat: elke route heeft een toegelaten standaardtrein', () => {
  for (const r of IDX) { const t = T(r.defaultTrain); assert.ok(t, r.id + ': standaardtrein ' + r.defaultTrain + ' bestaat niet'); const c = compat(t, r); assert.ok(c.ok, r.id + ': ' + JSON.stringify(c.problems)); }
});
test('compat: spanningsherkenning', () => {
  assert.deepEqual(routeSystems('3 kV DC / 15 kV 16,7 Hz').sort(), ['15kV', '3kV']); assert.deepEqual(routeSystems('25 kV 50 Hz'), ['25kV']);
  assert.equal(trainVolts({ traction: 'diesel' }), null);
});

// ---------- treinen: alle rijtuigen + interieurs zonder NaN ----------
test('alle treinen: elk rijtuig en interieur bouwt zonder NaN (regressie ICE-restaurant/coupé)', async () => {
  globalThis.document = globalThis.document || { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(k) ? () => ({ addColorStop() { } }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : () => { } }) }) };
  const geo = await import('../src/rendering/geo.js'); const { carTemplate } = await import('../src/trains/builder.js'); const { buildInterior } = await import('../src/trains/interior.js');
  const bad = []; const orig = {}; for (const k of ['box', 'cyl', 'beam']) { orig[k] = geo.Batch.prototype[k]; geo.Batch.prototype[k] = function (...a) { const n = a.slice(1).flat(2).filter(v => typeof v === 'number'); if (n.some(v => !Number.isFinite(v))) bad.push(this._ctx + ' ' + k); return orig[k].apply(this, a); }; }
  let cars = 0;
  try { for (const tr of TR.trains) { tr.carLengths = TR.carLengths || {}; tr.formation.forEach((code, i) => { const C = carTemplate(code, tr); cars++; for (const v of [C.L, C.W, C.H, C.by]) assert.ok(Number.isFinite(v), tr.id + '/' + code); geo.Batch.prototype._ctx = tr.id + '/' + code; buildInterior(C, tr, i); }); } }
  finally { for (const k in orig) geo.Batch.prototype[k] = orig[k]; delete geo.Batch.prototype._ctx; }
  assert.deepEqual([...new Set(bad)], []); assert.ok(TR.trains.length >= 60, 'aantal treintypes ' + TR.trains.length); assert.ok(cars > 300);
});
test('nieuwe treinen 5.0 aanwezig met eigen cabinetype', async () => {
  const { carTemplate } = await import('../src/trains/builder.js');
  for (const id of ['tgv_duplex', 'tgv_pos', 'ouigo', 'eurostar', 'nmbs_hle18', 'sbb_re460', 'sncf_bb26000']) assert.ok(T(id), id);
  const tgv = T('tgv_duplex'); tgv.carLengths = TR.carLengths; assert.equal(carTemplate(tgv.formation[0], tgv).cab, 'tgv');
  const m7 = T('nmbs_m7'); m7.carLengths = TR.carLengths; assert.equal(carTemplate(m7.formation[0], m7).cab, 'nmbs');
});

// ---------- assets ----------
const MAN = JSON.parse(fs.readFileSync('assets/manifest.json', 'utf8'));
test('assets: manifest, bestanden, SHA-256 en geldige GLB-kop', () => {
  assert.equal(MAN.count, MAN.assets.length); assert.ok(MAN.assets.length >= 30); assert.deepEqual(MAN.rejected, []);
  for (const a of MAN.assets) { const b = fs.readFileSync('assets/models/' + a.file); assert.equal(crypto.createHash('sha256').update(b).digest('hex'), a.sha256, a.id);
    assert.equal(b.toString('ascii', 0, 4), 'glTF'); assert.equal(b.readUInt32LE(4), 2); assert.equal(b.readUInt32LE(8), b.length);
    if (a.lod1) { assert.ok(fs.existsSync('assets/models/' + a.lod1)); assert.ok(a.lod1Tris < a.tris); } }
});
test('assets: elke licentie is CC0/CC-BY 4.0/MIT, aan de bron gecontroleerd en vermeld in LICENSES.md', () => {
  const md = fs.readFileSync('assets/LICENSES.md', 'utf8');
  for (const a of MAN.assets) { for (const l of a.licence.split(' + ')) assert.ok(['CC0-1.0', 'CC-BY-4.0', 'MIT'].includes(l), a.id + ' ' + l); assert.match(a.licenceSource, /^https:\/\//); assert.ok(a.author && a.source && a.sha256Source); assert.ok(md.includes('| ' + a.id + ' |'), a.id + ' ontbreekt in LICENSES.md'); }
});
test('assets: geanimeerde reiziger en vos hebben skelet + animatie', () => {
  for (const id of ['passenger_walk', 'fox']) { const a = MAN.assets.find(x => x.id === id); assert.ok(a.skinned && a.animated && a.anims.length > 0, id); }
});

// ---------- overstappen ----------
test('overstapgraaf: Oostende -> Brussel-Zuid -> Keulen -> Frankfurt aaneengesloten', () => {
  const C = JSON.parse(fs.readFileSync('data/routes/connections.json', 'utf8')).stations; const at = (route, name) => Object.values(C).find(l => l.some(e => e.route === route && e.name === name));
  const bz = at('oostende-brussel', 'Brussel-Zuid'); assert.ok(bz && bz.some(e => e.route === 'brussel-koeln' && e.dirs.includes(1)));
  const k = at('brussel-koeln', 'Köln Hbf') || Object.values(C).find(l => l.some(e => e.route === 'brussel-koeln') && l.some(e => e.route === 'koeln-frankfurt')); assert.ok(k);
  for (const l of Object.values(C)) for (const e of l) { const R = JSON.parse(fs.readFileSync(`data/routes/${e.route}.json`, 'utf8')); assert.ok(R.stations.some(s => s.id === e.station), e.route + '/' + e.station); }
});

// ---------- routes ----------
test('routes 5.0: minstens 19 speelbare routes, Frankrijk speelbaar via de LGV Nord', () => {
  assert.ok(IDX.length >= 19); const pl = RI('paris-lille'); assert.ok(pl && pl.km > 200);
  const R = new Route(JSON.parse(fs.readFileSync('data/routes/paris-lille.json', 'utf8'))); const st = R.data.stations;
  assert.equal(st[0].name, 'Paris Nord'); assert.equal(st[st.length - 1].name, 'Lille-Europe');
  const sPN = R.stations ? R.stations[0].s : null; if (sPN != null) assert.equal(R.tunnelAt(sPN), null, 'Paris Nord mag niet in de RER-tunnel liggen');
});
test('routes: elke route heeft stations, waypoints en totaallengte uit echte geometrie', () => {
  let km = 0; for (const r of IDX) { const d = JSON.parse(fs.readFileSync(`data/routes/${r.id}.json`, 'utf8')); assert.ok(d.stations.length >= 2, r.id); assert.ok(d.waypoints.length > 50, r.id); km += r.km; }
  assert.ok(km > 2300, 'totaal ' + km);
});

// ---------- profielen ----------
test('grafische profielen: Batterijbesparing (FPS-limiet), Zeer laag (geen assets), Fotorealistisch', () => {
  assert.equal(PROFILES.battery.fpsCap, 30); assert.equal(PROFILES.verylow.assets, 0); assert.ok(PROFILES.photo.view > PROFILES.cinematic.view);
  for (const [k, p] of Object.entries(PROFILES)) for (const f of ['pixelRatio', 'view', 'trees', 'buildings', 'aiRender']) assert.ok(Number.isFinite(p[f]), k + '.' + f);
});
