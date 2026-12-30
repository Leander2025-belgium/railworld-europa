// 10.2: waar komt de renderbelasting vandaan? Eén volledig beeld (alle passes, ook schaduwkaarten); elke tekenaanroep wordt via
// renderBufferDirect toegewezen aan zijn groep in de scène (niveau 1 en 2), de pass en het materiaal. Alleen WebGL2.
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
    // één volledig beeld; elke tekenaanroep (renderBufferDirect) wordt toegewezen aan zijn groep (niveau 1 en 2 onder de scène)
    // en aan de pass (schaduwkaart / hoofdbeeld / overige rendertargets). Driehoeken = index- of positietelling / 3 × instanties.
    const g = window.__game, R = g.r, r = R.renderer, sc = g.scene; g.paused = true;
    const label = (o) => (o.name || o.userData?.kind || o.userData?.tag || o.type);
    const pathOf = (o) => { const ch = []; for (let x = o; x && x !== sc; x = x.parent) ch.unshift(x); return [ch[0] ? label(ch[0]) : '?', ch[1] ? label(ch[0]) + '/' + label(ch[1]) : null]; };
    const agg = { l1: {}, l2: {}, pass: {}, mat: {}, obj: {} }; const add = (m, k, c, t) => { const a = m[k] || (m[k] = { calls: 0, tris: 0 }); a.calls += c; a.tris += t; };
    const orig = r.renderBufferDirect.bind(r);
    r.renderBufferDirect = function (camera, scene, geometry, material, object, group) {
      try { const idx = geometry.index, pos = geometry.attributes.position; let n = idx ? idx.count : (pos ? pos.count : 0);
        const dr = geometry.drawRange; n = Math.min(n, dr.count === Infinity ? n : dr.count); if (group) n = Math.min(n, group.count);
        const inst = object.isInstancedMesh ? object.count : (geometry.isInstancedBufferGeometry ? geometry.instanceCount : 1);
        const tris = object.isMesh ? Math.round(n / 3) * inst : 0; const rt = r.getRenderTarget();
        const pass = material.isMeshDepthMaterial || material.isMeshDistanceMaterial || (rt && /shadow/i.test(rt.texture?.name || '')) ? 'schaduw' : rt ? 'rendertarget' : 'hoofdbeeld';
        const [p1, p2] = pathOf(object); add(agg.l1, p1 + ' · ' + pass, 1, tris); if (p2) add(agg.l2, p2 + ' · ' + pass, 1, tris); add(agg.pass, pass, 1, tris);
        add(agg.mat, (material.name || material.type) + ' · ' + pass, 1, tris);
        { const k = object.id + ' · ' + pass; const a = agg.obj[k] || (agg.obj[k] = { calls: 0, tris: 0, name: label(object), parent: object.parent ? label(object.parent) : '', mat: material.name || material.type, geo: geometry.type + ':' + (geometry.name || ''), inst: inst, dist: Math.round(object.getWorldPosition(new object.position.constructor()).distanceTo(camera.position)), verts: pos ? pos.count : 0, bb: (geometry.boundingBox || (geometry.computeBoundingBox(), geometry.boundingBox)) ? ['x','y','z'].map(a => +(geometry.boundingBox.max[a] - geometry.boundingBox.min[a]).toFixed(2)).join('x') : '', col: material.color ? material.color.getHexString() : '', cast: object.castShadow }); a.calls++; a.tris += tris; }
      } catch (e) { /* telling overslaan */ }
      return orig(camera, scene, geometry, material, object, group);
    };
    r.shadowMap.needsUpdate = true; const inf = r.info; inf.autoReset = false; inf.reset(); R.render(); r.renderBufferDirect = orig;
    const top = (m, n) => Object.entries(m).sort((a, b) => b[1].tris - a[1].tris).slice(0, n).map(([k, v]) => ({ k, ...v }));
    return { info: { calls: inf.render.calls, tris: inf.render.triangles }, pass: agg.pass, l1: top(agg.l1, 40), l2: top(agg.l2, 60), mat: top(agg.mat, 40), obj: top(agg.obj, 40),
      cam: { far: g.camera.far }, sceneChildren: sc.children.length, profile: (await import('./src/core/settings.js')).settings.profile };
  });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1)); console.log('three.info', JSON.stringify(res.info), 'per pass', JSON.stringify(res.pass));
  console.log('--- niveau 1'); for (const x of res.l1.slice(0, 25)) console.log(String(x.tris).padStart(9), String(x.calls).padStart(5), x.k);
  console.log('--- objecten'); for (const x of res.obj.slice(0, 25)) console.log(String(x.tris).padStart(9), String(x.calls).padStart(4), x.k, '|', x.name, '<', x.parent, '|', x.mat, '|', x.geo, '| inst', x.inst, '| d', x.dist, '| v', x.verts, '| bb', x.bb, x.col, x.cast ? 'cast' : '');
  console.log('--- niveau 2'); for (const x of res.l2.slice(0, 30)) console.log(String(x.tris).padStart(9), String(x.calls).padStart(5), x.k);
  await b.close();
})();
