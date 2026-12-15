// 9.6.2 e2e: Dynamic Train Displays + Intelligent Station Displays in het echte spel (Oostende, NMBS M7, AI-verkeer aan).
// Opnamen: frontdisplay, zijdisplay, binnenscherm, perronscherm en halbord (3D), plus de echte canvassen van de borden.
// Gebruik: NODE_PATH=... node tests/e2e/displays962.cjs <uitmap> [uur] [label] [route] [trein] [van]
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const { serve, BASE, shotChecked } = require('./serve.cjs');
const OUT = process.argv[2] || '.', HOUR = +(process.argv[3] || 14), LABEL = process.argv[4] || '962', ROUTE = process.argv[5] || 'oostende-brussel', TRAIN = process.argv[6] || 'nmbs_m7', FROM = process.argv[7] || 'oostende';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'high', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true, hud: 'minimal' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1/.test(m.text())) errs.push(m.text().slice(0, 300)); });
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: ROUTE, trainId: TRAIN, from: FROM, dir: 1, time: HOUR * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, sandbox: true });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 600000, polling: 1000 }); await p.waitForTimeout(6000);
  await p.addStyleTag({ content: '#ui { visibility: hidden !important; }' });
  const res = { label: LABEL, hour: HOUR, route: ROUTE, train: TRAIN, shots: {}, steps: [] }; let fail = 0; const step = (k, v) => { res.steps.push([k, v]); console.log(k, JSON.stringify(v)); };
  const shoot = async (name) => { const f = path.join(OUT, `disp_${LABEL}_${name}.png`); const s = await shotChecked(p, f); res.shots[name] = { file: path.basename(f), black: s.black }; if (s.black) fail++; console.log('opname', name, s.black ? 'ZWART' : 'ok'); };
  const camAt = async (pw, lw, wait = 4000) => { await p.evaluate(([pw, lw]) => { const g = window.__game; g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = { x: lw.x - pw.x, y: lw.y - pw.y, z: lw.z - pw.z }, n = Math.hypot(d.x, d.y, d.z); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y / n); }, [pw, lw]); await p.waitForTimeout(wait); };
  // trein: inhoud van de displays (uit de spelstatus) + 3D-opnamen
  const tr = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); g.ensureInteriors(v); v.dispForce = true; return { style: v.style?.id, content: v.lastContent, fronts: v.cars.reduce((n, c) => n + c.g.children.filter(o => o.userData?.frontDisp).length + (c.g.getObjectByProperty ? 0 : 0), 0), screens: v.cars.filter(c => c.I?.screen).length }; });
  step('trein', tr); if (!tr.content || !tr.style) fail++;
  const carPt = (ci, lx, ly, lz) => p.evaluate(([ci, lx, ly, lz]) => { const g = window.__game, v = g.views.get(g.playerTrain.id), c = v.cars[ci], T = c.T, V = c.g.position.constructor; const X = (typeof lx === 'string' ? T.L / 2 + +lx : lx) * (c.flip ? -1 : 1); const w = c.g.localToWorld(new V(X, ly, lz)); return { x: w.x, y: w.y, z: w.z }; }, [ci, lx, ly, lz]);
  const fd = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); let o = null; v.cars[0].g.traverse(x => { if (!o && x.userData?.frontDisp) o = x; }); if (!o) return null; const V = o.position.constructor, w = o.getWorldPosition(new V()), n = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new o.quaternion.constructor())); return { x: w.x, y: w.y, z: w.z, nx: n.x, ny: n.y, nz: n.z }; });
  step('frontdisplay', fd); if (!fd) fail++;
  if (fd) { await camAt({ x: fd.x + fd.nx * 4 + 0.8, y: fd.y - 0.2, z: fd.z + fd.nz * 4 }, fd, 6000); await shoot('front'); }
  const sd = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); let o = null, n = 0; for (const c of v.cars) c.g.traverse(x => { if (x.isMesh && x.material === v.dispMat) { n++; if (!o) o = x; } }); if (!o) return { n }; const V = o.position.constructor, w = o.getWorldPosition(new V()), d = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new o.quaternion.constructor())); return { n, x: w.x, y: w.y, z: w.z, nx: d.x, nz: d.z }; });
  step('zijdisplays', sd); if (!sd.n) fail++;
  if (sd.x != null) { await camAt({ x: sd.x + sd.nx * 3.5, y: sd.y - 0.6, z: sd.z + sd.nz * 3.5 }, sd); await shoot('zijkant'); }
  const inside = await p.evaluate(() => { const g = window.__game, v = g.views.get(g.playerTrain.id); const ci = v.cars.findIndex(c => c.I?.screen); if (ci < 0) return null; const c = v.cars[ci], I = c.I; g.driverAction && g.driverAction('walk'); g.player.enterCar(v, ci, I, 0, I.decks ? I.decks[0].y : 0, 0, 0); g.setCam('fp'); g.updateInsideVisibility && g.updateInsideVisibility(); const s = I.screen.mesh || null; return { ci, hasMesh: !!s }; });
  step('binnen', inside);
  if (inside) { await p.evaluate(() => { const g = window.__game, P = g.player, I = P.space.I, m = I.screen.mesh; if (m) { const V = m.position.constructor, w = m.getWorldPosition(new V()); const loc = P.space.view.cars[P.space.ci].g.worldToLocal(w.clone()); P.enterCar(P.space.view, P.space.ci, I, loc.x + (loc.x > 0 ? -4 : 4) * (P.space.view.cars[P.space.ci].flip ? -1 : 1), P.p.y, 0, loc.x > 0 ? 0 : Math.PI); } g.cam.yaw = P.yaw; g.cam.pitch = 0.12; }); await p.waitForTimeout(3500); await shoot('binnen'); }
  // stationsborden
  const st = await p.evaluate(() => { const g = window.__game; const out = []; for (const sv of g.stationViews.values()) out.push({ st: sv.st.id, name: sv.st.name, cc: sv.st.cc, n: (sv.displays || []).length, kinds: [...new Set((sv.displays || []).map(d => d.kind))] }); return out; });
  step('stations', st);
  const canv = await p.evaluate(() => { const g = window.__game, out = []; for (const sv of g.stationViews.values()) for (const d of sv.displays || []) { if (out.filter(o => o.st === sv.st.id && o.kind === d.kind).length >= (d.kind === 'dsa' ? 3 : 1)) continue; out.push({ st: sv.st.id, kind: d.kind, tr: d.tr?.no, url: d.cv.toDataURL('image/png') }); } return out; });
  for (const c of canv) { const f = path.join(OUT, `disp_${LABEL}_canvas_${c.st}_${c.kind}${c.tr ? '_' + c.tr : ''}.png`); fs.writeFileSync(f, Buffer.from(c.url.split(',')[1], 'base64')); }
  step('bordcanvassen', canv.map(c => `${c.st}/${c.kind}${c.tr ? '/' + c.tr : ''}`));
  const deps = await p.evaluate((from) => window.__game.departures(from, 7200, 12).map(d => ({ t: d.time, train: d.train, dest: d.dest, tr: d.track, via: d.via, arriving: d.arriving, boarding: d.boarding, delay: Math.round(d.delay) })), FROM);
  step('vertrekken', deps.slice(0, 8)); if (!deps.length) fail++;
  for (const kind of ['dsa', 'board', 'arrivals']) {
    const m = await p.evaluate(([kind, from]) => { const g = window.__game, sv = g.stationViews.get(from) || [...g.stationViews.values()][0]; const d = (sv.displays || []).find(x => x.kind === kind && x.mesh); if (!d) return null; let o = d.mesh; if (o.isGroup) o = o.children.find(c => c.isMesh && c.material?.map) || o; const V = o.position.constructor, w = o.getWorldPosition(new V()), n = new V(0, 0, 1).applyQuaternion(o.getWorldQuaternion(new o.quaternion.constructor())); let cam = null; if (kind !== 'dsa' && sv.concourse) { const lp = o.position; const c = sv.group.localToWorld(new V(sv.concourse.x(-7), lp.y - 3.3, lp.z)); cam = { x: c.x, y: c.y, z: c.z }; } return { x: w.x, y: w.y, z: w.z, nx: n.x, nz: n.z, cam }; }, [kind, FROM]);
    step('3d ' + kind, m); if (m) { const D = kind === 'dsa' ? 5 : 8; await camAt(m.cam || { x: m.x + m.nx * D, y: m.y - 1.2, z: m.z + m.nz * D }, m, 5000); await shoot(kind); }
  }
  step('fouten', errs.slice(0, 5)); if (errs.length) fail++;
  res.pass = !fail; console.log(res.pass ? 'ALLES GESLAAGD' : 'MISLUKT (' + fail + ')'); fs.writeFileSync(path.join(OUT, `disp_${LABEL}.json`), JSON.stringify(res, null, 1));
  await b.close(); process.exit(res.pass ? 0 : 1);
})();
