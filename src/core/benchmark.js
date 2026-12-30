// 9.0 Ingebouwde prestatietest ("Prestatietest" in Instellingen): vaste, herhaalbare camerarit langs een echte route,
// één keer per kwaliteitsprofiel. Meet uitsluitend wat de browser betrouwbaar kan meten: tijd tussen frames (rAF),
// CPU-tijd van een spelframe, draw calls, driehoeken en JS-heap. Geen GPU-temperatuur of stroomverbruik (niet uitleesbaar).
// Tijdens de test staan dynamische resolutie, adaptieve kwaliteit en FPS-limiet uit, zodat de profielen eerlijk vergelijkbaar zijn.
import { _t, trMap } from './i18n.js';
import { settings, saveSettings, ADAPT, PROFILES, gfx } from './settings.js';
import { VERSION } from './version.js';

export const BENCH = {
  route: 'koeln-frankfurt', // druk Duits net met stad, stations, tunnels en snelle lijn
  profiles: ['m4battery', 'm4balanced', 'm4quality'],
  warmup: 6, seconds: 40, speed: 55, height: 14,
};

// 10.0: meetscenario's. 'route' = de bestaande camerarit; 'station' = zware stationsscène (Gent-Sint-Pieters, ochtendspits, verkeer,
// reizigers): vrije camera op het perron die langzaam rondkijkt. Zelfde scène voor elk profiel/renderer → vergelijkbaar.
export const SCENES = {
  route: { label: 'Camerarit Keulen–Frankfurt' }, /* vertaald bij gebruik: _t(label) */
  station: { label: 'Station Gent-Sint-Pieters (spits)', route: 'oostende-brussel', from: 'gent-sint-pieters', hour: 8.1, seconds: 30 },
};
// Pose in het lokale stelsel van het station (x langs het perron, z dwars): ooghoogte, langzaam heen en weer kijkend (pure functie).
export function stationPose(t, L, zc) { const yaw = 0.55 * Math.sin(t * 0.21), x = -0.25 * L + 0.1 * L * Math.sin(t * 0.05); return { p: [x, 1.7, zc + 0.3], look: [x + 60 * Math.cos(yaw), 2.2, zc + 60 * Math.sin(yaw)] }; }
// Ruwe frametijden als CSV (één regel per frame per meting), voor eigen analyse in een spreadsheet.
export function benchCsv(rep) {
  const rows = ['renderer;profiel;scenario;frame;frametijd_ms;cpu_ms'];
  for (const r of rep.results || []) (r.ft || []).forEach((ms, i) => rows.push([r.renderer, r.profile, rep.scene || 'route', i, ms.toFixed(2), (r.cpu?.[i] ?? 0).toFixed(2)].join(';')));
  return rows.join('\n') + '\n';
}
// 10.1 Benchmark-eerlijkheid: soort rendering uit de adapter-/rendererstring. 'software' = CPU-rasterizer (SwiftShader, llvmpipe,
// WARP, Basic Render Driver), 'virtual' = gevirtualiseerde GPU (VMware SVGA, VirtualBox, Parallels, virgl/virtio, QEMU, Hyper-V,
// Apple Paravirtual), anders 'hardware'; onbekend/leeg → 'unknown'. Een software- of virtuele meting is nooit een hardwaretest.
export function classifyGpu(name) {
  const s = String(name || '').toLowerCase().trim();
  if (!s || s === '?' || s === 'webgpu-adapter') return 'unknown';
  if (/swiftshader|llvmpipe|softpipe|lavapipe|software|microsoft basic render|\bwarp\b|mesa offscreen/.test(s)) return 'software';
  if (/vmware|svga3d|virtualbox|vbox|parallels|virgl|virtio|qemu|hyper-v|apple paravirtual|red hat|bochs|cirrus/.test(s)) return 'virtual';
  return 'hardware';
}
export const HW_LABEL = trMap({ hardware: 'echte GPU', virtual: 'virtuele GPU (geen hardwaretest)', software: 'softwarerendering (geen hardwaretest)', unknown: 'onbekende adapter' }); /* vertaalt bij het lezen (taalwissel-veilig) */
// Statistiek over frametijden in ms (pure functie, unit-getest).
export { frameStats } from './perfStats.js'; // 10.2: verhuisd (ook gebruikt door het Performance Control Center)
import { frameStats } from './perfStats.js';

