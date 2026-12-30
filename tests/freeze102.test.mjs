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
test('shaders worden voorbereid, ook voor verborgen objecten (camerawissel zonder compileren); sinds 10.2-late direct na het eerste beeld', () => {
  assert.match(G, /prewarmAll\?\.\(/); assert.match(R, /prewarmAll\(/);
});

// 10.2: constant aantal lichten (geen hercompilatie bij camerawissel cabine ↔ buiten)
import * as THREE from 'three';
import { createStableLights, effVisible, MAX_KEEP } from '../src/rendering/stableLights.js';
const mk = (T) => (T === 'Group' ? new THREE.Group() : T === 'SpotLight' ? new THREE.SpotLight(0xffffff, 0) : new THREE.PointLight(0xffffff, 0));
const countVis = (scene) => { const c = { PointLight: 0, SpotLight: 0 }; scene.traverseVisible((o) => { if (c[o.type] != null) c[o.type]++; }); return c; };
// wat de renderer als lichtlijst ziet (WebGL projectObject / WebGPU project): zichtbaar én op een laag van de camera
const seen = (scene, cam = new THREE.PerspectiveCamera()) => { const out = []; scene.traverseVisible((o) => { if (o.isLight && o.layers.test(cam.layers)) out.push(o); }); return out.sort((a, b) => a.id - b.id); };
test('stabiele lichten: de renderer ziet altijd dezelfde lichtobjecten (ids, volgorde) – ook onder WebGPU geen nieuwe shaders bij cabine verbergen', () => {
  const scene = new THREE.Scene(); const head = new THREE.SpotLight(0xffffff, 1); head.castShadow = true; scene.add(head); const cab = new THREE.Group(); cab.position.set(10, 2, -5); scene.add(cab);
  const lamps = []; for (let i = 0; i < 3; i++) { const L = new THREE.PointLight(0xffeedd, 2 + i, 12, 2); L.position.set(i, 1, 0); cab.add(L); lamps.push(L); } const desk = new THREE.SpotLight(0x88aaff, 3, 6, 0.5, 0.3, 1); desk.position.set(0, 1.5, 0); desk.target.position.set(0, 0, 1); cab.add(desk, desk.target);
  scene.updateMatrixWorld(true); const SL = createStableLights(scene, mk); SL.update(true);
  const ids0 = seen(scene).map(o => o.id); assert.equal(ids0.length, 5, 'zon/koplamp met schaduw + 3 punt + 1 spot');
  assert.ok(lamps.every(L => !L.layers.test(new THREE.PerspectiveCamera().layers)), 'echte cabinelichten buiten de lichtlijst (eigen laag)');
  assert.ok(head.layers.test(new THREE.PerspectiveCamera().layers), 'lichten met schaduw blijven ongemoeid');
  const pool = seen(scene).filter(o => o.userData.rwPlaceholder); assert.equal(pool.length, 4);
  const p0 = pool.find(o => o.isPointLight && o.intensity === 2); assert.ok(p0, 'pool neemt intensiteit over'); assert.equal(p0.distance, 12); assert.equal(p0.decay, 2); assert.equal(p0.color.getHex(), 0xffeedd);
  assert.deepEqual(p0.position.toArray(), [10, 3, -5], 'wereldpositie van de bron');
  const ps = pool.find(o => o.isSpotLight); assert.equal(ps.angle, 0.5); assert.equal(ps.penumbra, 0.3); assert.equal(ps.intensity, 3); assert.deepEqual(ps.target.position.toArray(), [10, 2, -4]);
  cab.position.x = 20; cab.visible = false; SL.update(); assert.deepEqual(seen(scene).map(o => o.id), ids0, 'cabine verborgen: zelfde objecten, zelfde volgorde');
  assert.ok(pool.every(o => o.intensity === 0), 'verborgen bron → intensiteit 0'); assert.equal(SL.placeholders, 4);
  cab.visible = true; SL.update(); assert.deepEqual(seen(scene).map(o => o.id), ids0); assert.equal(pool.find(o => o.isPointLight && o.intensity === 2).position.x, 20, 'positie volgt de bron zonder beeld vertraging'); assert.equal(SL.placeholders, 0);
});
test('stabiele lichten: pool groeit eenmalig met nieuwe lichten, krimpt nooit; effVisible volgt de ouders; begrensd (overschot blijft echt)', () => {
  const scene = new THREE.Scene(); const g = new THREE.Group(); scene.add(g); const L = new THREE.PointLight(); g.add(L);
  assert.equal(effVisible(L, scene), true); g.visible = false; assert.equal(effVisible(L, scene), false); g.visible = true;
  const SL = createStableLights(scene, mk); SL.update(true); assert.equal(SL.hw.PointLight, 1);
  const extra = new THREE.Group(); scene.add(extra); for (let i = 0; i < 3; i++) extra.add(new THREE.PointLight()); SL.update(true); assert.equal(SL.hw.PointLight, 4);
  const ids = seen(scene).map(o => o.id); extra.visible = false; SL.update(true); assert.equal(SL.hw.PointLight, 4); assert.deepEqual(seen(scene).map(o => o.id), ids);
  const many = new THREE.Group(); scene.add(many); for (let i = 0; i < MAX_KEEP + 5; i++) many.add(new THREE.PointLight(0xffffff, 1)); SL.update(true);
  assert.equal(SL.hw.PointLight, MAX_KEEP); const vis = seen(scene).filter(o => o.isPointLight); assert.equal(vis.filter(o => o.userData.rwPlaceholder).length, MAX_KEEP);
  assert.equal(vis.filter(o => !o.userData.rwPlaceholder).length, 1 + 0 + MAX_KEEP + 5 - MAX_KEEP, 'wat niet in de pool past, wordt gewoon zelf getekend (geen licht verdwijnt)');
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
  // 10.2-fix geheugenlek: een wereldblok wordt als geheel uit de scène gehaald (world.js: scene.remove(ch.group)); de dwarsliggers
  // houden dan nog een ouder (de losgekoppelde groep). Ze moeten toch uit de lijst, anders blijft het hele blok in het geheugen.
  const chunk = new THREE.Group(); const s1 = new THREE.Mesh(geo), s2 = new THREE.Mesh(geo); chunk.add(s1, s2); scene.add(chunk); C.add(s1, 450); C.add(s2, 450);
  C.update(cam); assert.equal(C.size, 2); scene.remove(chunk); C.update(cam); assert.equal(C.size, 0, 'losgekoppeld blok: geen verwijzing meer');
  const deep = new THREE.Group(), mid = new THREE.Group(), s3 = new THREE.Mesh(geo); deep.add(mid); mid.add(s3); scene.add(deep); C.add(s3, 450); C.update(cam); assert.equal(C.size, 1, 'diep in de scène blijft staan');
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

// 10.2: niet-blokkerende voorverwarming zonder de wereld aan te raken; WebGPU: één vervanger per shadercombinatie
test('prewarmAll: wereld onaangeroerd, één vervanger per shadercombinatie (WebGPU), wacht niet, texturen alleen dichtbij', async () => {
  const { Renderer } = await import('../src/rendering/renderer.js');
  const mk = () => { const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(60, 1.5, 0.1, 2000); scene.add(camera); camera.updateMatrixWorld();
    const tex = (n) => { const t = new THREE.Texture(); t.name = n; return t; }; const shownMat = new THREE.MeshStandardMaterial();
    const nearHidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex('near') })); nearHidden.visible = false; nearHidden.position.set(0, 0, -50);
    const farHidden = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ map: tex('far'), normalMap: tex('farN') })); farHidden.visible = false; farHidden.position.set(0, 0, -5000);
    const twinA = new THREE.Mesh(new THREE.BoxGeometry(), farHidden.material); twinA.visible = false; twinA.position.set(0, 0, -6000); // zelfde combinatie als farHidden → geen extra vervanger
    const sameAsShown = new THREE.Mesh(new THREE.BoxGeometry(), shownMat); sameAsShown.visible = false; // al gedekt door het zichtbare object
    const sameShader = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial({ color: 0xff0000, roughness: 0.2 })); sameShader.visible = false; // ander materiaal, zelfde shader → geen vervanger
    const physical = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshPhysicalMaterial({ clearcoat: 1 })); physical.visible = false; // andere shader → wel
    const nodeMat = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshStandardMaterial()); nodeMat.material.colorNode = { isNode: true }; nodeMat.visible = false; // eigen node-graaf → per materiaal
    const shown = new THREE.Mesh(new THREE.BoxGeometry(), shownMat); shown.position.set(0, 0, -10); scene.add(nearHidden, farHidden, twinA, sameAsShown, sameShader, physical, nodeMat, shown); scene.updateMatrixWorld(true);
    return { scene, camera, nearHidden, farHidden, shown, physical, nodeMat }; };
  // WebGPU-pad: echte scène niet compileren (zou volledige buffers maken), alleen vervangers met mini-geometrie
  { const W = mk(); const calls = []; let resolveCompile; const inited = [];
    const fake = { scene: W.scene, camera: W.camera, _stableL: null, stableLights() {}, _warmPrep() {},
      renderer: { compileAsync(sc, cam, target) { const vis = []; sc.traverseVisible(o => { if (o.isMesh) vis.push(o); }); calls.push({ own: sc === W.scene, target: target === W.scene, n: vis.length, mats: vis.map(o => o.material), geos: vis.map(o => o.geometry) }); return new Promise(r => { resolveCompile = r; }); }, initTexture(t) { inited.push(t.name); }, info: { programs: [], memory: { geometries: 3, textures: 1 } } } };
    const job = Renderer.prototype.prewarmAll.call(fake, 2000, { radius: 400 });
    assert.equal(calls.length, 1); assert.ok(!calls[0].own && calls[0].target, 'alleen een tijdelijke scène met de lichten van de wereld');
    assert.equal(calls[0].n, 5, 'vijf unieke shaders (zichtbaar, near, far, clearcoat, node-graaf); tweeling, dubbel en zelfde-shader overgeslagen');
    assert.ok(calls[0].mats.includes(W.nearHidden.material) && calls[0].mats.includes(W.farHidden.material) && calls[0].mats.includes(W.shown.material) && calls[0].mats.includes(W.physical.material) && calls[0].mats.includes(W.nodeMat.material));
    assert.ok(calls[0].geos.every(g => g.attributes.position.count <= 3), 'mini-geometrie, geen kopie van de echte buffers');
    assert.equal(W.nearHidden.visible, false); assert.equal(W.shown.frustumCulled, true, 'wereld nooit gewijzigd');
    let settled = false; job.then(() => { settled = true; }); await new Promise(r => setTimeout(r, 20)); assert.equal(settled, false, 'wacht op de compilatie, maar blokkeert de aanroeper niet');
    resolveCompile(); const out = await job;
    assert.ok(out.compileMs >= 0); assert.deepEqual(inited, ['near'], 'alleen texturen binnen de straal'); assert.equal(out.hidden, 7); assert.equal(out.reps, 5); }
  // WebGL2-pad: compile() neemt alle objecten al mee → geen vervangers
  { const W = mk(); const calls = []; const fake = { scene: W.scene, camera: W.camera, _stableL: null, stableLights() {}, _warmPrep() {},
      renderer: { isWebGLRenderer: true, compileAsync(sc) { calls.push(sc === W.scene); return Promise.resolve(); }, initTexture() {}, info: { programs: [], memory: {} } } };
    const out = await Renderer.prototype.prewarmAll.call(fake, 2000, { radius: 400 }); assert.deepEqual(calls, [true]); assert.equal(out.reps, 0); }
});

