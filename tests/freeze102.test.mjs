// 10.2 Freeze Prevention: waakhond (core/watchdog.js) en de koppeling in main.js/renderers.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { createWatchdog } from '../src/core/watchdog.js';

test('waakhond: normale beelden geven geen hapering, een uitschieter wel (met de laatste actie)', () => {
  const W = createWatchdog(); let t = 0; for (let i = 0; i < 30; i++) { t += 16; assert.equal(W.beat(t, 16), null); }
  W.action('cam:chase', t); t += 1500; const h = W.beat(t, 1500); assert.equal(h.kind, 'hitch'); assert.equal(h.after, 'cam:chase'); assert.equal(W.hitches, 1);
});
test('waakhond: trage toestellen (beelden van 300 ms) tellen niet als hapering, 4× de mediaan wel', () => {
  const W = createWatchdog(); let t = 0; for (let i = 0; i < 30; i++) { t += 300; assert.equal(W.beat(t, 300), null); }
  assert.equal(W.beat(t + 900, 900), null); assert.equal(W.beat(t + 2400, 1500).kind, 'hitch');
});
test('waakhond: blokkade alleen als het spel zichtbaar loopt; eenmalig per blokkade; hervat na een beeld', () => {
  const W = createWatchdog({ stallMs: 5000 }); W.beat(0, 16);
  assert.equal(W.check(4000, true), null); assert.equal(W.check(6000, true), 'stall'); assert.equal(W.check(7000, true), null);
  W.beat(8000, 16); assert.equal(W.log.at(-1).kind, 'resumed');
  assert.equal(W.check(20000, false), null); assert.equal(W.check(21000, true), null, 'verborgen tabblad is geen blokkade');
});
test('waakhond: herstel pas als er na de blokkade nog altijd geen beeld komt (20 s); trage beelden nooit', () => {
  const W = createWatchdog({ stallMs: 5000, recoverMs: 20000 }); let t = 0; const r = [];
  for (let k = 0; k < 5; k++) { W.beat(t, 6000); t += 6000; r.push(W.check(t, true)); } // elke 6 s één beeld: traag maar levend
  assert.ok(!r.includes('recover'), 'traag toestel → geen herstel'); W.beat(t, 16);
  assert.equal(W.check(t + 6000, true), 'stall'); assert.equal(W.check(t + 15000, true), null); assert.equal(W.check(t + 21000, true), 'recover'); assert.equal(W.check(t + 30000, true), null, 'eenmalig');
  assert.equal(W.recovers, 1);
});
test('waakhond: foutenstorm → eerst errorStorm (kwaliteit omlaag), na drie stormen herstel', () => {
  const W = createWatchdog(); let t = 0; const out = [];
  for (let s = 0; s < 3; s++) for (let i = 0; i < 5; i++) { t += 100; const x = W.error(t, new Error('x')); if (x) out.push(x); }
  assert.deepEqual(out, ['errorStorm', 'errorStorm', 'recover']);
});
test('waakhond: logboek blijft begrensd', () => { const W = createWatchdog(); for (let i = 0; i < 100; i++) W.event(i, 'x'); assert.equal(W.log.length, 40); });

