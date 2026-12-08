// 8.0 P0-tests: spoorgeometrie zonder keerlussen/sprongen over alle routes, adaptieve kwaliteitsniveaus (monotoon),
// volledige toetsreset bij focusverlies, externe camera volgt alleen de koers (geen verkanting-slingering).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs';
import { Route } from '../src/world/routeCore.js';
import { adaptOverrides } from '../src/core/settings.js';
import { Input } from '../src/core/input.js';

const IDX = JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes;
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

test('8.0 geometrie: geen 180°-keerlussen, hoogte- en hellingsprongen binnen grenzen op alle routes', () => {
  const bad = [];
  for (const { id } of IDX) { const R = new Route(JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8')));
    let pY = R.elev(0), pH = R.heading(0), pG = R.grade(10);
    for (let s = 10; s < R.L - 10; s += 10) { const y = R.elev(s), h = R.heading(s), g = R.grade(s);
      const dH = Math.abs(ad(h, pH)) * 180 / Math.PI, lim = R.gauge < 1.4 || R.data.rack ? 25 : 15;
      if (dH > lim || Math.abs(y - pY) > 1.0 || Math.abs(g - pG) > 0.03) { bad.push(`${id}@${s}: dH ${dH.toFixed(1)} dy ${(y - pY).toFixed(2)}`); break; }
      pY = y; pH = h; pG = g; } }
  assert.deepEqual(bad, []);
});

test('8.0 adaptief: hogere niveaus verlagen schaduw, bomen, zicht en drukte monotoon', () => {
  const base = { shadows: 2048, trees: 1, grass: 1, view: 4000, crowdMax: 80, aiRender: 10, gtao: true, bloom: true, smaa: true, grade: true, rainDrops: 1000 };
  let prev = base;
  for (const L of [1, 2, 3]) { const o = adaptOverrides({ ...base }, L);
    for (const k of ['shadows', 'trees', 'grass', 'view', 'crowdMax', 'aiRender']) assert.ok((o[k] ?? 0) <= (prev[k] ?? 0), `L${L} ${k}`);
    prev = o; }
  assert.equal(adaptOverrides({ ...base }, 3).shadows, 0);
});

test('8.0 invoer: releaseAll wist ingedrukte toetsen, virtuele knoppen en touch', () => {
  const fake = { keys: new Set(['ArrowUp', 'Space']), virtual: new Set(['brake']), pressed: new Set(['ArrowDown']), padPrev: [1], mouse: { down: true, dragging: true }, dragCapture: {}, touchMove: { x: 1, y: -1 }, touchActive: true, look: { dx: 3, dy: 2 } };
  Input.prototype.releaseAll.call(fake);
  assert.equal(fake.keys.size + fake.virtual.size + fake.pressed.size, 0);
  assert.equal(fake.mouse.down || fake.mouse.dragging || fake.touchActive, false);
  assert.equal(fake.touchMove.x + fake.look.dx, 0);
});

test('8.0 livrei op GLB: romp- en streepkleur van het echte ICE 3-model worden vervangen, onderbouw/ruiten blijven', async () => {
  const THREE = await import('three'); const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js');
  const { MODELS, liveryModelFor, recolorFn } = await import('../src/trains/glbTrains.js');
  const tr = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains.find(t => t.id === 'ice3');
  const buf = fs.readFileSync('assets/trains/ice3/ice3e.glb'); const g = await new GLTFLoader().parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length), '');
  const parts = []; g.scene.updateMatrixWorld(true); g.scene.traverse(o => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material }); });
  MODELS.set('ice3:ice3e', { ex: {}, lods: [parts, parts, parts], wheel: null, door: null });
  const lin = h => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }, near = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.03;
  const count = (ps, col) => { let n = 0; for (const p of ps) { const a = p.geo.getAttribute('color'); if (!a) continue; for (let i = 0; i < a.count; i++) if (near([a.getX(i), a.getY(i), a.getZ(i)], col)) n++; } return n; };
  const t2 = { ...tr, _livery0: { ...tr.livery }, livery: { ...tr.livery, body: '#1f3f8f', stripe: '#f2c200' }, customLivery: true };
  const n0 = count(parts, lin(tr.livery.body)), s0 = count(parts, lin(tr.livery.stripe)); assert.ok(n0 > 100, 'model bevat de romp-kleur');
  const M = liveryModelFor(t2, 'ice3e'); assert.notEqual(M, MODELS.get('ice3:ice3e'));
  assert.ok(count(M.lods[0], lin('#1f3f8f')) >= n0 * 0.98, 'romp herkleurd'); assert.equal(count(M.lods[0], lin(tr.livery.body)), 0);
  if (s0 > 20) assert.ok(count(M.lods[0], lin('#f2c200')) >= s0 * 0.9, 'streep herkleurd');
  assert.equal(count(parts, lin(tr.livery.body)), n0, 'origineel model onaangetast');
  const f = recolorFn(tr.livery, t2.livery); assert.deepEqual(f(lin('#4a4e56')).map(v => +v.toFixed(4)), lin('#4a4e56').map(v => +v.toFixed(4)));
  assert.equal(liveryModelFor(t2, 'ice3e'), M, 'gecachet');
});

