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
