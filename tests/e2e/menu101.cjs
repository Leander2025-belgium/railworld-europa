// 10.1 Main Menu & Startup Engine – regressietest in echte browser-engines (Chromium, WebKit = Safari-engine, Firefox).
// Draait tegen een echte HTTP-server (static_server.cjs) zodat de service worker meedoet, of met --base tegen een volledige
// webinstallatie (nginx + API + HTTPS), met inloggen via RW_TEST_LOGIN / RW_TEST_PASSWORD (nooit in de repository).
// Een zichtbaar menu telt NIET als geslaagd: elke knop wordt aangeklikt en moet zichtbaar reageren.
// Gebruik: node tests/e2e/menu101.cjs <uitmap> [--engines chromium,webkit,firefox] [--base https://host/play/] [--only s1,s4]
//   WebKit/Firefox: PLAYWRIGHT_BROWSERS_PATH moet die engines bevatten; ontbrekende engines worden als 'overgeslagen' gemeld.
const fs = require('fs'), path = require('path');
const pw = require('playwright');
const { start } = require('./static_server.cjs');
const OUT = process.argv[2] || 'out-menu101'; fs.mkdirSync(OUT, { recursive: true });
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const ENGINES = arg('--engines', 'chromium,webkit,firefox').split(',');
const EXT = arg('--base', null); const ONLY = arg('--only', null)?.split(',');
const LOGIN = process.env.RW_TEST_LOGIN, PASS = process.env.RW_TEST_PASSWORD;
const MENU_BTNS = ['btnNew', 'btnFree', 'btnDriver', 'btnPassenger', 'btnConductor', 'btnDispatcher', 'btnCareer', 'btnCompany', 'btnMp', 'btnChallenges', 'btnRandom', 'btnPlanner', 'btnMap', 'btnCollection', 'btnTutorial', 'btnScenEd', 'btnLivEd', 'btnSettings', 'btnPacks', 'btnDiag'];
const results = []; const log = (...a) => console.log(...a);

async function launch(engine) {
  const o = engine === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } : {};
  return pw[engine].launch(o);
}
async function newCtx(b, extra = {}) { return b.newContext({ viewport: { width: 1280, height: 800 }, locale: 'nl-BE', ignoreHTTPSErrors: true, serviceWorkers: 'allow', ...extra }); }
function watch(p) {
  const L = { errors: [], console: [], failed: [] };
  p.on('pageerror', (e) => L.errors.push(e.message.slice(0, 300)));
  p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') L.console.push(m.type() + ': ' + m.text().slice(0, 200)); });
  p.on('requestfailed', (r) => L.failed.push(r.url().replace(/^https?:\/\/[^/]+/, '') + ' ' + (r.failure()?.errorText || '')));
  return L;
}
async function login(p) { // alleen bij --base (online platform): poort invullen zoals een speler
  const inp = await p.waitForSelector('#rwGate:not([hidden]) input[name=login]', { timeout: 15000 }).catch(() => null); if (!inp) return 'geen poort';
  if (!LOGIN || !PASS) throw new Error('RW_TEST_LOGIN/RW_TEST_PASSWORD ontbreken voor --base');
  await p.fill('#rwGate input[name=login]', LOGIN); await p.fill('#rwGate input[name=password]', PASS); await p.click('#rwGate button[type=submit]'); return 'ingelogd';
}
async function waitReady(p, ms = 90000) {
  const t = Date.now(); const ok = await p.waitForFunction(() => window.RWBoot?.ready || window.RWBoot?.failed && !window.RWBoot.failed.retrying, null, { timeout: ms, polling: 250 }).then(() => true).catch(() => false);
  const st = await p.evaluate(() => ({ ready: !!window.RWBoot?.ready, failed: window.RWBoot?.failed || null, attempt: window.RWBoot?.attempt || 0, stage: window.RWBoot?.stage, app: !!window.__app?.data })).catch((e) => ({ error: e.message }));
  return { ...st, ms: Date.now() - t, timedOut: !ok };
}
async function menuState(p) {
  return p.evaluate((ids) => {
    const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const btns = [...document.querySelectorAll('#menu button')].filter(vis).map((e) => ({ id: e.id, text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 40), handler: typeof e.onclick === 'function' }));
    // ook een ruwe vertaalsleutel (bv. 'menu.new') telt als ontbrekende knoptekst
    return { lang: document.documentElement.lang, btns, empty: btns.filter((b) => !b.text || /^[a-z]+(\.[a-zA-Z0-9]+)+$/.test(b.text)).map((b) => b.id), noHandler: btns.filter((b) => !b.handler).map((b) => b.id),
      missing: ids.filter((id) => !btns.find((b) => b.id === id)), boot: vis(document.getElementById('rwBoot')), showroomHidden: !!document.getElementById('showroom')?.hidden };
  }, MENU_BTNS);
}
// zichtbare reactie op een klik: ander scherm, modaal venster, RailPhone, laadscherm, melding of het opstartscherm
async function clickReact(p, id) {
  const before = await p.evaluate(() => ({ toasts: document.querySelectorAll('#toasts .toast').length }));
  await p.click('#' + id, { timeout: 20000 }); // ruime marge: SwiftShader-rendering van de showroom vertraagt de hoofdthread
  const r = await p.waitForFunction((b) => {
    const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'; // ook position:fixed (offsetParent = null)
    const scr = [...document.querySelectorAll('.screen')].filter((s) => !s.hidden && s.id !== 'menu').map((s) => s.id);
    const modal = vis(document.getElementById('modal')) && document.getElementById('modal').innerText.trim().length > 0;
    const toast = document.querySelectorAll('#toasts .toast').length > b.toasts ? document.querySelector('#toasts .toast')?.innerText.slice(0, 80) : null;
    const boot = vis(document.getElementById('rwBoot')), diag = !!document.getElementById('rwDiag');
    const any = scr.length || modal || toast || boot || diag; return any ? { scr, modal, toast, boot, diag } : false;
  }, before, { timeout: 8000, polling: 100 }).then((h) => h.jsonValue()).catch(() => null);
  const bad = r?.toast && /lukte niet|failed|échoué|fehlgeschlagen/i.test(r.toast);
  return { id, reacted: !!r && !bad, how: r };
}
async function scenario(name, engine, b, fn) {
  if (ONLY && !ONLY.includes(name.split(':')[0])) return;
  const t = Date.now(); let res;
  try { res = await fn(); } catch (e) { res = { pass: false, error: e.message.slice(0, 400) }; }
  res = { scenario: name, engine, version: b.version(), ms: Date.now() - t, ...res }; results.push(res);
  log((res.pass ? 'PASS ' : 'FAIL ') + engine + ' ' + name + ' ' + (res.pass ? '' : JSON.stringify(res).slice(0, 600)));
}

