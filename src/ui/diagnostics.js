// 9.0 Uitgebreid diagnosescherm (hoofdmenu → 🩺 Diagnose, of F6 in het spel).
import { _t } from '../core/i18n.js';
import { VERSION } from '../core/version.js';
// 1) Systeem: browser, WebGL2/WebGPU, GPU, limieten, opslag. 2) Installatie: elk bestand waarnaar de game verwijst (modellen, treinen,
// fototexturen, routes, landgebruik, dienstregelingen) wordt opgevraagd; ontbrekende bestanden worden per categorie getoond.
// 3) Huidige wereld (als er een rit loopt): chunks, gebouwen, bomen, gras, water, stations, treinen, texturen, geheugen.
// 4) Laatste fouten. Alles exporteerbaar als JSON. Uitsluitend gemeten waarden.
import { scanInfo } from '../rendering/scanned.js';
import { NAN_DROPPED } from '../rendering/geo.js';
import { settings, gfx } from '../core/settings.js';
import { PLATFORM } from '../platform/platform.js';
import { licenseStatus } from '../platform/license.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const BASE = new URL('../../', import.meta.url).href;
const getJ = async (p) => { const r = await fetch(BASE + p, { cache: 'no-store' }); if (!r.ok) throw new Error(p + ': HTTP ' + r.status); return r.json(); };
async function exists(p) { try { const r = await fetch(BASE + p, { method: 'HEAD', cache: 'no-store' }); return r.ok; } catch { return false; } }

