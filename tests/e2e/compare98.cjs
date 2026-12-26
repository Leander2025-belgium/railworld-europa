// 9.8 Graphics: vergelijking 9.7.1 ↔ 9.8 vanuit identieke camerastandpunten (afgeleid van compare_versions.cjs).
// Gebruik: [RENDERER=webgl2|webgpu] [PROFILE=high] SCJSON='[...]' node tests/e2e/compare98.cjs <game-map> <uitvoermap> <label>
// Eén script voor beide versies (game-map = 9.7.1-worktree of deze map): zelfde instellingen, HUD uit, geen adaptieve resolutie.
const { chromium } = require('playwright'); const path = require('path');
const ROOT = path.resolve(process.argv[2] || '.'), OUT = path.resolve(process.argv[3] || '.'), LABEL = process.argv[4] || 'v';
const { serve, BASE: BASE0, SECURE_BASE, shot } = require(path.join(ROOT, 'tests/e2e/serve.cjs'));
const BASE = (process.env.RENDERER || 'webgl2') === 'webgpu' ? SECURE_BASE : BASE0; // WebGPU vraagt een beveiligde context (localhost)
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
// 9.6.2-set (SET=v962): The Details Update tegenover 9.6.1 – dag, nacht (22:30), regen; vaste standpunten t.o.v. de trein:
//  tr:<front|side|rear>  camera op een vaste plek in het lokale stelsel van het leidende/laatste rijtuig. Optie 5 = {hour, weather, traffic}
const SC962 = [
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'tr:front', 'tr:side', 'tr:rear', 'st:oostende:platform', 'st:oostende:head', 'int:1:1'], 1, { hour: 13, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'tr:front', 'tr:rear', 'st:oostende:platform', 'int:1:1'], 1, { hour: 22.5, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'st:oostende:platform'], 1, { hour: 14, weather: 'heavyRain', traffic: true }],
  ['brussel-koeln', 'ice406', 'liege-guillemins', ['tr:front', 'st:liege-guillemins:platform'], 1, { hour: 13, traffic: true }],
  ['koeln-frankfurt', 'ice3', 'frankfurt-main-hbf', ['tr:front', 'tr:rear'], -1, { hour: 22, traffic: true }]];
// 9.7-set (SET=v97): §37 vergelijking 9.6.2 ↔ 9.7. Extra standpunt pos:<s>:<lat>:<h> = vrije camera op routepositie s, kijkend langs het spoor.
const SC97 = [
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'drone', 'tr:front', 'tr:side', 'int:1:0', 'int:1:1', 'st:oostende:platform', 'st:oostende:aerial'], 1, { hour: 13, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'brugge', ['st:brugge:platform', 'st:brugge:aerial', 'pos:16000:-14:1.7'], 1, { hour: 13, traffic: true }],
  ['brussel-antwerpen', 'nmbs_m7', 'antwerpen-centraal', ['st:antwerpen-centraal:head', 'st:antwerpen-centraal:platform'], -1, { hour: 13, traffic: true }],
  ['brussel-koeln', 'ice406', 'liege-guillemins', ['st:liege-guillemins:aerial', 'st:liege-guillemins:platform'], 1, { hour: 13, traffic: true }],
  ['koeln-frankfurt', 'ice3', 'frankfurt-main-hbf', ['st:frankfurt-main-hbf:head', 'st:frankfurt-main-hbf:platform'], -1, { hour: 13, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'tr:front', 'st:oostende:platform'], 1, { hour: 22.5, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase'], 1, { hour: 14, weather: 'heavyRain', traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab', 'chase', 'drone'], 1, { hour: 12, weather: 'snow', season: 'winter', traffic: true }]];
