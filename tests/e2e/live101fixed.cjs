// 10.1 Live Data – reproduceerbare variant van live91 met een VASTE TESTKLOK en een VASTE TESTDIENSTREGELING (per renderer).
// Naast live91 (echte klok, echte live-gegevens via een echte hub) en niet in plaats ervan.
//  record : speelt het live-scenario met de echte klok tegen een ECHTE RailWorld API Hub en bewaart elk /api/v1-antwoord met het
//           opnametijdstip in tests/fixtures/live101/day.json (echte gegevens van dat moment: iRail, Open-Meteo, … via de hub).
//  afspelen (standaard):
//    dag   : klok vast op het opnametijdstip, /api/v1 beantwoord uit day.json → live, live (herhaald: zelfde resultaat), sim,
//            offline en zonder hub. Zelfde criteria als live91; plus: geen enkel verzoek buiten de opname, herhaling identiek.
//    nacht : klok vast op 03:30 (Brussel) dezelfde dag, testdienstregeling ZONDER treinen (synthetisch, afgeleid van de opname:
//            lege vertreklijsten en voertuiglijsten; geen verzonnen ritten). Gedrag als er 's nachts niets rijdt: nette melding op
//            het vertrekbord, geen gesimuleerde treinen op de kaart, geen fouten – in Live en in Simulatie.
// Gebruik: node live101fixed.cjs <uitvoermap> record <hub-url> [webgl2|webgpu]
//          node live101fixed.cjs <uitvoermap> [webgl2|webgpu|beide]
const { chromium } = require('playwright'); const { serve, SECURE_BASE: BASE, shot } = require('./serve.cjs'); const fs = require('fs'); const path = require('path');
const FIX = path.resolve(__dirname, '..', 'fixtures', 'live101'); const TZ = 'Europe/Brussels';
const keyOf = (p, search) => { const q = new URLSearchParams(search); const e = [...q.entries()].sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1])); return p + (e.length ? '?' + e.map(([k, v]) => k + '=' + v).join('&') : ''); };
/* opname klein houden: per (soort, vervoermiddel, bron) hoogstens 20 voertuigen. De live-kaart heeft er genoeg om elke soort te tonen;
   zo staat er maar een kleine momentopname van derden in de repository (licentiestatus van de bronnen: zie LICENSES.md en README in de map). */
