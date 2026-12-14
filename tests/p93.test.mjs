// 9.3-tests: virtuele economie (geen echt geld), hotel/woning, slapen (niet in Live-modus), stadswinkels,
// station↔stad-hysterese (open pleinvloer vs. kern), savegame-compatibiliteit.
import test from 'node:test'; import assert from 'node:assert/strict';
const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };

test('9.3 economie: betalen, verdienen, onvoldoende saldo, eenmalig startkapitaal, oud wallet-formaat', async () => {
  const E = await import('../src/gameplay/economy.js'); localStorage.setItem('rw.wallet', JSON.stringify({ eur: 12.5, items: [{ n: 'Koffie', p: 2.6 }] })); // 9.2-formaat
  assert.equal(E.balance(), 12.5); assert.equal(E.pay(20, 'x').why, 'funds'); assert.equal(E.balance(), 12.5, 'niets afgeschreven bij weigering');
  assert.ok(E.pay(2.5, 'Krant').ok); assert.equal(E.balance(), 10); assert.ok(E.grant93()); assert.ok(!E.grant93(), 'startkapitaal slechts één keer'); assert.equal(E.balance(), 1460);
  assert.ok(E.earn(100, 'Dienst', 'job').ok); assert.equal(E.transactions(1)[0].c, 'job'); assert.equal(E.pay(-5, 'x').ok, false, 'geen negatieve betaling');
  const snap = E.snapshot(); E.pay(60, 'y'); E.restore(snap); assert.equal(E.balance(), 1560);
});

test('9.3 winkels in de stad: soorten met openingsuren en assortiment', async () => {
  const S = await import('../src/gameplay/shops.js'); const { CITY_SHOP_TYPE } = await import('../src/gameplay/cityInteract.js');
  for (const k of Object.values(CITY_SHOP_TYPE)) assert.ok(S.SHOP_TYPES[k], 'winkeltype ' + k + ' bestaat'); assert.ok(S.isOpen('bar', 1), 'café open na middernacht'); assert.ok(!S.isOpen('fashion', 20));
});

test('9.3 hotel en woning: boeken, inchecken, slapen tot 07:00, Live-modus weigert, huren met spelgeld', async () => {
  for (const k of Object.keys(mem)) delete mem[k]; const E = await import('../src/gameplay/economy.js'); const H = await import('../src/gameplay/housing.js'); E.grant93();
  const h = { id: 'oostende:1', city: 'oostende', bId: 1, name: 'Hotel Zeezicht', night: 95, door: { x: 0, z: 0 } };
  const b = H.bookHotel(h, 1, 50000); assert.ok(b.ok); assert.equal(E.balance(), 1500 - 95); assert.equal(H.bookHotel(h, 1, 50000).why, 'booked');
  const game = { time: 22 * 3600, worldMode: 'simulation' }; assert.equal(H.sleepPlan(game, 'hotel').why, 'checkin', 'eerst inchecken');
  assert.ok(H.checkIn().ok); const sp = H.sleepPlan(game, 'hotel'); assert.ok(sp.ok); assert.equal(sp.until, 86400 + 7 * 3600); assert.equal(sp.hours, 9);
  assert.equal(H.sleepPlan({ time: 22 * 3600, worldMode: 'live' }, 'hotel').why, 'live', 'Live-modus: geen tijdversnelling'); assert.ok(H.checkOut().ok);
  const p = { id: 'oostende:2', city: 'oostende', bId: 2, rent: 900, buy: 300000, street: 'Kapellestraat', floor: 2, m2: 70, door: { x: 1, z: 1, yaw: 0 } };
  assert.equal(H.takeHome(p, 'buy', 0).why, 'funds', 'kopen kan niet zonder voldoende spelgeld'); assert.ok(H.takeHome(p, 'rent', 0).ok); assert.equal(H.state().home.street, 'Kapellestraat');
  assert.equal(H.sleepPlan({ time: 6 * 3600, worldMode: 'offline' }, 'home').until, 7 * 3600);
});

