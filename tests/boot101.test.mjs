// 10.0.1 Main Menu & Startup Engine – statische regressietests (geen browser nodig; de browsertest is tests/e2e/menu101.cjs).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'fs'; import vm from 'vm'; import { execFileSync } from 'child_process';
const html = fs.readFileSync('index.html', 'utf8'); const boot = fs.readFileSync('src/boot/boot.inline.js', 'utf8');
const strip = (s) => s.replace(/<[^>]+>/g, '').replace(/&[a-z]+;/g, 'x').trim();
const menu = html.slice(html.indexOf('<section id="menu"'), html.indexOf('</section>', html.indexOf('<section id="menu"')));
const dict = (l) => JSON.parse(fs.readFileSync(`data/i18n/${l}.json`, 'utf8'));

test('elke hoofdmenuknop heeft een statische terugvaltekst (ook zonder JavaScript of als de taal niet laadt)', () => {
  const btns = [...menu.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]; assert.ok(btns.length >= 20, 'aantal knoppen ' + btns.length);
  const empty = btns.filter(([, a, inner]) => !strip(inner)).map(([, a]) => /id="([^"]+)"/.exec(a)?.[1]); assert.deepEqual(empty, []);
});
test('geen leeg element met data-i18n in index.html, en elke sleutel bestaat in NL/FR/DE/EN', () => {
  const els = [...html.matchAll(/<(\w+)\b[^>]*\bdata-i18n="([^"]+)"[^>]*>([\s\S]*?)<\/\1>/g)];
  assert.ok(els.length > 40); const empty = els.filter((m) => !strip(m[3])).map((m) => m[2]); assert.deepEqual(empty, []);
  for (const l of ['nl', 'fr', 'de', 'en']) { const d = dict(l); const miss = [...new Set(els.map((m) => m[2]))].filter((k) => !(k in d)); assert.deepEqual(miss, [], l); }
});
test('opstartscript staat ongewijzigd inline in index.html en is een gewoon (niet-module) script zonder moderne syntaxis', () => {
  execFileSync(process.execPath, ['tools/boot/inline.mjs', '--check']);
  new vm.Script(boot); // gooit bij een syntaxisfout
  assert.ok(!/^\s*(import|export)\s/m.test(boot), 'geen import/export'); assert.ok(!/=>/.test(boot), 'geen pijlfuncties (oude Safari)'); assert.ok(!/`/.test(boot), 'geen template literals');
  assert.ok(!/\b(let|const)\s/.test(boot.replace(/\/\/.*$/gm, '')), 'alleen var');
  assert.ok(html.indexOf('<!-- rw-boot:start') < html.indexOf('<!-- 9.4 Online-poort'), 'opstartscript vóór de poort');
});
test('opstartscript: alle teksten in NL/FR/DE/EN, alle vereiste functies', () => {
  const T = vm.runInNewContext('(' + boot.slice(boot.indexOf('{', boot.indexOf('var T = ')), boot.indexOf('};', boot.indexOf('var T = ')) + 1) + ')');
  const keys = Object.keys(T.nl).sort(); for (const l of ['en', 'fr', 'de']) assert.deepEqual(Object.keys(T[l]).sort(), keys, l);
  for (const f of ['B.start', 'B.step', 'B.menuReady', 'B.fail', 'B.notReady', 'B.diag', 'unregisterSW', 'supportsImportMap', "'rw.safeMode'", "addEventListener('click'"]) assert.ok(boot.includes(f), f);
  assert.ok(!/localStorage\.(removeItem|clear)\((?!k\))/.test(boot), 'raakt geen saves/instellingen aan');
});
test('de poort start de game via RWBoot (laadscherm, opnieuw proberen, foutmelding) en niet meer rechtstreeks', () => {
  const gate = html.slice(html.indexOf('function start(info)'), html.indexOf('function start(info)') + 600);
  assert.match(gate, /window\.RWBoot\.start\(\)/); assert.doesNotMatch(gate, /sc\.src = 'src\/main\.js'/);
});
test('main.js meldt stappen, menu-klaar en fouten; knopacties vangen hun fouten op; showroom is optioneel', () => {
  const m = fs.readFileSync('src/main.js', 'utf8'); const ui = fs.readFileSync('src/ui/ui.js', 'utf8');
  for (const s of ["BOOT?.step?.('lang')", "BOOT?.step?.('data')", "BOOT?.step?.('menu')", 'BOOT?.menuReady?.()', 'BOOT.fail(this._stage, e)', 'withRetry(() => loadData()', 'this.actionError(id, e)']) assert.ok(m.includes(s), s);
  assert.match(ui, /try \{ this\._startShowroom\(\); \} catch/);
  // Cloud Save wordt vóór 'menu klaar' binnengehaald (met tijdslimiet); herladen na een download gebeurt dus achter het laadscherm
  const cu = fs.readFileSync('src/ui/cloudUI.js', 'utf8');
  assert.ok(/await Promise\.race\(\[import\('\.\/ui\/cloudUI\.js'\)/.test(m), 'cloud wordt afgewacht'); assert.ok(m.includes("BOOT?.step?.('cloud')"));
  assert.ok(m.indexOf("BOOT?.step?.('cloud')") < m.indexOf("BOOT?.step?.('menu')") || m.indexOf('if (this._reloading) return;') < m.indexOf('BOOT?.menuReady?.()'), 'geen menu-klaar tijdens herladen');
  assert.ok(m.includes('if (this._reloading) return;')); assert.ok(cu.includes('app._reloading = true; location.reload()'));
});
test('versiegebonden service worker en veilige cache-overzetting (saves worden niet aangeraakt)', () => {
  const sw = fs.readFileSync('sw.js', 'utf8'), packs = fs.readFileSync('src/world/packs.js', 'utf8'), m = fs.readFileSync('src/main.js', 'utf8');
  assert.match(m, /register\('\.\/sw\.js\?v=' \+ encodeURIComponent\(VERSION\), \{ updateViaCache: 'none' \}\)/);
  const swCache = /const CACHE = '([^']+)'/.exec(sw)[1], pkCache = /export const CACHE = '([^']+)'/.exec(packs)[1]; assert.equal(swCache, pkCache); assert.equal(swCache, 'rw-packs-v2');
  for (const s of [sw, packs]) { assert.match(s, /'rw-packs-v1'/); assert.match(s, /locks\.request\('rw-cache-migrate'/); assert.match(s, /if \(!missing\) await caches\.delete\(old\)/); assert.doesNotMatch(s.replace(/\/\/.*$/gm, ''), /localStorage|indexedDB/); }
});
