// 10.0 Premium Oostende: betreedbare stationshal in het historische gebouw, busstation met dynamisch busverkeer,
// taxistandplaats, fietsenstallingen, plein. Echte StationView uit de routedata (geen browser).
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildStation, reach, canReach } from '../tools/stationcheck.mjs';
import { BUS_BAYS, lineQ, busPaths, busState, along, taxiState, inWater } from '../src/stations/oostendeSquare.js';
import { HALL100 } from '../src/stations/hall100.js';
import { Player } from '../src/passengers/player.js';

test('10.0 Oostende busstation: haltes volgen de OSM-haltelijn, busfasen sluiten aan', () => {
  for (const [o, q] of BUS_BAYS) assert.ok(Math.abs(lineQ(o) - q) < 0.6, `halte ${o}: lijn ${lineQ(o).toFixed(2)} ≠ ${q}`);
  for (let k = 0; k < 5; k++) { let prev = null, seen = new Set();
    for (let t = 0; t < 840; t += 0.5) { const s = busState(t, k); seen.add(s.phase); assert.ok(s.u >= 0 && s.u <= 1);
      if (prev && prev.phase === s.phase && s.phase !== 'off') assert.ok(s.u >= prev.u - 1e-9, 'fractie loopt op binnen een fase'); prev = s; }
    for (const ph of ['in', 'dwell', 'out', 'off']) assert.ok(seen.has(ph), `bus ${k}: fase ${ph}`); }
});

test('10.0 Oostende busstation: routes eindigen/beginnen aan de eigen halte, haltes ≥ 12 m uit elkaar', () => {
  const bays = []; for (let k = 0; k < 5; k++) { const P = busPaths(k); bays.push(P.bay);
    const e = along(P.IN, 1), b = along(P.OUT, 0); assert.ok(Math.abs(e.o - P.bay) < 1e-6 && Math.abs(b.o - P.bay) < 1e-6);
    assert.ok(Math.abs(e.q - b.q) < 1e-6, 'aankomst = vertrekpositie'); assert.ok(P.IN.length > 10, 'keerlus aanwezig'); }
  bays.sort((a, b) => a - b); for (let i = 1; i < bays.length; i++) assert.ok(bays[i] - bays[i - 1] >= 12, 'geen overlappende bussen (12 m)');
  const m = along([[0, 0], [10, 0], [10, 10]], 0.75); assert.ok(Math.abs(m.o - 10) < 1e-9 && Math.abs(m.q - 5) < 1e-9 && m.len === 20);
});

test('10.0 Oostende taxi- en watertests', () => {
  const a = taxiState(79.9), b = taxiState(80.1); assert.equal(a.n + 1, b.n); assert.ok(a.f > 0.99 && b.f < 0.01);
  const city = { polys: [{ kind: 'water', P: [[0, 0], [100, 0], [100, 100], [0, 100]], holes: [[[40, 40], [60, 40], [60, 60], [40, 60]]], bb: [0, 0, 100, 100] }, { kind: 'plaza', P: [[200, 0], [300, 0], [300, 100]], holes: [], bb: [200, 0, 300, 100] }] };
  assert.ok(inWater(city, 10, 10)); assert.ok(!inWater(city, 50, 50), 'eiland (gat) is geen water'); assert.ok(!inWater(city, 250, 10), 'plein is geen water'); assert.ok(!inWater(city, -5, 10));
});

test('10.0 Oostende terreinzones: busstation (noord) en plein vlak, alleen voor Oostende', () => {
  const o = HALL100.oostende; assert.ok(o && o.pads.length === 2); assert.ok(o.pads.some(p => p.side === 1 && p.lat1 >= 70) && o.pads.some(p => p.side === -1));
  for (const [k, v] of Object.entries(HALL100)) if (k !== 'oostende') assert.ok(!v.pads, `${k}: geen extra zones`);
});

