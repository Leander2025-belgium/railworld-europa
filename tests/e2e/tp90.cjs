// E2E (9.0): derdepersoonscamera in passagiersmodus: avatar zichtbaar, camera achter de speler, niet door muren, lopen werkt; screenshot.
const { chromium } = require('playwright'); const { serve, BASE } = require('./serve.cjs'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const ctx = await b.newContext({ viewport: { width: 900, height: 520 } }); await serve(ctx);
  await ctx.addInitScript(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false })));
  const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
  await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
  await p.evaluate(c => window.__app.start(c), { mode: 'passenger', route: 'oostende-brussel', from: 'brugge', time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false });
  await p.waitForFunction(() => window.__game && window.__game.running && window.__game.player.space, null, { timeout: 400000, polling: 1000 });
  const r = await p.evaluate(() => { const g = window.__game, P = g.player; g.camWorldOverride = null; const sv = P.space.sv, pl = sv.st.platforms[0]; P.enterStation(sv, 10, 0.76, (pl.lat0 + pl.lat1) / 2, 0); g.setCam('tp'); g.cam.yaw = 0.3; g.cam.pitch = -0.15; return { cam: g.camMode }; });
  await p.waitForTimeout(4000);
  Object.assign(r, await p.evaluate(() => { const g = window.__game, P = g.player; const e = P.eyeWorld(), c = g.camera.position; const x0 = P.p.x, z0 = P.p.z, y0 = P.p.y, sp0 = P.space.kind;
    for (let i = 0; i < 60; i++) P.update(1 / 30, { fw: 1, st: 0 }, { portals: g.portals }); const walked = +Math.hypot(P.p.x - x0, P.p.z - z0).toFixed(2), to = [P.p.x, P.p.y, P.p.z].map(v => +v.toFixed(2));
    // tegen een muur: camera moet ingekort worden
    const B = P.space.sv.blocks.find(b => !b.open && b.y1 > 2 && (b.x1 - b.x0) > 2); let wall = null; if (B) { P.p.x = (B.x0 + B.x1) / 2; P.p.z = B.z1 + 0.5; P.p.y = B.y0; P.yaw = Math.PI / 2; P.thirdPerson(2.8); wall = +P.tpDist.toFixed(2); }
    return { avatar: !!g.avatar?.visible, behind: +Math.hypot(c.x - e.x, c.z - e.z).toFixed(2), walked, from: [x0, y0, z0].map(v => +v.toFixed(2)), to, sp0, wallDist: wall }; }));
  await p.evaluate(() => { const g = window.__game, P = g.player, sv = P.space.sv, pl = sv.st.platforms[0]; P.enterStation(sv, 10, 0.76, (pl.lat0 + pl.lat1) / 2, 0); g.cam.yaw = 2.6; g.cam.pitch = -0.12; });
  await p.waitForTimeout(3500); await p.screenshot({ path: path.join(OUT, 'thirdperson_brugge.png'), timeout: 240000 }).catch(() => errs.push('shot'));
  r.errors = errs; r.pass = r.avatar && r.behind > 1.5 && r.behind < 3.3 && r.walked > 1.5 && r.walked < 6 && Math.abs(r.to[1] - 0.76) < 0.1 && (r.wallDist == null || r.wallDist < 1.0) && !errs.length;
  fs.writeFileSync(path.join(OUT, 'tp90.json'), JSON.stringify(r, null, 1)); console.log(JSON.stringify(r)); await b.close(); process.exit(r.pass ? 0 : 1);
})();
