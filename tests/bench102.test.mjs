// 10.2 Hardware Benchmark: snel (±1 min) en uitgebreid (standaard 10.2), bereikbaar uit hoofdmenu en instellingen (zonder F8),
// rapport met laadtijd, renderresolutie en grafische instellingen.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
globalThis.localStorage ??= { getItem: () => null, setItem() { }, removeItem() { } };
globalThis.navigator ??= { language: 'nl', userAgent: 'node' };
const B = await import('../src/core/benchmark.js'); const { settings, PROFILES } = await import('../src/core/settings.js');

test('snelle benchmark: huidig profiel (ook automatisch gekozen), één renderer, 30 s + 12 camerawissels; uitgebreid = standaard 10.2', () => {
  const keep = settings.profile;
  settings.profile = 'high'; let q = B.quickOpts(); assert.deepEqual(q.profiles, ['high']); assert.equal(q.renderers, undefined); assert.equal(q.seconds, 45); assert.equal(q.camSwitches, 12); assert.equal(q.standard, 'rw-quick-10.2');
  settings.profile = 'custom'; assert.deepEqual(B.quickOpts().profiles, ['custom']);
  settings.profile = 'bestaatniet'; assert.deepEqual(B.quickOpts().profiles, ['m4balanced']); assert.ok(PROFILES.m4balanced);
  settings.profile = keep;
  const s = B.standardOpts(); assert.equal(s.standard, 'rw-standard-10.2'); assert.equal(s.camSwitches, 30); assert.deepEqual(s.profiles, B.BENCH.profiles);
  // ±1 min: opwarmen + meten + 12 wissels × 15 beelden (bij 30 FPS ≈ 6 s) laat ruimte voor het laden
  assert.ok(B.QUICK.warmup + B.QUICK.seconds + 12 * 15 / 30 <= 56);
  // uitgebreid: ±12 minuten met één of twee renderers (3 profielen): 10 min meten + per run ±20 s laden/opwarmen/wissels
  for (const runs of [3, 6]) { const tot = runs * (B.extendedSeconds(runs) + B.BENCH.warmup + 20) / 60; assert.ok(tot >= 10.5 && tot <= 13, `${runs} runs: ${tot} min`); }
  assert.ok(s.seconds >= 60 && s.seconds <= 200);
});
test('rapport: renderresolutie tegenover schermpixels en de gebruikte grafische instellingen', () => {
  globalThis.devicePixelRatio = 3; globalThis.innerWidth = 390; globalThis.innerHeight = 844;
  const g = { r: { renderer: { domElement: { clientWidth: 390, clientHeight: 844, width: 780, height: 1688 }, getPixelRatio: () => 2 } } };
  assert.deepEqual(B.resolutionOf(g), { cssW: 390, cssH: 844, dpr: 3, bufW: 780, bufH: 1688, pixelRatio: 2, scaleOfNative: 0.667 });
  assert.equal(B.resolutionOf({}), null);
  const G = B.graphicsOf(); assert.equal(G.profile, settings.profile); assert.ok(G.values && typeof G.values === 'object'); for (const v of Object.values(G.values)) assert.ok(v == null || ['number', 'boolean', 'string'].includes(typeof v));
  const html = B.benchTable({ results: [{ profile: 'high', renderer: 'webgl2', stats: {}, cpuMs: {}, loadMs: 8400, resolution: B.resolutionOf(g) }], gpu: 'Apple GPU', screen: { w: 390, h: 844, dpr: 3 }, recommend60: null });
  assert.match(html, /8,4/); assert.match(html, /780×1688/); assert.match(html, /67 %/);
});
test('bereikbaar zonder F8: knop in het hoofdmenu en in de instellingen; JSON-export', () => {
  const html = fs.readFileSync('index.html', 'utf8'), main = fs.readFileSync('src/main.js', 'utf8'), ui = fs.readFileSync('src/ui/ui.js', 'utf8');
  assert.match(html, /id="btnBenchMenu"/); assert.match(main, /on\('btnBenchMenu', \(\) => this\.ui\.benchChoice\(\)\)/);
  assert.match(ui, /benchChoice\(\) \{/); assert.match(ui, /id="btnBenchQuick"/); assert.match(ui, /B\.quickOpts\(\)/); assert.match(ui, /B\.standardOpts\(\)/); assert.match(ui, /application\/json/);
  for (const l of ['nl', 'en', 'fr', 'de']) assert.ok(JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8'))['menu.bench'], l);
});