(async () => {
  const srv = EXT ? null : await start(0); const BASE = EXT || srv.base;
  for (const engine of ENGINES) {
    let b; try { b = await launch(engine); } catch (e) { results.push({ scenario: '*', engine, skipped: true, reason: e.message.split('\n')[0] }); log('SKIP ' + engine + ': ' + e.message.split('\n')[0]); continue; }
    const reset = () => { if (srv) { srv.faults.fail = {}; srv.faults.mime = {}; srv.faults.delay = {}; srv.faults.body = {}; } };

    // s1: normaal opstarten, alle knoppen met tekst en handler, elke knop aanklikken
    await scenario('s1:normaal+alle-knoppen', engine, b, async () => {
      reset(); const ctx = await newCtx(b); const p = await ctx.newPage(); const L = watch(p);
      await p.goto(BASE); const gate = EXT ? await login(p) : 'lokaal'; const w = await waitReady(p); const m = await menuState(p);
      await p.screenshot({ path: path.join(OUT, `${engine}_s1_menu.png`) });
      const clicks = [];
      for (const id of MENU_BTNS) {
        if (!w.ready) break; const c = await clickReact(p, id).catch((e) => ({ id, reacted: false, error: e.message.slice(0, 120) })); clicks.push(c);
        await p.goto(BASE); if (EXT) await login(p).catch(() => {}); await waitReady(p, 60000);
      }
      await ctx.close();
      const dead = clicks.filter((c) => !c.reacted).map((c) => c.id);
      return { pass: w.ready && !m.empty.length && !m.noHandler.length && !m.missing.length && clicks.length === MENU_BTNS.length && !dead.length, gate, ready: w, menu: { empty: m.empty, noHandler: m.noHandler, missing: m.missing, n: m.btns.length }, dead, clicks: clicks.map((c) => ({ id: c.id, ok: c.reacted, how: c.how && (c.how.scr?.join(',') || (c.how.modal ? 'modal' : '') || (c.how.toast ? 'toast' : '') || (c.how.diag ? 'diag' : '') || (c.how.boot ? 'boot' : '')) })), pageErrors: L.errors.slice(0, 8) };
    });
    if (EXT) { await b.close(); continue; } // tegen een echte installatie geen storingen injecteren

    // s2: taalbestand faalt (500) -> Nederlandse terugvalteksten, knoppen werken
    await scenario('s2:taalbestand-500', engine, b, async () => {
      reset(); srv.faults.fail['data/i18n/nl.json'] = { status: 500, times: Infinity };
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE); const w = await waitReady(p); const m = await menuState(p);
      const c = w.ready ? await clickReact(p, 'btnNew') : null; await p.screenshot({ path: path.join(OUT, `${engine}_s2_i18n500.png`) }); await ctx.close();
      return { pass: w.ready && !m.empty.length && !!c?.reacted, ready: w, empty: m.empty, click: c };
    });
    // s3: tijdelijke fout op main.js (1x 503) -> automatisch opnieuw, menu klaar
    await scenario('s3:tijdelijke-fout-main', engine, b, async () => {
      reset(); srv.faults.fail['src/main.js'] = { status: 503, times: 1 };
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE); const w = await waitReady(p); const m = await menuState(p);
      const c = w.ready ? await clickReact(p, 'btnSettings') : null; await ctx.close();
      return { pass: w.ready && !m.empty.length && !!c?.reacted && (srv.faults.hits['src/main.js'] || 0) >= 2, ready: w, mainHits: srv.faults.hits['src/main.js'], click: c };
    });
    // s4: blijvende fout in een module (404) -> foutmelding met knoppen; een klik op een menuknop reageert zichtbaar
    await scenario('s4:module-404', engine, b, async () => {
      reset(); srv.faults.fail['src/ui/companyui.js'] = { status: 404, times: Infinity };
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE); const w = await waitReady(p, 60000);
      const panel = await p.evaluate(() => { const b = document.getElementById('rwBoot'); return { visible: !!b && !b.hidden, buttons: b ? [...b.querySelectorAll('button')].map((x) => x.textContent) : [], text: b?.innerText.slice(0, 300) }; });
      await p.screenshot({ path: path.join(OUT, `${engine}_s4_module404.png`) });
      await p.evaluate(() => { document.getElementById('rwBoot').hidden = true; }); // simuleer: speler sluit/overziet de melding en klikt in het menu
      const c = await clickReact(p, 'btnNew').catch((e) => ({ reacted: false, error: e.message }));
      const d = await p.evaluate(() => { window.RWBoot.diag(); return !!document.getElementById('rwDiag'); });
      await ctx.close();
      // 10.0.2: de melding noemt het exacte bestand, de HTTP-status en de importketen vanaf src/main.js
      const msg = (w.failed && w.failed.msg) || ''; const exact = msg.includes('src/ui/companyui.js → HTTP 404') && /src\/main\.js → .*src\/ui\/companyui\.js/.test(msg);
      return { pass: !w.ready && !!w.failed && panel.visible && panel.buttons.length >= 4 && !!c.reacted && d && exact, exact, ready: w, panel, click: c, diag: d };
    });
    // s5: verkeerd MIME-type voor een module (text/plain) -> zelfde nette foutmelding
    await scenario('s5:mime-type', engine, b, async () => {
      reset(); srv.faults.mime['src/core/util.js'] = 'text/plain';
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE); const w = await waitReady(p, 60000);
      const panel = await p.evaluate(() => { const b = document.getElementById('rwBoot'); return { visible: !!b && !b.hidden, buttons: b ? b.querySelectorAll('button').length : 0 }; });
      const msg = (w.failed && w.failed.msg) || ''; const exact = msg.includes('src/core/util.js → HTTP 200 · text/plain'); // 10.0.2: bestand + MIME-type genoemd
      await ctx.close(); return { pass: !w.ready && !!w.failed && panel.visible && panel.buttons >= 4 && exact, exact, ready: w, panel };
    });
    // s10 (10.0.2): syntaxfout in een module -> Diagnose toont bericht, bestand en regel van de browser (geen netwerkfout)
    await scenario('s10:syntaxfout-module', engine, b, async () => {
      reset(); srv.faults.body['src/core/util.js'] = 'export const ok = 1;\nexport function kapot( {\n';
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE); const w = await waitReady(p, 60000);
      const me = await p.evaluate(() => window.RWBoot.info().moduleError);
      await ctx.close(); return { pass: !w.ready && !!me && /src\/core\/util\.js/.test(me.file || '') && me.line >= 1 && !!me.message, moduleError: me, ready: w };
    });
    // s6: geen WebGL -> menu werkt zonder 3D-showroom
    await scenario('s6:geen-webgl', engine, b, async () => {
      reset(); const ctx = await newCtx(b);
      await ctx.addInitScript(() => { const g = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (k, ...a) { return /webgl/i.test(k) ? null : g.call(this, k, ...a); }; });
      const p = await ctx.newPage(); const L = watch(p); await p.goto(BASE); const w = await waitReady(p); const m = await menuState(p);
      const c = w.ready ? await clickReact(p, 'btnNew') : null; await p.screenshot({ path: path.join(OUT, `${engine}_s6_nowebgl.png`) }); await ctx.close();
      return { pass: w.ready && !m.empty.length && m.showroomHidden && !!c?.reacted, ready: w, showroomHidden: m.showroomHidden, click: c, pageErrors: L.errors.slice(0, 4) };
    });
    // s7: noodmodus (?safe): banner, geen service worker, menu werkt
    await scenario('s7:noodmodus', engine, b, async () => {
      reset(); const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE + '?safe'); const w = await waitReady(p); const m = await menuState(p);
      await p.waitForTimeout(1500); const st = await p.evaluate(async () => ({ banner: !!document.getElementById('rwSafe'), sw: (await navigator.serviceWorker?.getRegistrations?.())?.length ?? 0, safe: window.RWBoot.safe }));
      const c = w.ready ? await clickReact(p, 'btnSettings') : null; await ctx.close();
      return { pass: w.ready && st.banner && st.safe && st.sw === 0 && !m.empty.length && !!c?.reacted, ready: w, st, click: c };
    });
    // s8: oude service-worker-cache (rw-packs-v1) wordt overgezet; saves/instellingen blijven identiek
    await scenario('s8:cache-migratie+saves', engine, b, async () => {
      // echt browserprofiel op schijf: in een tijdelijke (privé) WebKit-context overleeft Cache Storage geen navigatie
      reset(); const dir = fs.mkdtempSync(path.join(require('os').tmpdir(), 'rw-menu101-')); const ctx = await pw[engine].launchPersistentContext(dir, { viewport: { width: 1280, height: 800 }, locale: 'nl-BE', ...(engine === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {}) });
      const p = ctx.pages()[0] || await ctx.newPage(); watch(p); await p.goto(BASE + '?nosw'); const w0 = await waitReady(p);
      const before = await p.evaluate(async (base) => {
        localStorage.setItem('tsd2.saves', JSON.stringify([{ id: 'test101', name: 'Testrit', t: 1 }])); localStorage.setItem('tsd2.test101', 'bewaar mij');
        const c = await caches.open('rw-packs-v1'); await c.put(base + 'data/routes/__test101.json', new Response('{"a":1}', { headers: { 'content-type': 'application/json', 'x-sha256': 'abc' } }));
        const snap = {}; for (const k of Object.keys(localStorage)) if (!/^rw\.boot\./.test(k)) snap[k] = localStorage.getItem(k); return snap;
      }, BASE);
      await p.goto(BASE); const w = await waitReady(p); await p.waitForTimeout(3000);
      const after = await p.evaluate(async (base) => {
        const snap = {}; for (const k of Object.keys(localStorage)) if (!/^rw\.boot\./.test(k)) snap[k] = localStorage.getItem(k);
        const keys = await caches.keys(); const v2 = await caches.open('rw-packs-v2'); const hit = await v2.match(base + 'data/routes/__test101.json');
        return { snap, keys, moved: hit ? await hit.text() : null, sha: hit?.headers.get('x-sha256'), sw: navigator.serviceWorker?.controller?.scriptURL || null };
      }, BASE);
      await ctx.close(); fs.rmSync(dir, { recursive: true, force: true });
      const lost = Object.keys(before).filter((k) => after.snap[k] !== before[k]);
      return { pass: w0.ready && w.ready && !after.keys.includes('rw-packs-v1') && after.moved === '{"a":1}' && after.sha === 'abc' && !lost.length, lost, cacheKeys: after.keys, sw: after.sw };
    });
    // s9: diagnosescherm bereikbaar terwijl de game helemaal niet kan laden
    await scenario('s9:diagnose-zonder-game', engine, b, async () => {
      reset(); srv.faults.fail['src/main.js'] = { status: 503, times: Infinity };
      const ctx = await newCtx(b); const p = await ctx.newPage(); watch(p); await p.goto(BASE + '?diag');
      const ok = await p.waitForFunction(() => /src\/main\.js → HTTP 503/.test(document.getElementById('rwDiag')?.innerText || ''), null, { timeout: 20000 }).then(() => true).catch(() => false);
      await p.screenshot({ path: path.join(OUT, `${engine}_s9_diag.png`) }); await ctx.close(); return { pass: ok };
    });
    await b.close();
  }
  if (srv) await srv.close();
  const ran = results.filter((r) => !r.skipped); const pass = ran.length > 0 && ran.every((r) => r.pass);
  fs.writeFileSync(path.join(OUT, 'menu101.json'), JSON.stringify({ pass, base: EXT ? 'extern' : 'lokale HTTP-server', when: new Date().toISOString(), results }, null, 1));
  log(pass ? 'MENU101 OK' : 'MENU101 FOUT', ran.filter((r) => r.pass).length + '/' + ran.length, 'overgeslagen:', results.filter((r) => r.skipped).map((r) => r.engine).join(',') || '-');
  process.exit(pass ? 0 : 1);
})();