// Advies: het zwaarste profiel dat het doel haalt. "Haalt" = gemiddelde ≥ 95 % van het doel, p95 ≤ 1,25 × frame-budget
// en 1%-low ≥ 60 % van het doel. Haalt geen enkel profiel 60, dan het zwaarste dat 30 haalt; anders het lichtste.
export function recommend(results, target = 60) {
  const ok = (r, T) => r?.stats?.frames > 30 && r.stats.avgFps >= T * 0.95 && r.stats.p95 <= 1250 / T && r.stats.low1Fps >= T * 0.6;
  const order = results.filter(r => r?.stats?.frames).sort((a, b) => weight(b.profile) - weight(a.profile));
  for (const T of target >= 60 ? [60, 30] : [target]) { const r = order.find(x => ok(x, T)); if (r) return { profile: r.profile, fps: T, ...(r.renderer ? { renderer: r.renderer } : {}) }; }
  const light = order[order.length - 1]; return light ? { profile: light.profile, fps: null, ...(light.renderer ? { renderer: light.renderer } : {}) } : null;
}
function weight(p) { const g = PROFILES[p] || {}; return (g.pixelRatio || 1) * 10 + (g.shadows || 0) / 1024 + (g.view || 0) / 2000 + (g.bloom ? 1 : 0); }

// 9.0 renderervergelijking: per profiel WebGPU naast WebGL2 (alleen gemeten resultaten zonder terugval). Pure functie.
export function rendererCompare(results) {
  const by = {}; for (const r of results || []) { if (!r?.stats?.frames || r.fallback || !r.renderer) continue; (by[r.profile] ||= {})[r.renderer] = r; }
  return Object.entries(by).filter(([, v]) => v.webgpu && v.webgl2).map(([profile, v]) => ({ profile,
    webgpu: { avgFps: v.webgpu.stats.avgFps, low1Fps: v.webgpu.stats.low1Fps, p95: v.webgpu.stats.p95, cpuP50: v.webgpu.cpuMs?.p50 ?? null, drawCalls: v.webgpu.drawCalls },
    webgl2: { avgFps: v.webgl2.stats.avgFps, low1Fps: v.webgl2.stats.low1Fps, p95: v.webgl2.stats.p95, cpuP50: v.webgl2.cpuMs?.p50 ?? null, drawCalls: v.webgl2.drawCalls },
    fpsRatio: v.webgl2.stats.avgFps ? Math.round(100 * v.webgpu.stats.avgFps / v.webgl2.stats.avgFps) / 100 : null }));
}

// Camerapositie op tijd t (s) langs de route: vooruit kijkend, iets naast en boven het spoor (pure functie op een Route).
export function benchPose(R, s0, t, o = BENCH) {
  const len = R.length || R.L || 1e9, s = Math.min(len - 50, s0 + o.speed * t), lat = 9 * Math.sin(t * 0.13), p = R.pos(s, lat, o.height + 4 * Math.sin(t * 0.09), {});
  return { s, x: p.x, y: p.y, z: p.z, yaw: R.heading(s) + Math.PI, pitch: -0.1 };
}

const wait = (ms) => new Promise(r => setTimeout(r, ms));
async function waitFor(f, ms, step = 250) { const t0 = performance.now(); while (performance.now() - t0 < ms) { if (f()) return true; await wait(step); } return false; }