// 9.7.1-set (SET=v971): §20 vergelijking 9.7 ↔ 9.7.1. look:<s>:<lat>:<h>:<s2>:<lat2>:<h2> = vrije camera op routepositie (s,lat,h) gericht op (s2,lat2,h2).
// O.settings: extra instellingen (HUD aan/niveau), O.vp: [breedte, hoogte], O.touch: aanraakscherm-emulatie (geen echt toestel).
const SC971 = [
  ['koeln-frankfurt', 'ice3', 'frankfurt-main-hbf', ['st:frankfurt-main-hbf:head', 'st:frankfurt-main-hbf:platform'], -1, { hour: 13, traffic: true }],
  ['koeln-frankfurt', 'ice3', 'koln-hbf', ['st:koln-hbf:aerial', 'st:koln-hbf:platform', 'look:9700:28:7:9700:0:2'], 1, { hour: 13, traffic: true }],
  ['koeln-frankfurt', 'ice408', 'koln-hbf', ['cab'], 1, { hour: 13 }],
  ['koeln-frankfurt', 'ice3', 'siegburg-bonn', ['look:90000:9:3:89700:0:3', 'look:71300:6:2.2:71000:0:5', 'look:71000:45:4:71000:0:-6', 'look:31080:0:4:30900:0:3'], 1, { hour: 13 }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['int:1:1', 'stair:1'], 1, { hour: 13, traffic: true }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab'], 1, { hour: 13, settings: { hud: 'full', hudLevel: 'standard' } }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab'], 1, { hour: 13, settings: { hud: 'full', hudLevel: 'immersive' } }],
  ['oostende-brussel', 'nmbs_m7', 'oostende', ['cab'], 1, { hour: 13, settings: { hud: 'full' }, vp: [844, 390], touch: true }]];
