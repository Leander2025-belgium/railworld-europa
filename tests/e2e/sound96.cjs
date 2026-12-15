// 9.6 echte geluiden: alle opnames uit assets/audio/manifest.json laden en decoderen in de browser (SampleBank).
// Gebruik: NODE_PATH=... node tests/e2e/sound96.cjs
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs');
(async () => { const b = await chromium.launch(); const ctx = await b.newContext(); await serve(ctx); const p = await ctx.newPage(); await p.goto(BASE + 'index.html');
  const r = await p.evaluate(async () => { const { SampleBank } = await import('./src/audio/samples.js'); const S = new SampleBank(); const c = new OfflineAudioContext(1, 48000, 48000); const ok = await S.load(c); return { ok, n: S.buf.size, ids: [...S.buf.keys()], dur: [...S.buf.values()].map(x => +x.duration.toFixed(1)) }; });
  console.log(JSON.stringify(r)); await b.close(); })();
