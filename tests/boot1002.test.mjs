// 10.0.2 regressietest – productiefout "Stage code · 58 % · src/main.js mislukt" in Safari achter Cloudflare (HTTP/2).
// Oorzaak: nginx liet per IP 64 gelijktijdige verzoeken toe; de browser vraagt de volledige modulegraaf (±246 bestanden) tegelijk op.
// Browser-/servertest met een echte HTTP/2-voorkant: tests/e2e/h2burst1002.cjs.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { build } from '../tools/boot/modules.mjs';
const conf = fs.readFileSync(new URL('../deploy/nginx/railworld.conf', import.meta.url), 'utf8');
const G = build();

test('1002-1 modulegraaf: geen ontbrekende bestanden, hoofdletterfouten, absolute paden, onbekende specifiers, ontbrekende exports of top-level await', () => {
  assert.deepEqual(G.problems, []); assert.ok(G.static.length > 100, 'statische graaf ' + G.static.length);
});
test('1002-2 src/modules.json is actueel (diagnose controleert alle codebestanden)', () => {
  const cur = JSON.parse(fs.readFileSync(new URL('../src/modules.json', import.meta.url), 'utf8'));
  assert.deepEqual(cur.static, G.static); assert.deepEqual(cur.dynamic, G.dynamic); assert.deepEqual(cur.edges, G.edges);
});
test('1002-3 nginx: /play/ heeft een eigen verbindingslimiet ruim boven de volledige modulegraaf', () => {
  const play = conf.slice(conf.indexOf('location ^~ /play/ {')); const blk = play.slice(0, play.indexOf('\n  }\n'));
  const m = blk.match(/limit_conn\s+(\w+)\s+(\d+);/); assert.ok(m, 'limit_conn in /play/ (anders geldt de algemene limiet)');
  const total = G.static.length + G.dynamic.length; assert.ok(+m[2] >= 2 * total, `limiet ${m[2]} < 2 × ${total} modules`);
  assert.match(conf, new RegExp('limit_conn_zone\\s+\\$rw_client_ip\\s+zone=' + m[1] + ':'));
  const srv = conf.match(/\n  limit_conn rw_conn (\d+);/); assert.ok(srv && +srv[1] < total, 'algemene limiet blijft voor website en API');
});
test('1002-4 noodmodus: de statische graaf van main.js bevat geen WebGPU-code', () => {
  assert.deepEqual(G.static.filter((f) => /three\.webgpu|three\.tsl|rendererGPU|physSkyGPU|GPU\.js$/.test(f)), []);
});
test('1002-5 opstartscript: modulecontrole met bestand, status, importketen en codefout (bestand/regel/stack)', () => {
  const b = fs.readFileSync(new URL('../src/boot/boot.inline.js', import.meta.url), 'utf8');
  for (const k of ['B.checkModules', 'chainTo', 'src/modules.json', 'B.moduleError', 'e.lineno', 'e.colno', 'e.error.stack', 'htmlNotJs']) assert.ok(b.includes(k), k);
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); assert.ok(html.includes('B.checkModules'), 'index.html bevat het bijgewerkte opstartscript');
});
