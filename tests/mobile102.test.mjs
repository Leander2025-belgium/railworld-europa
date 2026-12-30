// 10.2 Mobile Experience 3.0: vectoricoontjes, instelbare bediening, vaste noodrem.
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { icon, ICON_NAMES } from '../src/ui/icons.js';
import { mobOpts, MOB_DEFAULTS } from '../src/ui/mobile.js';
import { settings } from '../src/core/settings.js';

test('icoontjes: geldige SVG met currentColor, onbekende naam geeft lege tekst', () => {
  assert.ok(ICON_NAMES.length >= 12);
  for (const n of ICON_NAMES) { const s = icon(n); assert.match(s, /^<svg [^>]*viewBox="0 0 24 24"[^>]*stroke="currentColor"[^>]*aria-hidden="true">.+<\/svg>$/); }
  assert.equal(icon('bestaat-niet'), '');
});
test('mobiele bediening: geen emoji meer als knopsymbool (platformafhankelijke weergave)', () => {
  const src = fs.readFileSync(new URL('../src/ui/mobile.js', import.meta.url), 'utf8');
  const labels = [...src.matchAll(/label: '([^']*)'/g)].map(m => m[1]);
  assert.ok(labels.length >= 3); for (const l of labels) assert.doesNotMatch(l, /\p{Extended_Pictographic}/u, l);
});
test('mobiele instellingen: standaardwaarden en begrenzing', () => {
  const was = settings.mob;
  delete settings.mob; assert.deepEqual(mobOpts(), MOB_DEFAULTS);
  settings.mob = { scale: 9, opacity: 0, mode: 'raar', swap: true, haptics: false }; const o = mobOpts();
  assert.equal(o.scale, 1.4); assert.equal(o.opacity, 0.85); assert.equal(o.mode, 'simple'); assert.equal(o.swap, true); assert.equal(o.haptics, false);
  settings.mob = { scale: 0.1, opacity: 0.2 }; assert.equal(mobOpts().scale, 0.75); assert.equal(mobOpts().opacity, 0.35);
  if (was === undefined) delete settings.mob; else settings.mob = was;
});
test('noodrem: eigen vaste plek, nooit in de verborgen pro-groep, minstens even zichtbaar', () => {
  const src = fs.readFileSync(new URL('../src/ui/mobile.js', import.meta.url), 'utf8'); const css = fs.readFileSync(new URL('../src/ui/style.css', import.meta.url), 'utf8');
  assert.match(src, /button\(em, \{[^}]*title: _t\('Noodrem'\)/); assert.doesNotMatch(src, /button\(pro, \{[^}]*Noodrem/);
  assert.match(css, /#mobileUI\.m-simple:not\(\.mMore\) \.mPro \{ display: none; \}/);
  assert.match(css, /\.mEm \.mBtn\.em \{[^}]*opacity: max\(var\(--mo\), \.92\)/);
});
import fsE from 'node:fs';
test('10.2 Mobile UI 3.0: rij-HUD, functiebalk en mobiele knoppen zonder emoji (alleen vectoriconen)', () => {
  const emo = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{23E9}-\u{23FA}]/u;
  for (const f of ['src/ui/drivingHud.js', 'src/ui/keyControls.js', 'src/ui/mobile.js']) fsE.readFileSync(f, 'utf8').split('\n').forEach((ln, i) => assert.ok(!emo.test(ln), `${f}:${i + 1} bevat nog emoji`));
  for (const n of ['warn', 'bulb', 'bolt', 'thermo', 'wind', 'stop', 'snow', 'steam', 'close', 'check', 'shield', 'help', 'map', 'wipers', 'power']) assert.ok(ICON_NAMES.includes(n), n);
});
test('10.2 Mobile UI 3.0: installeerbaar als app (manifest, iconen), volledig scherm tot in de hoeken, draaien toegestaan; overal meegeleverd', () => {
  const M = JSON.parse(fsE.readFileSync('manifest.webmanifest', 'utf8')), html = fsE.readFileSync('index.html', 'utf8');
  assert.equal(M.display, 'fullscreen'); assert.equal(M.orientation, 'any'); assert.equal(M.start_url, './');
  const size = (f) => { const b = fsE.readFileSync(f); assert.equal(b.toString('latin1', 1, 4), 'PNG', f); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };
  for (const ic of M.icons) { const [w, h] = size(ic.src); assert.equal(`${w}x${h}`, ic.sizes, ic.src); }
  assert.ok(M.icons.some(i => i.purpose === 'maskable')); assert.deepEqual(size('icons/apple-touch-icon.png'), [180, 180]);
  assert.match(html, /name="viewport" content="[^"]*viewport-fit=cover/); assert.match(html, /<link rel="manifest" href="manifest\.webmanifest">/); assert.match(html, /rel="apple-touch-icon" href="icons\/apple-touch-icon\.png"/);
  assert.match(html, /apple-mobile-web-app-capable" content="yes"/);
  // productie: manifest en iconen zijn publiek (de browser haalt de manifest zonder cookies op); installatie en desktopversie nemen ze mee
  assert.match(fsE.readFileSync('platform-server/src/routes/content.mjs', 'utf8'), /manifest\\\.webmanifest\|icons\\\//);
  assert.match(fsE.readFileSync('deploy/scripts/lib.sh', 'utf8'), /--include='\/manifest\.webmanifest' --include='\/icons\/\*\*\*'/);
  assert.match(fsE.readFileSync('tools/desktop/stage-game.mjs', 'utf8'), /'manifest\.webmanifest', 'icons'/);
  assert.match(fsE.readFileSync('server.mjs', 'utf8'), /'\.webmanifest': 'application\/manifest\+json'/);
  // de bediening blijft binnen de veilige zones (notch, afgeronde hoeken, thuisbalk)
  const css = fsE.readFileSync('src/ui/style.css', 'utf8'); for (const k of ['left', 'right', 'bottom', 'top']) assert.match(css, new RegExp(`env\\(safe-area-inset-${k}\\)`), k);
});
test('10.2 Mobile UI 3.0: emoji in menu\'s, vertaalde teksten en meldingen worden vectoriconen (iconize), overal hetzelfde', async () => {
  const { EMOJI, iconText, ICON_NAMES: N } = await import('../src/ui/icons.js');
  for (const [e, n] of Object.entries(EMOJI)) assert.ok(N.includes(n), `${e} → ${n} bestaat niet`);
  // de tekst wordt ge-escaped, het emoji (ook met variatiekiezer U+FE0F) wordt een <svg>
  assert.equal(iconText('a<b'), 'a&lt;b'); const h = iconText('⚠️ Let op 🚆'); assert.equal((h.match(/<svg /g) || []).length, 2); assert.doesNotMatch(h, /[⚠🚆\uFE0F]/u);
  // alle kleuremoji in het hoofdmenu, de vertaalbestanden en de meldingen van main.js zijn gedekt
  const COLOR = /[\u{1F300}-\u{1FAFF}\u2600-\u26FF\u2705\u2708\u2714\u2716\u274C\u23E9-\u23FA]/gu;
  const keep = new Set(['★', '☆', '⚪']); const miss = new Set();
  const files = ['index.html', 'src/main.js', ...['nl', 'en', 'fr', 'de', 'da'].map(l => `data/i18n/${l}.json`), ...['en', 'fr', 'de'].map(l => `data/i18n/text/${l}.json`)];
  for (const f of files) { const s = fsE.readFileSync(f, 'utf8').replace(/<script[\s\S]*?<\/script>/g, ''); for (const m of s.match(COLOR) || []) if (!EMOJI[m] && !keep.has(m)) miss.add(m + ' ' + f); }
  assert.deepEqual([...miss], []);
  // aangesloten op de centrale plekken: vertalen (menu's, modals), meldingen, RailPhone
  assert.match(fsE.readFileSync('src/core/i18n.js', 'utf8'), /iconize\(root\.body \|\| root\)/);
  assert.match(fsE.readFileSync('src/ui/ui.js', 'utf8'), /toast\(text, kind = 'info'\) \{ const e = iconize\(/);
  assert.equal((fsE.readFileSync('src/ui/railphone.js', 'utf8').match(/iconize\(el\); wire\(this, el\)/g) || []).length, 2);
});
