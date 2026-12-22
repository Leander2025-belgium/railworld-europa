// 9.8 Infrastructure 3.0 – echte OSM-kilometerpalen en wissels (fixture met echte projectie), import-parser, spoorgeluid
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Route } from '../src/world/routeCore.js';
import { Infra, kmPostsFor, kmChains } from '../src/railway/infra.js';
import { trackContext } from '../src/audio/soundEngine2.js';
import { parsePosition, parseSwitch, cleanMilestones, project } from '../tools/osm/trackside98.mjs';

const raw = JSON.parse(fs.readFileSync('data/routes/oostende-brussel.json', 'utf8'));
const base = new Route(raw);
const at = (s, lat = 0) => { const p = base.pos(s, lat); const [la, lo] = base.unproject(p.x, p.z); return [la, lo]; };

test('parser: railway:position in alle gangbare schrijfwijzen, onzin → null', () => {
  assert.equal(parsePosition({ 'railway:position': '12.3' }), 12.3); assert.equal(parsePosition({ 'railway:position': '12,3' }), 12.3);
  assert.equal(parsePosition({ 'railway:position': 'km 4.2+150' }), 4.35); assert.equal(parsePosition({ 'railway:position:exact': '7.345' }), 7.345);
  assert.equal(parsePosition({ 'railway:position': 'mi:2' }), 3.219); assert.equal(parsePosition({ 'railway:position': 'abc' }), null); assert.equal(parsePosition({}), null);
  const w = parseSwitch({ 'railway:switch': 'double_slip', 'railway:turnout_side': 'left', 'railway:switch:electric': 'no' });
  assert.deepEqual([w.type, w.side, w.electric], ['double_slip', 'left', false]); assert.equal(parseSwitch({ 'railway:switch': 'weird' }).type, 'other');
});

test('import: projectie op het tracé, ver liggende knopen weg, duplicaten/uitschieters opgeschoond', () => {
  const nodes = [[1000, 3.8, '21.0'], [1003, -3.8, '21.0'], [1100, 3.8, '21.1'], [1200, 3.8, '95.0'], [1300, 3.8, '21.3'], [1400, 300, '21.4']]
    .map(([s, l, km], i) => { const [lat, lon] = at(s, l); return { id: i + 1, lat, lon, tags: { railway: 'milestone', 'railway:position': km } }; });
  const ms = cleanMilestones(project(base, nodes, 'milestone', 30));
  assert.deepEqual(ms.map(m => m.km), [21, 21.1, 21.3], 'duplicaat (andere spoorzijde), uitschieter (95) en knoop op 300 m weg');
  for (const m of ms) { assert.equal(m.pos.length, 2); assert.ok(Math.abs(Math.abs(m.off) - 3.8) < 0.5, 'zijdelingse afstand ' + m.off); }
  assert.ok(Math.abs(ms[0].s - 1000) < 2);
});

test('route: OSM-kilometerpalen geven echte lijnkilometers op hun echte plaats; zonder data de berekende paaltjes', () => {
  const ms = [1000, 1100, 1200, 1210, 1300].map((s, i) => ({ km: 21 + [0, 0.1, 0.2, 0.2, 0.3][i], pos: at(s, -3.8), off: -3.8, osm: i }));
  const R = new Route({ ...raw, milestones: ms }); assert.equal(R.milestones.length, 5);
  const k = kmPostsFor(R); assert.equal(k.osm, true); assert.equal(k.length, 4, 'paal op 10 m van de vorige valt weg');
  assert.deepEqual(k.map(p => [p.km, p.hm]), [[21, 0], [21, 1], [21, 2], [21, 3]]); assert.ok(Math.abs(k[2].s - 1200) < 2); assert.equal(k[0].side, -1);
  const inf = new Infra(R); assert.equal(inf.kmSource, 'osm'); assert.equal(inf.kmPosts.length, 4);
  const inf0 = new Infra(base); assert.equal(inf0.kmSource, 'route'); assert.equal(inf0.kmPosts.length, Math.ceil(base.L / 100)); assert.deepEqual([inf0.kmPosts[12].km, inf0.kmPosts[12].hm], [1, 2]);
  assert.equal(kmPostsFor(new Route({ ...raw, milestones: ms.slice(0, 2) })).osm, undefined, '< 3 palen: geen halve OSM-nummering');
});

test('wissels: OSM-wissels in het hoofdspoor geven een puntstuk-klak, zijsporen (ver van de as) niet', () => {
  const sw = [{ s: 2000, l: 2.25, type: 'default' }, { s: 3000, l: 11, type: 'default' }, { s: 4000, l: -2.2, type: 'double_slip', electric: true }];
  const R = new Route({ ...raw, osmSwitches: sw.map(w => ({ type: w.type, side: null, electric: w.electric, pos: at(w.s, w.l), off: w.l })) });
  assert.equal(R.osmSwitches.length, 3); assert.equal(R.osmSwitches[2].type, 'double_slip');
  const pts = trackContext(R, null).points, near = (s) => pts.some(p => Math.abs(p - s) < 2);
  assert.ok(near(2000) && near(4000), 'hoofdspoorwissels'); assert.ok(!near(3000), 'wissel op 11 m (zijspoor) geeft geen klak in het hoofdspoor');
  assert.ok(!trackContext(base, null).points.some(p => Math.abs(p - 2000) < 2) || (base.crossovers || []).length, 'zonder OSM-wissels geen extra punt');
});

test('ketens: twee parallelle lijnen met eigen kilometrering door elkaar → één doorlopende nummering per stuk', () => {
  const L = []; for (let s = 1000; s <= 9000; s += 200) { L.push({ s, km: 20 + (s - 1000) / 1000 }); L.push({ s: s + 50, km: 120 + (s + 50 - 1000) / 1000 + (s > 6000 ? 0 : 0) }); }
  for (let s = 9200; s <= 12000; s += 200) L.push({ s, km: 50 - (s - 9200) / 1000 }); // echte lijnovergang: dalende kilometrering
  L.sort((a, b) => a.s - b.s); const C = kmChains(L);
  const first = C.filter(m => m.s < 9100), second = C.filter(m => m.s > 9100);
  const fam = new Set(first.map(m => Math.floor(m.km / 100))); assert.equal(fam.size, 1, 'geen afwisseling tussen de twee lijnen');
  assert.ok(first.length >= 40 && second.length === 15); assert.ok(second.every((m, i) => i === 0 || m.km < second[i - 1].km), 'dalende keten blijft');
});

test('9.8 OSM-import: XML-antwoord van een Overpass-spiegel wordt gelezen, remark (time-out) blijft zichtbaar', async () => {
  const { osmXml } = await import('../tools/osm/trackside98.mjs');
  const j = osmXml('<osm version="0.6"><note>The data included</note><node id="7" lat="50.5" lon="4.1"><tag k="railway" v="switch"/><tag k="name" v="A &amp; B"/></node><remark>runtime error: Query timed out</remark></osm>');
  assert.equal(j.elements.length, 1); assert.equal(j.elements[0].tags.railway, 'switch'); assert.equal(j.elements[0].tags.name, 'A & B'); assert.match(j.remark, /timed out/);
});