test('8.0 verticaal transport: lift rijdt met speler van onderdoorgang naar perron, deuren openen/sluiten; roltrap neemt speler mee', async () => {
  const { Vertical } = await import('../src/stations/vertical.js'); const { StationView } = await import('../src/stations/stations.js'); const { Player } = await import('../src/passengers/player.js');
  const sv = { floors: [], blocks: [], inter: [] }; for (const k of ['floor', 'ramp', 'block']) sv[k] = StationView.prototype[k].bind(sv);
  const UND = -3.2, PH = 0.76; sv.floor(-40, 0, -10, 10, UND); sv.floor(-40, 0, 12, 20, PH); sv.floor(-40, 0, -10, 10, PH - 20); // vloeren
  sv.floor(-40, -20, -10, 10, PH); // perronvloer boven de onderdoorgang (schacht snijdt erdoor)
  const V = new Vertical(sv); sv.vert = V; const L = V.addLift({ x0: -36.6, x1: -34.8, z0: -0.9, z1: 0.9, levels: [UND, PH], door: 'x+' });
  const P = new Player(); P.enterStation(sv, -33.5, UND, 0); const step = (t) => { for (let i = 0; i < t * 30; i++) { V.update(1 / 30, P); P.update(1 / 30, { fw: 0, st: 0 }, null); } };
  V.call(L, 0); step(2); assert.ok(L.doors[0].b.open, 'deur onder open');
  assert.ok(P.tryMove(-1.8, 0, null), 'speler stapt de kooi in'); assert.ok(P.p.x < -34.8);
  V.go(L); step(1.5); assert.ok(!L.doors[0].b.open, 'deur dicht bij vertrek'); step(8);
  assert.equal(L.at, 1); assert.ok(Math.abs(P.p.y - PH) < 0.05, `speler op perronhoogte (${P.p.y})`); assert.ok(L.doors[1].b.open, 'deur boven open');
  assert.ok(P.tryMove(2.0, 0, null) && P.p.x > -34.8 && Math.abs(P.p.y - PH) < 0.1, 'uitstappen op het perron');
  // roltrap: 12 m, van UND naar PH, zonder eigen invoer
  const E = V.addEscalator({ x0: -30, x1: -18, z0: 3, z1: 4.2, ya: UND, yb: PH, dir: 1 }); sv.floor(-18, -10, 3, 4.2, PH);
  P.p.x = -29.8; P.p.z = 3.6; P.p.y = UND; step(30); assert.ok(P.p.x > -18.5 && Math.abs(P.p.y - PH) < 0.2, `boven aangekomen (${P.p.x.toFixed(1)}, ${P.p.y.toFixed(2)})`); void E;
});

