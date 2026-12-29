// 10.1: eerste zichtbare beeld na het laadscherm – belichting gemeten vóór het laadscherm verdwijnt
import test from 'node:test'; import assert from 'node:assert/strict';
import { Game } from '../src/gameplay/game.js';

function fakeGame({ measureAfter = 2, live = true } = {}) {
  const r = { drawN: 0, eye: { lum0: null }, exposureLive: () => live, frames: [] };
  const g = Object.create(Game.prototype); g.r = r; g.running = true; g.calls = 0;
  // frame(0): rendert een beeld; de (asynchrone) meting komt na `measureAfter` beelden binnen
  g.frame = (dt) => { g.calls++; r.frames.push({ dt, k: r.eye.lum0 == null ? 1 : 1.7 }); r.drawN++; if (r.drawN >= measureAfter) r.eye.lum0 = 0.11; };
  return g;
}
test('eerste beeld: start() wacht tot de oogaanpassing gemeten heeft én een beeld met die belichting gerenderd is', async () => {
  globalThis.document = { hidden: false };
  try {
    const g = fakeGame({ measureAfter: 3 }); await g.awaitFirstExposure(5000);
    assert.equal(g.r.eye.lum0, 0.11, 'gemeten');
    assert.ok(g.r.frames.every(f => f.dt === 0), 'zonder simulatietijd (frame(0))');
    assert.equal(g.r.frames.at(-1).k, 1.7, 'het laatste beeld vóór het einde van het laadscherm heeft de gemeten belichting');
    assert.equal(g.calls, 4, '3 beelden tot de meting + 1 beeld met de juiste belichting');
  } finally { delete globalThis.document; }
});
test('eerste beeld: zonder oogaanpassing (uitgeschakeld/fotomodus) geen extra beelden en geen wachttijd', async () => {
  globalThis.document = { hidden: false };
  try { const g = fakeGame({ live: false }); const t0 = Date.now(); await g.awaitFirstExposure(5000); assert.equal(g.calls, 0); assert.ok(Date.now() - t0 < 50); }
  finally { delete globalThis.document; }
});
test('eerste beeld: begrensd in de tijd (geen eindeloos laadscherm als er nooit gemeten wordt)', async () => {
  globalThis.document = { hidden: false };
  try { const g = fakeGame({ measureAfter: 1e9 }); const t0 = Date.now(); await g.awaitFirstExposure(200); const ms = Date.now() - t0; assert.ok(ms >= 190 && ms < 1500, 'gestopt na ' + ms + ' ms'); }
  finally { delete globalThis.document; }
});
test('eerste beeld: stopt meteen als de rit tijdens het wachten beëindigd wordt', async () => {
  globalThis.document = { hidden: false };
  try { const g = fakeGame({ measureAfter: 1e9 }); setTimeout(() => { g.running = false; }, 60); const t0 = Date.now(); await g.awaitFirstExposure(5000); assert.ok(Date.now() - t0 < 1000); }
  finally { delete globalThis.document; }
});
