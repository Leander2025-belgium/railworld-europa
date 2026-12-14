// Handmatige e2e-controle van de desktopapp (geen onderdeel van npm test; vereist Electron in platform/desktop/node_modules en Xvfb):
// inloggen via de poort → licentie → betaalde inhoud van de server (gestreamd + gecachet) → offline licentie → offline herstart.
// Gebruik: NODE_PATH=<playwright> xvfb-run -a node test/e2e-desktop95.mjs <map voor schermafbeeldingen>
import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os'; import { createRequire } from 'node:module';
import { startTestServer, client, registerVerified, PW } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
const { _electron } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
const DESK = path.resolve(import.meta.dirname, '..', '..', 'platform', 'desktop'); const CORE = path.join(DESK, 'game-core');
if (!fs.existsSync(path.join(CORE, 'index.html'))) throw new Error('eerst: node tools/desktop/stage-game.mjs platform/desktop/game-core');
const UD = fs.mkdtempSync(path.join(os.tmpdir(), 'rwdesk-')); const log = []; const step = (m, info = '') => { log.push(m); console.log('✓', m, info); };
const launch = (server) => _electron.launch({ executablePath: path.join(DESK, 'node_modules/electron/dist/electron'), args: [DESK, '--no-sandbox', '--software-gl'], env: { ...process.env, RW_SERVER: server, RW_GAME_DIR: CORE, RW_USER_DATA: UD } });
const menuVisible = (p) => p.waitForFunction(() => window.__app && document.querySelector('#menu')?.offsetHeight > 0, null, { timeout: 90000, polling: 1000 });
const status = (p, u) => p.evaluate((u) => fetch(u).then(r => r.status), u);
let srv = await startTestServer(); let app;
try {
  const c = client(srv.url);
  await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const s = (await c.post('/api/me/mfa/setup')).data.secret; await c.post('/api/me/mfa/enable', { code: totp(unbase32(s)) });
  await registerVerified(srv, 'desktopspeler'); const g = await c.post('/api/admin/licenses', { user: 'desktopspeler@example.test', typeId: 'standard' }); if (g.status !== 200) throw new Error(JSON.stringify(g.data));
  // 1) online: inloggen in de app
  app = await launch(srv.url); let p = await app.firstWindow(); const errs = []; p.on('pageerror', e => errs.push(e.message)); p.on('console', m => { if (m.type() === 'error' || process.env.RW_E2E_VERBOSE) console.log('  [console]', m.type(), m.text().slice(0, 300)); });
  await p.waitForSelector('#rwGate input[name=login]', { timeout: 60000 }); step('poort toont inlogscherm in de desktopapp');
  if (await status(p, '/data/routes/oostende-brussel.json') !== 401) throw new Error('betaalde route vóór login niet geweigerd'); step('vóór login: betaalde route 401');
  await p.fill('#rwGate input[name=login]', 'desktopspeler@example.test'); await p.fill('#rwGate input[name=password]', PW); await p.click('#rwGate button[type=submit]');
  await menuVisible(p).catch(async (e) => { await p.screenshot({ path: path.join(OUT, 'desktop-fail.png') }); console.log('errs', errs, await p.evaluate(() => JSON.stringify({ online: globalThis.__RW_ONLINE, gate: document.querySelector('#rwGate')?.innerText?.slice(0, 300) }))); throw e; }); step('ingelogd, licentie gecontroleerd, hoofdmenu zichtbaar');
  await p.screenshot({ path: path.join(OUT, 'desktop-online-menu.png') });
  const be = await status(p, '/data/routes/oostende-brussel.json'); if (be !== 200) throw new Error('BE-route ' + be);
  if (!fs.existsSync(path.join(UD, 'content/data/routes/oostende-brussel.json'))) throw new Error('niet gecachet'); step('BE-route (in licentie) gestreamd van de server en lokaal bewaard');
  const it = await status(p, '/data/routes/' + (JSON.parse(fs.readFileSync(path.join(CORE, 'data/routes/index.json'))).routes.find(r => r.country === 'IT')?.id || 'x') + '.json'); if (it !== 403) throw new Error('IT-route ' + it); step('IT-route (niet in Standard) geweigerd: 403');
  await new Promise(r => setTimeout(r, 3000));
  const st = JSON.parse(fs.readFileSync(path.join(UD, 'rw-desktop.json'), 'utf8')); if (!st.offlineToken || !st.pinnedKey) throw new Error('geen offline licentie');
  step('offline licentie ontvangen en publieke sleutel vastgepind', st.token?.enc ? '(token versleuteld via safeStorage)' : '(geen sleutelbos onder Xvfb: token alleen beschermd met bestandsrechten 0600)');
  if (JSON.stringify(st).includes('BEGIN PRIVATE KEY')) throw new Error('private sleutel in de client!'); step('geen private sleutel in de client');
  if (errs.length) throw new Error('JS-fouten: ' + errs.join(' | '));
  await app.close(); app = null;
  // 2) server weg → offline starten met de ondertekende licentie
  { const st2 = JSON.parse(fs.readFileSync(path.join(UD, 'rw-desktop.json'), 'utf8')); const { verifyOffline } = createRequire(import.meta.url)(path.join(DESK, 'lib/offline.cjs')); const v = verifyOffline(st2.pinnedKey, st2.offlineToken, { deviceId: st2.deviceId }); if (!v.ok) console.log('offline-licentie na afsluiten:', v.reason, JSON.stringify(v.payload), Object.keys(st2)); }
  await srv.stop(); srv = null;
  app = await launch('http://127.0.0.1:9'); p = await app.firstWindow(); const errs2 = []; p.on('pageerror', e => errs2.push(e.message)); p.on('console', m => { if (m.type() === 'error') console.log('  [console]', m.text().slice(0, 300)); });
  await p.waitForSelector('#rwGate button', { timeout: 60000 }); await p.screenshot({ path: path.join(OUT, 'desktop-offline-gate.png') });
  await p.click('#rwGate button >> nth=0'); await menuVisible(p).catch(async (e) => { await p.screenshot({ path: path.join(OUT, 'desktop-offline-fail.png') }); console.log('errs', errs2, await p.evaluate(() => fetch('/__rw_desktop/offline').then(r => r.text()).catch(e => 'ERR ' + e.message)), await p.evaluate(() => JSON.stringify({ online: globalThis.__RW_ONLINE, gate: document.querySelector('#rwGate')?.innerText?.slice(0, 300) }))); throw e; }); step('offline gestart met de offline licentie (server onbereikbaar)');
  if (await status(p, '/data/routes/oostende-brussel.json') !== 200) throw new Error('gecachete route offline niet beschikbaar'); step('gecachete BE-route offline beschikbaar');
  if (fs.existsSync(path.join(UD, 'content/data/routes/berlin-rostock.json'))) throw new Error('testroute al gecachet'); const de = await status(p, '/data/routes/berlin-rostock.json'); if (de !== 404) throw new Error('niet-gedownloade route ' + de); step('niet-gedownloade DE-route: 404 (eerst online downloaden)');
  await p.screenshot({ path: path.join(OUT, 'desktop-offline-menu.png') });
  console.log(`OK: ${log.length} stappen`);
} finally { await app?.close().catch(() => { }); await srv?.stop(); fs.rmSync(UD, { recursive: true, force: true }); }
