// E2E (10.0): lichtkegels van straatlantaarns in mist ('s nachts). Per renderer (webgl2/webgpu) dezelfde vaste camera naast de
// dichtstbijzijnde lantaarn bij Oostende, mist, 23 u. Opnames met lichtkegels aan, uit en weer aan.
// Controle: het lokale contrast van de kegel (helderheid in de geprojecteerde kegelrechthoek min daarbuiten) stijgt met > 1,5 grijswaarde
// t.o.v. 'uit', en dat verschil is > 2 × de drift tussen aan en aan2 (globale belichtingsadaptatie telt zo niet mee); geen fouten.
// Gebruik: node tests/e2e/lightvol100.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, BASE: B0, SECURE_BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
const OUT = path.resolve(process.argv[2] || '.'), WHICH = process.argv[3] || 'beide'; fs.mkdirSync(OUT, { recursive: true });
async function diff(p, a, b, rc) { return p.evaluate(async ([A, B, rc]) => { const L = (s) => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; }); const [ia, ib] = await Promise.all([L(A), L(B)]);
  const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); g.drawImage(ia, 0, 0, 320, 180); const da = g.getImageData(0, 0, 320, 180).data; g.drawImage(ib, 0, 0, 320, 180); const db = g.getImageData(0, 0, 320, 180).data;
  let s = 0, n = 0; const [x0, y0, x1, y1] = rc ? [Math.max(0, Math.floor(rc[0] * 320)), Math.max(0, Math.floor(rc[1] * 180)), Math.min(320, Math.ceil(rc[2] * 320)), Math.min(180, Math.ceil(rc[3] * 180))] : [0, 0, 320, 180];
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) { const i = (y * 320 + x) * 4; s += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); n++; } return n ? s / n / 3 : 0; },
  ['data:image/png;base64,' + fs.readFileSync(a).toString('base64'), 'data:image/png;base64,' + fs.readFileSync(b).toString('base64'), rc || null]); }
// lokaal contrast: gemiddelde helderheid in de kegelrechthoek min die daarbuiten (ongevoelig voor globale belichtingsverschuiving)
async function contrast(p, f, rc) { return p.evaluate(async ([A, rc]) => { const i = await new Promise(r => { const m = new Image(); m.onload = () => r(m); m.src = A; }); const c = document.createElement('canvas'); c.width = 320; c.height = 180; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 320, 180); const d = g.getImageData(0, 0, 320, 180).data;
  let si = 0, ni = 0, so = 0, no = 0; for (let y = 0; y < 180; y++) for (let x = 0; x < 320; x++) { const k = (y * 320 + x) * 4, L = (d[k] + d[k + 1] + d[k + 2]) / 3, inside = x >= rc[0] * 320 && x < rc[2] * 320 && y >= rc[1] * 180 && y < rc[3] * 180; if (inside) { si += L; ni++; } else { so += L; no++; } }
  return si / ni - so / no; }, ['data:image/png;base64,' + fs.readFileSync(f).toString('base64'), rc]); }
