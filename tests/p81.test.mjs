// 8.1 Stability & Accessibility: tunnelverlichting (geen witte overgang), centrale loop-engine van stations,
// bereikbaarheid (plein → hal → onderdoorgang → perron) zonder teleport, navigatie, vloeiende beweging en noodknop.
import test from 'node:test'; import assert from 'node:assert/strict';
import { tunnelBlend, TUNNEL_FOG } from '../src/world/tunnelLight.js';
import { checkStation, buildStation } from '../tools/stationcheck.mjs';
import { pathToPlatform } from '../src/stations/nav.js';
import { Player, WALK } from '../src/passengers/player.js';

test('8.1 tunnel: donkere mist en vloeiende overgang zonder sprongen', () => {
  assert.ok(TUNNEL_FOG.r + TUNNEL_FOG.g + TUNNEL_FOG.b < 0.2, 'tunnelmist moet donker zijn (geen wit scherm)');
  let v = 0; const dt = 1 / 60; let maxStep = 0;
  for (let i = 0; i < 240; i++) { const n = tunnelBlend(v, i < 120 ? 0.9 : 0, dt); maxStep = Math.max(maxStep, Math.abs(n - v)); v = n; }
  assert.ok(maxStep < 0.05, 'overgang per frame klein: ' + maxStep); assert.ok(v < 0.01, 'dooft uit na de tunnel');
  assert.equal(tunnelBlend(0.2, 0.7, 0), 0.7, 'dt=0 (pauze/teleport) springt direct naar het doel');
});

for (const [r, s] of [['oostende-brussel', 'brugge'], ['brussel-antwerpen', 'brussel-zuid'], ['hamburg-hannover', 'hamburg-hbf'], ['koeln-frankfurt', 'frankfurt-main-hbf']]) {
  test(`8.1 bereikbaarheid ${s}: plein, hal, onderdoorgang en elk perron te voet`, () => {
    const res = checkStation(r, s); assert.ok(res.ok, `${s} onbereikbaar: ${res.fail?.join(', ')}`);
  });
}

test('8.1 stations: perronrandblokken sluiten de onderdoorgang niet af; trapgaten zijn uitgespaard', () => {
  const sv = buildStation('oostende-brussel', 'brugge');
  for (const b of sv.blocks) if (b.tag?.startsWith('edge:')) assert.ok(b.y0 > 0, 'randblok reikt tot ' + b.y0);
  assert.ok(sv.floors.some(f => f.cuts?.length), 'minstens één vloer met trapgat');
});

test('8.1 navigatie: route van het plein naar elk perron daalt via de trap en eindigt op perronhoogte', () => {
  const sv = buildStation('oostende-brussel', 'brugge');
  for (const pl of sv.st.platforms) { const p = pathToPlatform(sv, sv.nodes.plaza, pl); assert.ok(p && p.length >= 3, 'geen pad naar ' + pl.id);
    const end = p[p.length - 1], zc = (pl.lat0 + pl.lat1) / 2; assert.ok(Math.abs(end.z - zc) < 5 && end.y > 0.4, 'einde ' + JSON.stringify(end));
    assert.ok(Math.min(...p.map(q => q.y)) < -2, 'pad gaat door de onderdoorgang'); }
});

test('8.1 speler: optrekken/uitlopen, geen stap hoger dan STEP, niet van het perron vallen, noodknop', () => {
  const sv = buildStation('oostende-brussel', 'brugge'); const pl = sv.st.platforms[0]; const zc = (pl.lat0 + pl.lat1) / 2;
  const P = new Player(); P.enterStation(sv, 0, 0.76, zc, Math.PI / 2); P.yaw = 0;
  P.update(0.05, { fw: 1, st: 0 }, null); assert.ok(P.speed > 0 && P.speed < 1.45 * 0.6, 'geleidelijk optrekken: ' + P.speed);
  for (let i = 0; i < 40; i++) P.update(0.05, { fw: 1, st: 0 }, null); assert.ok(Math.abs(P.speed - 1.45) < 0.05, 'kruissnelheid ' + P.speed);
  P.update(0.05, { fw: 0, st: 0 }, null); assert.ok(P.speed > 0.3, 'loopt natuurlijk uit'); for (let i = 0; i < 30; i++) P.update(0.05, { fw: 0, st: 0 }, null); assert.equal(P.speed, 0);
  // naar de perronrand lopen: nooit op het spoor (y blijft perronhoogte)
  const edge = Math.abs(pl.lat0 - zc) < Math.abs(pl.lat1 - zc) ? -1 : 1; P.yaw = Math.PI / 2 * (zc > 0 ? -1 : 1);
  for (let i = 0; i < 200; i++) P.update(0.05, { fw: 1, st: 0 }, null); assert.ok(P.p.y > 0.6, 'van het perron gevallen: y=' + P.p.y);
  assert.ok(WALK.STEP <= 0.5 && WALK.DROP < 0.7 && WALK.RAD < 0.35);
  const good = { ...P.p }; P.p.x = 9999; assert.ok(P.recover(), 'noodknop'); assert.ok(Math.abs(P.p.x - good.x) < 3, 'terug naar laatste geldige plek');
});