test('miniGeometry: zelfde vertex-indeling (namen, itemSize, type, normalized, interleaving, instancing, index, groepen), 3 hoekpunten', async () => {
  const { miniGeometry } = await import('../src/rendering/renderer.js');
  const g = new THREE.BoxGeometry(); g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(g.attributes.position.count * 4), 4, true));
  const ib = new THREE.InterleavedBuffer(new Float32Array(g.attributes.position.count * 5), 5); g.setAttribute('uv1', new THREE.InterleavedBufferAttribute(ib, 2, 3));
  g.setAttribute('iScale', new THREE.InstancedBufferAttribute(new Float32Array(30), 3));
  const m = miniGeometry(g, [new THREE.MeshBasicMaterial(), new THREE.MeshBasicMaterial()]);
  assert.deepEqual(Object.keys(m.attributes).sort(), Object.keys(g.attributes).sort());
  for (const k of Object.keys(g.attributes)) { const a = g.attributes[k], b = m.attributes[k];
    assert.equal(b.itemSize, a.itemSize, k); assert.equal(b.normalized, a.normalized, k); assert.equal(!!b.isInterleavedBufferAttribute, !!a.isInterleavedBufferAttribute, k); assert.equal(!!b.isInstancedBufferAttribute, !!a.isInstancedBufferAttribute, k);
    const arr = (x) => x.isInterleavedBufferAttribute ? x.data.array : x.array; assert.equal(arr(b).constructor, arr(a).constructor, k); if (a.isInterleavedBufferAttribute) { assert.equal(b.data.stride, a.data.stride); assert.equal(b.offset, a.offset); } }
  assert.ok(m.attributes.position.count <= 3); assert.ok(m.index && m.index.count === 3 && m.index.array.constructor === g.index.array.constructor); assert.equal(m.groups.length, 2);
  const mg = new THREE.BoxGeometry(); mg.morphAttributes.position = [mg.attributes.position.clone()]; assert.equal(miniGeometry(mg, null), null, 'morph: origineel gebruiken');
});