(async () => {
  const all = {};
  for (const rnd of WHICH === 'beide' ? ['webgl2', 'webgpu'] : [WHICH]) {
    const BASE = rnd === 'webgpu' ? SECURE_BASE : B0, R = { renderer: rnd }; all[rnd] = R;
    const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(rnd === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: 'high', renderer: rnd, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('page: ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404/.test(m.text())) errs.push('console: ' + m.text().slice(0, 200)); });
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
      await p.evaluate(c => window.__app.start(c), { mode: 'driver', route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', dir: 1, time: 23 * 3600, season: 'autumn', weather: 'fog', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false, world: 'offline' });
      await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 400000, polling: 1000 }); await p.waitForTimeout(10000);
      R.active = await p.evaluate(() => window.__backend?.active);
      await p.waitForFunction(() => { let n = 0; window.__game.scene.traverse(o => { if (o.name === 'lightVolumes') n += o.count; }); return n > 0; }, null, { timeout: 180000, polling: 2000 }).catch(() => {});
      R.pick = await p.evaluate(async () => { const g = window.__game, THREE = await import('three'); g.scene.updateMatrixWorld(true); let best = null, n = 0; const M = new THREE.Matrix4(), v = new THREE.Vector3(), q = new THREE.Quaternion(), sc = new THREE.Vector3();
        g.scene.traverse(o => { if (o.name === 'lightVolumes' && o.isInstancedMesh) { n += o.count; for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); M.decompose(v, q, sc); const d = Math.hypot(v.x - g.camera.position.x, v.z - g.camera.position.z); if (!best || d < best.d) best = { d, x: v.x, y: v.y, z: v.z, q: q.clone() }; } } });
        if (!best) return { volumes: n }; const arm = new THREE.Vector3(1, 0, 0).applyQuaternion(best.q), side = new THREE.Vector3(-arm.z, 0, arm.x); // arm naar de straat; camera opzij, langs de straat
        const lx = best.x + arm.x * 1.15, lz = best.z + arm.z * 1.15, cx = lx + side.x * 16 + arm.x * 3, cz = lz + side.z * 16 + arm.z * 3; g.setCam('free'); g._blend = null;
        const f = g.cam.free, O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; Object.assign(f, { x: cx + O.x, y: best.y + 2.2, z: cz + O.z }); g.cam.yaw = Math.atan2(lz - cz, lx - cx); g.cam.pitch = 0.06; return { volumes: n, dist: Math.round(best.d), lamp: [Math.round(lx), Math.round(lz)], camScene: [Math.round(cx), Math.round(cz)], O: [Math.round(O.x), Math.round(O.z)], f: [Math.round(f.x), Math.round(f.z)] }; });
      await p.waitForTimeout(6000);
      R.proj = await p.evaluate(async () => { const g = window.__game, THREE = await import('three'); g.scene.updateMatrixWorld(true); let best = null; const M = new THREE.Matrix4(), v = new THREE.Vector3();
        g.scene.traverse(o => { if (o.name === 'lightVolumes') for (let i = 0; i < o.count; i++) { o.getMatrixAt(i, M); M.premultiply(o.matrixWorld); v.setFromMatrixPosition(M); const d = v.distanceTo(g.camera.position); if (!best || d < best.d) best = { d, M: M.clone() }; } });
        g.camera.updateMatrixWorld(); let x0 = 1, y0 = 1, x1 = 0, y1 = 0; // schermrechthoek rond de kegel (0..1, y omlaag)
        for (const x of [-1.95, 4.25]) for (const y of [0, 5.9]) for (const z of [-3.1, 3.1]) { const q = new THREE.Vector3(x, y, z).applyMatrix4(best.M).project(g.camera); const sx = (q.x + 1) / 2, sy = (1 - q.y) / 2; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); }
        return { d: Math.round(best.d), rect: [x0, y0, x1, y1].map(t => +Math.min(1, Math.max(0, t)).toFixed(3)), mode: g.camMode }; });
      R.intensity = await p.evaluate(async () => (await import('/src/rendering/lightVolume.js')).LV.i.value);
      const set = (v) => p.evaluate(async (v) => { (await import('/src/core/settings.js')).settings.lightVolumes = v; }, v);
      await p.waitForTimeout(8000); const A = path.join(OUT, `lv_${rnd}_aan.png`), U = path.join(OUT, `lv_${rnd}_uit.png`), A2 = path.join(OUT, `lv_${rnd}_aan2.png`);
      await shot(p, A); await set(false); await p.waitForTimeout(3000); await shot(p, U); await set(true); await p.waitForTimeout(3000); await shot(p, A2);
      R.groups = await p.evaluate(() => { const out = []; window.__game.scene.traverse(o => { if (o.name === 'lightVolumes') { const sib = o.parent.children.filter(c => c.name === 'streetlamps'); out.push({ vol: o.count, sibs: sib.map(c => c.count + ':' + c.visible + ':' + c.material.visible), pv: o.parent.visible }); } }); return out.slice(0, 6); });
      R.diff = await diff(p, A, U, R.proj?.rect); R.drift = await diff(p, A, A2, R.proj?.rect); R.diffAll = await diff(p, A, U); R.driftAll = await diff(p, A, A2);
      if (R.proj?.rect) { const [ca, cu, c2] = [await contrast(p, A, R.proj.rect), await contrast(p, U, R.proj.rect), await contrast(p, A2, R.proj.rect)]; R.contrast = { aan: +ca.toFixed(2), uit: +cu.toFixed(2), aan2: +c2.toFixed(2) }; }
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.errors = errs.slice(0, 5); R.checks = { active: R.active === rnd, volumes: (R.pick?.volumes || 0) > 0, fogIntensity: R.intensity > 0.5, visible: !!R.contrast && R.contrast.aan - R.contrast.uit > 1.5 && R.contrast.aan - R.contrast.uit > 2 * Math.abs(R.contrast.aan - R.contrast.aan2) && R.contrast.aan2 - R.contrast.uit > 1.5, noErrors: !errs.length && !R.fail };
    R.pass = Object.values(R.checks).every(Boolean); console.log(rnd, JSON.stringify(R)); await b.close();
  }
  fs.writeFileSync(path.join(OUT, 'lightvol100.json'), JSON.stringify(all, null, 1)); process.exit(Object.values(all).every(r => r.pass) ? 0 : 1);
})();