// Voert de test uit in de echte game. app = window.__app. onProgress(fractie, tekst). Resultaat = JSON-rapport.
export async function runBenchmark(app, opt = {}) {
  const SC = SCENES[opt.scene] && opt.scene !== 'route' ? SCENES[opt.scene] : null; const o = { ...BENCH, ...(SC ? { route: SC.route, seconds: SC.seconds } : {}), ...opt }, prog = opt.onProgress || (() => { }), keep = { profile: settings.profile, dynRes: settings.dynRes, adaptive: settings.adaptive, fpsLimit: settings.fpsLimit, energySaver: settings.energySaver, renderer: settings.renderer };
  const rends = o.renderers || [null], runs = rends.flatMap(rd => o.profiles.map(prof => ({ rd, prof }))); // 9.0: renderervergelijking = zelfde route, poses en profielen per renderer
  const IDX = app.data?.index || [], RI = IDX.find(r => r.id === o.route) || IDX[0]; if (!RI) throw new Error(_t('geen routes geladen'));
  const out = { version: '9.6', appVersion: VERSION, kind: 'railworld-benchmark', time: new Date().toISOString(), ua: navigator.userAgent, screen: { w: innerWidth, h: innerHeight, dpr: devicePixelRatio || 1 },
    route: RI.id, standard: o.standard || null, scene: SC ? opt.scene : 'route', sceneLabel: SC ? _t(SC.label) : RI.id === 'koeln-frankfurt' ? _t(SCENES.route.label) : _t('Camerarit') + ' ' + (RI.name || RI.id), seconds: o.seconds, compare: !!o.renderers, speedKmh: Math.round(o.speed * 3.6), gpu: null, results: [], note: _t('Gemeten in deze browser op dit apparaat; rAF is begrensd op de verversingsfrequentie van het scherm.') };
  try {
    for (let i = 0; i < runs.length; i++) {
      const { rd, prof } = runs[i], tag = (rd ? rd.toUpperCase() + ' · ' : '') + _t('Profiel') + ' ' + prof; prog(i / runs.length, `${tag}: ${_t('laden…')}`);
      Object.assign(settings, { profile: prof, dynRes: false, adaptive: false, fpsLimit: 0, energySaver: false }); if (rd) settings.renderer = rd; ADAPT.level = 0;
      if (app.game) { try { app.game.dispose(); app.game.r?.renderer?.dispose?.(); } catch (e) { /* oude sessie */ } app.game = null; }
      const tLoad0 = performance.now(); // 10.2: laadtijd per meting (klik → speelbaar beeld)
      await app.start({ route: RI.id, mode: 'passenger', from: SC?.from || RI.start?.[0]?.id, dir: 1, time: SC ? SC.hour * 3600 : 17 * 3600 + 1800, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: !o.deterministic, events: false, bench: true });
      const g = app.game; if (!g || !await waitFor(() => g.running, 600000)) throw new Error(_t('route niet gestart'));
      const loadMs = Math.round(performance.now() - tLoad0), loadTl = Array.isArray(g.loadTimeline) ? g.loadTimeline.filter(e => !e.parts).map(e => [e.k, e.ms]) : null;
      const R = g.route, s0 = (g.startStation?.s ?? R.stations?.[0]?.s ?? 2000) - 200; g.timeScale = 1; g.setCam('free'); if (g._blend) g._blend = null;
      let put = (t) => { const P = benchPose(R, s0, t, o); Object.assign(g.cam.free, { x: P.x, y: P.y, z: P.z }); g.cam.yaw = P.yaw; g.cam.pitch = P.pitch; g.world.camS = P.s; return P; };
      if (SC) { await waitFor(() => g.stationViews?.size, 120000, 500); let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === SC.from) sv = v;
        if (!sv) throw new Error(_t('station {id} niet gevonden', { id: SC.from })); await sv.assetsReady; const z = sv.st.platforms.flatMap(q => [q.lat0, q.lat1]), zc = (Math.min(...z) + Math.max(...z)) / 2, L = sv.st.platLen, V = sv.group.position.constructor;
        const off = { x: g.cam.free.x - g.camera.position.x, z: g.cam.free.z - g.camera.position.z }; // vrije camera: eigen verschuiving t.o.v. de scène
        put = (t) => { const P = stationPose(t, L, zc); sv.group.updateMatrixWorld(true); const pw = sv.group.localToWorld(new V(...P.p)), lw = sv.group.localToWorld(new V(...P.look));
          Object.assign(g.cam.free, { x: pw.x + off.x, y: pw.y, z: pw.z + off.z }); const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); g.world.camS = sv.st.s; }; }
      put(0); await waitFor(() => g.world.readyAround?.(g.world.camS, 900) !== false, 120000, 500);
      const ft = [], cpu = []; let calls = 0, tris = 0, nInfo = 0, t = 0, heap0 = performance.memory?.usedJSHeapSize || null; const poses = [];
      // 10.0 deterministisch: zonder verkeer (andere treinen, auto's en reizigers verborgen), speltijd bevroren, vaste camerastanden per frame-index (niet per echte tijd).
      // Elke stand wordt DET_HOLD frames vastgehouden; geteld wordt in het laatste frame. Draw calls/driehoeken zijn dan
      // reproduceerbaar tussen runs en versies (FPS niet: pauze begrenst op 10 FPS).
      if (o.deterministic) { g.paused = true; const N = o.poses || 24, H = o.hold || 3; let f = 0; for (let k = 0; k < 30; k++) { put(0); await new Promise(r => setTimeout(r, 50)); } await waitFor(() => g.world.readyAround?.(g.world.camS, 900) !== false, 120000, 500);
        const hideDyn = () => { for (const im of [...Object.values(g.crowd?.meshes || {}), ...Object.values(g.crowd?.lo || {})]) im.visible = false; for (const im of g.cityLife?.meshes?.values?.() || []) im.visible = false; for (const v of g.views.values()) if (v.sim !== g.playerTrain && v.root) v.root.visible = false; }; // alleen statische wereld + eigen trein
        await new Promise(done => { app.onFrame = () => { hideDyn(); const k = Math.floor(f / H), last = f % H === H - 1; f++; if (k >= N + 2) { app.onFrame = null; done(); return; } put(k * 0.5); if (last && k >= 2) { const I = g.r.stats(); poses.push([I.calls, I.triangles]); calls += I.calls; tris += I.triangles; nInfo++; } prog((i + Math.min(1, k / N)) / runs.length, `${tag}: ${_t('stand')} ${k}/${N}`); }; }); }
      else await new Promise(done => {
        let prev = performance.now(); // echte tijd tussen frames (de spellus kapt dt af op 100 ms)
        app.onFrame = (dt) => { const now = performance.now(), raw = now - prev; prev = now; t += dt; put(t); if (t < o.warmup) return; ft.push(raw); cpu.push(g.cpuMs || 0);
          if ((ft.length & 15) === 0) { const I = g.r.stats(); calls += I.calls; tris += I.triangles; nInfo++; }
          if (t >= o.warmup + o.seconds) { app.onFrame = null; done(); } else prog((i + Math.min(1, (t - o.warmup) / o.seconds)) / runs.length, `${tag}: ${Math.ceil(o.warmup + o.seconds - t)} s`); };
      });
      // 10.2 standaardbenchmark: camerawissels na de meting. Per wissel het traagste beeldinterval in de 15 beelden erna (een hapering
      // door shadercompilatie of het opbouwen van een nieuwe weergave). Dezelfde camera's in vaste volgorde → vergelijkbaar tussen toestellen.
      let camSw = null;
      if (o.camSwitches > 0 && !o.deterministic) { const CAMS = ['chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'free', ...(g.player?.space ? ['fp', 'tp'] : [])]; /* 10.2: alle standpunten van de reiziger (eerste en derde persoon alleen met een ruimte) */ const worst = [];
        for (let k = 0; k < o.camSwitches; k++) { prog((i + 0.99) / runs.length, `${tag}: ${_t('camerawissels')} ${k + 1}/${o.camSwitches}`);
          const c = CAMS[k % CAMS.length]; g.setCam(c); if (c === 'free') put(t);
          worst.push(await new Promise(done => { let n = 0, prev = performance.now(), w = 0; app.onFrame = () => { const now = performance.now(); w = Math.max(w, now - prev); prev = now; if (++n >= 15) { app.onFrame = null; done(Math.round(w * 10) / 10); } }; })); }
        const s = [...worst].sort((a, b) => a - b); camSw = { n: worst.length, p50: s[Math.floor(s.length / 2)], p95: s[Math.min(s.length - 1, Math.floor(s.length * 0.95))], max: s[s.length - 1], over250ms: worst.filter(x => x > 250).length, worst }; }
      if (!out.gpu) { out.gpu = g.r.gpuName(); out.renderer = g.r.backend; out.hwClass = classifyGpu(out.gpu); }
      const cs = frameStats(cpu), heap1 = performance.memory?.usedJSHeapSize || null;
      const B = (typeof window !== 'undefined' && window.__backend) || {};
      out.results.push({ profile: prof, renderer: g.r.backend, requested: rd || settings.renderer || 'auto', fallback: rd && g.r.backend !== rd ? (B.fallback || 'terugval') : null, gpu: g.r.gpuName(), hwClass: classifyGpu(g.r.gpuName()), stats: frameStats(ft), cpuMs: { p50: cs.p50 ?? null, p95: cs.p95 ?? null }, drawCalls: nInfo ? Math.round(calls / nInfo) : null, triangles: nInfo ? Math.round(tris / nInfo) : null,
        heapMB: heap1 ? Math.round(heap1 / 1048576) : null, heapGrowMB: heap0 && heap1 ? Math.round((heap1 - heap0) / 1048576) : null, chunks: g.world?.chunks?.size ?? null, pixelRatio: +g.r.renderer.getPixelRatio().toFixed(2), distanceKm: SC ? 0 : +((o.speed * o.seconds) / 1000).toFixed(1), ft: ft.map(x => +x.toFixed(2)), cpu: cpu.map(x => +x.toFixed(2)),
        gpuMem: { geometries: g.r.stats().geometries ?? null, textures: g.r.stats().textures ?? null }, camSwitch: camSw, loadMs, loadTimeline: loadTl, resolution: resolutionOf(g), graphics: graphicsOf(), ...(o.deterministic ? { deterministic: true, poses } : {}) });
    }
  } finally {
    app.onFrame = null; Object.assign(settings, keep); saveSettings();
  }
  if (o.renderers) out.rendererCompare = rendererCompare(out.results);
  out.recommend60 = recommend(out.results.filter(x => !x.fallback), 60); out.recommend30 = recommend(out.results.filter(x => !x.fallback), 30); prog(1, _t('Klaar'));
  return out;
}

