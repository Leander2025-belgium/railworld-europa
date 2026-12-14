// 9.3 hulpmiddel: start passagiersmodus in Oostende en voert een JS-bestand (async functie-body) uit in de pagina; print het resultaat.
// Gebruik: NODE_PATH=... node tests/e2e/probe93.cjs <script.js> [webgl2|webgpu]
const { chromium } = require('playwright'); const fs = require('fs');
const { serve, BASE: BASE0, SECURE_BASE } = require('./serve.cjs'); const RND = process.argv[3] || 'webgl2'; const BASE = RND === 'webgpu' ? SECURE_BASE : BASE0;
(async () => {
  const code = fs.readFileSync(process.argv[2], 'utf8');
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 560 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
  await ctx.addInitScript((r) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: r, tutorialSeen: true })), RND);
  const p = await ctx.newPage(); p.on('pageerror', e => console.log('PAGEERROR', e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route: 'oostende-brussel', from: 'oostende', dir: 1, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: !!process.env.TRAFFIC, events: false, ...(process.env.START ? JSON.parse(process.env.START) : {}) });
  await p.waitForFunction(() => window.__game && window.__game.running && (window.__game.player?.space || window.__game.mode === 'driver'), null, { timeout: 600000, polling: 1000 });
  const r = await p.evaluate(new Function('return (async () => {' + code + '})()'));
  console.log(JSON.stringify(r, null, 1)); if (process.env.SHOT) { await p.waitForTimeout(3000); await p.screenshot({ path: process.env.SHOT, timeout: 300000 }); } await b.close();
})();
