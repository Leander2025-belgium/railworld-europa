// 9.0 rooktest desktop-schil (platform/desktop, Electron): start de schil, controleert dat de game via rw:// laadt, dat de
// platformlaag 'electron' herkent, dat de gegevens laden en dat een rit start. Linux zonder scherm: onder xvfb-run draaien.
// Gebruik: ELECTRON=<pad naar electron-binary> xvfb-run -a node desktop90.cjs <uitvoermap>
const { _electron } = require('playwright'); const path = require('path'); const fs = require('fs');
(async () => {
  const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true }); const R = {}; const errs = [];
  const app = await _electron.launch({ executablePath: process.env.ELECTRON, args: [path.resolve(__dirname, '../../platform/desktop/main.cjs'), '--no-sandbox', '--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  try {
    const p = await app.firstWindow(); p.on('pageerror', e => errs.push(e.message));
    await p.evaluate(() => localStorage.setItem('tsd2.settings', JSON.stringify({ profile: 'low', renderer: 'webgl2', lang: 'nl', voice: false, tutorialSeen: true })));
    await p.reload(); await p.waitForFunction(() => window.__app?.data, null, { timeout: 120000 });
    R.url = p.url(); R.platform = await p.evaluate(async () => (await import('./src/platform/platform.js')).PLATFORM);
    R.license = await p.evaluate(async () => (await import('./src/platform/license.js')).licenseStatus());
    await p.evaluate(() => window.__app.start({ mode: 'driver', route: 'brugge-blankenberge', from: 'brugge', dir: 1, time: 12 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: false, events: false, difficulty: 'beginner' }));
    await p.waitForFunction(() => window.__game?.running, null, { timeout: 600000, polling: 1000 }); R.rideStarted = true; R.backend = await p.evaluate(() => window.__game.r.backend);
    await p.waitForTimeout(3000); await p.screenshot({ path: path.join(OUT, 'desktop_electron.png') });
  } catch (e) { R.fail = e.message.slice(0, 300); }
  R.errors = errs.slice(0, 5);
  R.checks = { rwProtocol: /^rw:\/\//.test(R.url || ''), electronDetected: R.platform?.kind === 'electron' && R.platform?.desktopShell === true, licenseInactive: R.license?.enabled === false, ride: !!R.rideStarted, noErrors: !errs.length && !R.fail };
  R.pass = Object.values(R.checks).every(Boolean); console.log(JSON.stringify(R, null, 1)); await app.close(); process.exit(R.pass ? 0 : 1);
})();
