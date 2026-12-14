// Voor/na-vergelijking: draait identieke scenario's (route, trein, startstation, tijd, weer, camera) in een gegeven
// versie van de game en bewaart de screenshots. Gebruik:  node tests/e2e/compare_versions.cjs <game-map> <uitvoermap> [label]
// Voorbeeld: eerst met de uitgepakte 4.0-zip, dan met deze map; daarna liggen v4_xx.png en v5_xx.png naast elkaar.
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v';
const { serve, BASE } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const SC4 = [
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'drone', 'side']],
  ['hamburg-hannover', 'ice4', 'hamburg-hbf', ['cab', 'chase', 'drone', 'side']],
  ['brussel-koeln', 'ice406', 'brussel-zuid', ['cab', 'chase', 'drone', 'side']],
  ['antwerpen-rotterdam', 'ns_icng', 'antwerpen-centraal', ['cab', 'chase', 'drone']],
  ['garmisch-innsbruck', 'talent2', 'garmisch-partenkirchen', ['cab', 'chase']],
  ['albula', 'rhb_allegra', 'chur', ['cab', 'chase']],
  ['kobenhavn-odense', 'dsb_ic3', 'k-benhavn-h', ['chase']]];
// 6.0-set (SET=v6): dezelfde spelcamera's plus vaste standpunten die in beide versies identiek zijn:
//  st:<station>:<aerial|platform|head>  vrije camera in het lokale stelsel van het station;  int:<rijtuig>:<dek>  speler in het treininterieur
const SC6 = [
  ['brussel-koeln', 'ice406', 'brussel-zuid', ['cab', 'chase'], 1],
  ['paris-lille', 'tgv_duplex', 'paris-nord', ['cab', 'chase'], 1],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'st:oostende:aerial', 'st:oostende:head', 'int:1:0', 'int:1:1'], 1],
  ['brussel-koeln', 'ice406', 'liege-guillemins', ['st:liege-guillemins:aerial', 'st:liege-guillemins:platform'], 1],
  ['koeln-frankfurt', 'ice3', 'frankfurt-main-hbf', ['st:frankfurt-main-hbf:aerial', 'st:frankfurt-main-hbf:head', 'st:frankfurt-main-hbf:platform'], -1]];
// 9.3-set (SET=v93): Stations 4.0 tegenover 9.2, vanuit identieke vaste standpunten.
const SC93 = [
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['st:oostende:aerial', 'st:oostende:head', 'st:oostende:platform', 'int:1:1']],
  ['oostende-brussel', 'nmbs_m7', 'brugge', ['st:brugge:aerial', 'st:brugge:platform']],
  ['oostende-brussel', 'nmbs_m7', 'gent-sint-pieters', ['st:gent-sint-pieters:aerial', 'st:gent-sint-pieters:platform']],
  ['oostende-brussel', 'nmbs_m7', 'brussel-zuid', ['st:brussel-zuid:aerial', 'st:brussel-zuid:head'], -1],
  ['brussel-antwerpen', 'nmbs_m7', 'antwerpen-centraal', ['st:antwerpen-centraal:aerial', 'st:antwerpen-centraal:head'], -1]];
const SC = process.env.SET === 'v6' ? SC6 : process.env.SET === 'v93' ? SC93 : SC4;
async function view(p, cam) {
  if (cam.startsWith('st:')) { const [, id, kind] = cam.split(':'); return p.evaluate(([id, kind]) => { const g = window.__game; let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === id) sv = v; if (!sv) return false;
      const z = sv.st.platforms.flatMap(q => [q.lat0, q.lat1]), zc = (Math.min(...z) + Math.max(...z)) / 2, L = sv.st.platLen, R = g.route, end = sv.st.s + L / 2 + 60 >= R.L ? 1 : sv.st.s - L / 2 - 60 <= 0 ? -1 : 1;
      const V = { aerial: [[-L * 0.55, 70, zc + 150], [0, 8, zc]], platform: [[-60, 2.5, zc + 0.3], [60, 9, zc]], head: [[end * (L * 0.5 + 160), 25, zc + 60], [end * L * 0.5, 12, zc]] }[kind]; const THREE = sv.group.position.constructor;
      sv.group.updateMatrixWorld(true); const pw = sv.group.localToWorld(new THREE(...V[0])), lw = sv.group.localToWorld(new THREE(...V[1]));
      g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); return true; }, [id, kind]); }
  if (cam.startsWith('int:')) { const [, ci, deck] = cam.split(':').map(Number); return p.evaluate(([ci, deck]) => { const g = window.__game; g.setCam('fp'); if (!g.enterTrainAt(g.playerTrain, ci)) return false; const P = g.player, I = P.space.I; const d = (I.decks || [])[deck]; if (deck > 0 && !d) return false;
      P.p.x = 2; P.p.y = d ? d.y : I.fy; P.p.z = 0; P.sitting = null; g.cam.yaw = Math.PI; g.cam.pitch = -0.12; return true; }, [ci, deck]); }
  return p.evaluate(c => { window.__game.setCam(c); return true; }, cam);
}
(async () => {
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] }); let n = 0; const log = [];
  const fs = require('fs'); const file = (k, route, cam) => `${LABEL}_${String(k).padStart(2, '0')}_${route}_${cam}.png`;
  for (const [route, train, from, cams, dir = 1] of SC) {
    if (cams.every((cam, i) => fs.existsSync(path.join(OUT, file(n + i + 1, route, cam))))) { n += cams.length; console.log('al aanwezig', route); continue; } // hervatbaar
    const ctx = await b.newContext({ viewport: { width: 1100, height: 640 } }); await serve(ctx);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', lang: 'nl', voice: false, ...x })), process.env.SET === 'v93' ? { hud: 'off', tutorialSeen: true } : {});
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir, time: 13 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: false, events: false });
    try { await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); } catch (e) { log.push({ route, error: 'start mislukt' }); await ctx.close(); n += cams.length; continue; }
    await p.waitForTimeout(4000); await p.evaluate(() => Promise.all([...(window.__game.stationViews?.values() || [])].map(v => v.assetsReady)));
    for (const cam of cams) { n++; const vis = await view(p, cam).catch(e => false); if (!vis) { log.push({ n, route, cam, error: 'standpunt bestaat niet in deze versie' }); continue; } await p.waitForTimeout(6000); const f = file(n, route, cam);
      let ok = false; for (let t = 0; t < 2 && !ok; t++) { try { await p.screenshot({ path: path.join(OUT, f), timeout: 240000 }); ok = true; } catch (e) { console.log('opname mislukt', f, e.message.split('\n')[0]); } }
      log.push(ok ? { n, route, train, cam, file: f } : { n, route, train, cam, error: 'screenshot time-out' }); }
    if (errs.length) log.push({ route, errors: errs.slice(0, 3) }); await ctx.close(); console.log('klaar', route);
  }
  fs.writeFileSync(path.join(OUT, LABEL + '_log.json'), JSON.stringify(log, null, 1)); await b.close();
})();