export async function systemInfo() {
  const c = document.createElement('canvas'), gl = c.getContext('webgl2'); const I = { ua: navigator.userAgent, secure: isSecureContext, cores: navigator.hardwareConcurrency || null, memoryGB: navigator.deviceMemory || null,
    dpr: devicePixelRatio || 1, screen: innerWidth + '×' + innerHeight, webgl2: !!gl, webgpu: !!navigator.gpu, serviceWorker: !!navigator.serviceWorker?.controller };
  if (gl) { const e = gl.getExtension('WEBGL_debug_renderer_info'); Object.assign(I, { gpu: e ? gl.getParameter(e.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER), vendor: e ? gl.getParameter(e.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    maxTexture: gl.getParameter(gl.MAX_TEXTURE_SIZE), maxSamples: gl.getParameter(gl.MAX_SAMPLES), floatRT: !!gl.getExtension('EXT_color_buffer_float'), astc: !!gl.getExtension('WEBGL_compressed_texture_astc'), s3tc: !!gl.getExtension('WEBGL_compressed_texture_s3tc'), etc: !!gl.getExtension('WEBGL_compressed_texture_etc') });
    gl.getExtension('WEBGL_lose_context')?.loseContext(); }
  if (navigator.gpu) { try { const a = await navigator.gpu.requestAdapter(); I.webgpuAdapter = a ? (a.info?.description || a.info?.architecture || a.info?.vendor || 'ja') : _t('geen adapter'); } catch (e) { I.webgpuAdapter = 'fout: ' + e.message; } }
  try { const est = await navigator.storage?.estimate?.(); if (est) I.storage = { usedMB: Math.round(est.usage / 1e6), quotaMB: Math.round(est.quota / 1e6) }; } catch { }
  I.profile = settings.profile; I.view = gfx().view; I.platform = { kind: PLATFORM.kind, os: PLATFORM.os, mobile: PLATFORM.mobile, origin: PLATFORM.origin }; { const ls = licenseStatus(); I.licensing = ls.enabled ? (ls.active ? `${ls.edition} (${ls.mode})` : _t('geen geldige licentie')) : _t('lokale versie (geen controle)'); } return I;
}

// Lijst van alle bestanden waarnaar de game verwijst, per categorie (zelfde bronnen als tools/assetcheck.mjs).
export async function installList(onlyRoute) {
  const L = { modellen: [], treinmodellen: [], fototexturen: [], routes: [], landgebruik: [], dienstregelingen: [], basis: ['index.html', 'data/trains.json', 'data/routes/index.json', 'data/world/stations.json', 'assets/manifest.json', 'assets/trains/manifest.json', 'assets/pbr/manifest.json', 'assets/LICENSES.md'] };
  const am = await getJ('assets/manifest.json'); for (const a of am.assets) for (const f of [a.file, a.lod1].filter(Boolean)) L.modellen.push('assets/models/' + f);
  const tm = await getJ('assets/trains/manifest.json'); for (const m of tm.models) L.treinmodellen.push('assets/trains/' + m.file);
  const pm = await getJ('assets/pbr/manifest.json'); for (const m of Object.values(pm.materials)) for (const f of Object.values(m.files || {})) { const p = f.path || f; if (typeof p === 'string' && !/\/4k\//.test(p)) L.fototexturen.push(p); }
  const idx = (await getJ('data/routes/index.json')).routes.filter(r => !onlyRoute || r.id === onlyRoute);
  for (const r of idx) { L.routes.push('data/routes/' + r.id + '.json'); L.landgebruik.push('data/world/lc/' + r.id + '.lc.gz', 'data/world/lc/' + r.id + '.feat.gz'); L.dienstregelingen.push('data/timetables/' + r.id + '.json'); }
  return L;
}
export async function checkInstall(onProgress = () => { }, onlyRoute) {
  const L = await installList(onlyRoute), all = Object.entries(L).flatMap(([k, list]) => list.map(p => [k, p])), out = {}; let done = 0;
  for (const k of Object.keys(L)) out[k] = { total: L[k].length, missing: [] };
  for (let i = 0; i < all.length; i += 16) { await Promise.all(all.slice(i, i + 16).map(async ([k, p]) => { if (!await exists(p)) out[k].missing.push(p); })); done = Math.min(all.length, i + 16); onProgress(done, all.length); }
  return out;
}

// Huidige wereld rond de camera (alleen als er een spel loopt)
export function worldInfo(g) {
  if (!g?.world) return null; const W = g.world; const C = { chunks: W.chunks.size, ready: 0, buildings: 0, roads: 0, water: 0, lamps: 0, ships: 0, trees: 0, grass: 0, meshes: 0, emptyChunks: [] };
  for (const ch of W.chunks.values()) { if (!ch.ready) continue; C.ready++; const o = ch.osm || {}; C.buildings += o.buildings || 0; C.roads += o.roads || 0; C.water += o.water || 0; C.lamps += o.lamps || 0; C.ships += o.ships || 0;
    let t = 0; ch.group?.traverse(m => { if (m.isMesh) C.meshes++; if (m.name === 'trees') t += m.count; if (m.name === 'grass') C.grass += m.count; }); C.trees += t;
    if (!o.buildings && !t) C.emptyChunks.push(Math.round(ch.s0 / 100) / 10 + '–' + Math.round(ch.s1 / 100) / 10 + ' km'); }
  const st = g.r?.stats?.() || {}, sc = scanInfo();
  return { route: g.route?.data?.id, landuse: !!W.W?.lc, osmObjects: !!W.W?.feat, ...C, stationsBuilt: g.stationViews?.size ?? 0, stationsOnRoute: g.infra?.stations?.length ?? 0, trainsSim: g.traffic?.trains?.length ?? 0, trainsDrawn: g.views?.size ?? 0,
    textures: { photoRes: sc.res || 'procedureel', photoLoaded: sc.loaded.length, photoAvailable: sc.available.length, photoFailed: sc.failed, gpuTextures: st.textures, geometries: st.geometries },
    renderer: g.r?.backend, rendererRequested: window.__backend?.requested, rendererFallback: window.__backend?.fallback || null, rendererLost: window.__backend?.lost || null, drawCalls: st.calls, triangles: st.triangles, droppedNaNGeometry: NAN_DROPPED.n, heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, resScale: g.r?.resScale ?? 1 };
}

// ---------- scherm ----------
export async function diagnosticsScreen(ui) {
  const g = ui.app?.game?.running ? ui.app.game : null; const rep = { version: VERSION, time: new Date().toISOString() };
  ui.modal(`<h2>${_t('🩺 Diagnose')}</h2><div id="dgBody"><p>${_t('Systeem controleren…')}</p></div><div class="row"><button id="dgFull">${_t('Volledige installatie controleren')}</button><button id="dgJson">${_t('Rapport downloaden (JSON)')}</button><button id="dgPerf">${_t('Performance Control Center')}</button><button id="dgClose">${_t('Sluiten')}</button></div>`, 'wide');
  document.getElementById('dgPerf').onclick = () => import('./perfCenter.js').then(m => m.perfCenterScreen(ui)); // 10.2
  const B = document.getElementById('dgBody'); document.getElementById('dgClose').onclick = () => { ui.closeModal(); if (g) g.paused = false; };
  document.getElementById('dgJson').onclick = () => { const a = document.createElement('a'); a.download = 'railworld-diagnose-' + Date.now() + '.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' })); a.click(); };
  const ok = (b) => b ? '✅' : '❌', row = (k, v) => `<tr><td>${esc(k)}</td><td>${v}</td></tr>`;
  const draw = () => {
    const S = rep.system, Wd = rep.world, In = rep.install; let h = '';
    if (S) h += `<h3>${_t('Systeem')}</h3><table class="bench">${row('Browser', esc(S.ua))}${row('GPU', esc(S.gpu || '?') + ' · ' + esc(S.vendor || ''))}${row('WebGL2', ok(S.webgl2))}${row('WebGPU', S.webgpu ? _t('✅ beschikbaar (') + esc(S.webgpuAdapter || '') + _t(') – de game rendert nog met WebGL2') : '— ' + _t('niet beschikbaar in deze browser'))}
      ${row(_t('Max. textuur'), S.maxTexture)}${row(_t('Textuurcompressie'), ['astc', 's3tc', 'etc'].filter(k => S[k]).join(', ') || _t('geen'))}${row(_t('Scherm'), S.screen + ' @' + S.dpr + 'x')}${row(_t('Kernen / geheugen'), (S.cores || '?') + ' / ' + (S.memoryGB ? S.memoryGB + ' GB' : '?'))}
      ${row(_t('Opslag'), S.storage ? S.storage.usedMB + _t(' MB van ') + S.storage.quotaMB + ' MB' : '?')}${row(_t('Veilige context (https/localhost)'), ok(S.secure))}${row(_t('Profiel / zichtafstand'), esc(S.profile) + ' / ' + S.view + ' m')}</table>`;
    if (Wd) h += `<h3>${_t('Huidige wereld (')}${esc(Wd.route)})</h3><table class="bench">${row(_t('Landgebruik / OSM-objecten'), ok(Wd.landuse) + ' / ' + ok(Wd.osmObjects))}${row(_t('Chunks klaar'), Wd.ready + ' / ' + Wd.chunks)}
      ${row(_t('Gebouwen / wegen / water'), Wd.buildings + ' / ' + Wd.roads + ' / ' + Wd.water)}${row(_t('Bomen / grasplukken'), Wd.trees + ' / ' + Wd.grass)}${row(_t('Straatlantaarns / schepen'), Wd.lamps + ' / ' + Wd.ships)}
      ${row(_t('Chunks zonder gebouwen én bomen'), Wd.emptyChunks.length ? '⚠ ' + Wd.emptyChunks.length + ': ' + esc(Wd.emptyChunks.slice(0, 8).join(', ')) : '0')}${row(_t('Stations gebouwd / op route'), Wd.stationsBuilt + ' / ' + Wd.stationsOnRoute)}
      ${row(_t('Treinen (gesimuleerd / getekend)'), Wd.trainsSim + ' / ' + Wd.trainsDrawn)}${row(_t('Fototexturen'), esc(Wd.textures.photoRes) + ' · ' + _t('{n} van {t} geladen', { n: Wd.textures.photoLoaded, t: Wd.textures.photoAvailable }) + (Wd.textures.photoFailed.length ? ' · ❌ ' + _t('mislukt:') + ' ' + esc(Wd.textures.photoFailed.join(', ')) : ''))}
      ${row(_t('GPU-texturen / geometrieën'), Wd.textures.gpuTextures + ' / ' + Wd.textures.geometries)}${row(_t('Draw calls / driehoeken'), Wd.drawCalls + ' / ' + (Wd.triangles || 0).toLocaleString())}${row(_t('Weggelaten ongeldige geometrie'), Wd.droppedNaNGeometry)}${row('JS-heap', Wd.heapMB != null ? Wd.heapMB + ' MB' : _t('n.v.t. (niet in deze browser)'))}</table>`;
    if (In) { const miss = Object.values(In).reduce((a, x) => a + x.missing.length, 0); h += `<h3>${_t('Installatie')} ${miss ? '⚠ ' + miss + _t(' bestanden ontbreken') : '✅ ' + _t('compleet')}</h3><table class="bench">` + Object.entries(In).map(([k, x]) => row(k, (x.missing.length ? '❌ ' + _t('{n} van {t} ontbreken:', { n: x.missing.length, t: x.total }) + ' ' + esc(x.missing.slice(0, 5).join(', ')) + (x.missing.length > 5 ? ' …' : '') : '✅ ' + x.total))).join('') + '</table>'
      + (In.dienstregelingen?.missing.length ? '<p class="small muted">' + _t('Zonder dienstregelingsbestand gebruikt een route de gegenereerde dienstregeling (geen fout).') + '</p>' : ''); }
    else if (rep.installProgress) h += `<p>${_t('Installatie controleren…')} ${rep.installProgress}</p>`;
    const E = window.__errors || []; h += `<h3>${_t('Laatste fouten (')}${E.length})</h3>` + (E.length ? '<pre class="small">' + esc(E.slice(-15).map(e => e.t + ' ' + e.m).join('\n')) + '</pre>' : '<p>' + _t('Geen fouten opgevangen in deze sessie.') + '</p>');
    rep.errors = E.slice(); B.innerHTML = h; };
  rep.system = await systemInfo(); if (g) { g.paused = true; rep.world = worldInfo(g); } draw();
  const run = async (only) => { rep.install = null; rep.installProgress = '0 %'; draw(); rep.install = await checkInstall((d, n) => { rep.installProgress = Math.round(100 * d / n) + ' % (' + d + '/' + n + ')'; if (d % 160 === 0 || d === n) draw(); }, only); draw(); };
  document.getElementById('dgFull').onclick = () => run(null);
  if (g) run(g.route?.data?.id); // tijdens een rit: meteen de bestanden van deze route controleren
  return rep;
}
