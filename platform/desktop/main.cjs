// RailWorld Europe 9.5 – desktopapp (Electron) voor Windows (NSIS-installer) en Linux (AppImage, DEB).
//
// Opbouw
//  - De game is dezelfde webapp als online; ze wordt geserveerd via het eigen, als 'secure' geregistreerde protocol rw://game/
//    (WebGPU, service worker en fetch werken zoals op https, zonder lokale webserver of open poort).
//  - Inloggen gebeurt met de gewone poort in index.html. Alle /api/-verzoeken gaan via het hoofdproces naar de RailWorld-server,
//    met een desktop-sessietoken (Authorization: Bearer) dat versleuteld op schijf staat (safeStorage) en nooit in de pagina komt.
//  - Het installatieprogramma bevat alleen de basisgame (code, gratis texturen, wereldkaart). Betaalde inhoud (landenpakketten en
//    treinen) wordt na het inloggen per bestand van de server gehaald – de server controleert de licentie – en lokaal bewaard
//    (controle tegen de SHA-256 uit data/packs/manifest.json). Daarna is ze offline speelbaar met de offline licentie.
//  - Offline licentie: Ed25519-ondertekend door de server (POST /api/licenses/offline), gebonden aan dit apparaat, max. 90 dagen;
//    de publieke sleutel wordt bij de eerste licentie vastgepind. De private sleutel staat alleen op de server.
//  - Updates: GET /api/update/check met hetzelfde token; download via een tijdelijke link, SHA-256-controle, dan installeren.
// Eerlijk: wat lokaal staat kan iemand met genoeg moeite kopiëren; deze maatregelen beperken misbruik, ze maken het niet onmogelijk.
'use strict';
const { app, BrowserWindow, protocol, net, shell, safeStorage, dialog, Menu, ipcMain } = require('electron');
const fs = require('node:fs'); const path = require('node:path'); const os = require('node:os'); const crypto = require('node:crypto');
const { pathToFileURL } = require('node:url'); const { spawn } = require('node:child_process');
const { createContentIndex, allowed } = require('./lib/contentRules.cjs');
const { verifyOffline, acceptOffline } = require('./lib/offline.cjs');
const { Store } = require('./lib/store.cjs');
const { T, setLang } = require('./lib/i18n.cjs');

const ARGS = process.argv.slice(1); const SMOKE = ARGS.includes('--smoke-test'); const SMOKE_OUT = (ARGS.find(a => a.startsWith('--smoke-out=')) || '').slice(12);
let CFG = {}; try { CFG = JSON.parse(fs.readFileSync(path.join(__dirname, 'app-config.json'), 'utf8')); } catch { }
const SERVER = String(process.env.RW_SERVER ?? (ARGS.includes('--standalone') ? '' : CFG.server || '')).replace(/\/+$/, '');
const GAME = process.env.RW_GAME_DIR || (app.isPackaged ? path.join(process.resourcesPath, 'game') : path.resolve(__dirname, '../..'));
const PLATFORM_ID = process.platform === 'win32' ? 'windows-x64' : process.platform === 'darwin' ? 'macos-' + process.arch : process.env.APPIMAGE ? 'linux-appimage' : 'linux-deb';
if (process.env.RW_USER_DATA) app.setPath('userData', process.env.RW_USER_DATA);

