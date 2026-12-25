// 10.0 RailPhone 3.0: offline Europese reisplanner over alle routes
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { buildPlanner, findNode, earliest, journeys, MIN_CHANGE } from '../src/gameplay/europlanner.js';
const net = JSON.parse(fs.readFileSync(new URL('../data/network/europlan100.json', import.meta.url), 'utf8')); const P = buildPlanner(net);
const fmt = (s) => `${String(Math.floor(s / 3600)).padStart(2, '0')}:${String(Math.floor(s / 60) % 60).padStart(2, '0')}`;
test('netwerk dekt alle 175 routes; echte bronnen gemarkeerd', () => { assert.equal(net.routes.length, 175); assert.ok(net.trips.some(t => t[2] === 0) && net.trips.some(t => t[2] === 1)); });
for (const [a, b] of [['Oostende', 'Frankfurt (Main) Hbf'], ['Amsterdam Centraal', 'Brussel-Zuid'], ['Brugge', 'Liège-Guillemins'], ['Hamburg Hauptbahnhof', 'Kiel Hauptbahnhof']]) {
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
