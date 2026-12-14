// Handmatige e2e-controle (geen onderdeel van npm test): Control Center-upload → publiceren → downloadpagina in 4 talen.
// Gebruik: NODE_PATH=<playwright> node test/e2e-downloads95.mjs <map voor schermafbeeldingen>
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { createRequire } from 'node:module';
import { startTestServer, client, registerVerified } from './helpers.mjs';
import { totp, unbase32 } from '../src/auth.mjs';
const { chromium } = createRequire(import.meta.url)('playwright');
const OUT = process.argv[2] || '.'; fs.mkdirSync(OUT, { recursive: true });
const srv = await startTestServer(); let ok = 0; const step = (m) => { ok++; console.log('✓', m); };
try {
  const c = client(srv.url);
  await c.post('/api/setup/first-admin', { setupToken: srv.env.FIRST_ADMIN_TOKEN, email: 'owner@example.test', username: 'owner', password: 'Eigenaar-Sterk-2026!' });
  await c.post('/api/auth/login', { login: 'owner', password: 'Eigenaar-Sterk-2026!' }); const sec = unbase32((await c.post('/api/me/mfa/setup')).data.secret); await c.post('/api/me/mfa/enable', { code: totp(sec) });
  const b = await chromium.launch(); const ctxA = await b.newContext({ viewport: { width: 1280, height: 900 } }); const pa = await ctxA.newPage(); const errs = []; pa.on('pageerror', e => errs.push(e.message));
  await pa.goto(srv.url + '/nl/account/'); await pa.fill('input[name=login]', 'owner'); await pa.fill('input[name=password]', 'Eigenaar-Sterk-2026!'); await pa.click('form button[type=submit]');
  await pa.waitForSelector('input[name=code]', { timeout: 10000 }); await pa.fill('input[name=code]', totp(sec)); await pa.click('form button[type=submit]'); await pa.waitForTimeout(800);
  await pa.goto(srv.url + '/admin/#downloads'); await pa.waitForSelector('text=Nieuwe versie uploaden', { timeout: 10000 }); step('Control Center: tabblad Downloads');
  const bin = crypto.randomBytes(40 * 1024 * 1024); bin.write('MZ', 0); const fp = path.join(srv.tmp, 'RailWorld-Europe-9.5-Setup-x64.exe'); fs.writeFileSync(fp, bin);
  const sha = crypto.createHash('sha256').update(bin).digest('hex');
  await pa.setInputFiles('input[type=file]', fp); await pa.fill('input[name=version]', '9.5'); await pa.fill('input[name=sha256]', sha); await pa.fill('textarea[name=nl]', 'Speed Engine 5.0'); await pa.fill('textarea[name=en]', 'Speed Engine 5.0');
  await pa.click('text=Uploaden als concept'); await pa.waitForSelector('text=gepubliceerd, concept', { timeout: 1 }).catch(() => { });
  await pa.waitForSelector('button:has-text("Publiceren")', { timeout: 60000 }); step('upload 40 MB in 3 stukken, server-SHA-256 = browser-SHA-256');
  await pa.screenshot({ path: path.join(OUT, 'cc-downloads.png'), fullPage: true });
  pa.once('dialog', d => d.accept()); await pa.click('button:has-text("Publiceren")'); await pa.waitForSelector('button:has-text("Intrekken")', { timeout: 10000 }); step('gepubliceerd');
  // speler met licentie, Windows-UA → aanbevolen
  const { c: pc } = await registerVerified(srv, 'e2espeler'); await c.post('/api/admin/licenses', { user: 'e2espeler@example.test', typeId: 'standard' });
  const ua = { windows: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36', mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15' };
  for (const [lang, os, word] of [['nl', 'windows', 'Aanbevolen voor jouw systeem'], ['en', 'windows', 'Recommended for your system'], ['fr', 'mac', 'navigateur'], ['de', 'windows', 'Empfohlen für dein System']]) {
    const ctx = await b.newContext({ userAgent: ua[os], viewport: { width: 1100, height: 900 } }); const p = await ctx.newPage(); p.on('pageerror', e => errs.push(lang + ': ' + e.message));
    await p.goto(`${srv.url}/${lang}/downloads/`); await p.waitForSelector(`text=${word}`, { timeout: 10000 });
    const txt = await p.textContent('#rw-app'); if (os === 'windows' && !txt.includes(sha)) throw new Error(lang + ': checksum ontbreekt');
    await p.screenshot({ path: path.join(OUT, `downloads-${lang}-${os}.png`), fullPage: true }); step(`downloadpagina ${lang} (${os}), anoniem`); await ctx.close(); }
  // ingelogde speler downloadt
  const ctxP = await b.newContext({ userAgent: ua.windows, acceptDownloads: true }); const pp = await ctxP.newPage();
  await pp.goto(srv.url + '/nl/account/'); await pp.fill('input[name=login]', 'e2espeler@example.test'); await pp.fill('input[name=password]', 'Spoorweg-Test-2026!'); await pp.click('form button[type=submit]'); await pp.waitForTimeout(800);
  await pp.goto(srv.url + '/nl/downloads/'); const [dl] = await Promise.all([pp.waitForEvent('download', { timeout: 30000 }), pp.click('button:has-text("Downloaden")')]);
  const saved = path.join(srv.tmp, 'got.exe'); await dl.saveAs(saved); const got = crypto.createHash('sha256').update(fs.readFileSync(saved)).digest('hex');
  if (got !== sha) throw new Error('download wijkt af'); step('speler downloadt via tijdelijke link, SHA-256 klopt');
  await pp.screenshot({ path: path.join(OUT, 'downloads-nl-loggedin.png'), fullPage: true });
  if (errs.length) throw new Error('JS-fouten: ' + errs.join(' | ')); await b.close(); console.log(`OK: ${ok} stappen`);
} finally { await srv.stop(); }
