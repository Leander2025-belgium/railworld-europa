// 10.2 Mobile Graphics Engine: Mobile HD-profiel, MSAA in beide renderers, minimale resolutie, automatische keuze en migratie.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const store = new Map(); globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
const S = await import('../src/core/settings.js'); const { autoProfile } = await import('../src/core/perf98.js'); const { autoQuality, newAQState } = await import('../src/core/autoQuality.js');

test('Mobile HD: 4× MSAA, 1,5 renderpixels per CSS-pixel, geen dure nabewerking, 30 FPS, resolutie niet onder 80 %', () => {
  const P = S.PROFILES.mobileHD; assert.ok(P);
  assert.equal(P.msaa, true); assert.equal(P.pixelRatio, 1.5); assert.equal(P.fpsCap, 30); assert.equal(P.resFloor, 0.8); assert.equal(P.dynRes, true);
  for (const k of ['taa', 'gtao', 'ssr', 'motionBlur', 'bloom', 'smaa']) assert.equal(!!P[k], false, k);
  assert.ok(P.pixelRatio > S.PROFILES.mobileQuality.pixelRatio && P.pixelRatio > S.PROFILES.mobile.pixelRatio, 'scherper dan de bestaande mobiele profielen');
  assert.equal(S.mainProfileOf('mobileHD'), 'mobile');
  for (const p of ['mobile', 'mobileQuality', 'tablet']) assert.equal(S.PROFILES[p].msaa, true, p); // bestaande mobiele profielen: anti-aliasing zonder extra resolutie
  for (const p of ['mobileSaver', 'ultralight', 'verylow', 'battery']) assert.ok(!S.PROFILES[p].msaa, p); // batterij/zwakste toestellen: ongewijzigd
  for (const l of ['nl', 'en', 'fr', 'de', 'da']) assert.ok(JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8'))['prof.mobileHD'], l);
});
test('automatische keuze: smartphones met WebGPU (iOS, of Android vanaf 8 GB) → Mobile HD; anders zoals 10.1', () => {
  const P = (i) => autoProfile(i).profile;
  assert.equal(P({ gpu: 'Apple GPU', mobile: true, ios: true, webgpu: true }), 'mobileHD');
  assert.equal(P({ gpu: 'Apple GPU', mobile: true, ios: true }), 'mobile', 'iPhone zonder WebGPU (ouder iOS)');
  assert.equal(P({ gpu: 'Adreno (TM) 750', mobile: true, memoryGB: 8, webgpu: true }), 'mobileHD');
  assert.equal(P({ gpu: 'Adreno (TM) 740', mobile: true, memoryGB: 8 }), 'mobileQuality');
  assert.equal(P({ gpu: 'Mali-G68', mobile: true, memoryGB: 4, webgpu: true }), 'mobile');
  assert.equal(P({ gpu: 'Mali-G52', mobile: true, memoryGB: 2, webgpu: true }), 'mobileSaver');
  assert.equal(P({ gpu: 'Apple GPU', mobile: true, tablet: true, ios: true, webgpu: true }), 'tablet');
  assert.equal(P({ gpu: 'Apple GPU', mobile: true, ios: true, webgpu: true, saveData: true }), 'mobileSaver');
  assert.equal(P({ gpu: 'Apple GPU', mobile: false, webgpu: true }), 'm4balanced', 'MacBook ongewijzigd');
});
test('automatische kwaliteit: met resFloor zakt de resolutie niet onder het minimum en gaan eerst de kwaliteitstrappen omlaag', () => {
  const run = (minRes) => { const D = newAQState(); let res = 1, level = 0; const trace = [];
    for (let i = 0; i < 1200; i++) { level = autoQuality(D, 1 / 15, 30, { res: () => res, setRes: (f) => { res = Math.max(0.5, Math.min(1, f)); }, level, dynRes: true, adaptive: true, minRes }); trace.push(res); }
    return { minSeen: Math.min(...trace), level }; };
  const hd = run(0.8); assert.ok(hd.minSeen >= 0.8 - 1e-9, 'resolutie ' + hd.minSeen); assert.ok(hd.level >= 1, 'kwaliteitstrap omlaag');
  const old = run(0); assert.ok(old.minSeen < 0.65, 'zonder minimum: zoals vroeger eerst de resolutie (' + old.minSeen + ')');
});
test('renderers: WebGPU-scènepass met 4× MSAA (zonder TAA/GTAO/dieptenabewerking); WebGL2 MSAA op het canvas als er geen composer is', () => {
  const gpu = fs.readFileSync('src/rendering/rendererGPU.js', 'utf8'), gl = fs.readFileSync('src/rendering/renderer.js', 'utf8');
  assert.match(gpu, /const msaa = !!\(g\.msaa && !wantTAA && !g\.gtao && !g\.ssr && !g\.motionBlur\)/); assert.match(gpu, /pass\(this\.scene, this\.camera, \{ samples: 4 \}\)/);
  assert.match(gl, /antialias: !!\(g0\.msaa && !\(g0\.pixelRatio >= 1 \|\| g0\.smaa\)\)/); assert.match(gl, /samples: r\.capabilities\.isWebGL2 \? 4 : 0/);
  // Mobile HD gaat in WebGL2 via de composer (pixelratio ≥ 1) en krijgt daar MSAA in de rendertarget
  assert.ok(S.PROFILES.mobileHD.pixelRatio >= 1);
});
test('migratie: een automatisch gekozen, nooit gewijzigd profiel wordt één keer opnieuw gekozen; een zelf gekozen profiel blijft', async () => {
  const nav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X)', language: 'nl', gpu: {}, maxTouchPoints: 5 }, configurable: true });
  try {
    store.set('tsd2.settings', JSON.stringify({ profile: 'mobile', profileAuto: { profile: 'mobile' }, lang: 'nl' }));
    let M = await import('../src/core/settings.js?mig=1'); assert.equal(M.settings.profile, 'mobileHD'); assert.equal(M.settings.profileAuto.v, M.AUTO_V); assert.equal(M.settings.profileAuto.was, 'mobile');
    store.set('tsd2.settings', JSON.stringify({ profile: 'mobile', profileAuto: { profile: 'mobileQuality' }, lang: 'nl' }));
    M = await import('../src/core/settings.js?mig=2'); assert.equal(M.settings.profile, 'mobile', 'zelf gekozen');
    store.set('tsd2.settings', JSON.stringify({ profile: 'mobile', lang: 'nl' }));
    M = await import('../src/core/settings.js?mig=3'); assert.equal(M.settings.profile, 'mobile', 'zonder automatische keuze: niets veranderen');
    store.set('tsd2.settings', JSON.stringify({ profile: 'mobile', profileAuto: { profile: 'mobile', v: 102 }, lang: 'nl' }));
    M = await import('../src/core/settings.js?mig=4'); assert.equal(M.settings.profile, 'mobile', 'al gemigreerd: niet opnieuw');
  } finally { if (nav) Object.defineProperty(globalThis, 'navigator', nav); else delete globalThis.navigator; }
});