// ---- 8.1 treininterieurs: elk rijtuigtype van begin tot einde (of tot de cabine) te belopen; dubbeldekstrap op en af ----
test('8.1 interieurs: gangpad van alle rijtuigtypes begaanbaar; dubbeldeks trap op én af', async () => {
  globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: () => () => ({}) }), width: 0, height: 0, style: {} }) };
  const fs = await import('node:fs'); const { carTemplate } = await import('../src/trains/builder.js'); const { buildInterior } = await import('../src/trains/interior.js');
  const TR = JSON.parse(fs.readFileSync('data/trains.json', 'utf8')); const seen = new Set(), bad = []; let n = 0, dosto = null;
  for (const tr of TR.trains) { tr.carLengths = TR.carLengths; (tr.formation || []).forEach((code, i) => { const key = code + '|' + (i === 0); if (seen.has(key)) return; seen.add(key);
    let T; try { T = carTemplate(code, tr); } catch { return; } if (!T.interior) return; const I = buildInterior(T, tr, i); n++; if (I.decks.length > 1 && !dosto && I.floors.some(f => f.ramp)) dosto = I;
    for (const [di, d] of I.decks.entries()) { const fl = I.floors.filter(f => !f.ramp && Math.abs(f.y - d.y) < 0.05); const xa = Math.min(...fl.map(f => f.x0)), xb = Math.max(...fl.map(f => f.x1));
      const xe = I.isLead && I.cabX != null ? Math.min(xb, I.cabX) : xb; const need = di === 1 ? 3 : 0.9; let ok = false;
      for (const z of [0, 0.1, -0.1, 0.2, -0.2, 0.4, -0.4, 0.6, -0.6, 0.8, -0.8]) { const P = new Player(); P.enterCar({ cars: [{}] }, 0, I, xa + 0.5, d.y, z, 0); if (P.floorAt(P.p.x, z, d.y) == null) continue;
        let t = 0; while (P.p.x < xe - need + 0.05 && t < 60) { P.yaw = Math.atan2(z - P.p.z, 1); P.update(1 / 30, { fw: 1, st: 0 }, null); t += 1 / 30; } if (P.p.x >= xe - need) { ok = true; break; } }
      if (!ok) bad.push(`${tr.id}/${code}/dek${di}`); } }); }
  assert.ok(n > 50, 'rijtuigtypes getest: ' + n); assert.deepEqual(bad, [], 'onbegaanbaar: ' + bad.join(', '));
  // dubbeldeks: portaal → trap op → bovendek → terug naar beneden
  const I = dosto; const P = new Player(); const ramp = I.floors.find(f => f.ramp && f.ramp.a > 0); const zc = (ramp.z0 + ramp.z1) / 2, vx = ramp.ramp.a + 1.0;
  P.enterCar({ cars: [{}] }, 0, I, vx, I.decks[0].y, -0.1, 0);
  const walk = (x, z) => { let t = 0; while (Math.hypot(x - P.p.x, z - P.p.z) > 0.2 && t < 30) { P.yaw = Math.atan2(z - P.p.z, x - P.p.x); P.update(1 / 30, { fw: 1, st: 0 }, null); t += 1 / 30; } return t < 30; };
  assert.ok(walk(vx, zc) && walk(ramp.ramp.b + 0.25, zc) && walk(ramp.ramp.b + 0.25, 0) && walk(-2, 0)); assert.ok(Math.abs(P.p.y - I.decks[1].y) < 0.05, 'bovendek: y=' + P.p.y);
  assert.ok(walk(ramp.ramp.b + 0.25, 0) && walk(ramp.ramp.b + 0.25, zc) && walk(vx, zc)); assert.ok(Math.abs(P.p.y - I.decks[0].y) < 0.05, 'terug beneden: y=' + P.p.y);
});