// 10.2 standaardbenchmark voor echte toestellen: vaste camerarit (zelfde route, poses en profielen als de prestatietest van 10.1,
// zodat 10.1 en 10.2 op hetzelfde toestel vergelijkbaar zijn), in beide renderers als het toestel WebGPU heeft, met 30 camerawissels per meting.
// 10.2: werkelijke renderresolutie (tekenbuffer) tegenover de schermgrootte in CSS-pixels en de pixeldichtheid van het toestel.
export function resolutionOf(g) { const c = g?.r?.renderer?.domElement; if (!c) return null; const dpr = (typeof devicePixelRatio !== 'undefined' && devicePixelRatio) || 1, cssW = c.clientWidth || innerWidth, cssH = c.clientHeight || innerHeight;
  return { cssW, cssH, dpr: +dpr.toFixed(2), bufW: c.width, bufH: c.height, pixelRatio: +(g.r.renderer.getPixelRatio?.() || 0).toFixed(2), scaleOfNative: cssW && dpr ? +(c.width / (cssW * dpr)).toFixed(3) : null }; }
// 10.2: grafische instellingen waarmee gemeten werd (profielwaarden zoals het spel ze gebruikte)
export function graphicsOf() { let G = {}; try { G = gfx() || {}; } catch (e) { /* geen profiel */ } const pick = {}; for (const [k, v] of Object.entries(G)) if (v == null || ['number', 'boolean', 'string'].includes(typeof v)) pick[k] = v;
  return { profile: settings.profile, renderer: settings.renderer || 'auto', taa: settings.taa ?? 'auto', csm: settings.csm ?? 'auto', values: pick }; }
