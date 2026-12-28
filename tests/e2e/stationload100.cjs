// E2E/meting (10.0): renderbelasting van de zware stationsscène (benchmark-scenario 'station': Gent-Sint-Pieters, 08:06, verkeer).
// Meet draw calls, driehoeken en CPU-tijd per frame, plus een uitsplitsing van draw calls per objectgroep (eerste 2 niveaus
// onder de scène + objectnaam). SwiftShader: FPS/frametijd zijn NIET representatief voor echte hardware; draw calls,
// driehoeken en CPU-tijd van de spellus wel vergelijkbaar tussen versies.
// DET=1: deterministisch (geen verkeer, bevroren tijd, vaste camerastanden) – herhaalbare draw calls/driehoeken.
// Gebruik: [DET=1] [RENDERER=webgl2|webgpu] node tests/e2e/stationload100.cjs <uitvoer.json>
const { chromium } = require('playwright'); const { serve, BASE: B0, SECURE_BASE } = require('./serve.cjs'); const fs = require('fs');
const RND = process.env.RENDERER || 'webgl2', BASE = RND === 'webgpu' ? SECURE_BASE : B0, OUT = process.argv[2] || 'stationload.json';
(async () => {
  const MEM = require('./procmem.cjs').sampler(1000); // 10.1: piek-PSS van alle browserprocessen
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] });
  const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx, BASE);
  await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: process.env.PROFILE || 'high', renderer: RND, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false });
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  if (process.env.DET) await ctx.addInitScript(() => { window.__DET = true; });
  await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  const R = await p.evaluate(async () => {
    const B = await import('/src/core/benchmark.js'); const app = window.__app;
    const rep = await B.runBenchmark(app, { scene: 'station', profiles: [JSON.parse(localStorage.getItem('tsd2.settings')).profile], seconds: 12, warmup: 6, deterministic: !!window.__DET });
    // uitsplitsing van wat er getekend wordt (zichtbare meshes in het camerafrustum, per groep)
    let R_det; const g = app.game; const THREE = await import('three'); const cam = g.camera; cam.updateMatrixWorld(); const fr = new THREE.Frustum().setFromProjectionMatrix(new THREE.Matrix4().multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
    const by = {}; let meshes = 0; const sph = new THREE.Sphere();
    g.scene.traverseVisible(o => { if (!(o.isMesh || o.isPoints || o.isLine) || !o.material) return; if (o.frustumCulled !== false) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); sph.copy(o.geometry.boundingSphere).applyMatrix4(o.matrixWorld); if (!fr.intersectsSphere(sph)) return; }
      const mats = Array.isArray(o.material) ? o.material.length : 1; let k = []; for (let q = o.parent; q && q !== g.scene; q = q.parent) k.unshift(q.name || q.type); const key = (k.slice(0, 2).join('/') || '-') + ' :: ' + (o.name || o.type);
      const e = by[key] || (by[key] = { n: 0, calls: 0, tris: 0 }); e.n++; e.calls += mats * (o.material.side === THREE.DoubleSide ? 1 : 1); e.tris += ((o.geometry.index ? o.geometry.index.count : o.geometry.attributes.position?.count || 0) / 3) * (o.isInstancedMesh ? o.count : 1); meshes++; });
    const det = {}; if (window.__DETAIL !== false) g.scene.traverseVisible(o => { if (!o.isMesh || !o.material) return; let k = []; for (let q = o.parent; q && q !== g.scene; q = q.parent) k.unshift(q.name || q.type); const key = (k.slice(0, 2).join('/') || '-') + ' :: ' + (o.name || o.type); if (!/^(Group|Group\/Group|chunk\d+\/Group) :: Mesh$/.test(key)) return;
      let root = o; while (root.parent && root.parent !== g.scene) root = root.parent; const ms = (Array.isArray(o.material) ? o.material : [o.material]).map(m => m.name || m.type).join(','); const tag = key + ' | root=' + (root.name || root.uuid.slice(0, 4)) + ' ud=' + Object.keys(root.userData || {}).join('.') + ' | ' + ms.slice(0, 80);
      const e = det[tag] || (det[tag] = { n: 0, mats: 0 }); e.n++; e.mats += Array.isArray(o.material) ? o.material.length : 1; });
    R_det = Object.entries(det).sort((a, b) => b[1].mats - a[1].mats).slice(0, 30);
    const top = Object.entries(by).sort((a, b) => b[1].calls - a[1].calls).slice(0, 40).map(([k, v]) => ({ k, ...v, tris: Math.round(v.tris) }));
    const r = rep.results[0]; return { renderer: r.renderer, profile: r.profile, drawCalls: r.drawCalls, triangles: r.triangles, cpuMs: r.cpuMs, fps_swiftshader: r.stats.avgFps, heapMB: r.heapMB, deterministic: !!r.deterministic, poses: r.poses, visibleMeshes: meshes, top, detail: R_det };
  });
  // 10.1: geheugen na geforceerde GC (rust) en piek over de hele run
  try { const cdp = await ctx.newCDPSession(p); await cdp.send('HeapProfiler.collectGarbage'); await p.waitForTimeout(1500); const h = await cdp.send('Runtime.getHeapUsage'); R.heapAfterGcMB = Math.round(h.usedSize / 1048576); R.heapUsage = Object.fromEntries(Object.entries(h).map(([k, v]) => [k, Math.round(v / 1048576)])); } catch { }
  const M = MEM.stop(); R.pssPeakMB = M.peak; R.pssEndMB = M.last; R.pssPeakByType = M.peakBy; R.pssEndByType = M.lastBy; R.pssSeries = M.series;
  R.errors = errs.slice(0, 5); fs.writeFileSync(OUT, JSON.stringify(R, null, 1)); console.log(JSON.stringify({ ...R, top: R.top.slice(0, 15) }, null, 1)); await b.close();
})();