const SC = process.env.SCJSON ? JSON.parse(process.env.SCJSON) : (() => { throw new Error('SCJSON ontbreekt'); })(); const _unused = process.env.SCJSON ? JSON.parse(process.env.SCJSON) : process.env.SET === 'v971' ? SC971 : process.env.SET === 'v97' ? JSON.parse(process.env.SCJSON) : process.env.SET === 'v97' ? SC97 : process.env.SET === 'v6' ? SC6 : process.env.SET === 'v93' ? SC93 : process.env.SET === 'v962' ? SC962 : SC4;
async function view(p, cam) {
  /* RC2-validatie: stationscamera's wachten (zoals pos:) tot de wereld rond het station geladen is; vroeger werd de eerste
     luchtopname soms genomen vóór het station gestreamd was (Brussel-Centraal: lege grond) */
  if (cam.startsWith('st:')) { const [, id, kind] = cam.split(':'); return p.evaluate(([id, kind]) => { const g = window.__game; let sv = null; for (const v of g.stationViews.values()) if (String(v.st.id).split(':').pop() === id) sv = v; if (!sv) return false;
      const z = sv.st.platforms.flatMap(q => [q.lat0, q.lat1]), zc = (Math.min(...z) + Math.max(...z)) / 2, L = sv.st.platLen, R = g.route, end = sv.st.s + L / 2 + 60 >= R.L ? 1 : sv.st.s - L / 2 - 60 <= 0 ? -1 : 1;
      const V = { aerial: [[-L * 0.55, 70, zc + 150], [0, 8, zc]], platform: [[-60, 2.5, zc + 0.3], [60, 9, zc]], head: [[end * (L * 0.5 + 160), 25, zc + 60], [end * L * 0.5, 12, zc]] }[kind]; const THREE = sv.group.position.constructor;
      sv.group.updateMatrixWorld(true); const pw = sv.group.localToWorld(new THREE(...V[0])), lw = sv.group.localToWorld(new THREE(...V[1]));
      g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); g.world.camS = sv.st.s; return true; }, [id, kind]).then(async ok => { if (ok) await p.waitForFunction(() => window.__game.world.readyAround?.(window.__game.world.camS, 1200) ?? true, null, { timeout: 400000, polling: 1000 }).catch(() => {}); return ok; }); }
  if (cam.startsWith('tr:')) { const kind = cam.split(':')[1]; return p.evaluate((kind) => { const g = window.__game, v = g.views.get(g.playerTrain.id); if (!v) return false; const rear = kind === 'rear', c = rear ? v.cars[v.cars.length - 1] : v.cars[0], L = c.T?.L || 25, sg = rear ? -1 : 1, THREE = c.g.position.constructor;
      const V = { front: [[sg * (L / 2 + 16), 2.6, 3.2], [sg * L / 2, 2.0, 0]], rear: [[sg * (L / 2 + 16), 2.6, 3.2], [sg * L / 2, 2.0, 0]], side: [[L * 0.1, 2.2, 7.5], [L * 0.1, 2.4, 0]] }[kind]; c.g.updateMatrixWorld(true); const pw = c.g.localToWorld(new THREE(...V[0])), lw = c.g.localToWorld(new THREE(...V[1]));
      g.setCam('free'); const f = g.cam.free; const O = { x: f.x - g.camera.position.x, z: f.z - g.camera.position.z }; f.x = pw.x + O.x; f.y = pw.y; f.z = pw.z + O.z; const d = lw.clone().sub(pw).normalize(); g.cam.yaw = Math.atan2(d.z, d.x); g.cam.pitch = Math.asin(d.y); return true; }, kind); }
  if (cam.startsWith('int:')) { const [, ci, deck] = cam.split(':').map(Number); return p.evaluate(([ci, deck]) => { const g = window.__game; g.setCam('fp'); if (!g.enterTrainAt(g.playerTrain, ci)) return false; const P = g.player, I = P.space.I; const d = (I.decks || [])[deck]; if (deck > 0 && !d) return false;
      P.p.x = 2; P.p.y = d ? d.y : I.fy; P.p.z = 0; P.sitting = null; g.cam.yaw = Math.PI; g.cam.pitch = -0.12; return true; }, [ci, deck]); }
  // 9.7: stair:<rijtuig> – speler in de M7 bovenaan een trap (eerste stijgende trap), kijkt de trap af
  if (cam.startsWith('stair:')) { const ci = +cam.split(':')[1]; return p.evaluate((ci) => { const g = window.__game; g.setCam('fp'); if (!g.enterTrainAt(g.playerTrain, ci)) return false; const P = g.player, I = P.space.I;
      const f = (I.floors || []).find(f => f.ramp && f.ramp.ya < f.ramp.yb); if (!f) return false; const r = f.ramp, up = Math.sign(r.b - r.a) || 1;
      P.p.x = r.a - up * 0.4; P.p.y = r.ya; P.p.z = (f.z0 + f.z1) / 2; P.sitting = null; g.cam.yaw = up > 0 ? 0 : Math.PI; g.cam.pitch = 0.25; return true; }, ci); }
  if (cam.startsWith('pos:')) { const [, s, lat, h] = cam.split(':').map(Number); const ok = await p.evaluate(async ([s, lat, h]) => { const g = window.__game, R = g.route; if (!R?.pos) return false; const q = R.pos(s, lat, h, {}); g.setCam('free'); g._blend = null; const f = g.cam.free;
      // 9.7: R.pos geeft wereldcoördinaten; de vrije camera werkt in scènecoördinaten (floating origin) + eigen verschuiving
      let O = { x: 0, z: 0 }; try { O = (await import('/src/world/origin.js')).ORIGIN; } catch { } const dx = f.x - g.camera.position.x, dz = f.z - g.camera.position.z;
      Object.assign(f, { x: q.x - O.x + dx, y: q.y, z: q.z - O.z + dz }); g.cam.yaw = R.heading(s) + Math.PI; g.cam.pitch = -0.03; g.world.camS = s; return true; }, [s, lat, h]);
    if (ok) await p.waitForFunction(() => window.__game.world.readyAround?.(window.__game.world.camS, 1200) ?? true, null, { timeout: 400000, polling: 1000 }).catch(() => {}); return ok; }
  if (cam.startsWith('look:')) { const [, s, lat, h, s2, lat2, h2] = cam.split(':').map(Number); const ok = await p.evaluate(async ([s, lat, h, s2, lat2, h2]) => { const g = window.__game, R = g.route; if (!R?.pos) return false; const q = R.pos(s, lat, h, {}), t = R.pos(s2, lat2, h2, {}); g.setCam('free'); g._blend = null; const f = g.cam.free;
      let O = { x: 0, z: 0 }; try { O = (await import('/src/world/origin.js')).ORIGIN; } catch { } const dx = f.x - g.camera.position.x, dz = f.z - g.camera.position.z;
      Object.assign(f, { x: q.x - O.x + dx, y: q.y, z: q.z - O.z + dz }); const D = { x: t.x - q.x, y: t.y - q.y, z: t.z - q.z }, n = Math.hypot(D.x, D.y, D.z) || 1; g.cam.yaw = Math.atan2(D.z, D.x); g.cam.pitch = Math.asin(D.y / n); g.world.camS = s; return true; }, [s, lat, h, s2, lat2, h2]);
    if (ok) await p.waitForFunction(() => window.__game.world.readyAround?.(window.__game.world.camS, 1200) ?? true, null, { timeout: 400000, polling: 1000 }).catch(() => {}); return ok; }
  // 9.8: desk:<pitch>:<yaw> – cabinecamera (vast oogpunt) die naar de lessenaar kijkt (zelfde standpunt in elke versie)
  if (cam.startsWith('desk')) { const [, pi = -0.42, ya = 0] = cam.split(':').map(Number); return p.evaluate(([pi, ya]) => { const g = window.__game; g.setCam('cab'); g.cam.pitch = pi; g.cam.yaw = ya; return true; }, [pi || -0.42, ya || 0]); }
  return p.evaluate(c => { window.__game.setCam(c); return true; }, cam);
}
(async () => {
  const RND = process.env.RENDERER || 'webgl2'; const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', ...(RND === 'webgpu' ? ['--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] : [])] }); let n = 0; const log = [];
  const fs = require('fs'); const file = (k, route, cam) => `${LABEL}_${String(k).padStart(2, '0')}_${route}_${cam.replace(/:/g, '-')}.png`; fs.mkdirSync(OUT, { recursive: true });
  for (const [route, train, from, cams, dir = 1, O = {}] of SC) {
    if (cams.every((cam, i) => fs.existsSync(path.join(OUT, file(n + i + 1, route, cam))))) { n += cams.length; console.log('al aanwezig', route); continue; } // hervatbaar
    const ctx = await b.newContext({ viewport: { width: O.vp?.[0] || 1100, height: O.vp?.[1] || 640 }, ...(O.touch ? { isMobile: true, hasTouch: true } : {}) }); await serve(ctx, BASE);
    await ctx.addInitScript((x) => localStorage.setItem('tsd2.settings', JSON.stringify(x)), { profile: process.env.PROFILE || 'high', renderer: RND, lang: 'nl', voice: false, hud: 'off', tutorialSeen: true, dynRes: false, adaptive: false, ...(O.settings || {}) });
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push(e.message));
    await p.goto(BASE + 'index.html' + (RND === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 60000 });
    await p.evaluate(c => window.__app.start(c), { mode: 'driver', route, trainId: train, from, dir, time: (O.hour ?? 13) * 3600, season: O.season || 'summer', weather: O.weather || 'clear', dynamicWeather: false, difficulty: 'beginner', traffic: !!O.traffic, events: false, world: 'offline' });
    try { await p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 }); } catch (e) { log.push({ route, error: 'start mislukt' }); await ctx.close(); n += cams.length; continue; }
    // 9.8: CLEAN=1 verbergt de bedieningsbalk en de overstapknop (in elke versie gelijk), zodat de 3D-scène zichtbaar is
    const act = await p.evaluate(() => window.__backend?.active); if (act !== RND) { console.log('FOUT: renderer', act, 'in plaats van', RND, await p.evaluate(() => window.__backend?.reason)); process.exitCode = 2; log.push({ route, error: 'renderer ' + act + ' i.p.v. ' + RND }); await ctx.close(); n += cams.length; continue; }
    if (process.env.CLEAN) await p.addStyleTag({ content: '#keyBar,#btnTransfer{display:none!important}' }).catch(() => {});
    await p.waitForTimeout(4000); await p.evaluate(() => Promise.all([...(window.__game.stationViews?.values() || [])].map(v => v.assetsReady)));
    for (const cam of cams) { n++; const vis = await view(p, cam).catch(e => false); if (!vis) { log.push({ n, route, cam, error: 'standpunt bestaat niet in deze versie' }); continue; } await p.waitForTimeout(6000); const f = file(n, route, cam);
      /* RC2: start in een kopstation → de rit eindigt meteen en het rijrapport bedekt het beeld (in RC1 en RC2 gelijk); venster verbergen, de scène blijft getekend */
      await p.evaluate(() => { for (const e of document.querySelectorAll('.modal:not([hidden]), #report:not([hidden])')) e.hidden = true; }).catch(() => { });
      let ok = false; for (let t = 0; t < 2 && !ok; t++) { try { if (RND === 'webgpu') await shot(p, path.join(OUT, f)); else await p.screenshot({ path: path.join(OUT, f), timeout: 240000 }); ok = true; } catch (e) { console.log('opname mislukt', f, e.message.split('\n')[0]); } }
      const info = await p.evaluate(() => { const g = window.__game, r = g?.renderer?.renderer || g?.renderer; const i = r?.info?.render || {}; return { backend: window.__backend?.active || window.__backend?.kind || (r?.isWebGPURenderer ? 'webgpu' : 'webgl2'), calls: i.calls ?? i.drawCalls ?? null, triangles: i.triangles ?? null }; }).catch(() => null);
      log.push(ok ? { n, route, train, cam, file: f, info } : { n, route, train, cam, error: 'screenshot time-out' }); }
    if (errs.length) log.push({ route, errors: errs.slice(0, 3) }); await ctx.close(); console.log('klaar', route);
  }
  fs.writeFileSync(path.join(OUT, LABEL + '_log.json'), JSON.stringify(log, null, 1)); await b.close();
})();
