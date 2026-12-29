// 9.3 e2e: verplichte open-wereldscenario's in Oostende, met echte spelerbeweging (geen teleport) en echte UI-klikken:
//  1. RailPhone: vergrendelscherm, ontgrendelen, 12 apps   2. woning huren (spelgeld)   3. start vóór de eigen voordeur
//  4. te voet van de woning naar station Oostende (A*-pad over de stadsbodem, stad → station)
//  5. ticket Oostende → Brugge kopen in RailPhone (saldo daalt, ticket geldig)   6. hotel boeken, naar de hoteldeur lopen, inchecken (E)
//  7. slapen tot 07:00 (tijdversnelling, simulatie)   8. opslaan + herstellen (plek, saldo, boekingen)   9. Live-modus: slapen geweigerd
// Faalt als de speler vastzit, een stap niet werkelijk gebeurt of er JS-fouten zijn.
// Gebruik: NODE_PATH=... node tests/e2e/life93.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const { shotChecked } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
const START = { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, world: 'sim' };
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })); }, RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1|ERR_|Failed to load resource/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  const res = { renderer: RND, steps: [] }; let fail = 0; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK  ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; return v; };
  const start = async (cfg) => { await p.evaluate(c => window.__app.start(c), cfg); await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player?.space && window.__game.world?.city, null, { timeout: 600000, polling: 1000 }); };
  const shot = async (n) => { try { const r = await shotChecked(p, path.join(OUT, `life93_${n}_${RND}.png`)); if (r.black) step('beeld niet zwart: ' + n, r, false); return r; } catch (e) { console.log('screenshot', e.message); } };
  const walkTo = (tx, tz, maxT, want, stopOnKind) => p.evaluate(([tx, tz, maxT, want, stopOnKind]) => { const g = window.__game, P = g.player; const ctx = { portals: g.portals, leave: g.leaveSpace, cityExtra: g.cityStationCollide }; let t = 0, stuck = 0, side = 1, kinds = [P.space.kind];
    const W = () => P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : { x: P.p.x, y: P.p.y, z: P.p.z };
    while (t < maxT) { const w = W(), dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz); if ((d < 0.8 || stopOnKind) && (!want || P.space.kind === want)) break; let yw = Math.atan2(dz, dx) + (stuck > 20 ? side * 0.9 : 0); if (stuck > 60) { side = -side; stuck = 0; }
      if (P.space.kind === 'station') { const sv = P.space.sv, c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), ux = Math.cos(yw), uz = Math.sin(yw); P.yaw = Math.atan2(ux * s + uz * c, ux * c - uz * s); } else P.yaw = yw; g.cam.yaw = P.yaw;
      const a = W(); P.update(1 / 30, { fw: 1, st: 0 }, ctx); g.cityStationSwitch(P); t += 1 / 30; const q = W(); if (Math.hypot(q.x - a.x, q.z - a.z) < 0.005) stuck++; else if (stuck < 20) stuck = 0; if (P.space.kind !== kinds[kinds.length - 1]) kinds.push(P.space.kind); }
    const w = W(); return { t: +t.toFixed(1), space: P.space.kind, kinds, dist: +Math.hypot(tx - w.x, tz - w.z).toFixed(1) }; }, [tx, tz, maxT, want, stopOnKind]);
  const walkPath = async (tx, tz, want, stopOnKind) => { const P0 = await p.evaluate(async ([tx, tz]) => { const m = await import('./src/city/cityNav.js'); const g = window.__game, P = g.player; const w = P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : P.p; const r = m.cityPath(g.world.city, w.x, w.z, tx, tz, { margin: 150, max: 250000, block: g.cityStationBlocked }); return r ? { pts: r.pts, len: Math.round(r.length) } : null; }, [tx, tz]);
    if (!P0) return { noPath: true, dist: 1e9 }; let last = null; let walked = 0; for (let i = 1; i < P0.pts.length; i++) { last = await walkTo(P0.pts[i][0], P0.pts[i][1], Math.max(60, Math.hypot(P0.pts[i][0] - P0.pts[i - 1][0], P0.pts[i][1] - P0.pts[i - 1][1]) / 0.8 + 15), i === P0.pts.length - 1 ? want : null, stopOnKind); walked += last.t; if (stopOnKind && want && last.space === want) break; } return { ...last, pathLen: P0.len, points: P0.pts.length, tWalk: +walked.toFixed(1) }; };
  const bal = () => p.evaluate(async () => (await import('./src/gameplay/economy.js')).balance());

  await start(START); step('start', await p.evaluate(() => ({ space: window.__game.player.space.kind, city: !!window.__game.world.city })));
  // 1. RailPhone
  const ph = await p.evaluate(() => { const ui = window.__app.ui; ui.phone(); const el = document.getElementById('phone'); const locked = !!el.querySelector('.rpLock'); el.querySelector('[data-rp="unlock"]').click(); return { locked, apps: [...el.querySelectorAll('.rpApp')].map(a => a.textContent.trim()) }; });
  // 10.1: de RailPhone kreeg in 9.3+/9.7 extra apps (Tram & metro, Dienstrooster, Bedrijf, Ik, Agenda, Reishistoriek, Statistieken) → 19.
  // Strenger dan vroeger: alle 12 oorspronkelijke 9.3-apps moeten aanwezig zijn én het totaal moet exact 19 zijn.
  const APPS93 = ['Kaart', 'Vervoer', 'Tickets', 'Weer', 'Bank', 'Camera', 'Galerij', 'Hotels', 'Woningen', 'Jobs', 'Berichten', 'Instellingen'];
  step('RailPhone vergrendeld → ontgrendeld, apps', ph, ph.locked && ph.apps.length === 19 && APPS93.every(a => ph.apps.some(x => x.endsWith(a)))); await shot('1_phone');
  // 2. woning huren
  const b0 = await bal(); const home = await p.evaluate(() => { const el = document.getElementById('phone'); el.querySelector('[data-app="homes"]').click(); const btn = el.querySelector('[data-rp="rent"]'); if (!btn) return { none: true, html: el.innerText.slice(0, 200) }; btn.click(); return JSON.parse(localStorage.getItem('rw.housing') || '{}').home || null; });
  const b1 = await bal(); step('woning gehuurd (spelgeld)', { home, voor: b0, na: b1 }, !!home?.door && b1 < b0); await shot('2_woning');
  await p.evaluate(() => { document.getElementById('phone').hidden = true; });
  // 3. start vóór de eigen voordeur (nieuwe sessie)
  await start({ ...START, startAt: 'home' }); await p.waitForFunction(() => window.__game._homeStart, null, { timeout: 300000, polling: 500 });
  const atHome = await p.evaluate(() => { const g = window.__game, P = g.player, h = JSON.parse(localStorage.getItem('rw.housing')).home; return { r: g._homeStart, space: P.space.kind, d: +Math.hypot(P.p.x - h.door.x, P.p.z - h.door.z).toFixed(2) }; });
  step('start aan de voordeur', atHome, atHome.r === true && atHome.space === 'city' && atHome.d < 1.5); await p.evaluate(() => window.__game.setCam('tp')); await p.waitForTimeout(4000); await shot('3_thuis_tp');
  // 4. te voet naar station Oostende
  const plaza = await p.evaluate(() => { const sv = window.__game.stationViews.get('oostende'), n = sv.nodes.plaza, e = sv.nodes.entrance || sv.nodes.hall; const a = sv.toWorld(n.x, n.y, n.z), b = sv.toWorld(e.x, e.y, e.z); return { x: a.x, z: a.z, ex: b.x, ez: b.z }; });
  const w1 = await walkPath(plaza.x, plaza.z, 'city'); const w2 = await walkTo(plaza.ex, plaza.ez, 90, 'station', true);
  step('woning → station Oostende te voet', { pad: w1, ingang: w2 }, !w1.noPath && w2.space === 'station'); await p.evaluate(() => window.__game.setCam('fp')); await p.waitForTimeout(3000); await shot('4_station');
  // 5. ticket via RailPhone
  const b2 = await bal(); const tk = await p.evaluate(() => { const ui = window.__app.ui, g = window.__game; ui.rp.locked = false; ui.phone('plan'); document.getElementById('pFrom').value = 'oostende'; const to = [...document.getElementById('pTo').options].find(o => /brugge/i.test(o.value + o.text)); if (!to) return { noBrugge: true }; document.getElementById('pTo').value = to.value; document.getElementById('pSearch').click(); const b = document.querySelector('#pRes button'); if (!b) return { noConn: true, txt: document.getElementById('pRes').innerText }; b.click(); return { tickets: g.tickets.map(t => [t.fromName, t.toName, t.price, t.valid]) }; });
  const b3 = await bal(); step('RailPhone-ticket Oostende → Brugge', { tk, voor: b2, na: b3 }, tk.tickets?.length === 1 && b3 < b2); await shot('5_ticket'); await p.evaluate(() => { document.getElementById('phone').hidden = true; });
  // 6. hotel boeken, ernaartoe lopen, inchecken
  const hb = await p.evaluate(() => { const ui = window.__app.ui; ui.phone('hotels'); const btn = document.querySelector('#phone [data-rp="book"]'); if (!btn) return null; btn.click(); return JSON.parse(localStorage.getItem('rw.housing')).hotel; });
  step('hotel geboekt', hb, !!hb?.door); await shot('6_hotel_app'); await p.evaluate(() => { document.getElementById('phone').hidden = true; });
  if (hb?.door) {
    const wOut = await walkTo(plaza.x, plaza.z, 90, 'city', true); const wh = await walkPath(hb.door.x, hb.door.z, 'city'); step('naar het hotel', { uit: wOut, pad: wh }, wh.dist <= 1.2);
    const ci = await p.evaluate(() => { const g = window.__game; g.interact(); const h = JSON.parse(localStorage.getItem('rw.housing')).hotel; return { inn: h.inn, name: h.name }; }); step('ingecheckt aan de hoteldeur (E)', ci, ci.inn === true);
    await p.evaluate(() => window.__game.setCam('tp')); await p.waitForTimeout(3000); await shot('7_hotel_deur');
    // 7. slapen
    const t0 = await p.evaluate(() => window.__game.time); const sl = await p.evaluate(() => window.__game.sleepAt('hotel')); step('slapen gestart', sl, sl.ok);
    if (sl.ok) { await p.waitForFunction(() => !window.__game.citySleep, null, { timeout: 900000, polling: 1000 }).catch(() => {}); await p.waitForTimeout(4000); const t1 = await p.evaluate(() => ({ t: window.__game.time, sleep: !!window.__game.citySleep, scale: window.__game.timeScale, dagen: window.__game.daysPassed || 0, treinen: window.__game.traffic.trains.length, space: window.__game.player.space?.kind })); const hh = ((t1.t % 86400) / 3600); step('wakker om 07:00 (nieuwe dag, treinen rijden)', { voor: t0, na: t1, uur: +hh.toFixed(2) }, !t1.sleep && t1.dagen >= 1 && hh >= 7 && hh < 7.6 && t1.scale < 10 && t1.treinen > 0 && t1.space === 'city'); }
  }
  // 8. opslaan en herstellen
  const before = await p.evaluate(async () => { const g = window.__game; window.__app.saveTo('t93', true); return { kind: g.player.space.kind, x: g.player.p.x, z: g.player.p.z, eur: (await import('./src/gameplay/economy.js')).balance(), hotel: JSON.parse(localStorage.getItem('rw.housing')).hotel?.inn }; });
  await p.evaluate(() => { localStorage.setItem('rw.wallet', JSON.stringify({ eur: 1, items: [], tx: [], g93: 1 })); window.__app.loadSave('t93'); }); await p.waitForTimeout(2000);
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game._posRestored, null, { timeout: 600000, polling: 1000 });
  const after = await p.evaluate(async () => { const g = window.__game; return { r: g._posRestored, kind: g.player.space.kind, x: g.player.p.x, z: g.player.p.z, eur: (await import('./src/gameplay/economy.js')).balance(), hotel: JSON.parse(localStorage.getItem('rw.housing')).hotel?.inn }; });
  step('opslaan + herstellen', { before, after }, after.kind === before.kind && Math.hypot(after.x - before.x, after.z - before.z) < 1 && Math.abs(after.eur - before.eur) < 0.01 && after.hotel === before.hotel);
  // 9. Live-modus: geen tijdversnelling door slapen
  await start({ ...START, world: 'live' }); const lv = await p.evaluate(async () => { const g = window.__game, H = await import('./src/gameplay/housing.js'); return { mode: g.worldMode, plan: H.sleepPlan(g, 'home') }; }); step('Live-modus: slapen geweigerd', lv, lv.mode === 'live' && lv.plan.why === 'live');
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be, be === RND); }
  step('JS-fouten', errs.slice(0, 6), errs.length === 0);
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `life93_${RND}.json`), JSON.stringify(res, null, 1)); await b.close(); process.exit(res.pass ? 0 : 1);
})();
