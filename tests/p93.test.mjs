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
