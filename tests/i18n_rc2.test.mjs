// RC2 Language Engine 3.0 – automatische controles op vertalingen (NL/FR/DE/EN).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { report, scan } from '../tools/i18n/check.mjs';
import { report2, scanFile } from '../tools/i18n/scan2.mjs';
import { settings } from '../src/core/settings.js';
import { t, _t, fmt, setDicts, setLang, i18nMissing, MAIN_LANGS, LOCALE, applyI18n, setI18nStats } from '../src/core/i18n.js';
import { CHALLENGES, scenarioName } from '../src/gameplay/scenarios.js';
const J = (f) => JSON.parse(fs.readFileSync(new URL('../' + f, import.meta.url), 'utf8'));
const R = report();
test('i18n: elke vertaalsleutel uit nl.json bestaat in fr/de/en en elke t()-sleutel bestaat in nl.json', () => {
  assert.deepEqual(R.missingKeysNl, [], 'sleutels in de code zonder Nederlandse tekst');
  for (const L of ['fr', 'de', 'en']) assert.deepEqual(R.langs[L].missingKeys, [], L + ': ontbrekende sleutels');
});
test('i18n: elke _t()-brontekst heeft een Franse, Duitse en Engelse vertaling', () => {
  assert.ok(R.txUsed > 500, 'te weinig omgezette teksten: ' + R.txUsed);
  for (const L of ['fr', 'de', 'en']) assert.deepEqual(R.langs[L].missingTx, [], L + ': ontbrekende vertalingen');
});
test('i18n: plaatshouders {x} blijven gelijk in elke vertaling (sleutels en bronteksten)', () => {
  const ph = (s) => (String(s).match(/\{\w+\}/g) || []).sort().join(',');
  const nl = J('data/i18n/nl.json');
  for (const L of ['fr', 'de', 'en']) {
    const d = J(`data/i18n/${L}.json`), tx = J(`data/i18n/text/${L}.json`);
    for (const k of Object.keys(nl)) if (k in d) assert.equal(ph(d[k]), ph(nl[k]), `${L}:${k}`);
    for (const [src, tr] of Object.entries(tx)) assert.equal(ph(tr), ph(src), `${L}: «${src}»`);
  }
});
test('i18n: omgezette bestanden bevatten geen hardgecodeerde Nederlandse interfaceteksten meer', () => {
  assert.ok(R.converted.length >= 10);
  assert.deepEqual(R.hardcoded, {});
});
test('i18n: de checker herkent hardgecodeerde teksten en negeert t()/_t()/i18n-ok', () => {
  assert.equal(scan("toast('Trein vertrekt nu');").length, 1);
  assert.equal(scan("toast(_t('Trein vertrekt nu'));").length, 0);
  assert.equal(scan("toast(t('ui.save'));").length, 0);
  assert.equal(scan("const n = 'Brussel-Zuid'; /* i18n-ok */").length, 0);
  assert.equal(scan('x.innerHTML = `<b>Geen treinen meer vandaag</b>`;').length, 1);
});
test('i18n: _t() vertaalt, valt terug op Nederlands en registreert ontbrekende vertalingen', async () => {
  const keep = settings.lang;
  setDicts('nl', { 'ui.save': 'Opslaan' }); setDicts('fr', { 'ui.save': 'Enregistrer' }, { 'Trein': 'Train', 'Nog {n} min': 'Encore {n} min' });
  settings.lang = 'nl'; assert.equal(_t('Trein'), 'Trein'); assert.equal(_t('Nog {n} min', { n: 3 }), 'Nog 3 min');
  settings.lang = 'fr'; assert.equal(_t('Trein'), 'Train'); assert.equal(_t('Nog {n} min', { n: 3 }), 'Encore 3 min'); assert.equal(t('ui.save'), 'Enregistrer');
  assert.equal(_t('Onbekende tekst'), 'Onbekende tekst'); assert.ok(i18nMissing.has('fr:Onbekende tekst'));
  assert.equal(await setLang('xx'), false, 'onbekende taal wordt geweigerd');
  settings.lang = keep;
});
test('i18n: lokale notatie van bedragen, getallen, tijden en datums per taal', () => {
  const keep = settings.lang; const d = new Date(Date.UTC(2026, 11, 26, 12));
  const exp = { nl: ['€ 1.234,50', '13:05'], fr: ['1\u202f234,50\u00a0€', '13:05'], de: ['1.234,50\u00a0€', '13:05'], en: ['€1,234.50', '13:05'] };
  for (const L of MAIN_LANGS) {
    settings.lang = L; const money = fmt.money(1234.5).replace(/\s/g, ' '), want = exp[L][0].replace(/\s/g, ' ');
    assert.equal(money, want, L + ' bedrag'); assert.equal(fmt.time(13 * 3600 + 5 * 60), exp[L][1], L + ' tijd');
    assert.ok(LOCALE[L]); assert.match(fmt.date(d, true), /2026/);
  }
  settings.lang = 'de'; assert.match(fmt.date(d, true), /Dezember/); settings.lang = 'fr'; assert.match(fmt.date(d, true), /décembre/); settings.lang = 'en'; assert.match(fmt.date(d, true), /December/);
  settings.lang = keep;
});
test('i18n: installatiescripts tonen hun meldingen in NL/FR/DE/EN', () => {
  const rd = (f) => fs.readFileSync(new URL('../tools/release/' + f, import.meta.url), 'utf8');
  const sh = rd('railworld-installeren.sh'), mac = rd('railworld-installeren-macos.command'), ps = rd('railworld-installeren.ps1');
  assert.equal(sh, mac, 'macOS- en Linux-script zijn identiek');
  assert.match(sh, /RW_LANG/); assert.match(ps, /RW_LANG/);
  for (const w of ['Samenvoegen van', 'Assemblage de', 'Teile werden zusammengefügt', 'Joining']) { assert.ok(sh.includes(w), 'sh: ' + w); assert.ok(ps.includes(w), 'ps1: ' + w); }
  assert.ok(!/\u2018|\u2019/.test(ps), 'geen typografische aanhalingstekens in PowerShell (gelden daar als stringgrens)');
  assert.ok(ps.charCodeAt(0) === 0xfeff, 'ps1 als UTF-8 met BOM (Windows PowerShell 5.1 leest anders de accenten fout)');
});