// Software-rendering (SwiftShader) voor pc's/CI-runners zonder bruikbare GPU: --software-gl of RW_SOFTWARE_GL=1 (de rooktest zet het zelf aan).
if ((SMOKE && process.platform !== 'darwin') || ARGS.includes('--software-gl') || process.env.RW_SOFTWARE_GL === '1') { /* macOS: rooktest via Metal (ook in de VM van de runner) */ app.commandLine.appendSwitch('use-angle', 'swiftshader'); app.commandLine.appendSwitch('enable-unsafe-swiftshader'); app.commandLine.appendSwitch('ignore-gpu-blocklist'); }
// RC2: GPU-procesuitval vastleggen voor de rooktest-diagnose (macOS-runners hebben geen GPU-versnelling)
const GPU_GONE = []; app.on('child-process-gone', (_e, d) => { if (GPU_GONE.length < 5) GPU_GONE.push({ type: d.type, reason: d.reason, exitCode: d.exitCode }); });
protocol.registerSchemesAsPrivileged([{ scheme: 'rw', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
app.commandLine.appendSwitch('enable-unsafe-webgpu');
if (!SMOKE && !app.requestSingleInstanceLock()) app.quit();

let store, CACHE, man = null, ci = null, ents = null, mode = 'none', win = null, updateChecked = false; const hashOf = new Map();
const readJ = (p) => { try { return JSON.parse(fs.readFileSync(p, 'utf8')); } catch { return null; } };
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ktx2': 'image/ktx2', '.glb': 'model/gltf-binary', '.bin': 'application/octet-stream', '.ogg': 'audio/ogg', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.svg': 'image/svg+xml', '.wasm': 'application/wasm', '.pbf': 'application/x-protobuf', '.gz': 'application/gzip' };

function loadIndex() { man = readJ(path.join(GAME, 'data/packs/manifest.json')); ci = createContentIndex(man, readJ(path.join(GAME, 'data/routes/index.json')));
  for (const p of man?.packs || []) for (const f of p.files) hashOf.set(f.p, f.h); }
function offlineState() { const tok = store.get('offlineToken'), key = store.get('pinnedKey'); if (!tok || !key) return null; const v = verifyOffline(key, tok, { deviceId: store.get('deviceId') }); return v.ok ? v.payload : null; }
const authHeaders = () => { const t = store.getToken(); return t ? { authorization: 'Bearer ' + t } : {}; };

async function refreshOffline() {
  try { const r = await net.fetch(SERVER + '/api/licenses/offline', { method: 'POST', headers: { ...authHeaders(), 'content-type': 'application/json' }, body: '{}' }); if (!r.ok) return;
    const j = await r.json(); const dev = j.payload?.dev; const res = acceptOffline({ pinnedKey: store.get('pinnedKey') }, j, dev);
    if (res.ok) { store.set('pinnedKey', res.state.pinnedKey); store.set('offlineToken', res.state.offlineToken); store.set('deviceId', dev); }
    else console.warn('[licentie] offline licentie geweigerd:', res.reason); } catch (e) { console.warn('[licentie] offline licentie niet vernieuwd:', e.message); }
}

// /api/* → RailWorld-server met het desktoptoken
async function proxyApi(req, u) {
  if (!SERVER) return json({ error: 'no_server', message: T('noServer') }, 503);
  const p = u.pathname; const h = { accept: 'application/json', ...authHeaders() }; const ct = req.headers.get('content-type'); if (ct) h['content-type'] = ct;
  let body; if (req.method !== 'GET' && req.method !== 'HEAD') body = Buffer.from(await req.arrayBuffer());
  if (p === '/api/auth/login' && body) { let b = {}; try { b = JSON.parse(body.toString() || '{}'); } catch { } b.kind = 'desktop'; b.device = { platform: process.platform === 'win32' ? 'windows' : 'linux', clientId: store.get('clientId'), name: ('RailWorld · ' + os.hostname()).slice(0, 60) }; body = Buffer.from(JSON.stringify(b)); h['content-type'] = 'application/json'; delete h.authorization; }
  let r; try { r = await net.fetch(SERVER + p + u.search, { method: req.method, headers: h, body }); } catch { return json({ error: 'offline', message: T('offline') }, 502); }
  if (p === '/api/auth/login' || p === '/api/auth/logout' || p === '/api/licenses/check' || p === '/api/auth/session') {
    const txt = await r.text(); let j = {}; try { j = JSON.parse(txt); } catch { }
    if (p === '/api/auth/login' && r.ok && j.token) { store.setToken(j.token); delete j.token; }
    if (p === '/api/auth/logout') { store.setToken(null); store.set('offlineToken', undefined); ents = null; mode = 'none'; }
    if (p === '/api/auth/session' && r.ok && !j.user) { ents = null; mode = 'none'; }
    if (p === '/api/licenses/check' && r.ok) { if (j.valid) { ents = new Set(j.entitlements || []); mode = 'online'; refreshOffline(); if (!updateChecked) { updateChecked = true; setTimeout(checkUpdate, 3000); } } else { ents = null; mode = 'none'; store.set('offlineToken', undefined); } }
    return json(j, r.status);
  }
  return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'application/json', 'cache-control': 'no-store' } });
}