const MAIN = fs.readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const R = fs.readFileSync(new URL('../src/rendering/renderer.js', import.meta.url), 'utf8');
const B = fs.readFileSync(new URL('../src/rendering/backend.js', import.meta.url), 'utf8');
const G = fs.readFileSync(new URL('../src/gameplay/game.js', import.meta.url), 'utf8');
test('main.js: waakhond in de spellus (beat, error, check elke seconde) en ritherstel vanuit een momentopname', () => {
  assert.match(MAIN, /createWatchdog\(/); assert.match(MAIN, /wd\.beat\(/); assert.match(MAIN, /wd\.error\(/); assert.match(MAIN, /W\.check\(performance\.now\(\)/);
  assert.match(MAIN, /recoverRide\(/); assert.match(MAIN, /serialize\(\)/);
});
test('WebGL-contextverlies en WebGPU-apparaatverlies worden afgehandeld (niet alleen genoteerd)', () => {
  assert.match(R, /webglcontextlost/); assert.match(R, /webglcontextrestored/);
  assert.match(B, /rw:gpu-lost/); assert.match(MAIN, /rw:gpu-lost/);
});
test('shaders worden vóór het einde van het laadscherm voorbereid, ook voor verborgen objecten (camerawissel zonder compileren)', () => {
  assert.match(G, /prewarmAll\?\.\(/); assert.match(R, /prewarmAll\(/);
});

// 10.2: constant aantal lichten (geen hercompilatie bij camerawissel cabine ↔ buiten)
import * as THREE from 'three';
import { createStableLights, effVisible } from '../src/rendering/stableLights.js';
const mk = (T) => (T === 'Group' ? new THREE.Group() : T === 'SpotLight' ? new THREE.SpotLight(0xffffff, 0) : new THREE.PointLight(0xffffff, 0));
const countVis = (scene) => { const c = { PointLight: 0, SpotLight: 0 }; scene.traverseVisible((o) => { if (c[o.type] != null) c[o.type]++; }); return c; };
test('stabiele lichten: cabine verbergen laat het aantal zichtbare punt-/spotlichten gelijk (plaatsvervangers, intensiteit 0)', () => {
  const scene = new THREE.Scene(); const head = new THREE.SpotLight(0xffffff, 1); scene.add(head); const cab = new THREE.Group(); scene.add(cab);
  for (let i = 0; i < 3; i++) cab.add(new THREE.PointLight(0xffffff, 1)); cab.add(new THREE.SpotLight(0xffffff, 1));
  const SL = createStableLights(scene, mk); SL.update(true); const before = countVis(scene); assert.deepEqual(before, { PointLight: 3, SpotLight: 2 });
  cab.visible = false; SL.update(); assert.deepEqual(countVis(scene), before, 'zelfde telling met verborgen cabine'); assert.equal(SL.placeholders, 4);
  scene.traverseVisible((o) => { if (o.userData.rwPlaceholder) assert.equal(o.intensity, 0); });
  cab.visible = true; SL.update(); assert.deepEqual(countVis(scene), before, 'terug in de cabine: geen plaatsvervangers'); assert.equal(SL.placeholders, 0);
});
test('stabiele lichten: lichten met schaduw tellen niet mee; begrensd; effVisible volgt de ouders', () => {
  const scene = new THREE.Scene(); const g = new THREE.Group(); scene.add(g); const L = new THREE.PointLight(); g.add(L);
  assert.equal(effVisible(L, scene), true); g.visible = false; assert.equal(effVisible(L, scene), false);
  const sh = new THREE.PointLight(); sh.castShadow = true; scene.add(sh); const many = new THREE.Group(); scene.add(many); for (let i = 0; i < 10; i++) many.add(new THREE.PointLight());
  const SL = createStableLights(scene, mk); SL.update(true); assert.equal(SL.hw.PointLight, 6); many.visible = false; SL.update(); assert.ok(SL.placeholders <= 6);
});

// 10.2: afstandsgrens voor fijne details (dwarsliggers)
import { createDistCull } from '../src/rendering/distCull.js';
test('distCull: verbergt voorbij de grens (rand van de omhullende bol), hysterese 10 %, profielfactor, afgebroken objecten vallen weg', () => {
  const scene = new THREE.Scene(); const geo = new THREE.BoxGeometry(2, 2, 2); geo.computeBoundingSphere(); const m = new THREE.Mesh(geo); m.position.set(500, 0, 0); scene.add(m); scene.updateMatrixWorld(true);
  const C = createDistCull(); C.add(m, 450); const cam = { x: 0, y: 0, z: 0 }; const r = geo.boundingSphere.radius;
  C.update(cam); assert.equal(m.visible, false, '500 m - r > 450 m');
  cam.x = 500 - 450 + r - 10; C.update(cam); assert.equal(m.visible, false, 'binnen de grens maar niet binnen de hysterese');
  cam.x = 500 - 400; C.update(cam); assert.equal(m.visible, true);
  cam.x = 500 - 440 - r; C.update(cam); assert.equal(m.visible, true, 'zichtbaar blijft zichtbaar tot de grens');
  C.update({ x: 0, y: 0, z: 0 }, 1.2); assert.equal(m.visible, true, 'factor 1,2: grens 540 m');
  scene.remove(m); C.update(cam); assert.equal(C.size, 0);
});
test('trackMesh: dwarsliggers in blokken met afstandsgrens', async () => {
  const src = fs.readFileSync(new URL('../src/railway/trackMesh.js', import.meta.url), 'utf8');
  assert.match(src, /SLEEPER_BLOCK/); assert.match(src, /DIST_CULL\.add\(m, SLEEPER_FAR\)/);
});

// 10.2 Adaptive Graphics: zes hoofdprofielen, oude profielen blijven geldig
test('profielen: zes hoofdprofielen bestaan, elk oud profiel hoort bij een hoofdprofiel, oplopende zwaarte', async () => {
  const S = await import('../src/core/settings.js');
  assert.deepEqual(S.MAIN_PROFILES, ['ultralight', 'mobile', 'balanced', 'high', 'ultra', 'cinematic']);
  for (const p of S.MAIN_PROFILES) assert.ok(S.PROFILES[p], p);
  for (const p of Object.keys(S.PROFILES)) assert.ok(S.MAIN_PROFILES.includes(S.mainProfileOf(p)), p + ' → ' + S.mainProfileOf(p));
  const w = (p) => S.PROFILES[p].view * (S.PROFILES[p].pixelRatio ** 2) * (1 + (S.PROFILES[p].shadows || 0) / 2048);
  for (let i = 1; i < S.MAIN_PROFILES.length; i++) assert.ok(w(S.MAIN_PROFILES[i]) > w(S.MAIN_PROFILES[i - 1]), S.MAIN_PROFILES[i]);
  for (const L of ['nl', 'en', 'fr', 'de', 'da']) { const d = JSON.parse(fs.readFileSync(new URL('../data/i18n/' + L + '.json', import.meta.url), 'utf8')); for (const p of S.MAIN_PROFILES) assert.ok(d['prof.' + p], L + ' prof.' + p); }
});

// 10.2 Performance Control Center: meetkern
import { createPerfStats } from '../src/core/perfStats.js';
import { frameStats as fsBench } from '../src/core/benchmark.js';
test('perfStats: ringbuffer, percentielen, wisseltijd = traagste frame na een actie, onderbroken actie gemarkeerd', () => {
  const P = createPerfStats({ size: 100, window: 5 });
  for (let i = 0; i < 150; i++) P.frame(i % 50 === 0 ? 100 : 16.7, 4);
  const s = P.summary(); assert.equal(s.frames, 100, 'buffer begrensd'); assert.equal(P.frames, 150); assert.ok(s.avgFps > 40 && s.avgFps < 60); assert.equal(s.max, 100); assert.equal(s.cpuAvgMs, 4);
  assert.deepEqual(s, { ...fsBench(Array.from(P.series().interval)), cpuAvgMs: 4 }, 'zelfde statistiek als de benchmark');
  P.action('cam:chase', 1000); P.frame(16.7); P.frame(240); P.frame(16.7); P.frame(16.7); P.frame(16.7);
  assert.deepEqual(P.actions.at(-1), { label: 'cam:chase', at: 1000, worstMs: 240 });
  P.action('cam:cab', 2000); P.frame(30); P.action('phone:open', 2100); for (let i = 0; i < 5; i++) P.frame(20);
  const a = P.actions; assert.equal(a.at(-2).label, 'cam:cab'); assert.equal(a.at(-2).cut, true); assert.equal(a.at(-2).worstMs, 30); assert.equal(a.at(-1).worstMs, 20);
  P.frame(NaN); P.frame(-1); assert.equal(P.frames, 150 + 5 + 1 + 5, 'ongeldige intervallen genegeerd');
});

// 10.2: niet-blokkerende voorverwarming – verborgen objecten alleen zichtbaar tijdens de synchrone compileeraanroep
test('prewarmAll: compileert verborgen/weggeknipte objecten, herstelt zichtbaarheid synchroon, wacht niet, texturen alleen dichtbij', async () => {
  const { Renderer } = await import('../src/rendering/renderer.js');
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(); scene.add(camera);
  const tex = (n) => { const t = new THREE.Texture(); t.name = n; return t; };
  const nearHidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex('near') })); nearHidden.visible = false; nearHidden.position.set(0, 0, -50);
  const farHidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex('far') })); farHidden.visible = false; farHidden.position.set(0, 0, -5000);
  const shown = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); scene.add(nearHidden, farHidden, shown);
  let seenAtCompile = null, resolveCompile; const inited = [];
  const fake = { scene, camera, _stableL: null, stableLights() {}, _warmPrep() {},
    renderer: { compileAsync(sc) { const vis = []; sc.traverseVisible(o => { if (o.isMesh) vis.push(o); }); seenAtCompile = vis.length; return new Promise(r => { resolveCompile = r; }); }, initTexture(t) { inited.push(t.name); }, info: { programs: [], memory: { geometries: 3, textures: 1 } } } };
  const job = Renderer.prototype.prewarmAll.call(fake, 2000, { radius: 400 });
  assert.equal(seenAtCompile, 3, 'tijdens de aanroep: alle meshes zichtbaar');
  assert.equal(nearHidden.visible, false); assert.equal(farHidden.visible, false); assert.equal(shown.frustumCulled, true, 'direct na de aanroep hersteld (geen await nodig)');
  let settled = false; job.then(() => { settled = true; }); await new Promise(r => setTimeout(r, 20)); assert.equal(settled, false, 'wacht op de compilatie, maar blokkeert de aanroeper niet');
  resolveCompile(); const out = await job; assert.ok(out.compileMs >= 0); assert.deepEqual(inited, ['near'], 'alleen texturen binnen de straal'); assert.equal(out.hidden, 2);
});