test('8.0 winkels: type uit naam, openingsuren, aankoop met spelgeld, gesloten winkel en onvoldoende saldo', async () => {
  const mem = {}; globalThis.localStorage = { getItem: k => mem[k] ?? null, setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
  const S = await import('../src/gameplay/shops.js'); S.resetWallet();
  assert.equal(S.shopType('Bäckerei Ditsch'), 'bakery'); assert.equal(S.shopType('Starbucks Coffee'), 'coffee'); assert.equal(S.shopType('Relay'), 'books'); assert.equal(S.shopType('Kiosk'), 'kiosk'); assert.equal(S.shopType('x', 'Bordrestaurant'), 'restaurant');
  assert.ok(S.isOpen('bakery', 7.5)); assert.ok(!S.isOpen('bakery', 22)); assert.ok(S.isOpen('bistro', 3)); assert.equal(S.hoursText('bistro'), '24/7');
  assert.equal(S.buy('bakery', 'BE', 0, 23).why, 'closed');
  const r = S.buy('coffee', 'BE', 1, 9, 'Gent'); assert.ok(r.ok); assert.equal(r.balance, 50 - r.eur); assert.equal(S.wallet().items.length, 1);
  const dk = S.catalog('coffee', 'DK')[1]; assert.equal(dk.sym, 'DKK'); assert.ok(dk.price > 20); const r2 = S.buy('coffee', 'DK', 1, 9); assert.ok(Math.abs(r2.eur - 3.4) < 0.1, 'DKK omgerekend naar euro');
  let n = 0; while (S.buy('books', 'DE', 0, 10).ok) n++; assert.equal(S.buy('books', 'DE', 0, 10).why, 'funds'); assert.ok(n >= 1);
});

test('8.0 Grand Station: kopse hal + galerij (Antwerpen, Frankfurt, Oostende, Luik) - roltrap op en af, lift, winkels, geen val in de vide', async () => {
  const THREE = await import('three'); const { buildConcourse, CONCOURSE } = await import('../src/stations/concourse.js'); const { Vertical } = await import('../src/stations/vertical.js');
  const { StationView } = await import('../src/stations/stations.js'); const { Player } = await import('../src/passengers/player.js'); const { Batch } = await import('../src/rendering/geo.js');
  for (const id of Object.keys(CONCOURSE)) {
    const tracks = [-7.5, -2.5, 2.5, 7.5].map(lat => ({ lat })), platforms = [{ lat0: -5, lat1: 0 }, { lat0: 5, lat1: 10 }];
    const sv = { st: { id, s: 170, platLen: 320, tracks, platforms }, W: { route: { L: 20000 } }, side: 1, group: new THREE.Group(), B: new Batch(), floors: [], blocks: [], inter: [], nodes: {} };
    for (const k of ['floor', 'ramp', 'block', 'node']) sv[k] = StationView.prototype[k].bind(sv); sv.vert = new Vertical(sv);
    const c = buildConcourse(sv); assert.ok(c, id); assert.equal(sv.vert.escalators.length, 2); assert.equal(sv.vert.lifts.length, 1);
    assert.ok(sv.inter.filter(i => i.kind === 'shop').length >= 2, id + ' winkels'); assert.ok(sv.inter.some(i => i.kind === 'board'));
    const P = new Player(); const step = (t) => { for (let i = 0; i < t * 30; i++) { sv.vert.update(1 / 30, P); P.update(1 / 30, { fw: 0, st: 0 }, null); } };
    // roltrap op: van onderaan tot op de galerij
    const up = sv.vert.escalators[0]; P.enterStation(sv, (up.c[0] + up.c[1]) / 2, up.ya, up.aa + 0.3);
    step(25); assert.ok(Math.abs(P.p.y - c.GY) < 0.15, `${id}: boven via roltrap (${P.p.y.toFixed(2)})`);
    // op de galerij naar de rand van de vide lopen: geen val
    const y0 = P.p.y; for (let i = 0; i < 60; i++) P.tryMove(0, -0.1, null); assert.ok(Math.abs(P.p.y - y0) < 0.05, 'niet in de vide gevallen');
    // roltrap af
    const dn = sv.vert.escalators[1]; P.p.x = (dn.c[0] + dn.c[1]) / 2; P.p.z = dn.aa + 0.4; P.p.y = dn.ya; step(25); assert.ok(Math.abs(P.p.y - (0.76)) < 0.15, `${id}: beneden via roltrap (${P.p.y.toFixed(2)})`);
    // lift
    const L = sv.vert.lifts[0]; P.p.x = L.cx; P.p.z = L.cz; P.p.y = L.levels[0]; sv.vert.call(L, 0); step(3); sv.vert.go(L); step(14);
    assert.equal(L.at, 1); assert.ok(Math.abs(P.p.y - c.GY) < 0.1, `${id}: lift boven (${P.p.y.toFixed(2)})`);
    const out = (L.door === 'x+' ? 1 : -1) * 1.6; assert.ok(P.tryMove(out, 0, null), id + ': uitstappen op de galerij'); assert.ok(Math.abs(P.p.y - c.GY) < 0.1);
  }
});

test('8.0 bergen: rots op steile hellingen, sneeuwgrens per seizoen, boomgrens (Bernina)', async () => {
  const { TerrainCore } = await import('../src/world/terrainCore.js').catch(() => ({}));
  const mod = await import('../src/world/terrainCore.js'); const T = mod.TerrainCore || Object.values(mod).find(v => typeof v === 'function' && v.prototype && v.prototype.alpine); void TerrainCore;
  assert.ok(T && T.prototype.alpine, 'alpine()'); const fake = Object.create(T.prototype); let slope = 0; fake.natural = (x) => x * slope;
  const c0 = [0.3, 0.5, 0.2];
  slope = 0; const meadowLow = fake.alpine(c0.slice(), 0, 0, 1000, 'summer', 0.5, {}); assert.deepEqual(meadowLow.map(v => +v.toFixed(3)), c0, 'onder 1300 m en vlak: ongewijzigd');
  slope = 1.2; const rock = fake.alpine(c0.slice(), 0, 0, 1600, 'summer', 0.5, {}); assert.ok(Math.abs(rock[0] - rock[1]) < 0.08 && rock[2] > 0.3, 'steile helling wordt grijze rots');
  slope = 0.1; const snowW = fake.alpine(c0.slice(), 0, 0, 2000, 'winter', 0.5, {}), snowS = fake.alpine(c0.slice(), 0, 0, 2000, 'summer', 0.5, {});
  assert.ok(snowW[0] > 0.85 && snowS[0] < 0.7, 'sneeuwgrens winter laag, zomer hoog');
  slope = 0.1; const top = fake.alpine(c0.slice(), 0, 0, 3200, 'summer', 0.5, {}); assert.ok(top[0] > 0.85, 'eeuwige sneeuw boven ~3000 m');
  assert.ok(fake.treeLine(0, 0, 1500) > 0.95 && fake.treeLine(0, 0, 2300) < 0.05, 'boomgrens');
});

test('8.0 reisplanner: doorgaande reizen over echte overstapstations, gecontroleerde overgangen, toegelaten trein', async () => {
  const { planJourney, candidateChains } = await import('../src/gameplay/planner.js');
  const conn = JSON.parse(fs.readFileSync('data/routes/connections.json', 'utf8')), trains = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')).trains;
  const ctx = { conn, index: IDX, trains, load: async id => JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8')) };
  const a = await planJourney(ctx, { route: 'oostende-brussel', station: 'oostende' }, { route: 'koeln-frankfurt', station: 'frankfurt-main-hbf' });
  assert.ok(a.entry, JSON.stringify(a.tried)); assert.deepEqual(a.entry.segments.map(s => s.route), ['oostende-brussel', 'brussel-koeln', 'koeln-frankfurt']); assert.ok(a.entry.km > 450 && a.entry.km < 600);
  assert.ok(a.entry.junctions.every(j => j.maxStepM <= 25 && j.turnDeg <= 100)); assert.ok(trains.find(t => t.id === a.entry.defaultTrain));
  const b = await planJourney(ctx, { route: 'hamburg-hannover', station: 'hannover-hbf' }, { route: 'kobenhavn-odense', station: 'k-benhavn-h' });
  assert.ok(b.entry); assert.deepEqual(b.entry.countries, ['DE', 'DK']);
  // geen verbinding: smalspoor Bernina is niet met normaalspoor samen te stellen
  const c = await planJourney(ctx, { route: 'bernina', station: 'st-moritz' }, { route: 'oostende-brussel', station: 'oostende' }); assert.equal(c.entry, null);
  assert.ok(candidateChains(conn, { route: 'brugge-knokke', station: 'knokke' }, { route: 'rotterdam-amsterdam', station: 'amsterdam-centraal' }).length >= 1);
});

test('8.0 P3 fotomodus: brandpuntsafstand, camerapad en scherptediepte-parameters', async () => {
  const P = await import('../src/ui/photo.js');
  assert.ok(Math.abs(P.fovToMm(P.mmToFov(50)) - 50) < 1e-6);
  assert.ok(P.mmToFov(14) > P.mmToFov(200), 'korter brandpunt = grotere FOV');
  const keys = new Set(); const I = { hit: (c) => keys.has(c) };
  P.photo.fov = P.mmToFov(35); keys.add('Equal'); P.photoKeys(I); assert.ok(Math.abs(P.fovToMm(P.photo.fov) - 50) < 0.5, 'Equal = volgende brandpuntsafstand');
  keys.clear(); keys.add('Digit8'); P.photoKeys(I); assert.equal(P.dofParams().on, true);
  keys.clear(); const f0 = P.photo.focus; keys.add('Period'); P.photoKeys(I); assert.ok(P.photo.focus > f0);
  P.photo.path.length = 0;
  P.pathAdd({ x: 0, y: 10, z: 0, yaw: 3.0, pitch: 0 }); P.pathAdd({ x: 100, y: 20, z: 0, yaw: -3.0, pitch: 0.1 }); P.pathAdd({ x: 200, y: 10, z: 50, yaw: -2.5, pitch: 0 });
  assert.ok(Math.abs(P.photo.path[1].yaw - (2 * Math.PI - 3.0)) < 1e-9, 'yaw ontwonden (geen draai door 360°)');
  const a = P.pathSample(P.photo.path, 0), b = P.pathSample(P.photo.path, 0.5), c = P.pathSample(P.photo.path, 1);
  assert.equal(a.x, 0); assert.ok(Math.abs(b.x - 100) < 1e-9); assert.equal(c.z, 50);
  let prev = a, maxStep = 0; for (let u = 0.01; u <= 1.0001; u += 0.01) { const q = P.pathSample(P.photo.path, u); maxStep = Math.max(maxStep, Math.hypot(q.x - prev.x, q.z - prev.z)); prev = q; }
  assert.ok(maxStep < 6, 'vloeiend pad zonder sprongen: ' + maxStep);
  P.photo.play = { t: 0 }; let last = null, n = 0; while (P.photo.play && n < 10000) { last = P.pathStep(1 / 60); n++; }
  assert.ok(last && Math.abs(last.x - 200) < 1e-6 && n > 4 * 60 - 2, 'afspelen eindigt op de laatste sleutel');
});

test('8.0 P3 loopbaan-opdrachten en nieuwe uitdagingen', async () => {
  const { dailyContracts, contractResult, applyContract } = await import('../src/gameplay/contracts.js');
  const { CHALLENGES } = await import('../src/gameplay/scenarios.js');
  const fs = await import('node:fs');
  const index = JSON.parse(fs.readFileSync(new URL('../data/routes/index.json', import.meta.url))); const idx = index.routes || index;
  const trains = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url))).trains;
  const a = dailyContracts(idx, trains, '2026-12-08', 1), b = dailyContracts(idx, trains, '2026-12-08', 1), c = dailyContracts(idx, trains, '2026-12-09', 1);
  assert.equal(a.length, 3); assert.deepEqual(a, b, 'deterministisch per dag'); assert.notDeepEqual(a.map(x => x.cfg.route), c.map(x => x.cfg.route));
  assert.equal(new Set(a.map(x => x.cfg.route)).size, 3);
  for (const ct of a) { assert.ok(idx.find(r => r.id === ct.cfg.route)); assert.ok(trains.find(t => t.id === ct.cfg.trainId)); assert.ok(ct.bonus > 0 && ct.xp > 0); }
  const ct = { ...a[0], punctual: 0.8, minStars: 2 };
  assert.equal(contractResult(ct, { stars: 3, stops: [{ delay: 0 }, { delay: 300 }], events: [] }).why, 'late');
  assert.equal(contractResult(ct, { stars: 3, stops: [{ delay: 0 }], events: [{ kind: 'spad' }] }).why, 'spad');
  assert.equal(contractResult(ct, { stars: 1, stops: [], events: [] }).why, 'stars');
  const ok = contractResult(ct, { stars: 3, stops: [{ delay: 10 }], events: [] }); assert.ok(ok.ok);
  const C = { money: 0, xp: 0 }; assert.ok(applyContract(C, ct, ok)); assert.ok(!applyContract(C, ct, ok), 'geen dubbele beloning'); assert.equal(C.money, ct.bonus);
  // nieuwe uitdagingen verwijzen naar bestaande routes, stations en treinen
  for (const ch of CHALLENGES.filter(x => ['ch-kust', 'ch-antwerpen', 'ch-ourthe', 'ch-luxemburg'].includes(x.id))) {
    const R = JSON.parse(fs.readFileSync(new URL('../data/routes/' + ch.route + '.json', import.meta.url))); const ids = R.stations.map(s => s.id);
    assert.ok(ids.includes(ch.from) && ids.includes(ch.to) && ids.indexOf(ch.from) < ids.indexOf(ch.to), ch.id); assert.ok(trains.find(t => t.id === ch.trainId), ch.trainId);
  }
});

test('8.0 Grand Station: kopstation herkend op de echte routes (uitloopspoor voorbij het station)', async () => {
  const fs = await import('node:fs'); const { Route } = await import('../src/world/routeCore.js'); const { endSide } = await import('../src/stations/landmarks.js');
  for (const [id, st, side] of [['brussel-antwerpen', 'antwerpen-centraal', 1], ['koeln-frankfurt', 'frankfurt-main-hbf', 1], ['oostende-brussel', 'oostende', -1], ['gouvy-liege', 'liege-guillemins', 1], ['brussel-koeln', 'liege-guillemins', 0]]) {
    const R = new Route(JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8'))); const S = R.stations.find(s => s.id === st); assert.ok(S, id + ' ' + st);
    assert.equal(endSide({ ...S, platLen: 300 }, R), side, id + ' ' + st);
  }
});
