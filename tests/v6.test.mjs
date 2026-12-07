// v6-tests: continentale wereldlaag (samengestelde reizen, herprojectie van hoogte en landgebruik zonder dubbele data),
// geldigheid van alle doorlopende reizen, en nationale seinregels (geen Duitse logica buiten DE).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import zlib from 'zlib';
import { composeJourney, CompositeLandCover, affine } from '../src/world/continental.js';
import { Route } from '../src/world/routeCore.js'; import { LandCover } from '../src/world/landcover.js';
import { atpFor, nationalRules, aspectLabel, SIFA, NATIONAL } from '../src/signalling/protection.js';
import { compat } from '../src/core/compat.js';

const RD = (id) => JSON.parse(fs.readFileSync('data/routes/' + id + '.json', 'utf8'));
const JN = JSON.parse(fs.readFileSync('data/routes/journeys.json', 'utf8')).journeys;
const TR = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains; const IDX = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
const lcb = (id) => { const b = zlib.gunzipSync(fs.readFileSync('data/world/lc/' + id + '.lc.gz')); return b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength); };
const build = (J) => composeJourney(J.segments.map(g => ({ data: RD(g.route), from: g.from, to: g.to })), { id: J.id, name: J.name, trim: 400 });
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

test('affine: heen en terug projecteren is de identiteit (< 1 cm)', () => {
  const A = RD('oostende-brussel'), B = RD('brussel-koeln'); const T = affine(A, B);
  for (const [x, z] of [[0, 0], [12000, -5000], [-30000, 22000]]) { const [sx, sz] = T.toS(x, z); const [mx, mz] = T.toM(sx, sz); assert.ok(Math.hypot(mx - x, mz - z) < 0.01); }
});
test('reizen: minstens 5 doorlopende reizen, elk met overgang zonder sprong, knik of kopmaken', () => {
  assert.ok(JN.length >= 5, 'aantal reizen ' + JN.length);
  for (const J of JN) { assert.ok(J.junctions.length === J.segments.length - 1, J.id);
    for (const c of J.junctions) { assert.ok(c.maxStepM < 25, J.id + ' sprong'); assert.ok(c.kink60mDeg <= 20, J.id + ' knik'); assert.ok(c.turnDeg < 100, J.id + ' kopmaken'); } }
});
test('reizen: standaardtrein is toegelaten op elk segment', () => {
  for (const J of JN) { const t = TR.find(x => x.id === J.defaultTrain); assert.ok(t, J.id); for (const g of J.segments) assert.equal(compat(t, IDX.find(i => i.id === g.route)).ok, true, J.id + ' ' + g.route); }
});
test('samengestelde reis verwijst naar de DEM-objecten van de bronroutes (geen kopie)', () => {
  const J = JN.find(j => j.id === 'reis:oostende-koeln'); const src = J.segments.map(g => RD(g.route));
  const D = composeJourney(J.segments.map((g, k) => ({ data: src[k], from: g.from, to: g.to })), { id: J.id, trim: 400 });
  D.dem.parts.forEach((p, k) => assert.equal(p.dem, src[k].dem));
});
test('Oostende–Keulen: één tracé, stations in volgorde, landen BE → DE, overgangsstation één keer', () => {
  const J = JN.find(j => j.id === 'reis:oostende-koeln'); const D = build(J); const R = new Route(D);
  assert.equal(R.stations[0].name.toLowerCase().includes('oostende'), true); assert.ok(/k[öo]ln/i.test(R.stations.at(-1).name));
  for (let i = 1; i < R.stations.length; i++) assert.ok(R.stations[i].s > R.stations[i - 1].s);
  assert.equal(R.stations.filter(s => /brussel-zuid|bruxelles-midi/i.test(s.name)).length, 1);
  assert.equal(R.countryAt(10000), 'BE'); assert.equal(R.countryAt(R.L - 5000), 'DE');
  for (let s = 100; s < R.L - 100; s += 200) { const d = wrap(R.heading(s + 30) - R.heading(s - 30)); assert.ok(Math.abs(d) < Math.PI / 2, 'heading-sprong bij ' + s); }
});
test('samengestelde hoogte en landgebruik = bronroute (geen gedupliceerde data, enkel herprojectie)', () => {
  const J = JN.find(j => j.id === 'reis:oostende-koeln'); const D = build(J); const R = new Route(D);
  const CL = new CompositeLandCover({ composite: true, parts: D.dem.parts.map(p => ({ ...p, buf: lcb(p.id) })) }, R);
  let n = 0, okH = 0, nL = 0, okL = 0; let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (const id of J.segments.map(g => g.route)) { const S = new Route(RD(id)), L = new LandCover(lcb(id));
    for (let i = 0; i < 150; i++) { const st = S.stations[Math.floor(rnd() * S.stations.length)]; const p = S.pos(Math.max(0, Math.min(S.L - 1, st.s + (rnd() - 0.5) * 2000)), (rnd() - 0.5) * 300, 0, {});
      const [la, lo] = S.unproject(p.x, p.z); const [mx, mz] = R.project(la, lo); const q = R.nearest(mx, mz, 10); if (!q || q.dist > 400) continue;
      const a = S.dem.at(p.x, p.z), b = R.dem.at(mx, mz); if (a != null && b != null) { n++; if (Math.abs(a - b) < 1.5) okH++; }
      if (L.has(p.x, p.z)) { nL++; if (L.at(p.x, p.z) === CL.at(mx, mz)) okL++; } } }
  assert.ok(n > 100 && okH / n > 0.97, `hoogte ${okH}/${n}`); assert.ok(nL > 100 && okL / nL > 0.95, `landgebruik ${okL}/${nL}`);
});
test('nationale regels: elk land heeft eigen beveiliging, dodemansinrichting, seinvorm en seinbeeldnamen', () => {
  const exp = { DE: ['PZB', 'SIFA', 'ks'], AT: ['PZB', 'SIFA', 'at'], CH: ['ZUB', 'SIFA', 'ch'], BE: ['TBL1+', 'Dodeman', 'be'], LU: ['ETCS', 'Veille', 'be'], NL: ['ATB-EG', 'Dodeman', 'nl'], FR: ['KVB', 'VACMA', 'fr'], DK: ['ATC', 'Dødmand', 'dk'] };
  for (const [cc, [atp, vig, style]] of Object.entries(exp)) { const N = nationalRules(cc); assert.equal(atpFor(cc, false), atp, cc); assert.equal(N.vig.name, vig, cc); assert.equal(N.style, style, cc); }
  for (const cc of Object.keys(NATIONAL)) if (cc !== 'DE') { for (const a of ['Hp0', 'Ks1', 'Ks2', 'Zs1']) assert.ok(!/\b(Ks|Hp|Zs)\s?\d/.test(aspectLabel(a, cc, 60)), cc + ' ' + a + ' → ' + aspectLabel(a, cc, 60)); }
  assert.match(aspectLabel('Ks1', 'DE', 80), /Zs 3 80/); assert.equal(aspectLabel('Ks1', 'AT', 60), 'Frei mit 60'); assert.equal(aspectLabel('Hp0', 'FR'), 'Carré / sémaphore');
});
test('dodemansinrichting volgt het land: VACMA (FR) remt pas na 60 s, SIFA (DE) na 35 s', () => {
  const run = (cc, sec) => { const s = new SIFA(); s.configure(cc); for (let t = 0; t < sec; t += 0.1) s.step(0.1, 20); return s.state; };
  assert.equal(run('DE', 36), 'brake'); assert.equal(run('FR', 36), 'ok'); assert.equal(run('FR', 58), 'buzzer'); assert.equal(run('FR', 61), 'brake');
});

