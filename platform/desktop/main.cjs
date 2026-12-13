// RailWorld Europe – desktop-schil (Electron) voor de toekomstige Windows-EXE en Linux-AppImage. 9.0: VOORBEREIDING, geen release.
// De game zelf blijft dezelfde webapp: deze schil serveert de spelmap via een eigen, als 'secure' geregistreerd protocol (rw://),
// zodat WebGPU, service worker en fetch werken zoals op http://localhost, zonder lokale webserver of open poort.
const { app, BrowserWindow, protocol, net, shell } = require('electron');
const path = require('node:path'); const { pathToFileURL } = require('node:url');
const GAME = process.env.RW_GAME_DIR || (app.isPackaged ? path.join(process.resourcesPath, 'game') : path.resolve(__dirname, '../..')); // spelmap (index.html)

protocol.registerSchemesAsPrivileged([{ scheme: 'rw', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, corsEnabled: true } }]);
app.commandLine.appendSwitch('enable-unsafe-webgpu'); // WebGPU ook op Linux-drivers die Chromium (nog) niet standaard vrijgeeft
app.whenReady().then(() => {
  protocol.handle('rw', (req) => { const u = new URL(req.url); let p = decodeURIComponent(u.pathname); if (p === '/' || p === '') p = '/index.html';
    const f = path.normalize(path.join(GAME, p)); if (f !== GAME && !f.startsWith(GAME + path.sep)) return new Response('verboden', { status: 403 }); return net.fetch(pathToFileURL(f).href); });
  const win = new BrowserWindow({ width: 1600, height: 900, backgroundColor: '#0b0e13', autoHideMenuBar: true, title: 'RailWorld Europe',
    webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, sandbox: true } });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https:/.test(url)) shell.openExternal(url); return { action: 'deny' }; });
  win.loadURL('rw://game/index.html');
});
app.on('window-all-closed', () => app.quit());