test('RC2 desktop-schil: menu/dialogen in 4 talen, geen Nederlandse literals meer in main.cjs, NSIS meertalig', async () => {
  const { createRequire } = await import('node:module'); const req = createRequire(import.meta.url);
  const i = req('../platform/desktop/lib/i18n.cjs');
  for (const [k, row] of Object.entries(i.D)) { assert.equal(row.length, 4, k); assert.ok(row.every(s => typeof s === 'string' && s.length), k); }
  i.setLang('fr-BE'); assert.equal(i.T('quit'), 'Quitter'); i.setLang('de'); assert.equal(i.T('updMsg', { v: '1', mb: 2 }), 'RailWorld Europe 1 ist verfügbar (2 MB).'); i.setLang('nl');
  const fsm = await import('node:fs'); const main = fsm.readFileSync(new URL('../platform/desktop/main.cjs', import.meta.url), 'utf8');
  for (const nl of ['Nu bijwerken', 'Afsluiten', 'Herladen', 'Volledig scherm', 'Update mislukt', 'Server niet bereikbaar', 'log in om te spelen']) assert.ok(!main.includes(`'${nl}'`), 'hardcoded: ' + nl);
  const pkg = JSON.parse(fsm.readFileSync(new URL('../platform/desktop/package.json', import.meta.url), 'utf8'));
  assert.equal(pkg.build.nsis.multiLanguageInstaller, true); assert.deepEqual(pkg.build.nsis.installerLanguages, ['nl_NL', 'fr_FR', 'de_DE', 'en_US']);
  assert.equal(pkg.build.nsis.deleteAppDataOnUninstall, false, 'gebruikersgegevens blijven bij verwijderen/updaten');
  assert.deepEqual(pkg.build.mac.target.map(t => t.arch[0]), ['arm64', 'arm64']);
});