// --- eigen GLB-treinmodellen: manifest, integriteit en structuur ---
import crypto from 'crypto';
const MAN = JSON.parse(fs.readFileSync('assets/trains/manifest.json', 'utf8'));
const glbJson = (file) => { const b = fs.readFileSync('assets/trains/' + file); assert.equal(b.readUInt32LE(0), 0x46546c67, 'glTF-magic'); assert.equal(b.readUInt32LE(4), 2); assert.equal(b.readUInt32LE(8), b.length); const n = b.readUInt32LE(12); return { j: JSON.parse(b.subarray(20, 20 + n)), b }; };
test('GLB-manifest: bestanden bestaan, sha256 klopt, CC0, drie LOD-niveaus met dalend aantal driehoeken', () => {
  assert.equal(MAN.license, 'CC0-1.0'); const seen = new Set();
  for (const m of MAN.models) { if (m.aliasOf) { assert.ok(MAN.models.some(x => x.key === m.aliasOf && !x.aliasOf), m.key + ' alias'); continue; }
    const b = fs.readFileSync('assets/trains/' + m.file); assert.equal(crypto.createHash('sha256').update(b).digest('hex'), m.sha256, m.file);
    assert.equal(m.triangles.length, 3); assert.ok(m.triangles[0] > (['ice3', 'tgv_duplex', 'nmbs_m7'].includes(m.key.split(':')[0]) ? 50000 : 15000) && m.triangles[0] > m.triangles[1] && m.triangles[1] > m.triangles[2], m.key + ' LOD-driehoeken'); seen.add(m.key.split(':')[0]); }
  for (const t of ['ice3', 'tgv_duplex', 'nmbs_m7']) assert.ok(seen.has(t), t);
});
test('GLB-structuur: LOD0/1/2-meshes, wielstel- en deurknopen, extras (lichten, draaistellen, cabine-oog op stuurrijtuigen)', () => {
  for (const m of MAN.models.filter(x => !x.aliasOf)) { const { j } = glbJson(m.file);
    const names = j.nodes.map(n => n.name || ''); for (const k of ['LOD0', 'LOD1', 'LOD2', 'WHEELSET']) assert.ok(names.some(n => n.startsWith(k)), m.key + ' mist ' + k);
    assert.ok((j.extensionsUsed || []).includes('KHR_mesh_quantization'));
    const ex = j.nodes.find(n => n.extras && n.extras.license)?.extras; assert.ok(ex, m.key + ' extras'); assert.equal(ex.license, 'CC0-1.0'); assert.equal(ex.bogies.length, 2);
    for (const acc of j.accessors) if (acc.min && acc.max && acc.type === 'VEC3' && !acc.normalized) for (const v of [...acc.min, ...acc.max]) assert.ok(Number.isFinite(v));
    if (/ice3e|tgvpc|m7ctrl/.test(m.key)) { assert.equal(ex.cabEye.length, 5); assert.ok(ex.cabEye[4] > ex.cabEye[3], 'ruit boven > onder'); assert.ok(ex.lights.w.length >= 2); }
  }
});