test('9.3 station↔stad: kernafstand (open plein telt niet), hysterese 3 m / 6 m', async () => {
  const { coreDist } = await import('../src/gameplay/cityPortal.js').catch(() => ({}));
  if (!coreDist) return; // module vereist three via player.js (in browser getest door e2e walk93)
  const sv = { floors: [{ x0: 0, x1: 10, z0: 0, z1: 10, y: 0.76 }, { x0: 10, x1: 60, z0: 0, z1: 10, y: -0.7, plaza: true }] };
  assert.equal(coreDist(sv, 5, 5, 0.76, 6), 0); assert.equal(coreDist(sv, 14, 5, -0.7, 6), 4); assert.equal(coreDist(sv, 40, 5, -0.7, 6), Infinity);
});

test('9.3 Kusttram: echte sporen en haltes van Oostende, rijprofiel, frequentie als benadering gelabeld', async () => {
  const fs = await import('fs'); const { Route } = await import('../src/world/routeCore.js'); const { CityData } = await import('../src/city/cityData.js'); const { Kusttram, TRAM_FREQ_NOTE } = await import('../src/city/kusttram.js'); const THREE = await import('three');
  const R = new Route(JSON.parse(fs.readFileSync('data/routes/oostende-brussel.json', 'utf8'))); const C = new CityData('oostende', JSON.parse(fs.readFileSync('data/world/city/oostende.json', 'utf8')), R); C.ctx = { H: () => 0 };
  const k = new Kusttram(C, new THREE.Scene(), 'summer'); const I = k.info();
  // twee stukken spoor in de Overture-data (west: Mariakerke–Station, oost: Vismijn–Oosteroever; ±245 m ontbreekt bij het station), elk heen en terug
  assert.equal(I.lines.length, 4, 'vier ketens: ' + JSON.stringify(I.lines.map(l => [l.dest, l.km])));
  const west = I.lines.filter(l => l.stops.includes('Mariakerke Bad')), oost = I.lines.filter(l => l.stops.includes('Oostende Vismijn'));
  assert.equal(west.length, 2); assert.equal(oost.length, 2); assert.deepEqual(west.map(l => l.dest).sort(), ['De Panne', 'Knokke']);
  for (const l of west) { assert.ok(l.km > 4 && l.km < 5.5, 'kustlijn ' + l.km + ' km (geen omweg)'); assert.ok(l.stops.includes('Oostende Station') && l.stops.length >= 6, l.stops.join(',')); assert.ok(l.runMin > 8 && l.runMin < 25, 'rittijd ' + l.runMin); }
  for (const l of oost) assert.ok(l.stops.includes('Oostende Oosteroever'));
  const wE = west.find(l => l.dest === 'Knokke'); assert.equal(wE.stops[0], 'Mariakerke Bad'); assert.equal(wE.stops[wE.stops.length - 1], 'Oostende Station');
  assert.match(TRAM_FREQ_NOTE, /Benadering/); assert.equal(k.headway, 600);
  const V = k.vehicles(14 * 3600); assert.ok(V.length >= 4, 'trams onderweg om 14 u: ' + V.length); assert.equal(k.vehicles(3 * 3600).length, 0, 'geen dienst om 3 u');
  const dw = []; for (let t = 14 * 3600; t < 14 * 3600 + 900; t += 5) for (const v of k.vehicles(t)) if (v.dwell && v.stop) dw.push(v.stop.name); assert.ok(new Set(dw).size >= 4, 'trams halteren aan echte haltes');
  const dep = k.departures('Oostende Station', 14 * 3600, 2); assert.ok(dep.length >= 2 && dep.every(d => d.time >= 14 * 3600 && d.time < 15 * 3600));
  assert.ok(k.update(14 * 3600) > 0 && k.mBody.count >= 5);
});

