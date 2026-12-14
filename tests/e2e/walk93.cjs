// 9.3 e2e: lopen van het stationsplein van Oostende de echte stad in en terug, met Player.update (botsingen, vloer,
// overgang station ↔ stad zonder teleport). Faalt als de speler vastzit, niet in de stad komt, of niet terug in het station.
// Gebruik: NODE_PATH=... node tests/e2e/walk93.cjs [uitvoermap] [webgl2|webgpu]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE, shot: shot3d } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player?.space, null, { timeout: 600000, polling: 1000 });
  const res = { renderer: RND, steps: [] }; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); }; let fail = 0;
  step('start', await p.evaluate(() => { const g = window.__game, P = g.player; return { space: P.space.kind, st: P.space.sv?.st.id, city: !!g.world.city, views: [...(g.stationViews?.keys() || [])] }; }));
  // doel: een punt op de echte stadsbodem aan de stadskant van het station (weg van het spoor), bereikbaar in rechte lijn
  const plan = await p.evaluate(() => { const g = window.__game, P = g.player, sv = g.stationViews.get('oostende') || [...g.stationViews.values()][0], L = g.world.city; const hn = sv.nodes.entrance || sv.nodes.hall; const hall = sv.toWorld(hn.x, hn.y ?? 0, hn.z); const w0 = sv.toWorld(sv.nodes.plaza.x, 0, sv.nodes.plaza.z); const R = g.route, n = R.nearest(w0.x, w0.z, 6); const f = R.frame(n.s, {}); const side = Math.sign(n.lat) || 1;
    const nx = -f.tz * side, nz = f.tx * side; const out = []; for (const d of [70, 90, 110, 130]) for (const a of [0, 0.3, -0.3, 0.6, -0.6]) { const ux = nx * Math.cos(a) - nz * Math.sin(a), uz = nx * Math.sin(a) + nz * Math.cos(a); out.push({ x: w0.x + ux * d, z: w0.z + uz * d, d, a }); }
    return { from: { x: w0.x, z: w0.z }, hall: { x: hall.x, z: hall.z }, cands: out }; });
  // lopen: richting doel, kleine zijstappen bij blokkade; stappen van 1/30 s via de echte spelerbeweging
  const walkTo = async (tx, tz, maxT, wantKind, stopOnKind = false) => p.evaluate(([tx, tz, maxT, wantKind, stopOnKind]) => { const g = window.__game, P = g.player; const ctx = { portals: g.portals, leave: g.leaveSpace, cityExtra: g.cityStationCollide }; let t = 0, stuck = 0, kinds = [P.space.kind], best = 1e9, side = 1;
    const W = () => P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : { x: P.p.x, y: P.p.y, z: P.p.z };
    while (t < maxT) { const w = W(); const dx = tx - w.x, dz = tz - w.z, d = Math.hypot(dx, dz); best = Math.min(best, d); if ((d < 0.8 || stopOnKind) && (!wantKind || P.space.kind === wantKind)) break;
      let yawW = Math.atan2(dz, dx) + (stuck > 20 ? side * 0.9 : 0); if (stuck > 60) { side = -side; stuck = 0; }
      if (P.space.kind === 'station') { const sv = P.space.sv, c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), ux = Math.cos(yawW), uz = Math.sin(yawW); P.yaw = Math.atan2(ux * s + uz * c, ux * c - uz * s); } else P.yaw = yawW; g.cam.yaw = P.yaw;
      const before = W(); P.update(1 / 30, { fw: 1, st: 0 }, ctx); g.cityStationSwitch(P); t += 1 / 30; const after = W(); if (Math.hypot(after.x - before.x, after.z - before.z) < 0.005) stuck++; else if (stuck < 20) stuck = 0;
      if (P.space.kind !== kinds[kinds.length - 1]) kinds.push(P.space.kind); }
    const w = W(); return { t: +t.toFixed(1), kinds, space: P.space.kind, dist: +Math.hypot(tx - w.x, tz - w.z).toFixed(1), best: +best.toFixed(1), y: +P.p.y.toFixed(2), log: g.spaceLog.slice(-4) }; }, [tx, tz, maxT, wantKind, stopOnKind]);
  // pad door de stad (A* op de echte stadsbodem) en dat pad aflopen met dezelfde spelerbeweging
  const walkPath = async (tx, tz, wantKind, stopOnKind = false) => { const P0 = await p.evaluate(async ([tx, tz]) => { const m = await import('./src/city/cityNav.js'); const g = window.__game, P = g.player; const w = P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : P.p; const r = m.cityPath(g.world.city, w.x, w.z, tx, tz, { margin: 120, block: g.cityStationBlocked }); return r ? { pts: r.pts, len: r.length, n: r.expanded } : null; }, [tx, tz]);
    if (!P0) return { space: '?', dist: 1e9, kinds: [], noPath: true }; let last = null; for (let i = 1; i < P0.pts.length; i++) { last = await walkTo(P0.pts[i][0], P0.pts[i][1], Math.max(40, Math.hypot(P0.pts[i][0] - P0.pts[i - 1][0], P0.pts[i][1] - P0.pts[i - 1][1]) / 0.8 + 15), i === P0.pts.length - 1 ? wantKind : null, stopOnKind); if (stopOnKind && wantKind && last.space === wantKind) break; }
    return { ...last, path: { punten: P0.pts.length, lengte: Math.round(P0.len), A: P0.n } }; };
  // kies het eerste doel met stadsbodem
  const target = await p.evaluate(async (cands) => { const m = await import('./src/city/cityWalk.js'); const L = window.__game.world.city; for (const c of cands) { const f = m.cityFloor(L, c.x, c.z); if (f != null) return { ...c, y: f }; } return null; }, plan.cands);
  step('doel', target); if (!target) { fail++; }
  if (target) {
    // 1. stad (plein) → station: recht naar de stationsingang; de stationsruimte moet het overnemen (muren, perrons)
    const inn = await walkTo(plan.hall.x, plan.hall.z, 120, 'station', true); step('plein → stationsingang', inn); if (inn.space !== 'station') fail++;
    // 2. station → plein via de stationsnavigatie (trappen/hellingen), daarna de echte straat op tot het doel
    const nav = await p.evaluate(() => { const g = window.__game, P = g.player; if (P.space.kind !== 'station') return null; const sv = P.space.sv, n = sv.nodes.plaza; const path = g.pathTo(q => Math.hypot(q.x - n.x, q.z - n.z) < 3 && Math.abs(q.y - n.y) < 0.6, { max: 120000 }); return path ? path.map(q => { const w = sv.toWorld(q.x, q.y, q.z); return [w.x, w.z]; }) : null; });
    step('route naar het plein', { punten: nav ? nav.length : 0 }); if (!nav) fail++;
    if (nav) for (let i = 1; i < nav.length; i += 3) { const r = await walkTo(nav[i][0], nav[i][1], 30, 'city', true); if (r.space === 'city') break; }
    const out = await walkTo(target.x, target.z, 150, 'city'); step('naar de stad', out); if (out.space !== 'city' || out.dist > 3 || !out.kinds.includes('city')) fail++;
    await p.evaluate(() => { const g = window.__game; g.setCam('fp'); }); await p.waitForTimeout(3000);
    await p.waitForFunction(() => { const i = window.__game.world.city.info(); return i.queue === 0; }, null, { timeout: 600000, polling: 2000 }).catch(() => {});
    await p.evaluate(() => { const g = window.__game, P = g.player; P.yaw += Math.PI; g.cam.yaw = P.yaw; }); await p.waitForTimeout(3000);
    await p.screenshot({ path: path.join(OUT, `walk93_stad_${RND}.png`), timeout: 300000 }); if (RND === 'webgpu') await shot3d(p, path.join(OUT, `walk93_stad_${RND}_3d.png`));
    // winkel: dichtstbijzijnde vastgelegde winkelingang, erheen lopen, E (game.interact), eerste artikel kopen, saldo moet dalen
    const shopT = await p.evaluate(async () => { const m = await import('./src/gameplay/cityInteract.js'); const g = window.__game, P = g.player, L = g.world.city; let best = null, bd = 1e9;
      for (const city of L.cities) for (const c of city.cellsAround(P.p.x, P.p.z, 2)) for (const b of c.b) for (const e of b.entr || []) { if (!m.CITY_SHOP_TYPE[e.kind] || !/bakery|cafe|grocery|shop|fashion|pharmacy|electronics/.test(e.kind)) continue; const d = Math.hypot(e.x - P.p.x, e.z - P.p.z); if (d < bd && m.entrySpot(L, e)) { bd = d; const w = m.entrySpot(L, e); best = { ...e, x: w.x, z: w.z, d } } }
      return best; });
    step('winkel gevonden', shopT); if (!shopT) fail++;
    if (shopT) { const w = await walkPath(shopT.x, shopT.z, 'city'); step('naar de winkel', w); if (!(w.dist <= 1.2)) fail++;
      const r = await p.evaluate(() => { const g = window.__game; localStorage.removeItem('rw.wallet'); const before = JSON.parse(localStorage.getItem('rw.wallet') || '{"eur":50}').eur; g.interact(); const m = document.querySelector('#modal'); return { open: !m.hidden, title: m.querySelector('h3')?.textContent, before, buttons: [...m.querySelectorAll('.answer')].map(b => [b.textContent, b.disabled]) }; });
      step('winkelmenu', r); if (!r.open) fail++;
      await p.screenshot({ path: path.join(OUT, `walk93_winkel_${RND}.png`), timeout: 300000 });
      const k = await p.evaluate(() => { const b = [...document.querySelectorAll('#modal .answer')].find(x => !x.disabled); if (!b) return { bought: false }; const name = b.textContent; b.click(); const w = JSON.parse(localStorage.getItem('rw.wallet') || 'null'); return { bought: true, name, eur: w?.eur, last: w?.items?.slice(-1)[0] }; });
      step('aankoop', k); if (!k.bought || !(k.eur < 50)) fail++;
      await p.evaluate(() => window.__app?.ui?.closeModal?.()); }
    await walkPath(plan.from.x, plan.from.z, 'city'); const back = await walkTo(plan.hall.x, plan.hall.z, 150, 'station', true); step('terug naar het station', back); if (back.space !== 'station') fail++;
  }
  { const be = await p.evaluate(() => window.__game?.r?.backend || null); step('renderer actief', be); if (be !== RND) fail++; }
  step('fouten', errs.slice(0, 5)); if (errs.length) fail++;
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `walk93_${RND}.json`), JSON.stringify(res, null, 1));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();
