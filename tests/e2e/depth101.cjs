// 10.1: scènediepte in de WebGL2-postketen. GTAO, lichtstralen en natte reflecties/bewegingsonscherpte lezen de diepte van de
// scènepass. Controle: op het moment dat elke pass ze leest, bevat die diepte het echte beeld (niet constant, gelijk aan een
// referentierender van dezelfde camera: ≥ 90 % van de pixels binnen 0,002; TAA verschuift de camera subpixel, dus randen wijken af) en de AO-buffer van GTAO is niet vlak. Profiel Ultra, tunnel Bologna (20:30, regen).
// Gebruik: node depth101.cjs <uitvoermap>
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { serve, SECURE_BASE: BASE } = require('./serve.cjs');
const ARGS = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
(async () => { const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const b = await chromium.launch({ args: ARGS });
  const ctx = await b.newContext({ viewport: { width: 800, height: 450 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'ultra', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off' })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 120000 });
  await p.evaluate((cfg) => window.__app.start(cfg), { mode: 'driver', route: 'bologna-firenze', from: 'bologna-centrale', dir: 1, time: Math.round(20.5 * 3600), season: 'autumn', weather: 'rain', dynamicWeather: false, traffic: true, events: false });
  await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 500 }); await p.waitForTimeout(3000);
  const res = await p.evaluate(async () => { const T = await import('three'); const g = window.__game, r = g.r, R = r.renderer; g.paused = true;
    const q = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial({ uniforms: { tD: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }', fragmentShader: 'uniform sampler2D tD; varying vec2 vUv; void main(){ gl_FragColor=vec4(texture2D(tD,vUv).r,0.,0.,1.); }', depthTest: false, depthWrite: false }));
    const qs = new T.Scene(); qs.add(q); const oc = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1); const out = new T.WebGLRenderTarget(64, 36, { type: T.FloatType });
    const read = (tex) => { const prev = R.getRenderTarget(), tm = R.toneMapping; q.material.uniforms.tD.value = tex; R.toneMapping = T.NoToneMapping; R.setRenderTarget(out); R.render(qs, oc); R.setRenderTarget(prev); R.toneMapping = tm; const px = new Float32Array(64 * 36 * 4); R.readRenderTargetPixels(out, 0, 0, 64, 36, px); const v = []; for (let i = 0; i < px.length; i += 4) v.push(px[i]); return v; };
    const st = (v) => { let mn = 9, mx = -9, s = 0; for (const x of v) { mn = Math.min(mn, x); mx = Math.max(mx, x); s += x; } return { min: +mn.toFixed(5), max: +mx.toFixed(5), mean: +(s / v.length).toFixed(5) }; };
    const s = R.getDrawingBufferSize(new T.Vector2()); const rt = new T.WebGLRenderTarget(s.x, s.y, { type: T.HalfFloatType, samples: 4, depthTexture: new T.DepthTexture(s.x, s.y) });
    R.setRenderTarget(rt); R.clear(); R.render(r.scene, g.camera); R.setRenderTarget(null); const ref = read(rt.depthTexture); rt.dispose();
    const P = r.composer.passes, seen = {}; const want = new Map([[r.gtao, 'gtao'], [r.godray, 'godrays'], [r.p100, 'post100'], [r.taa, 'taa']]);
    for (const pass of P) { const n = want.get(pass); if (!n) continue; const o = pass.render.bind(pass); pass.render = (ren, wb, rb, dt, mask) => { const d = n === 'gtao' ? pass.depthTexture : n === 'taa' ? pass.getDepth?.() : pass.uniforms?.tDepth?.value; o(ren, wb, rb, dt, mask); if (!seen[n] && d) { const v = read(n === 'post100' || n === 'godrays' ? pass.uniforms.tDepth.value : d); let close = 0; for (let i = 0; i < v.length; i++) if (Math.abs(v[i] - ref[i]) < 0.002) close++; seen[n] = { ...st(v), closeToRef: +(close / v.length).toFixed(3) }; } }; }
    let ao = null; if (r.gtao) { const G = (await import('three/addons/postprocessing/GTAOPass.js')).GTAOPass; r.render(); const keep = r.gtao.output; r.gtao.output = G.OUTPUT.AO; if (r.gradePass) r.gradePass.enabled = false; r.render(); const cv = R.domElement, c = document.createElement('canvas'); c.width = 160; c.height = 90; const k = c.getContext('2d'); k.drawImage(cv, 0, 0, 160, 90); const d = k.getImageData(0, 0, 160, 90).data; let s1 = 0, s2 = 0; for (let i = 0; i < d.length; i += 4) { s1 += d[i]; s2 += d[i] * d[i]; } const n = d.length / 4, m = s1 / n; ao = { mean: +m.toFixed(1), sd: +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(2) }; r.gtao.output = keep; if (r.gradePass) r.gradePass.enabled = true; }
    else r.render();
    return { ref: st(ref), seen, ao, passes: P.map(x => x.constructor.name) }; });
  const ok = (n) => res.seen[n] && res.seen[n].max - res.seen[n].min > 0.01 && res.seen[n].closeToRef >= 0.9;
  res.checks = { refHasDepth: res.ref.max - res.ref.min > 0.01, gtaoDepth: ok('gtao'), godraysDepth: ok('godrays'), post100Depth: ok('post100'), taaDepth: ok('taa'), aoNotFlat: !!res.ao && res.ao.sd > 1, noErrors: errs.length === 0 };
  res.errors = errs.slice(0, 5); res.pass = Object.values(res.checks).every(Boolean);
  fs.writeFileSync(path.join(OUT, 'depth101.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1)); console.log(res.pass ? 'DEPTH101 GESLAAGD' : 'DEPTH101 MISLUKT'); await b.close(); process.exit(res.pass ? 0 : 1); })();