test('9.3 levende stad: verkeer over het echte wegennet (kruispunten, eenrichting), voetgangers met doelen', async () => {
  const fs = await import('fs'); const { Route } = await import('../src/world/routeCore.js'); const { CityData } = await import('../src/city/cityData.js'); const { CityLife } = await import('../src/city/cityLife.js'); const { Crowd } = await import('../src/passengers/people.js'); const THREE = await import('three');
  const R = new Route(JSON.parse(fs.readFileSync('data/routes/oostende-brussel.json', 'utf8'))); const C = new CityData('oostende', JSON.parse(fs.readFileSync('data/world/city/oostende.json', 'utf8')), R); C.ctx = { H: () => 1 };
  const scene = new THREE.Scene(), crowd = new Crowd(scene, 400); const L = new CityLife({ cities: [C] }, scene, { crowd, cars: 80, peds: 120 });
  const I0 = L.info(); assert.ok(I0.graphs[0].roadEdges > 2000 && I0.graphs[0].walkEdges > 2000, JSON.stringify(I0.graphs));
  const P = { space: { kind: 'city' }, p: { x: -50740, y: 4, z: -20150 } }; // stationsplein Oostende
  let wrong = 0, maxY = -1e9, minY = 1e9; for (let i = 0; i < 1200; i++) { L.update(0.1, P, 14); for (const c of L.cars) { if (c.e.one === 'forward' && c.dir < 0 || c.e.one === 'backward' && c.dir > 0) wrong++; } }
  L.render(L.cities[0]); for (const im of L.meshes.values()) for (let i = 0; i < im.count; i++) { const m = new THREE.Matrix4(); im.getMatrixAt(i, m); const y = m.elements[13]; maxY = Math.max(maxY, y); minY = Math.min(minY, y); }
  const I = L.info(); assert.ok(I.cars >= 60, 'auto\'s: ' + I.cars); assert.ok(I.junctions > 100, 'kruispunten genomen: ' + I.junctions); assert.equal(wrong, 0, 'tegen eenrichtingsverkeer in');
  assert.ok(I.peds >= 100, 'voetgangers: ' + I.peds); assert.ok(I.arrived > 0, 'voetgangers bereiken doelen: ' + I.arrived); assert.ok(minY >= 1.1 - 1e-6 && maxY < 10, 'wegdekhoogte ' + minY + '..' + maxY);
  // 's nachts minder mensen
  for (let i = 0; i < 50; i++) L.update(0.1, P, 3); assert.ok(L.peds.length <= I.peds, 'nacht');
  // speler op de rijbaan → het voertuig ervoor stopt
  const c = L.cars.find(q => !q.e.r.bridge && q.e.len > 60); const o = {}; const K = 0; c.d = c.dir > 0 ? 5 : c.e.len - 5; c.v = 8; c.next = null; const tgt = c.dir > 0 ? 25 : c.e.len - 25; const pts = c.e.P;
  // positie 20 m voor de auto, op zijn rijstrook
  const at = (e, d) => { let acc = 0; for (let i = 1; i < e.P.length; i++) { const s = Math.hypot(e.P[i][0] - e.P[i - 1][0], e.P[i][1] - e.P[i - 1][1]); if (acc + s >= d) { const t = (d - acc) / s; return [e.P[i - 1][0] + (e.P[i][0] - e.P[i - 1][0]) * t, e.P[i - 1][1] + (e.P[i][1] - e.P[i - 1][1]) * t, Math.atan2(e.P[i][1] - e.P[i - 1][1], e.P[i][0] - e.P[i - 1][0])]; } acc += s; } return [...e.P[e.P.length - 1], 0]; };
  const [x, z, h] = at(c.e, tgt); const lane = c.dir * 1.25; P.p = { x: x - Math.sin(h) * lane, y: 1.2, z: z + Math.cos(h) * lane };
  const d0 = c.d; for (let i = 0; i < 100; i++) L.stepCars(0.1, P); assert.ok(Math.abs(c.d - d0) < 18 && c.v < 0.5, 'auto stopt voor de speler: ' + (c.d - d0).toFixed(1) + ' m, v ' + c.v.toFixed(2));
});