function trimVehicles(buf) { try { const j = JSON.parse(buf.toString('utf8')); const n = {}; j.items = (j.items || []).filter(v => { const k = v.kind + '|' + v.mode + '|' + v.source; n[k] = (n[k] || 0) + 1; return n[k] <= 20; }); return Buffer.from(JSON.stringify(j), 'utf8'); } catch (e) { return buf; } }
// nacht: dezelfde antwoorden, maar zonder vertrekken en zonder voertuigen (geen enkele verzonnen rit)
function nightOf(day) {
  const out = { kind: 'synthetisch: testdienstregeling zonder treinen (nacht), afgeleid van ' + day.recordedAt, clock: null, responses: {} };
  const empty = (o) => { if (Array.isArray(o)) return o; if (!o || typeof o !== 'object') return o; const r = {}; for (const [k, v] of Object.entries(o)) r[k] = /^(departures|vehicles|items|trains|list)$/.test(k) && Array.isArray(v) ? [] : empty(v); return r; };
  for (const [k, r] of Object.entries(day.responses)) { let body = r.body; if (/^\/api\/v1\/(board|vehicles)/.test(k)) { try { body = JSON.stringify(empty(JSON.parse(body))); } catch (e) { /* geen JSON */ } } out.responses[k] = { ...r, body }; }
  return out;
}
(async () => {
  const OUT = process.argv[2] || '.', RECORD = process.argv[3] === 'record', HUB = RECORD ? process.argv[4] : null, which = (RECORD ? process.argv[5] : process.argv[3]) || 'beide';
  fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(FIX, { recursive: true });
  const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--use-webgpu-adapter=swiftshader'] });
  const run = async (rnd, world, opts = {}) => {
    const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, serviceWorkers: 'block', timezoneId: TZ });
    const unmatched = [];
    const handler = opts.noHub ? null : opts.rec ? async (p, search) => { const r = await fetch(HUB + p + search); let body = Buffer.from(await r.arrayBuffer()); if (p.startsWith('/api/v1/vehicles')) body = trimVehicles(body); const ct = r.headers.get('content-type') || 'application/json'; opts.rec.responses[keyOf(p, search)] = { status: r.status, contentType: ct, body: body.toString('utf8') }; return { status: r.status, body, contentType: ct }; }
      : async (p, search) => { const r = opts.fixture.responses[keyOf(p, search)]; if (!r) { unmatched.push(keyOf(p, search)); return { status: 503, body: JSON.stringify({ error: 'niet in de opname' }) }; } return { status: r.status, body: Buffer.from(r.body, 'utf8'), contentType: r.contentType }; };
    await serve(ctx, BASE, handler ? { apiHandler: handler } : {});
    await ctx.addInitScript(([r, w]) => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'medium', renderer: r, lang: 'nl', voice: false, tutorialSeen: true, dynRes: false, adaptive: false, hud: 'off', worldMode: w })), [rnd, world]);
    const reqs = []; ctx.on('request', q => { const u = q.url(); if (/\/api\/v1\/|open-meteo|irail|ovapi/.test(u)) reqs.push(u.replace(/^https?:\/\/[^/]+/, '')); });
    const p = await ctx.newPage(); if (opts.clock) await p.clock.setFixedTime(new Date(opts.clock));
    const errs = []; p.on('pageerror', e => errs.push(e.message)); const R = { errors: errs, clock: opts.clock || null };
    try {
      await p.goto(BASE + 'index.html' + (rnd === 'webgpu' ? '?gpuOffscreen' : '')); await p.waitForFunction(() => window.__app?.data, null, { timeout: 60000 });
      await p.evaluate((w) => window.__app.start({ mode: 'passenger', route: 'oostende-brussel', from: 'brussel-zuid', dir: -1, time: 3 * 3600, season: 'winter', weather: 'live', dynamicWeather: false, traffic: true, events: false, world: w }), world);
      await p.waitForFunction(() => window.__game?.running, null, { timeout: 900000, polling: 1000 });
      R.active = await p.evaluate(() => window.__game.r.backend);
      if (world === 'live' && !opts.noHub) await p.waitForFunction(() => { const L = window.__game.liveWorld; return L && (L.ok === false || L.boards?.size > 0); }, null, { timeout: 120000, polling: 1000 }).catch(() => { });
      await p.waitForTimeout(6000);
      // opname: wacht ook op de periodieke opvraging van voertuigen rond de route (VEH_EVERY = 90 s echte tijd); anders ontbreekt die
      // in de opname zodra een tragere renderer (WebGPU) langer draait dan de opnamerun (eindvalidatie: allFromFixture faalde zo)
      if (opts.rec) await p.waitForFunction(() => window.__game.liveWorld?.vehAt, null, { timeout: 240000, polling: 1000 }).catch(() => { });
      R.state = await p.evaluate(() => { const g = window.__game; const d = new Date(); const local = d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds();
        const bd = g.boardDepartures('brussel-zuid', 7200, 12); const L = g.liveWorld;
        const simRunning = g.traffic?.byId?.size ?? -1; // gesimuleerde treinen in de wereld (dezelfde bron als 'sim' op de kaart)
        return { world: g.worldMode, time: g.time, local, clockDiff: Math.abs(((g.time % 86400) - local + 129600) % 86400 - 43200), weather: g.weather.type, liveWx: g.liveWx ? { source: g.liveWx.source || null } : null,
          live: (() => { const i = L?.info?.(); return i ? { ok: i.ok ?? null, crowd: i.crowd ? { departures30: i.crowd.departures30 } : null } : null; })(), simRunning,
          board: { n: bd.length, live: bd.live ? { kind: bd.live.kind, source: bd.live.source } : null, real: bd.filter(x => x.real).length, minT: bd.length ? Math.min(...bd.map(x => x.time)) : null, liveRows: bd.filter(x => x.real || x.live || x.realtime).length, first: bd.slice(0, 3).map(x => ({ t: x.time, train: x.train, dest: x.dest, delay: x.delay })) }, crowdFactor: g.crowdFactor ?? null }; });
      if (opts.board) { await p.evaluate(() => window.__app.ui.board('brussel-zuid')); await p.waitForTimeout(800); R.boardEmptyMsg = await p.evaluate(() => !!document.getElementById('boardEmpty')); R.boardRows = await p.evaluate(() => document.querySelectorAll('table.board tr').length); await p.screenshot({ path: path.join(OUT, `live101_${opts.tag}_${rnd}_board.png`) }); await p.evaluate(() => window.__app.ui.closeModal()); }
      await shot(p, path.join(OUT, `live101_${opts.tag}_${rnd}.png`));
      if (opts.map) {
        await p.evaluate(() => { window.__game.paused = true; window.__app.ui.worldMap(); }); await p.waitForFunction(() => window.__app.ui.mapView && window.__app.ui.mapRedraw, null, { timeout: 60000 });
        await p.evaluate(() => { const V = window.__app.ui.mapView; V.lon = 5.2; V.lat = 51.4; V.z = 2.2; document.getElementById('mapLive').click(); });
        await p.waitForFunction(() => { const t = document.getElementById('mapInfo').textContent; return t && !t.includes('⏳'); }, null, { timeout: 120000, polling: 1000 }).catch(() => { });
        await p.waitForTimeout(2500); R.map = await p.evaluate(() => { const it = window.__app.ui.mapLive?.items || []; const c = {}; for (const v of it) c[v.kind] = (c[v.kind] || 0) + 1; return { counts: c, info: document.getElementById('mapInfo').textContent.slice(0, 400) }; });
        await p.screenshot({ path: path.join(OUT, `live101_${opts.tag}_${rnd}_map.png`) });
      }
    } catch (e) { R.fail = e.message.slice(0, 300); }
    R.requests = reqs.filter(u => !u.includes('/health')).slice(0, 40); R.healthProbes = reqs.filter(u => u.includes('/health')).length; R.unmatched = unmatched;
    await ctx.close(); return R;
  };
  if (RECORD) { // echte hub, echte klok
    const rec = { kind: 'opname van echte hubantwoorden', recordedAt: new Date().toISOString(), hubVersion: null, responses: {} };
    try { rec.hubVersion = (await (await fetch(HUB + '/api/v1/health')).json()).version; } catch (e) { /* geen versie */ }
    const L = await run(which === 'beide' ? 'webgl2' : which, 'live', { board: true, map: true, rec, tag: 'record' });
    rec.scenario = { board: L.state?.board, map: L.map?.counts }; fs.writeFileSync(path.join(FIX, 'day.json'), JSON.stringify(rec, null, 1));
    console.log(JSON.stringify({ recordedAt: rec.recordedAt, keys: Object.keys(rec.responses), board: L.state?.board, map: L.map, errors: L.errors, fail: L.fail }, null, 1)); await b.close(); process.exit(L.fail || L.errors.length ? 1 : 0);
  }
  const day = JSON.parse(fs.readFileSync(path.join(FIX, 'day.json'), 'utf8')); const night = nightOf(day);
  const d0 = new Date(day.recordedAt); const nightClock = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate(), 2, 30, 0)).toISOString(); // 03:30 Brussel (winter, UTC+1)
  // 01:30 Brussel: in het venster van twee uur rijdt er volgens de dienstregeling niets (03:30: de eerste ochtendtreinen na 05:00 vallen er wél in)
  const deepClock = new Date(Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate(), 0, 30, 0)).toISOString();
  const res = { fixture: { recordedAt: day.recordedAt, keys: Object.keys(day.responses).length, night: night.kind, nightClock } };
  for (const rnd of which === 'beide' ? ['webgl2', 'webgpu'] : [which]) {
    const C = day.recordedAt;
    const L = await run(rnd, 'live', { board: true, map: true, fixture: day, clock: C, tag: 'dag_live' }), L2 = await run(rnd, 'live', { fixture: day, clock: C, tag: 'dag_live2' });
    const S = await run(rnd, 'sim', { fixture: day, clock: C, tag: 'dag_sim' }), O = await run(rnd, 'offline', { fixture: day, clock: C, tag: 'dag_offline' }), N = await run(rnd, 'live', { noHub: true, clock: C, tag: 'dag_nohub' });
    const NL = await run(rnd, 'live', { board: true, map: true, fixture: night, clock: nightClock, tag: 'nacht_live' }), NS = await run(rnd, 'sim', { board: true, fixture: night, clock: nightClock, tag: 'nacht_sim' });
    const ND = await run(rnd, 'live', { board: true, fixture: night, clock: deepClock, tag: 'diepenacht_live' });
    const r = res[rnd] = { dag: { live: L, live2: L2, sim: S, offline: O, nohub: N }, nacht: { live: NL, sim: NS, diep: ND } };
    const all = [L, L2, S, O, N, NL, NS, ND];
    r.checks = {
      // dag: zelfde criteria als live91, maar met vaste klok en opgenomen gegevens
      active: all.every(x => x.active === rnd),
      liveClock: L.state?.world === 'live' && L.state.clockDiff < 120,
      liveWeatherViaHub: /Live Hub/.test(L.state?.liveWx?.source || ''),
      liveBoardReal: L.state?.board?.live?.kind === 'realtime' && L.state.board.real > 0 && L.state.board.live.source === 'irail',
      liveCrowd: L.state?.live?.crowd?.departures30 >= 0 && typeof L.state?.crowdFactor === 'number',
      mapKinds: (L.map?.counts?.gps || 0) > 0 && (L.map?.counts?.estimated || 0) > 0 && (L.map?.counts?.scheduled || 0) > 0 && (L.map?.counts?.sim || 0) > 0,
      offlineNoNetwork: O.state?.world === 'offline' && O.requests.length === 0 && O.healthProbes === 0 && O.state.weather === 'clear',
      simNoBoardFetch: S.state?.world === 'sim' && !S.requests.some(u => u.includes('/board')) && !S.state.board.live,
      noHubGraceful: N.state?.world === 'live' && N.state.live?.ok === false && !N.state.board.live && N.state.board.n > 0,
      // reproduceerbaarheid
      allFromFixture: all.every(x => x.unmatched.length === 0),
      repeatIdentical: JSON.stringify(L.state?.board) === JSON.stringify(L2.state?.board) && L.state?.board?.n > 0,
      // nacht zonder treinen
      nightClock: NL.state?.clockDiff < 120 && Math.abs(NL.state.local - 3.5 * 3600) < 120,
      nightLiveHubOk: NL.state?.world === 'live' && NL.state.live?.ok !== false,
      // 03:30: geen live vertrekken; wat er staat is alleen de dienstregeling (niet als live/echt gemarkeerd) en pas vanaf 05:00
      nightLiveBoardOnlyPlanned: NL.state?.board?.live === null && NL.state.board.real === 0 && NL.state.board.liveRows === 0 && NL.boardRows === NL.state.board.n && (NL.state.board.n === 0 ? NL.boardEmptyMsg === true : NL.state.board.minT >= 5 * 3600),
      // 01:30: niets in het venster van twee uur → leeg bord met melding
      deepNightClock: ND.state?.clockDiff < 120 && Math.abs(ND.state.local - 1.5 * 3600) < 120,
      deepNightBoardEmpty: ND.state?.world === 'live' && ND.state.board.n === 0 && ND.boardEmptyMsg === true && ND.boardRows === 0 && ND.state.simRunning === 0,
      nightNoSimTrains: NL.state?.simRunning === 0 && (NL.map?.counts?.sim || 0) === 0 && !!NL.map?.info,
      nightSimBoardEmpty: NS.state?.world === 'sim' && NS.state.board.n === 0 && NS.boardEmptyMsg === true && NS.state.simRunning === 0,
      noErrors: all.every(x => !x.errors.length && !x.fail),
    };
    r.pass = Object.values(r.checks).every(Boolean);
  }
  const pass = Object.entries(res).filter(([k]) => k !== 'fixture').every(([, r]) => r.pass);
  fs.writeFileSync(path.join(OUT, 'live101fixed.json'), JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1)); console.log(pass ? 'LIVE101FIXED GESLAAGD' : 'LIVE101FIXED MISLUKT'); await b.close(); process.exit(pass ? 0 : 1);
})();