test('i18n: menu-ondertitel toont aantallen uit de gegevens (geen hardgecodeerde "175 routes") in de notatie van de taal', () => {
  setDicts('nl', J('data/i18n/nl.json')); for (const L of ['fr', 'de', 'en']) setDicts(L, J(`data/i18n/${L}.json`), J(`data/i18n/text/${L}.json`));
  for (const L of ['nl', 'fr', 'de', 'en', 'da']) assert.doesNotMatch(J(`data/i18n/${L}.json`)['menu.sub'], /\d{2,}/, L + ': menu.sub bevat een vast aantal');
  const el = { dataset: { i18n: 'menu.sub' }, textContent: '' }, root = { querySelectorAll: (q) => (q === '[data-i18n]' ? [el] : []) };
  setI18nStats({ routes: 179, km: 26900, trains: 196, countries: 15 });
  const want = { nl: '26.900', de: '26.900', fr: '26\u202f900', en: '26,900' }; const prev = settings.lang;
  try { for (const L of Object.keys(want)) { settings.lang = L; applyI18n(root); assert.match(el.textContent, /179/); assert.match(el.textContent, /196/); assert.match(el.textContent, /15/); assert.ok(el.textContent.includes(want[L]) || (L === 'fr' && /26\s900/.test(el.textContent)), L + ': ' + el.textContent); assert.doesNotMatch(el.textContent, /\{/); } }
  finally { settings.lang = prev; }
});

test('i18n: titels van ingebouwde uitdagingen volgen de taal; eigen scenario\'s houden hun naam', () => {
  const prev = settings.lang;
  try { settings.lang = 'de'; const n = CHALLENGES.map(scenarioName); assert.equal(new Set(n).size, CHALLENGES.length); for (let i = 0; i < CHALLENGES.length; i++) assert.notEqual(n[i], CHALLENGES[i].name, 'onvertaald: ' + CHALLENGES[i].name);
    assert.equal(scenarioName({ id: CHALLENGES[1].id, name: 'Mijn eigen rit' }), 'Mijn eigen rit'); settings.lang = 'nl'; assert.equal(scenarioName(CHALLENGES[1]), CHALLENGES[1].name); }
  finally { settings.lang = prev; }
});

// RC2+: volledige meertaligheid. Geen plafond meer op het aantal onvertaalde teksten: elke spelerzichtbare Nederlandse tekst
// in src/ moet vertaald worden (_t/t/trMap/taaltabel) of als beredeneerde uitzondering in tools/i18n/exceptions.json staan.
const R2 = report2();
test('i18n RC2+: parser-controle – geen enkele niet-geclassificeerde Nederlandse tekst in src/, geen bevroren _t() op moduleniveau', () => {
  assert.deepEqual(R2.parseErrors, []);
  assert.ok(R2.files > 150, 'te weinig bronbestanden gescand: ' + R2.files);
  assert.deepEqual(R2.unclassified.map(u => `${u.file}:${u.line} ${u.text.slice(0, 60)}`), [], 'onvertaalde spelerzichtbare teksten');
  assert.deepEqual(R2.frozen.map(z => `${z.file}:${z.line}`), [], '_t() op moduleniveau blijft na een taalwissel in de oude taal');
});
test('i18n RC2+: elke uitzondering heeft een reden en elke lazy vertaalde tekst heeft FR/DE/EN', () => {
  const ex = JSON.parse(fs.readFileSync(new URL('../tools/i18n/exceptions.json', import.meta.url), 'utf8'));
  for (const r of ex.rules) { assert.ok(r.file && r.reason && r.reason.length > 10, 'uitzondering zonder reden: ' + JSON.stringify(r)); assert.ok(r.all || r.text || r.re, 'uitzondering zonder patroon: ' + r.file); }
  for (const L of ['fr', 'de', 'en']) { const tx = J(`data/i18n/text/${L}.json`); const miss = R2.lazyTexts.filter(x => !(x in tx)); assert.deepEqual(miss, [], L + ': lazy teksten zonder vertaling'); }
});
test('i18n RC2+: de parser-controle vindt hardgecodeerde teksten, ook korte stukjes in templates', () => {
  const tmp = new URL('./.i18n_probe.js', import.meta.url);
  fs.writeFileSync(tmp, "export function f(x) { toast('Trein vertrekt nu'); return `${x} bestanden · ${x} van ${x} ontbreken` + (x ? ' als ' : ''); }\nexport function g() { return _t('Trein vertrekt nu'); }\n");
  try { const r = scanFile(tmp.pathname); assert.equal(r.items.length >= 3, true, JSON.stringify(r.items)); assert.ok(r.items.every(i => i.line === 1)); }
  finally { fs.unlinkSync(tmp); }
});
test('i18n RC2+: treinnamen, -modellen en -beschrijvingen (196 treinen) hebben FR/DE/EN en volgen de taal', async () => {
  const { localizeFields } = await import('../src/core/i18n.js');
  const T = J('data/trains.json').trains, tx = { fr: J('data/i18n/text/fr.json'), de: J('data/i18n/text/de.json'), en: J('data/i18n/text/en.json') };
  assert.ok(T.length >= 196);
  for (const tr of T) for (const L of ['fr', 'de', 'en']) { assert.ok(tr.desc in tx[L], `${L}: beschrijving ${tr.id}`); assert.notEqual(tx[L][tr.desc], tr.desc, `${L}: beschrijving ${tr.id} onvertaald`); }
  for (const L of ['fr', 'en']) for (const tr of T.filter(x => /goederen|rijtuigen|historisch|dubbeldeks|Stoomlocomotief/.test(x.name))) assert.ok(tr.name in tx[L], `${L}: naam ${tr.name}`);
  const prev = settings.lang; setDicts('de', J('data/i18n/de.json'), tx.de);
  try { const o = localizeFields({ ...T.find(x => x.id === 'br185') }, ['name', 'desc']); settings.lang = 'de'; assert.equal(o.name, 'Güterzug BR 185'); assert.match(o.desc, /Güterzug/); settings.lang = 'nl'; assert.equal(o.name, 'Goederentrein BR 185'); }
  finally { settings.lang = prev; }
});
test('i18n RC2+: Career 4.0 – werkgevers, rollen, alle examenvragen en antwoorden hebben FR/DE/EN', () => {
  const C = J('data/career4.json'); const nl = [...C.employers.map(e => e.name)];
  const walk = (v) => { if (Array.isArray(v)) v.forEach(walk); else if (v && typeof v === 'object') { if (typeof v.nl === 'string') nl.push(v.nl); Object.values(v).forEach(walk); } }; walk(C.roles); walk(C.questions);
  assert.ok(nl.length > 90);
  for (const L of ['fr', 'de', 'en']) { const tx = J(`data/i18n/text/${L}.json`); assert.deepEqual(nl.filter(x => !(x in tx)), [], L + ': career4'); }
  const c2 = J('data/career.json'); for (const q of c2.questions) for (const L of ['fr', 'de', 'en']) { assert.ok(q.q[L], 'career.json vraag ' + L); for (const a of q.a) assert.ok(a[L], 'career.json antwoord ' + L); }
});
test('i18n RC2+: routenamen met Nederlandse exoniemen (Luik, Keulen, Brussel …) hebben FR/DE/EN; 135 stationsbeschrijvingen vertaald', async () => {
  const names = J('data/routes/index.json').routes.map(r => r.name).concat(J('data/routes/journeys.json').journeys.map(j => j.name));
  const tx = { fr: J('data/i18n/text/fr.json'), de: J('data/i18n/text/de.json'), en: J('data/i18n/text/en.json') };
  for (const n of names.filter(x => /\b(Brussel|Luik|Aken|Keulen|Namen|Aarlen|Nijvel|Moeskroen|Elzas)\b/.test(x))) for (const L of ['fr', 'de', 'en']) assert.ok(n in tx[L], `${L}: route ${n}`);
  assert.equal(tx.de['Brussel – Leuven – Luik – Aken – Keulen'], 'Brüssel – Leuven – Lüttich – Aachen – Köln');
  const { LANDMARKS90 } = await import('../src/stations/landmarks90.js').catch(() => ({}));
  if (LANDMARKS90) { const reals = Object.values(LANDMARKS90).map(l => l.real).filter(Boolean); assert.ok(reals.length >= 100); for (const L of ['fr', 'de', 'en']) assert.deepEqual(reals.filter(r => !(r in tx[L])), [], L + ': stationsbeschrijvingen'); }
});
test('i18n RC2+: index.html – zichtbare statische teksten hebben data-i18n(-title/-ph) en die sleutels bestaan in alle talen', () => {
  const html = fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'); const keys = [...html.matchAll(/data-i18n(?:-title|-ph)?="([^"]+)"/g)].map(m => m[1]);
  assert.ok(keys.length > 40, 'te weinig data-i18n: ' + keys.length);
  for (const L of ['nl', 'fr', 'de', 'en']) { const d = J(`data/i18n/${L}.json`); assert.deepEqual([...new Set(keys)].filter(k => !(k in d)), [], L + ': index.html-sleutels'); }
  for (const k of ['menu.company', 'menu.multiplayer', 'menu.packs', 'menu.diag', 'walk.recover', 'walk.nav']) assert.ok(keys.includes(k), 'index.html mist ' + k);
});
test('i18n RC2+: alle winkelartikelen (stations, bakker, kiosk, restaurant …) hebben FR/DE/EN', async () => {
  const m = await import('../src/gameplay/shops.js'); const items = new Set();
  for (const v of Object.values(m)) if (v && typeof v === 'object') for (const s of Object.values(v)) if (s && Array.isArray(s.items)) s.items.forEach(i => items.add(i[0]));
  assert.ok(items.size > 40, 'te weinig artikelen gevonden: ' + items.size);
  for (const L of ['fr', 'de', 'en']) { const tx = J(`data/i18n/text/${L}.json`); assert.deepEqual([...items].filter(x => !(x in tx)), [], L + ': winkelartikelen'); }
});
