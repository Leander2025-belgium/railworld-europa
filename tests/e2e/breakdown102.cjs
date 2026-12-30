// 10.2: waar komt de renderbelasting vandaan? Per groep in de scène (2 niveaus diep, alleen groepen met ≥ 2 % van het
// totaal) wordt de groep verborgen, één volledig beeld gerenderd (alle passes, ook schaduwkaarten) en het verschil in
// tekenaanroepen/driehoeken genoteerd. Daarnaast: totaal met en zonder schaduwkaarten. Alleen WebGL2 (renderer.info per beeld).
// Gebruik: node tests/e2e/breakdown102.cjs <game-map> <uitvoer.json> <route> <trein> <van> <camera> <profiel>
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs');
const [ROOT, OUT, route, train, from, cam, prof] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), ...process.argv.slice(4)];
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: prof, renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false });
  const p = await ctx.newPage(); await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: true, events: false, seed: 7 });
  await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 500 });
  await p.evaluate(c => window.__game.setCam(c), cam); await p.waitForTimeout(10000);
  const res = await p.evaluate(async () => {
    const g = window.__game, R = g.r, r = R.renderer, inf = r.info, sc = g.scene; g.paused = true;
    const frame = () => new Promise(f => { const o = R.render; let got = null; R.render = function (...a) { inf.autoReset = false; inf.reset(); const x = o.apply(this, a); got = { calls: inf.render.calls, tris: inf.render.triangles }; R.render = o; return x; }; const k = () => got ? f(got) : requestAnimationFrame(k); requestAnimationFrame(k); });
    // gepauzeerd spel rendert misschien niet: render dan zelf
    const one = async () => { const o = R.render; inf.autoReset = false; inf.reset(); o.call(R); return { calls: inf.render.calls, tris: inf.render.triangles }; };
    const base = await one(); const out = { base, groups: [] };
    const sm = r.shadowMap.enabled; r.shadowMap.enabled = false; r.shadowMap.needsUpdate = true; out.noShadows = await one(); r.shadowMap.enabled = sm; r.shadowMap.needsUpdate = true;
    const label = (o) => (o.name || o.userData?.kind || o.userData?.tag || o.type) + (o.isInstancedMesh ? '[inst ' + o.count + ']' : '');
    const visit = async (o, depth, pathS) => {
      for (const c of [...o.children]) { if (!c.visible) continue; c.visible = false; const m = await one(); c.visible = true;
        const d = { path: pathS + '/' + label(c), dCalls: base.calls - m.calls, dTris: base.tris - m.tris, kids: c.children.length };
        if (d.dTris > base.tris * 0.02 || d.dCalls > base.calls * 0.02) { out.groups.push(d); if (depth < 2 && c.children.length) await visit(c, depth + 1, d.path); } }
    };
    await visit(sc, 0, ''); out.cam = { x: g.camera.position.x, y: g.camera.position.y, z: g.camera.position.z, far: g.camera.far };
    out.sceneChildren = sc.children.length; return out;
  });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res.base), 'zonder schaduw', JSON.stringify(res.noShadows));
  for (const x of res.groups.sort((a, b) => b.dTris - a.dTris).slice(0, 40)) console.log(String(x.dTris).padStart(9), String(x.dCalls).padStart(5), x.path, x.kids);
  await b.close();
})();