// gamebestanden: basis uit de installatie, betaalde inhoud uit de cache of (met licentie) van de server
async function serveFile(rel) {
  const res = ci.resource(rel);
  if (res.kind !== 'core' && !(ents && allowed(ents, res, null, ci))) return json({ error: ents ? 'forbidden' : 'unauthorized', message: ents ? T('notLicensed') : T('login') }, ents ? 403 : 401);
  const type = MIME[path.extname(rel).toLowerCase()] || 'application/octet-stream';
  const local = path.join(GAME, rel); if (fs.existsSync(local) && fs.statSync(local).isFile()) return net.fetch(pathToFileURL(local).href);
  const cached = path.join(CACHE, rel); if (fs.existsSync(cached)) return new Response(fs.readFileSync(cached), { headers: { 'content-type': type } });
  if (!SERVER || mode !== 'online') return json({ error: 'not_downloaded', message: T('notDownloaded') }, 404);
  let r; try { r = await net.fetch(SERVER + '/play/' + rel.split('/').map(encodeURIComponent).join('/'), { headers: authHeaders() }); } catch { return json({ error: 'offline' }, 503); }
  if (!r.ok) return new Response(r.body, { status: r.status, headers: { 'content-type': r.headers.get('content-type') || 'text/plain' } });
  const buf = Buffer.from(await r.arrayBuffer()); const want = hashOf.get(rel);
  if (want && crypto.createHash('sha256').update(buf).digest('hex') !== want) return json({ error: 'checksum', message: T('corrupt') }, 502);
  fs.mkdirSync(path.dirname(cached), { recursive: true }); const t = cached + '.' + process.pid + '.tmp'; fs.writeFileSync(t, buf); fs.renameSync(t, cached);
  return new Response(buf, { headers: { 'content-type': type } });
}

async function handle(req) {
  const u = new URL(req.url); let p; try { p = decodeURIComponent(u.pathname); } catch { return new Response('bad', { status: 400 }); }
  if (p === '/' || p === '') p = '/index.html';
  if (p.startsWith('/api/')) return proxyApi(req, u);
  if (p === '/__rw_desktop/offline') { const o = offlineState(); if (o) { ents = new Set(o.ent); mode = 'offline'; } return json(o ? { ok: true, payload: { typ: o.typ, ent: o.ent, exp: o.exp } } : { ok: false }); }
  if (p === '/__rw_desktop/info') return json({ server: SERVER, version: app.getVersion(), platform: PLATFORM_ID, tokenEncrypted: store.encrypted, mode });
  const rel = path.posix.normalize(p).replace(/^\/+/, ''); if (rel.startsWith('..') || rel.includes('\0') || /(^|\/)\./.test(rel)) return new Response('verboden', { status: 403 });
  return serveFile(rel);
}

// ---------------------------------------------------------------- updates
async function checkUpdate(manual = false) {
  if (!SERVER || SMOKE) return;
  // 10.1: de updateserver kent nog geen macOS-pakket; nooit een Linux-pakket aanbieden. Nieuwe versie via het Download Center.
  if (PLATFORM_ID.startsWith('macos')) { if (manual) dialog.showMessageBox(win, { message: T('macUpdate') }); return; }
  let j; try { const r = await net.fetch(`${SERVER}/api/update/check?platform=${PLATFORM_ID}&current=${encodeURIComponent(app.getVersion())}`, { headers: authHeaders() }); j = await r.json(); } catch { if (manual) dialog.showErrorBox('Updates', T('serverDown')); return; }
  if (!j.update) { if (manual) dialog.showMessageBox(win, { message: T('latest', { v: app.getVersion() }) }); return; }
  if (!j.allowed) { if (manual) dialog.showMessageBox(win, { message: T('noLicense', { v: j.latest.version }) }); return; }
  const mb = (j.latest.size / 1e6).toFixed(0);
  const { response } = await dialog.showMessageBox(win, { type: 'info', buttons: [T('updNow'), T('later')], defaultId: 0, cancelId: 1, title: T('updTitle'),
    message: T('updMsg', { v: j.latest.version, mb }), detail: (j.latest.notes || '') + (j.latest.codeSigned ? '' : '\n\n' + T('unsigned')) });
  if (response !== 0) return;
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-update-')); const file = path.join(dir, j.latest.file);
  try {
    const r = await net.fetch(SERVER + j.path); if (!r.ok) throw new Error('HTTP ' + r.status);
    const h = crypto.createHash('sha256'); const out = fs.createWriteStream(file); let got = 0; const reader = r.body.getReader();
    for (;;) { const { done, value } = await reader.read(); if (done) break; h.update(value); got += value.length; if (!out.write(value)) await new Promise(ok => out.once('drain', ok)); win?.setProgressBar(got / j.latest.size); }
    await new Promise(ok => out.end(ok)); win?.setProgressBar(-1);
    if (h.digest('hex') !== j.latest.sha256) throw new Error(T('checksum'));
    if (PLATFORM_ID === 'windows-x64') { spawn(file, [], { detached: true, stdio: 'ignore' }).unref(); app.quit(); }
    else if (PLATFORM_ID === 'linux-appimage') { const target = process.env.APPIMAGE; fs.chmodSync(file, 0o755); fs.copyFileSync(file, target + '.new'); fs.chmodSync(target + '.new', 0o755); fs.renameSync(target + '.new', target); app.relaunch(); app.quit(); }
    else { const dst = path.join(app.getPath('downloads'), j.latest.file); fs.copyFileSync(file, dst); shell.showItemInFolder(dst);
      dialog.showMessageBox(win, { message: T('downloaded'), detail: `${T('installWith')}\nsudo apt install ${JSON.stringify(dst)}` }); }
  } catch (e) { win?.setProgressBar(-1); dialog.showErrorBox(T('updFailed'), e.message); }
}