// ---- 9.3 M7: vanuit het instapportaal de trap op naar het bovendek, gaan zitten en weer naar beneden ----
test('9.3 M7: trap naar het bovendek begaanbaar (op en af)', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}) }), width: 0, height: 0, style: {} }) };
  const fs = await import('node:fs'); const { carTemplate } = await import('../src/trains/builder.js'); const { buildInterior } = await import('../src/trains/interior.js'); const { Player } = await import('../src/passengers/player.js');
  const TR = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const tr = TR.trains.find(t => t.id === 'nmbs_m7'); assert.ok(tr, 'M7 in trains.json'); tr.carLengths = TR.carLengths;
  let tested = 0;
  for (const [i, code] of tr.formation.entries()) { let I; try { const T = carTemplate(code, tr); T.glb ??= { windows: [] }; /* GLB-extras (ramen) laden pas in de browser; voor de looptest volstaan dichte wanden */ I = buildInterior(T, tr, i); } catch { continue; } if (!I || I.type !== 'm7') continue; tested++;
    for (const e of [1, -1]) { const ramp = I.floors.find(f => f.ramp && f.deck === 1 && Math.sign(f.ramp.a) === e); assert.ok(ramp, 'trap naar bovendek');
      const P = new Player(); const vx = ramp.ramp.a + e * 1.0, zc = (ramp.z0 + ramp.z1) / 2, xt = ramp.ramp.b - e * 0.6; P.enterCar({ cars: [{}] }, 0, I, vx, I.decks[0].y, -0.1, 0);
      const walk = (x, z) => { let t = 0; while (Math.hypot(x - P.p.x, z - P.p.z) > 0.2 && t < 30) { P.yaw = Math.atan2(z - P.p.z, x - P.p.x); P.update(1 / 30, { fw: 1, st: 0 }, null); t += 1 / 30; } return t < 30; };
      assert.ok(walk(vx, zc) && walk(xt, zc) && walk(xt, 0), `wagen ${i} kant ${e}: trap op (x=${P.p.x.toFixed(2)}, y=${P.p.y.toFixed(2)})`); assert.ok(Math.abs(P.p.y - I.decks[1].y) < 0.05, 'bovendek: y=' + P.p.y);
      { const a = walk(xt, zc), b = a && walk(vx, zc), c = b && walk(vx, 0.25); assert.ok(c, `trap af ${a}/${b}/${c} x=${P.p.x.toFixed(2)} z=${P.p.z.toFixed(2)} y=${P.p.y.toFixed(2)}`); } assert.ok(Math.abs(P.p.y - I.decks[0].y) < 0.05, 'terug beneden: y=' + P.p.y);
      // benedendek: onder de trap blijft afgesloten
      const Q = new Player(); Q.enterCar({ cars: [{}] }, 0, I, 0, I.decks[0].y, -0.3, 0); const w2 = (x, z) => { for (let t = 0; t < 20; t += 1 / 30) { Q.yaw = Math.atan2(z - Q.p.z, x - Q.p.x); Q.update(1 / 30, { fw: 1, st: 0 }, null); } };
      w2(e * (ramp.ramp.b - e * 0.5), -0.3); w2(e * (ramp.ramp.b - e * 0.5) + e * 1.5, 0.6); assert.ok(!(Math.abs(Q.p.x) > Math.abs(ramp.ramp.b) + 0.3 && Q.p.z > 0.3 && Q.p.y < I.decks[0].y + 0.1), `onder de trap gelopen: ${Q.p.x.toFixed(2)},${Q.p.z.toFixed(2)}`); }
    // elke stoel van elk dek bereikbaar vanaf het gangpad (binnen 1,2 m van de stoel kunnen staan; E werkt tot 1,6 m)
    for (const d of I.decks.slice(0, 2)) { const far = []; for (const q of I.seats.filter(q => Math.abs(q.y - d.y) < 0.05)) { const P = new Player(); P.enterCar({ cars: [{}] }, 0, I, 0, d.y, 0, 0); if (P.floorAt(0, 0, d.y) == null) P.p.x = (I.decks.length > 1 ? 1 : 0);
        const wk = (x, z) => { let t = 0; while (Math.hypot(x - P.p.x, z - P.p.z) > 0.1 && t < 25) { P.yaw = Math.atan2(z - P.p.z, x - P.p.x); P.update(1 / 30, { fw: 1, st: 0 }, null); t += 1 / 30; } };
        wk(q.x, 0); wk(q.x, Math.sign(q.z) * 0.22); const dd = Math.hypot(q.x - P.p.x, q.z - P.p.z); if (dd > 1.2 || Math.abs(P.p.y - d.y) > 0.05) /* interactiestraal is 1,6 m */ far.push(`${q.no}@${q.x.toFixed(1)},${q.z.toFixed(2)}:${dd.toFixed(2)}`); }
      assert.deepEqual(far, [], `wagen ${i} dek y=${d.y}: onbereikbare stoelen`); }
  }
  assert.ok(tested >= 1, 'M7-rijtuigen getest: ' + tested);
});