// 10.2 snelle benchmark (±1 minuut inclusief laden): huidige renderer en het profiel dat de speler gebruikt, 30 s camerarit + 12 camerawissels.
export const QUICK = { id: 'rw-quick-10.2', seconds: 45, warmup: 5, camSwitches: 12 }; // ±1 minuut inclusief laden
export function quickOpts() { const p = settings.profile === 'custom' || PROFILES[settings.profile] ? settings.profile : 'm4balanced'; /* het profiel dat de speler nu gebruikt (ook het automatisch gekozen) */ return { profiles: [p], seconds: QUICK.seconds, warmup: QUICK.warmup, camSwitches: QUICK.camSwitches, standard: QUICK.id }; }
export const STANDARD = { id: 'rw-standard-10.2', profiles: BENCH.profiles, camSwitches: 30 };
export const standardRenderers = () => (typeof navigator !== 'undefined' && navigator.gpu ? ['webgpu', 'webgl2'] : ['webgl2']);
// 10.2: uitgebreide benchmark ±12 minuten, ongeacht of het toestel één renderer (WebGL2) of twee heeft: de meettijd per run wordt
// verdeeld over het aantal runs (± 10 min meten + laden, opwarmen en camerawissels)
export const EXTENDED_MEASURE_S = 600;
export const extendedSeconds = (runs) => Math.max(60, Math.min(200, Math.round(EXTENDED_MEASURE_S / Math.max(1, runs)) - BENCH.warmup));
export function standardOpts() { const renderers = standardRenderers(); return { renderers, profiles: STANDARD.profiles, camSwitches: STANDARD.camSwitches, standard: STANDARD.id, seconds: extendedSeconds(renderers.length * STANDARD.profiles.length) }; }

