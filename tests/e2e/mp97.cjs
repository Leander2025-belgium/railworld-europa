// 9.7 Multiplayer Alpha e2e (lokaal): eigen multiplayerserver op 127.0.0.1, twee browsers (machinist + reiziger) via de echte lobby-UI.
// Controleert: sessie aanmaken/deelnemen, rollen, klaar/start, dezelfde sessietrein bij beide, deuren, rijden (positiesync), avatar van de
// andere speler, chat, servervalidatie (reiziger mag de trein niet sturen) en opnieuw verbinden na verbroken verbinding.
const { chromium } = require('playwright'); const path = require('path'); const fs = require('fs'); const { spawn } = require('child_process');
const { serve, BASE, shotChecked, ROOT } = require('./serve.cjs'); const OUT = process.argv[2] || 'out-mp97'; const PORT = 18096;
// In deze testcontainer blokkeert Chromium 127.0.0.1 (beleid); het eigen containeradres werkt wel. De server luistert daarom op dat adres.
const HOST = process.env.MP_TEST_HOST || Object.values(require('os').networkInterfaces()).flat().find(i => i.family === 'IPv4' && !i.internal)?.address || '127.0.0.1';
const ENV = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/proxy/i.test(k)));
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); let fail = 0; const res = { steps: [] }; const step = (k, v, ok = true) => { res.steps.push([k, v, ok]); console.log(ok ? 'OK ' : 'FOUT', k, JSON.stringify(v)); if (!ok) fail++; };
  const srv = spawn(process.execPath, [path.join(ROOT, 'multiplayer-server/src/main.mjs')], { env: { ...process.env, MP_HOST: HOST, MP_PORT: String(PORT), MP_ALLOWED_ORIGINS: BASE.replace(/\/$/, '') }, stdio: ['ignore', 'pipe', 'pipe'] });
  await new Promise((r, j) => { srv.stdout.on('data', d => /luistert/.test(d) && r()); srv.on('exit', c => j(new Error('server stopte ' + c))); setTimeout(() => j(new Error('server start time-out')), 10000); });
  // 9.7: één browser per speler (zoals twee computers). Twee pagina's in één browser beïnvloeden elkaars planning: in een mislukte run
  // voerde de reizigerspagina in 30 s maar 1 timer-tick en 2 frames uit, waardoor het herverbinden niet kon starten.
  const browsers = []; const launch = async () => { const x = await chromium.launch({ env: ENV, args: ['--no-proxy-server', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] }); browsers.push(x); return x; }; const errs = [];
  const b = { close: () => Promise.all(browsers.map(x => x.close())) };
  const page = async (name) => { const ctx = await (await launch()).newContext({ viewport: { width: 1000, height: 620 }, serviceWorkers: 'block' }); await serve(ctx, BASE);
    await ctx.addInitScript(() => { if (!localStorage.getItem('tsd2.settings')) localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', lang: 'nl', voice: false, renderer: 'webgl2', tutorialSeen: true })); });
    const p = await ctx.newPage(); p.on('pageerror', e => errs.push(name + ': ' + e.message)); p.on('console', m => { if (m.type() === 'error' && !/favicon|404|api\/v1|ERR_|Failed to load resource/.test(m.text())) errs.push(name + ': ' + m.text().slice(0, 300)); });
    await p.goto(BASE + 'index.html'); await p.waitForFunction(() => window.__app && window.__app.data, null, { timeout: 90000 }); await p.evaluate(async () => { await window.__app.selectRoute('oostende-brussel'); }); return p; };
  try {
    const A = await page('machinist'), B = await page('reiziger'); const URL = `ws://${HOST}:${PORT}/mp`;
    for (const [p, n] of [[A, 'Anna'], [B, 'Bram']]) { await p.click('#btnMp'); await p.fill('#mpUrl', URL); await p.fill('#mpName', n); }
    await A.selectOption('#mpFrom', 'oostende'); await A.selectOption('#mpTo', 'brugge'); await A.click('#mpCreate'); await A.waitForFunction(() => document.getElementById('mpLink') || document.getElementById('mpErr')?.textContent, null, { timeout: 30000 }); const e0 = await A.evaluate(() => document.getElementById('mpErr')?.textContent || ''); if (e0) throw new Error('aanmaken: ' + e0);
    const code = await A.evaluate(() => window.__app.mpClient.code); step('sessie aangemaakt', code, /^[A-Z2-9]{6}$/.test(code));
    await B.fill('#mpCode', code); await B.click('#mpJoin'); await B.waitForSelector('[data-role="passenger"]'); await B.click('[data-role="passenger"]'); await B.waitForTimeout(400); await B.click('#mpReady');
    await A.waitForFunction(() => window.__app.mpClient.lobby.players.length === 2 && window.__app.mpClient.lobby.players.every(p => p.host || p.ready), null, { timeout: 10000 });
    const lob = await A.evaluate(() => window.__app.mpClient.lobby.players.map(p => [p.name, p.role, p.ready])); step('lobby: 2 spelers, rollen, klaar', lob, lob.length === 2 && lob.some(x => x[1] === 'driver') && lob.some(x => x[1] === 'passenger'));
    await B.fill('#mpSay', 'Hallo machinist!'); await B.press('#mpSay', 'Enter'); await A.waitForFunction(() => document.getElementById('mpLog')?.innerText.includes('Hallo machinist'), null, { timeout: 5000, polling: 200 }).then(() => step('lobbychat', 'ontvangen')).catch(() => step('lobbychat', 'niet ontvangen', false));
    await A.click('#mpStart');
    const ready = (p) => p.waitForFunction(() => window.__game && window.__game.running && window.__game.mp, null, { timeout: 600000, polling: 1000 }); await Promise.all([ready(A), ready(B)]);
    await A.waitForTimeout(4000);
    const s0 = await Promise.all([A, B].map(p => p.evaluate(() => ({ mode: window.__game.mode, time: Math.round(window.__game.time), train: window.__game.mp.stats().train, id: window.__game.mpTrain?.id, seed: window.__game.cfg.seed }))));
    step('beide in dezelfde wereld (zelfde seed, sessietrein, tijd)', s0, s0[0].mode === 'driver' && s0[1].mode === 'passenger' && s0[0].seed === s0[1].seed && s0[1].train?.remote && Math.abs(s0[0].train.s - s0[1].train.s) < 30 && Math.abs(s0[0].time - s0[1].time) < 6);
    await B.waitForFunction(() => window.__game.mp.others.size > 0, null, { timeout: 20000, polling: 250 }).catch(() => {}); await A.waitForFunction(() => window.__game.mp.others.size > 0, null, { timeout: 20000, polling: 250 }).catch(() => {});
    const av = await Promise.all([A, B].map(p => p.evaluate(() => window.__game.mp.stats().others))); step('positiesynchronisatie: elk ziet de ander', av, av[0].length === 1 && av[1].length === 1);
    // servervalidatie: de reiziger mag de trein niet sturen
    // wacht op het antwoord van de server i.p.v. een vaste 800 ms (tabblad B kan op de achtergrond vertraagd zijn); criterium ongewijzigd
    await B.bringToFront(); await B.evaluate(() => { window.__game.mp.lastErr = null; window.__app.mpClient.send({ t: 'train', s: 99999, v: 0 }); });
    await B.waitForFunction(() => !!window.__game.mp.lastErr, null, { timeout: 8000, polling: 200 }).catch(() => {}); const rej = await B.evaluate(() => window.__game.mp.lastErr); step('servervalidatie: reiziger kan de trein niet verplaatsen', rej, rej?.code === 'role');
    // chat in het spel
    await A.fill('#mpMsg', 'Instappen aub'); await A.press('#mpMsg', 'Enter'); await B.waitForFunction(() => window.__game.mp.log.some(m => m.text === 'Instappen aub'), null, { timeout: 5000, polling: 200 }).then(() => step('chat in het spel', 'ontvangen')).catch(() => step('chat in het spel', 'niet ontvangen', false));
    await shotChecked(A, path.join(OUT, 'mp97_machinist.png')); await shotChecked(B, path.join(OUT, 'mp97_reiziger.png'));
    // deuren dicht door de machinist → bij de reiziger dicht
    await A.evaluate(() => { window.__game.playerTrain.doorTarget = 0; }); await B.waitForFunction(() => window.__game.mpTrain.remote.doors === 0, null, { timeout: 15000, polling: 250 }).catch(() => {});
    const dr = await B.evaluate(() => window.__game.mpTrain.remote.doors); step('gezamenlijke deuren (machinist sluit → reiziger ziet dicht)', dr, dr === 0);
    // opnieuw verbinden: reiziger verliest de verbinding
    await B.bringToFront(); await B.evaluate(() => { const c = window.__app.mpClient; window.__rclog = [['vis', document.visibilityState]]; const t0 = performance.now(); window.__hb = { ticks: 0, frames: 0 }; clearInterval(window.__hbI); window.__hbI = setInterval(() => window.__hb.ticks++, 1000); const fr = () => { window.__hb.frames++; requestAnimationFrame(fr); }; requestAnimationFrame(fr); window.__hb.long = []; try { new PerformanceObserver(l => { for (const e of l.getEntries()) window.__hb.long.push([Math.round(e.startTime - t0), Math.round(e.duration)]); }).observe({ type: 'longtask' }); } catch (e) { window.__hb.long = 'n.v.t.'; } for (const k of ['close', 'reconnecting', 'resumed', 'lost', 'welcome', 'err']) c.on(k, m => window.__rclog.push([Math.round(performance.now() - t0), k, m?.code || m?.wait || ''])); c.ws.close(4000); }); await B.waitForFunction(() => window.__app.mpClient.state === 'online', null, { timeout: 30000, polling: 250 }).catch(() => {});
    const rc = await B.evaluate(() => ({ state: window.__app.mpClient.state, id: window.__app.mpClient.me.id, log: window.__rclog, hartslag: window.__hb })); /* hartslag: timer-ticks (1/s) en frames sinds het verbreken */ step('opnieuw verbonden met dezelfde speler', rc, rc.state === 'online');
    // rijden: de machinisttrein vertrekt (automatische besturing als testhulp) → bij de reiziger beweegt de sessietrein mee
    await A.evaluate(() => { const g = window.__game; g.playerTrain.autopilot = true; g.timeScale = 2; });
    await A.waitForFunction(() => Math.abs(window.__game.playerTrain.phys.v) > 5, null, { timeout: 400000, polling: 500 }).catch(() => {});
    await A.waitForTimeout(3000); const mv = await Promise.all([A, B].map(p => p.evaluate(() => window.__game.mp.stats().train)));
    step('treinsynchronisatie tijdens het rijden', mv, mv[0].v > 3 && Math.abs(mv[0].s - mv[1].s) < 60 && mv[1].v > 3 && mv[1].remote);
    await shotChecked(B, path.join(OUT, 'mp97_reiziger_trein_rijdt.png'));
    const h = await (await fetch(`http://${HOST}:${PORT}/health`)).json(); step('server /health', h, h.ok && h.sessions === 1 && h.connections === 2);
  } catch (e) { step('uitzondering', e.message, false); }
  res.errors = errs; step('geen JS-fouten', errs.slice(0, 6), errs.length === 0);
  fs.writeFileSync(path.join(OUT, 'mp97.json'), JSON.stringify(res, null, 1)); console.log(fail ? `MISLUKT (${fail})` : 'ALLES GESLAAGD'); await b.close(); srv.kill(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });
