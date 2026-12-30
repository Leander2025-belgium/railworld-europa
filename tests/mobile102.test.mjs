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