// Leesbare samenvatting voor in het spel (HTML-tabel).
export function benchTable(rep) {
  const rows = rep.results.map(r => `<tr><td>${rep.compare ? `${r.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2'}${r.fallback ? _t(' ⚠ (terugval van ') + r.requested + ')' : ''} · ` : ''}${r.profile}</td><td>${r.stats.avgFps ?? '–'}</td><td>${r.stats.low1Fps ?? '–'}</td><td>${r.stats.p50 ?? '–'} / ${r.stats.p95 ?? '–'} / ${r.stats.p99 ?? '–'}</td><td>${r.cpuMs.p50 ?? '–'}</td><td>${r.drawCalls ?? '–'}</td><td>${r.heapMB ?? '–'}</td></tr>`).join('');
  const rec = rep.recommend60; const hw = rep.hwClass || classifyGpu(rep.gpu); return `${hw === 'software' || hw === 'virtual' ? `<p class="bad">⚠ ${HW_LABEL[hw]}: ${_t('deze cijfers zeggen niets over echte grafische kaarten.')}</p>` : ''}<p class="small muted">${rep.gpu || ''} (${HW_LABEL[hw]}) · ${rep.screen.w}×${rep.screen.h} @${rep.screen.dpr}x · ${rep.sceneLabel || ("route " + rep.route)} · ${_t('{s} s per profiel', { s: rep.seconds })}</p>
    <table class="bench"><tr><th>${_t('Profiel')}</th><th>${_t('Gem. FPS')}</th><th>${_t('1%-low')}</th><th>${_t('Frametijd p50/p95/p99 ms')}</th><th>${_t('CPU ms')}</th><th>${_t('Draw calls')}</th><th>${_t('Heap MB')}</th></tr>${rows}</table>
    ${rep.results.some(r => r.camSwitch) ? `<h3>${_t('Camerawissels')}</h3><table class="bench"><tr><th>${_t('Profiel')}</th><th>${_t('Aantal')}</th><th>${_t('Traagste beeld p50/p95/max ms')}</th><th>${_t('> 250 ms')}</th></tr>${rep.results.filter(r => r.camSwitch).map(r => `<tr><td>${rep.compare ? (r.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2') + ' · ' : ''}${r.profile}</td><td>${r.camSwitch.n}</td><td>${r.camSwitch.p50} / ${r.camSwitch.p95} / ${r.camSwitch.max}</td><td>${r.camSwitch.over250ms}</td></tr>`).join('')}</table>` : ''}
    ${rep.results.some(r => r.loadMs != null || r.resolution) ? `<h3>${_t('Laadtijd en resolutie')}</h3><table class="bench"><tr><th>${_t('Profiel')}</th><th>${_t('Laadtijd s')}</th><th>${_t('Scherm (CSS-pixels × DPR)')}</th><th>${_t('Renderresolutie')}</th><th>${_t('Aandeel van de schermpixels')}</th></tr>${rep.results.map(r => { const z = r.resolution; return `<tr><td>${rep.compare ? (r.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2') + ' · ' : ''}${r.profile}</td><td>${r.loadMs != null ? (r.loadMs / 1000).toFixed(1).replace('.', ',') : '–'}</td><td>${z ? `${z.cssW}×${z.cssH} × ${z.dpr}` : '–'}</td><td>${z ? `${z.bufW}×${z.bufH}` : '–'}</td><td>${z?.scaleOfNative != null ? Math.round(z.scaleOfNative * 100) + ' %' : '–'}</td></tr>`; }).join('')}</table>` : ''}
    ${(rep.rendererCompare || []).length ? `<h3>${_t('WebGPU vs WebGL2')}</h3><table class="bench"><tr><th>${_t('Profiel')}</th><th>${_t('WebGPU gem./1%-low')}</th><th>${_t('WebGL2 gem./1%-low')}</th><th>${_t('Verhouding')}</th></tr>${rep.rendererCompare.map(c => `<tr><td>${c.profile}</td><td>${c.webgpu.avgFps} / ${c.webgpu.low1Fps}</td><td>${c.webgl2.avgFps} / ${c.webgl2.low1Fps}</td><td>${c.fpsRatio ?? '–'}×</td></tr>`).join('')}</table>` : rep.compare ? '<p class="small">' + _t('⚠ Geen volledige vergelijking: één van beide renderers kon niet starten (zie terugval in de tabel).') + '</p>' : ''}
    <p>${rec ? (rec.fps ? `${_t('Advies:')} <b>${rec.profile}</b>${rec.renderer && rep.compare ? ' ' + _t('met') + ' ' + (rec.renderer === 'webgpu' ? 'WebGPU' : 'WebGL2') : ''} ${_t('haalt stabiel {fps} FPS op dit apparaat.', { fps: rec.fps })}` : `${_t('Geen profiel haalt 30 FPS stabiel; lichtste profiel:')} <b>${rec.profile}</b>.`) : ''}</p>`;
}