test('10.0 Premium Oostende: betreedbare hal in het historische gebouw, plein, busstation, taxi, fietsen bereikbaar', { timeout: 600000 }, () => {
  const sv = buildStation('oostende-brussel', 'oostende'); const H = sv.hall100; assert.ok(H, 'hal gebouwd');
  assert.ok(H.columns >= 6, `kolommen ${H.columns}`); assert.ok(H.doors >= 7, `deuren ${H.doors} (3 plein + 4 sporen)`); assert.ok(H.counters >= 3 && H.shops >= 2 && H.staff >= 6);
  assert.ok(sv.inter.some(i => i.kind === 'restaurant' && i.type === 'cafe'), 'brasserie'); assert.ok(sv.inter.filter(i => i.kind === 'travelcenter').length >= 3, 'loketten');
  assert.ok(sv.inter.filter(i => i.kind === 'ticket').length >= 4, 'automaten');
  const S = sv.oostendeSquare; assert.ok(S, 'stationsplein gebouwd'); assert.equal(S.buses.length, 5); assert.equal(S.taxis.length, 5); assert.ok(S.bikes >= 60, `fietsen ${S.bikes}`);
  const R = reach(sv, sv.nodes.plaza || sv.nodes.entrance); assert.ok(R.startOk);
  for (const k of ['entrance', 'hall', 'counters', 'machines', 'waitroom', 'boardSpot', 'cafe', 'busStation']) { const n = sv.nodes[k]; assert.ok(n, k); assert.ok(canReach(R, n), `oostende: ${k} onbereikbaar`); }
  // zitplaatsen in de gedraaide hal: speler kijkt in de richting van de stoel en staat weer op naast de bank
  const seat = sv.inter.find(i => i.kind === 'seat' && i.seat && i.seat.yaw !== undefined); assert.ok(seat, 'hal-zitplaats met kijkrichting');
  const P = new Player(); P.enterStation(sv, seat.seat.x, seat.seat.y ?? 0.76, seat.seat.z); P.sit(seat.seat); assert.ok(Math.abs(P.yaw - seat.seat.yaw) < 1e-9);
  // bussen bewegen met de spelklok
  const pos = (t) => { globalThis.__t = t; for (const u of sv.updaters) try { u(0.1, { time: t }); } catch { } return S.buses.map(b => b.m.position.clone()); };
  const p0 = pos(10), p1 = pos(30); assert.ok(p0.some((p, i) => p.distanceTo(p1[i]) > 1), 'minstens één bus rijdt');
});

test('10.0 Oostende Kusttramhalte: echte perronlijnen, buiten het tramprofiel, beloopbaar, DRIS-vertrekken; overstapbord', { timeout: 600000 }, async () => {
  const fs = await import('fs'); const { CityData } = await import('../src/city/cityData.js'); const T = await import('../src/stations/oostendeTram.js');
  const sv = buildStation('oostende-brussel', 'oostende'); const C = new CityData('oostende', JSON.parse(fs.readFileSync('data/world/city/oostende.json', 'utf8')), sv.W.route);
  const P = T.tramPlatforms(C); assert.equal(P.length, 4, 'vier OSM-perronlijnen "Oostende Station"');
  for (const p of P) { assert.ok(p.L > 40 && p.L < 50, `lengte ${p.L}`); assert.ok(p.track >= 1.45 + T.PLAT_W / 2 - 1e-9, `perronas ${p.track.toFixed(2)} m van het spoor`); }
  const fakeTram = { departures: (n, t, k) => [{ time: t + 120, dest: 'Knokke' }, { time: t + 400, dest: 'De Panne' }].slice(0, k) };
  const game = { time: 43200, world: { city: { cities: [C], trams: [fakeTram] } } }; for (const u of sv.updaters) u(0.1, game);
  // lui gebouwd zodra de stadsdata er is; Kusttram-label ontbreekt in de nep-tram → zoekt op label, dus expliciet koppelen
  const S = sv.oostendeSquare; assert.equal(S.tramStops, 4); assert.equal(C.platforms100.length, 4);
  const { cityFloor } = await import('../src/city/cityWalk.js'); C.ctx = { H: () => 1, inBuilding: () => false }; const layer = { cities: [C] };
  const q = C.platforms100[0], mx = (q.ax + q.bx) / 2, mz = (q.az + q.bz) / 2; assert.equal(cityFloor(layer, mx, mz), q.top, 'perron is beloopbaar op perronhoogte');
  const R = T.transferRows(43200, [{ time: 43300, train: 'IC', dest: 'Eupen', track: 3 }, { time: 43000, train: 'L', dest: 'Gent' }], fakeTram.departures('', 43200, 3));
  assert.equal(R.trein.length, 1, 'vertrokken treinen niet meer getoond'); assert.equal(R.tram[0].dest, 'Knokke'); assert.ok(R.bus.length >= 3 && R.bus.every(b => b.sim && b.time >= 43200), 'busvertrekken = benadering, in de toekomst');
  assert.ok(R.tram.every(r => r.sim) && R.trein.every(r => !r.sim), 'echt (simulatiedienstregeling) vs benadering gemarkeerd');
});