// 10.2 benchmarkpakket voor echte toestellen
test('standaardbenchmark: zelfde rit en profielen als de prestatietest van 10.1, met camerawissels', async () => {
  const B = await import('../src/core/benchmark.js');
  const o = B.standardOpts(); assert.deepEqual(o.profiles, B.BENCH.profiles); assert.equal(o.camSwitches, 30); assert.equal(o.standard, 'rw-standard-10.2'); assert.ok(o.renderers.includes('webgl2'));
  const src = fs.readFileSync(new URL('../src/core/benchmark.js', import.meta.url), 'utf8'); assert.match(src, /camSwitch: camSw/); assert.match(src, /appVersion: VERSION/);
});
test('versievergelijking: alleen gelijke sleutels, software gemarkeerd, geen hardwareclaim', async () => {
  const C = await import('../tools/bench/compare102.mjs');
  const mk = (ver, fps, gpu = 'Apple M2') => ({ appVersion: ver, scene: 'route', screen: { w: 1440, h: 900, dpr: 2 }, results: [{ gpu, renderer: 'webgl2', profile: 'm4balanced', stats: { avgFps: fps, low1Fps: fps / 2, p95: 1000 / fps * 1.5, p99: 1000 / fps * 2 }, drawCalls: 900 }] });
  const rows = [...C.rowsOf('10.1', mk(null, 40)), ...C.rowsOf(null, mk('10.2', 50)), ...C.rowsOf(null, mk('10.2', 99, 'SwiftShader Device'))];
  const cmp = C.compare(rows, '10.1', '10.2'); assert.equal(cmp.length, 2);
  const hw = cmp.find(c => c.hw === 'hardware'); assert.equal(hw.a.avg, 40); assert.equal(hw.b.avg, 50);
  const sw = cmp.find(c => c.hw === 'software'); assert.equal(sw.a.n, 0); assert.equal(sw.a.avg, null);
  const md = C.toMarkdown(cmp); assert.match(md, /40 → 50 \| \+25 %/); assert.match(md, /softwarerendering/);
});
test('10.2 Instant Loading + Camera Engine: voorverwarmen pas na het eerste beeld; avatar vooraf (verborgen) voor rollen die lopen', () => {
  const G = fs.readFileSync('src/gameplay/game.js', 'utf8');
  const fe = G.indexOf("await this.awaitFirstExposure(); mark('firstExposure');"), pw = G.indexOf('this.r.prewarmAll?.('), av = G.indexOf('this.ensureAvatar(); await Promise.race([this._avP');
  assert.ok(fe > 0 && pw > fe, 'prewarmAll na awaitFirstExposure'); assert.ok(av > fe && av < pw, 'avatar vóór het voorverwarmen');
  assert.match(G, /case 'tp': \{[^\n]*\n\s*const av = this\.ensureAvatar\(\);/);
  assert.match(G, /ensureAvatar\(\) \{[\s\S]{0,900}g\.visible = false; this\.r\.scene\.add\(g\)/);
});
