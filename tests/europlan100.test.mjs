// 10.0 RailPhone 3.0: offline Europese reisplanner over alle routes
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { buildPlanner, findNode, earliest, journeys, MIN_CHANGE } from '../src/gameplay/europlanner.js';
const net = JSON.parse(fs.readFileSync(new URL('../data/network/europlan100.json', import.meta.url), 'utf8')); const P = buildPlanner(net);
const fmt = (s) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
const IDX = JSON.parse(fs.readFileSync(new URL('../data/routes/index.json', import.meta.url), 'utf8')).routes.filter(r => !r.journey);
test('netwerk dekt alle speelbare routes (RC2: 179); echte bronnen gemarkeerd', () => { assert.ok(IDX.length >= 179); assert.deepEqual(net.routes.map(r => r[0]).sort(), IDX.map(r => r.id).sort()); assert.ok(net.trips.some(t => t[2] === 0) && net.trips.some(t => t[2] === 1)); });
for (const [a, b] of [['Oostende', 'Frankfurt (Main) Hbf'], ['Amsterdam Centraal', 'Brussel-Zuid'], ['Brugge', 'Liège-Guillemins'], ['Hamburg Hauptbahnhof', 'Kiel Hauptbahnhof'], ['Amsterdam Centraal', 'München Hauptbahnhof'], ['Hamburg Hauptbahnhof', 'München Hauptbahnhof'], ['Amsterdam Centraal', 'Köln Hauptbahnhof'], ['Zürich HB', 'Milano Centrale'], ['Gare de Lyon', 'Montpellier-Sud-de-France']]) {
  test(`verbinding ${a} → ${b}: tijden kloppen, overstaptijd gerespecteerd, aaneengesloten`, () => {
    const f = findNode(P, a), t = findNode(P, b); assert.ok(f != null, a); assert.ok(t != null, b);
    const js = journeys(P, f, t, 7 * 3600, 3); assert.ok(js.length >= 1, 'geen verbinding');
    for (const j of js) { assert.equal(j.legs[0].from, f); assert.equal(j.legs.at(-1).to, t); assert.ok(j.dep >= 7 * 3600);
      for (let i = 0; i < j.legs.length; i++) { const L = j.legs[i]; assert.ok(L.arr >= L.dep); if (i) { const prev = j.legs[i - 1]; assert.equal(prev.to, L.from); assert.ok(L.dep - prev.arr >= (L.walk || prev.walk ? 0 : MIN_CHANGE), "overstap te kort"); } } }
    console.log(`  ${a} → ${b}: ${js.map(j => fmt(j.dep) + '–' + fmt(j.arr) + ' (' + j.changes + 'x) ' + j.legs.map(l => l.train).join(' > ')).join(' | ')}`);
  });
}
test('zelfde station of onbekend: geen resultaat', () => { const f = findNode(P, 'Oostende'); assert.equal(earliest(P, f, f, 0), null); assert.equal(findNode(P, 'xyzzy-onbestaand'), null); });
test('multimodaal: overstap te voet tussen twee stations (Lille-Flandres → Lille-Europe)', () => {
  const a = findNode(P, 'Lille-Flandres'), b = findNode(P, 'Lille-Europe'); assert.ok(a != null && b != null);
  assert.ok(P.F[a].some(([w]) => w === b), 'looppad ontbreekt');
});

// 10.0: foute UIC-codes in routebestanden (bv. Dettingen (Main) = Flensburg) mogen geen onmogelijke overstap opleveren
test('overstapgroepen liggen ruimtelijk bij elkaar (< 3 km)', () => {
  const groups = new Map(); for (const n of net.nodes) if (n[4] != null) { if (!groups.has(n[0])) groups.set(n[0], []); groups.get(n[0]).push(n); }
  const conn = JSON.parse(fs.readFileSync(new URL('../data/routes/connections.json', import.meta.url), 'utf8')).stations;
  const LL = new Map(net.nodes.map(n => [n[2] + '|' + n[3], n]));
  for (const [k, list] of Object.entries(conn)) { const pts = list.map(e => LL.get(e.route + '|' + e.station)).filter(n => n && n[4] != null);
    for (const a of pts) for (const b of pts) { const d = Math.hypot((a[5] - b[5]) * 111320 * Math.cos(a[4] * Math.PI / 180), (a[4] - b[4]) * 110540); assert.ok(d < 3000, `${k}: ${a[1]} – ${b[1]} ${Math.round(d)} m`); } }
});
test('Hamburg → München niet via Flensburg; doorgaande trein over een routegrens telt niet als overstap', () => {
  const js = journeys(P, findNode(P, 'Hamburg Hauptbahnhof'), findNode(P, 'München Hauptbahnhof'), 7 * 3600, 3); assert.ok(js.length);
  for (const j of js) { assert.ok(!j.legs.some(l => /Flensburg/.test(l.toName + l.fromName)), 'Flensburg'); for (let i = 1; i < j.legs.length; i++) assert.ok(!(j.legs[i].train === j.legs[i - 1].train && !j.legs[i].walk), 'zelfde trein als overstap'); }
});
