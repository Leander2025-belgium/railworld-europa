// 10.1: update van een webinstallatie met BESTAANDE browsercaches (service worker, Cache Storage, localStorage, sessiecookie).
// Fase 'voor': oude versie openen met een blijvend browserprofiel, inloggen, menu vastleggen, een save-merker en een
// wereldpakket-item in de oude cache (rw-packs-v1) zetten. Daarna de installatie bijwerken (buiten dit script).
// Fase 'na': hetzelfde profiel opnieuw openen: nieuwe versie actief, alle menuknoppen met tekst en een zichtbare reactie,
// nieuwe service worker, cache overgezet, save-merker en instellingen ongewijzigd.
// Gebruik: node tests/e2e/webupdate101.cjs <voor|na> <profielmap> <uitmap> --base https://host/play/ [--engines webkit,firefox,chromium]
// Inloggegevens alleen via RW_TEST_LOGIN / RW_TEST_PASSWORD.
const fs = require('fs'), path = require('path'); const pw = require('playwright');
const [phase, PROF, OUT] = process.argv.slice(2); const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('--base'); const ENGINES = arg('--engines', 'chromium,webkit,firefox').split(','); fs.mkdirSync(OUT, { recursive: true });
const MENU_BTNS = ['btnNew', 'btnFree', 'btnDriver', 'btnPassenger', 'btnConductor', 'btnDispatcher', 'btnCareer', 'btnCompany', 'btnMp', 'btnChallenges', 'btnRandom', 'btnPlanner', 'btnMap', 'btnCollection', 'btnTutorial', 'btnScenEd', 'btnLivEd', 'btnSettings', 'btnPacks', 'btnDiag'];
async function login(p) {
  await p.waitForSelector('#rwGate:not([hidden]) input[name=login], #rwGate[hidden]', { timeout: 20000, state: 'attached' }).catch(() => null);
  if (!(await p.$('#rwGate:not([hidden]) input[name=login]'))) return 'al ingelogd';
  await p.fill('#rwGate input[name=login]', process.env.RW_TEST_LOGIN); await p.fill('#rwGate input[name=password]', process.env.RW_TEST_PASSWORD); await p.click('#rwGate button[type=submit]'); return 'ingelogd';
}
async function ready(p) { // werkt voor de oude versie (geen RWBoot) en de nieuwe; een poort die blijft staan (licentie, apparaatlimiet) telt als mislukt
  const t = Date.now(); const gate = await p.waitForFunction(() => document.getElementById('rwGate')?.hidden, null, { timeout: 30000 }).then(() => null).catch(async () => (await p.evaluate(() => document.getElementById('rwGate')?.innerText.slice(0, 200))));
  if (gate) return { ok: false, gateBlocked: gate };
  const ok = await p.waitForFunction(() => window.RWBoot ? (window.RWBoot.ready || (window.RWBoot.failed && !window.RWBoot.failed.retrying)) : !!window.__app?.data, null, { timeout: 90000, polling: 250 }).then(() => true).catch(() => false);
  return { ok, ms: Date.now() - t, boot: await p.evaluate(() => window.RWBoot ? { ready: window.RWBoot.ready, failed: window.RWBoot.failed } : null), app: await p.evaluate(() => !!window.__app?.data) };
}
// Cloud Save-conflict (zelfde testaccount in drie browsers): echte gamefunctie die een keuze vraagt. Vastleggen en de lokale stand
// houden (de andere stand blijft als versie op de server); daarna moet het menu weer vrij zijn.
async function settle(p, r) {
  const c = await p.waitForSelector('#modal:not([hidden]) #cKeepLocal', { timeout: 4000 }).catch(() => null); if (!c) return;
  r.cloudConflicts = (r.cloudConflicts || 0) + 1; await c.click();
  await p.waitForTimeout(1500); if (await p.$('#modal:not([hidden]) #cClose')) await p.click('#modal #cClose').catch(() => {});
  await p.waitForFunction(() => document.getElementById('modal').hidden, null, { timeout: 8000 }).catch(() => {});
}
async function menu(p) {
  return p.evaluate(() => { const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const b = [...document.querySelectorAll('#menu button')].filter(vis).map((e) => ({ id: e.id, text: (e.innerText || '').trim().replace(/\s+/g, ' ').slice(0, 30), h: typeof e.onclick === 'function' }));
    return { version: document.querySelector('meta[name=rw-version]')?.content, code: window.__version?.code || null, n: b.length, empty: b.filter((x) => !x.text || /^[a-z]+(\.[a-zA-Z0-9]+)+$/.test(x.text)).map((x) => x.id), noHandler: b.filter((x) => !x.h).map((x) => x.id), sw: navigator.serviceWorker?.controller?.scriptURL?.replace(location.origin, '') || null }; });
}
// functievorm (geen tekst-expressies): Firefox voert tekst-expressies via eval uit en de CSP van /play/ blokkeert eval
async function click(p, id) {
  const n0 = await p.evaluate(() => document.querySelectorAll('#toasts .toast').length); await p.click('#' + id, { timeout: 20000 });
  return p.waitForFunction((n0) => { const vis = (e) => !!e && !e.hidden && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
    const scr = [...document.querySelectorAll('.screen')].filter((s) => !s.hidden && s.id !== 'menu').map((s) => s.id);
    const modal = vis(document.getElementById('modal')) && document.getElementById('modal').innerText.trim().length > 0; const toast = document.querySelectorAll('#toasts .toast').length > n0;
    return scr.length || modal || toast || vis(document.getElementById('rwBoot')) || !!document.getElementById('rwDiag') ? (scr.join(',') || (modal ? 'modal' : toast ? 'toast' : 'boot')) : false; }, n0, { timeout: 8000 }).then((h) => h.jsonValue()).catch((e) => null);
}
(async () => {
  const res = [];
  for (const engine of ENGINES) {
    const dir = path.join(PROF, engine); fs.mkdirSync(dir, { recursive: true }); const r = { engine };
    try {
      const ctx = await pw[engine].launchPersistentContext(dir, { viewport: { width: 1280, height: 800 }, locale: 'nl-BE', ignoreHTTPSErrors: true, ...(engine === 'chromium' ? { args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } : {}) /* let op: Chromium weigert een service worker bij een zelfondertekend certificaat (SecurityError), ook met ignoreHTTPSErrors */ });
      const p = ctx.pages()[0] || await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message.slice(0, 200))); p.on('dialog', (d) => d.accept().catch(() => {})); /* 'onopgeslagen rit verlaten?' (beforeunload) bevestigen, anders blijft de pagina op de rit staan */ let navs = 0; p.on('framenavigated', (f) => { if (f === p.mainFrame()) navs++; });
      r.browser = ctx.browser()?.version?.() || engine;
      await p.goto(BASE); r.gate = await login(p); r.ready = await ready(p); await p.waitForTimeout(2500);
      // na het inloggen kan de game één keer herladen (Cloud Save binnengehaald): dan opnieuw wachten
      for (let i = 0; i < 3; i++) { try { r.menu = await menu(p); break; } catch (e) { if (!/context was destroyed|navigation/i.test(e.message)) throw e; await p.waitForLoadState('load'); r.reloaded = (r.reloaded || 0) + 1; r.ready = await ready(p); await p.waitForTimeout(2500); } }
      await p.screenshot({ path: path.join(OUT, `${phase}_${engine}.png`) });
      if (phase === 'voor') {
        r.seeded = await p.evaluate(async () => { localStorage.setItem('rw.test.update101', 'bewaar-' + Date.now()); const c = await caches.open('rw-packs-v1');
          await c.put(location.origin + location.pathname + 'data/routes/__update101.json', new Response('{"pakket":1}', { headers: { 'content-type': 'application/json', 'x-sha256': 'u101' } }));
          const snap = {}; for (const k of Object.keys(localStorage)) snap[k] = localStorage.getItem(k); return { keys: await caches.keys(), snap }; });
        fs.writeFileSync(path.join(dir, 'snap.json'), JSON.stringify(r.seeded.snap)); r.seeded = { caches: r.seeded.keys, lsKeys: Object.keys(r.seeded.snap).length };
        r.pass = r.ready.app && !r.menu.empty.length;
      } else {
        const before = JSON.parse(fs.readFileSync(path.join(dir, 'snap.json'), 'utf8'));
        const st = await p.evaluate(async () => { const snap = {}; for (const k of Object.keys(localStorage)) snap[k] = localStorage.getItem(k); const keys = await caches.keys();
          const h = await (await caches.open('rw-packs-v2')).match(location.origin + location.pathname + 'data/routes/__update101.json'); return { snap, keys, pakket: h ? await h.text() : null }; });
        r.lost = Object.keys(before).filter((k) => !(k in st.snap) || (k === 'rw.test.update101' && st.snap[k] !== before[k]));
        r.changedByGame = Object.keys(before).filter((k) => k in st.snap && st.snap[k] !== before[k]);
        r.caches = st.keys; r.pakket = st.pakket; r.clicks = [];
        await settle(p, r); for (const id of MENU_BTNS) { const n0 = navs; const h = await click(p, id).catch((e) => 'FOUT ' + e.message.split('\n')[0].slice(0, 80)); r.clicks.push({ id, how: h, navsDuring: navs - n0 }); await p.goto(BASE); await login(p); await ready(p); await p.waitForTimeout(1500); await settle(p, r); }
        r.dead = r.clicks.filter((c) => !c.how || /^FOUT/.test(c.how)).map((c) => c.id);
        r.pass = !!r.ready.boot?.ready && !r.menu.empty.length && !r.menu.noHandler.length && r.menu.n >= 20 && !r.dead.length && /sw\.js\?v=/.test(r.menu.sw || '') && !st.keys.includes('rw-packs-v1') && st.pakket === '{"pakket":1}' && !r.lost.length;
      }
      r.pageErrors = errs.slice(0, 5); await ctx.close();
    } catch (e) { r.pass = false; r.error = e.message.slice(0, 300); }
    res.push(r); console.log((r.pass ? 'PASS ' : 'FAIL ') + phase + ' ' + engine + ' ' + JSON.stringify(r).slice(0, 700));
  }
  fs.writeFileSync(path.join(OUT, `webupdate101_${phase}.json`), JSON.stringify({ phase, when: new Date().toISOString(), base: 'webinstallatie (nginx + API + HTTPS)', res }, null, 1));
  process.exit(res.every((r) => r.pass) ? 0 : 1);
})();