// ---------------------------------------------------------------- venster
function createWindow() {
  win = new BrowserWindow({ width: 1600, height: 900, show: !SMOKE, backgroundColor: '#0b0e13', autoHideMenuBar: true, title: 'RailWorld Europe', icon: path.join(__dirname, 'build', 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true, additionalArguments: ['--rw-server=' + SERVER, '--rw-version=' + app.getVersion(), '--rw-mem-gb=' + Math.round(os.totalmem() / 1073741824)] } });
  const ext = (url) => { if (/^https:\/\//.test(url)) shell.openExternal(url); };
  win.webContents.setWindowOpenHandler(({ url }) => { ext(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('rw://game/')) { e.preventDefault(); ext(url); } });
  win.loadURL('rw://game/index.html');
  return win;
}
function buildMenu() { Menu.setApplicationMenu(Menu.buildFromTemplate([
  { label: 'RailWorld', submenu: [{ label: T('checkUpd'), click: () => checkUpdate(true) }, { label: T('website'), click: () => SERVER && shell.openExternal(SERVER + '/') }, { type: 'separator' },
    { label: T('clearCache'), click: async () => { const { response } = await dialog.showMessageBox(win, { buttons: [T('del'), T('cancel')], cancelId: 1, message: T('clearAsk') }); if (response === 0) { fs.rmSync(CACHE, { recursive: true, force: true }); win.reload(); } } },
    { type: 'separator' }, { role: 'togglefullscreen', label: T('fullscreen') }, { role: 'reload', label: T('reload') }, { role: 'quit', label: T('quit') }] }])); }
buildMenu();

// ---------------------------------------------------------------- rooktest (Build Factory): start, poort/menu, bescherming
async function smoke() {
  const res = { version: app.getVersion(), platform: PLATFORM_ID, electron: process.versions.electron, server: !!SERVER, userData: app.getPath('userData'), defaultUserData: path.join(app.getPath('appData'), app.getName()), steps: [] }; /* RC2: echte gebruikersmap voor de update-test */ const step = (name, ok, info) => res.steps.push({ name, ok: !!ok, info });
  const w = createWindow(); const js = (s) => w.webContents.executeJavaScript(s, true);
  let done = false; const timeout = setTimeout(() => { step('timeout', false, '240 s'); finish(); }, 240000);
  function finish() { if (done) return; done = true; clearTimeout(timeout); res.ok = res.steps.length > 0 && res.steps.every(s => s.ok); const out = JSON.stringify(res, null, 1); if (SMOKE_OUT) fs.writeFileSync(SMOKE_OUT, out); console.log(out); app.exit(res.ok ? 0 : 1); }
  const consoleLog = []; w.webContents.on('console-message', (e, ...a) => consoleLog.push(String(e?.message ?? a[1] ?? '')));
  w.webContents.on('render-process-gone', (_e, d) => { step('renderer', false, d.reason); finish(); });
  w.webContents.once('did-finish-load', async () => {
    try {
      step('index.html geladen', true);
      step('kernbestand (src/main.js)', (await js(`fetch('/src/main.js').then(r => r.status)`)) === 200);
      const trainFile = (man?.packs.find(p => p.id === 'trains')?.files || [])[0]?.p; const st = await js(`fetch(${JSON.stringify('/' + trainFile)}).then(r => r.status)`);
      step('trein zonder licentie geweigerd', st === 401 || st === 403, `${trainFile} → ${st}`);
      const rt = (man?.packs.find(p => p.id === 'BE')?.files || [])[0]?.p; const st2 = await js(`fetch(${JSON.stringify('/' + rt)}).then(r => r.status)`);
      step('routepakket zonder licentie geweigerd', st2 === 401 || st2 === 403, `${rt} → ${st2}`);
      step('padtraversal geweigerd', (await js(`fetch('/%2e%2e/%2e%2e/etc/passwd').then(r => r.status)`)) !== 200);
      if (SERVER) { await new Promise(r => setTimeout(r, 5000)); const gate = await js(`(() => { const g = document.getElementById('rwGate'); return g && !g.hidden ? g.textContent.slice(0, 120) : null })()`); step('inlogscherm (poort) zichtbaar', !!gate, gate); }
      else { // zonder server en zonder licentie: de spelcode moet starten en pas bij de eerste (betaalde) route stoppen met 401 – meer kan het installatiepakket alleen niet
        const t0 = Date.now(); let ok = false; while (Date.now() - t0 < 120000) { ok = consoleLog.some(m => /data\/routes\/[\w-]+\.json: HTTP 40[13]/.test(m)) && (await js(`!!document.querySelector('script[src="src/main.js"]') && document.querySelector('#menu').offsetHeight > 0`)); if (ok) break; await new Promise(r => setTimeout(r, 1000)); }
        step('spelcode gestart; zonder licentie stopt het laden bij de betaalde route (zoals bedoeld)', ok, ok ? `${Math.round((Date.now() - t0) / 1000)} s` : consoleLog.slice(-3).join(' | ').slice(0, 300));
        const gl = await js(`(() => { const c = document.createElement('canvas'); const g = c.getContext('webgl2'); if (!g) return null; const d = g.getExtension('WEBGL_debug_renderer_info'); return g.getParameter(g.VERSION) + ' | ' + (d ? g.getParameter(d.UNMASKED_RENDERER_WEBGL) : '?') })()`); step('WebGL2-context', !!gl, gl); }
      const gpu = app.getGPUFeatureStatus(); step('GPU-status gelezen', true, { webgl2: gpu.webgl2, webgpu: gpu.webgpu, all: gpu });
      try { const gi = await app.getGPUInfo('basic'); step('GPU-info (diagnose)', true, { gpuDevice: gi.gpuDevice, machineModelName: gi.machineModelName, procGone: GPU_GONE }); } catch (e) { step('GPU-info (diagnose)', true, { error: String(e?.message || e), procGone: GPU_GONE }); }
      const png = await w.webContents.capturePage(); if (SMOKE_OUT) fs.writeFileSync(SMOKE_OUT.replace(/\.json$/, '') + '.png', png.toPNG()); step('schermafbeelding', !png.isEmpty());
    } catch (e) { step('uitzondering', false, String(e && e.message || e)); }
    finish();
  });
}

// RC2 Memory Engine 2.0: procesgeheugen per procestype (hoofdproces, renderer, GPU …) voor de geheugendiagnose in de game.
// Alleen lezen; geeft geen paden, tokens of andere gegevens door.
ipcMain.handle('rw:mem', () => {
  const byType = {}; let total = 0;
  for (const m of app.getAppMetrics()) { const kb = m.memory?.workingSetSize || 0; byType[m.type] = (byType[m.type] || 0) + Math.round(kb / 1024); total += kb; }
  return { totalMB: Math.round(total / 1024), byType, systemGB: Math.round(os.totalmem() / 1073741824) };
});
app.whenReady().then(() => {
  if (!process.env.RW_LANG) { setLang(app.getLocale()); buildMenu(); } /* systeemtaal pas na ready bekend */
  store = new Store(app.getPath('userData'), safeStorage); CACHE = path.join(app.getPath('userData'), 'content'); loadIndex();
  protocol.handle('rw', handle);
  if (SMOKE) return smoke();
  createWindow();
});
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });
app.on('window-all-closed', () => app.quit());
