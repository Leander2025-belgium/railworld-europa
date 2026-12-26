// RC2 Language Engine 3.0 – controles op vertalingen.
//   node tools/i18n/check.mjs                → overzicht: ontbrekende sleutels/teksten per taal, hardgecodeerde kandidaten per bestand
//   node tools/i18n/check.mjs --scan <file>  → kandidaten (regel, context, tekst) voor één bestand
//   node tools/i18n/check.mjs --strict       → exit 1 bij ontbrekende vertalingen of hardgecodeerde teksten in omgezette bestanden
// Omgezette bestanden staan in tools/i18n/converted.json: daar mogen geen Nederlandse interfaceteksten meer buiten t()/_t() staan.
// Uitzonderingen (eigennamen, data, logregels) markeer je in de code met de commentaar /* i18n-ok */ op dezelfde regel.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const J = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
export const LANGS = ['fr', 'de', 'en'];
// typisch Nederlandse woorden (niet Duits/Engels/Frans); één treffer als heel woord volstaat
const NL = 'het een van niet naar voor wordt worden geen nog bij uit ook zijn deze dit wat alle alleen kies kiezen rit ritten trein treinen reiziger reizigers opslaan instellingen starten gestart laden geladen beschikbaar tijdens wanneer binnen buiten kaart vertrek aankomst perron halte overstap overstappen dienstregeling vertraging snelheid rijden rijdt remmen deur deuren sein seinen machinist conducteur uur minuten opnieuw terug sluiten ja nee fout waarschuwing klaar bezig wachten kopen betalen saldo geopend gesloten verbinding verbonden spelers sessie maken gemaakt zoeken gevonden verwijderen toevoegen bewaren tonen verbergen huidige volgende vorige aan uitgeschakeld ingeschakeld werkt mogelijk gebruik gebruiken hier daar waar welke jouw je jij uw u zie meer minder hoog laag snel langzaam stad steden station stations wissel wissels spoor sporen lijn lijnen dag nacht regen sneeuw mist weer geluid beeld scherm knop klik druk toets toetsen tijd datum prijs kosten betaald kaartje kaartjes zitplaats zitplaatsen rijtuig wagon klasse eerste tweede bestemming richting via over ongeveer of en met op in te om dan als maar'.split(' ');
const NLRE = new RegExp('(^|[^A-Za-zÀ-ÿ])(' + NL.join('|') + ')(?=$|[^A-Za-zÀ-ÿ])', 'i');
/* RC2-validatie: woordenschat uitgebreid met alle Nederlandse brontekst uit de taalbestanden (nl.json + sleutels van text/*.json),
   min woorden die ook in de FR/DE/EN-vertalingen voorkomen (namen, eenheden, gedeelde woorden). Zo vindt de controle ook korte
   teksten zoals 'Rolgeluid' of 'Gebouwen / wegen / water', die de vaste woordenlijst miste. */
const WORDS = (x) => String(x).toLowerCase().match(/[a-zà-ÿ]{4,}/g) || [];
const NLX = (() => { try {
  const nlv = Object.values(J('data/i18n/nl.json')), src = new Set(), other = new Set();
  for (const v of nlv) for (const w of WORDS(v)) src.add(w);
  for (const L of LANGS) { for (const k of Object.keys(J(`data/i18n/text/${L}.json`))) for (const w of WORDS(k)) src.add(w);
    for (const v of Object.values(J(`data/i18n/${L}.json`))) for (const w of WORDS(v)) other.add(w); for (const v of Object.values(J(`data/i18n/text/${L}.json`))) for (const w of WORDS(v)) other.add(w); }
  for (const w of other) src.delete(w); return src; } catch (e) { return new Set(); } })();
const nlx = (x) => WORDS(x).some(w => NLX.has(w));
/* losse woorden met hoofdletter ('Deuren', 'Hoorn') vallen onder CODEY; scan2 controleert ze apart tegen de woordenschat */
export const dutchWord = (x) => /^[A-ZÀ-Ý][a-zà-ÿ]{3,}$/.test(x.trim()) && NLX.has(x.trim().toLowerCase());
const CODEY = /^[\w.\-/#:@]+$|=>|^\s*[.#\[]|\b(function|return|const|let)\b|^\w+\(|^[A-Z_]+$|^(ok|nl|fr|de|en|da)$/;
export function looksDutch(s, ext = false) { const x = s.trim(); if (x.length < 3 || !/[a-zà-ÿ]{2}/i.test(x) || CODEY.test(x)) return false; if (/^(https?:|data:|\.\.?\/|\/)/.test(x)) return false; return (NLRE.test(x) || (ext && nlx(x))) && /[a-zà-ÿ]{3}/i.test(x); } /* ext: uitgebreide woordenschat (scan2); zonder ext ongewijzigd t.o.v. RC2-validatie zodat MAX_CANDIDATES vergelijkbaar blijft */
// kandidaten in één bronbestand: string-literals ('…', "…") en tekstknopen in templates (>tekst< of >tekst${)
export function scan(src) {
  const out = []; const lines = src.split('\n'); let inMap = false;
  lines.forEach((line, i) => {
    /* key→NL-terugvaltabellen (HINT_NL, DIAG_NL …): de sleutel wordt vertaald in data/i18n/<taal>.json */
    if (/\b[A-Z_]+_NL\s*=\s*\{/.test(line)) inMap = !/\};?\s*$/.test(line.replace(/^.*?=\s*\{/, '')) || /\{[^}]*$/.test(line); if (inMap || /\b[A-Z_]+_NL\s*=\s*\{.*\};?\s*$/.test(line)) { if (/^\s*\};?\s*$|\};\s*$/.test(line)) inMap = false; return; }
    if (/i18n-lijst:/.test(line)) { inMap = true; return; } if (inMap && /^(export )?const \w+ = \[/.test(line)) { if (/\];\s*$/.test(line)) inMap = false; return; }
    if (/trMap\(\{/.test(line)) { if (!/\}\);?\s*$/.test(line)) inMap = true; return; }
    if (/i18n-ok/.test(line) || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
    const code = line.replace(/\/\*.*?\*\//g, (m) => ' '.repeat(m.length)).replace(/(^|[^:'"`\\])\/\/[^'"`]*$/, '$1');
    for (const m of code.matchAll(/(['"])((?:\\.|(?!\1).){3,}?)\1/g)) { const s = m[2]; const before = code.slice(Math.max(0, m.index - 4), m.index);
      if (/\b(tt|tx|T)\(\s*'[\w.]+',\s*$/.test(code.slice(0, m.index)) || /(\b(t|_t)\(\s*)$/.test(code.slice(0, m.index)) || /\b(t|_t)\($/.test(before.trim())) continue; if (/console\.(log|warn|info|error)\([^)]*$/.test(code.slice(0, m.index))) continue; if (looksDutch(s)) out.push({ line: i + 1, kind: 'str', text: s }); }
    for (const m of code.matchAll(/>([^<>`]*?)(?=<|\$\{)/g)) { const s = m[1].replace(/\$\{[^}]*\}/g, '').trim(); if (s && looksDutch(s) && !/[=;{}]/.test(s)) out.push({ line: i + 1, kind: 'html', text: m[1].trim() }); }
  });
  return out;
}
// teksten die pas bij gebruik vertaald worden: waarden in trMap({...}) en labels in lijsten met /* i18n-lijst:N */
const strs = (b) => [...b.matchAll(/'((?:\\.|[^'\\])*)'/g)].map(m => m[1].replace(/\\(['"\\])/g, '$1'));
export function lazyTexts(src) {
  const out = [];
  for (const m of src.matchAll(/trMap\(\{([\s\S]*?)\}\)/g)) for (const e of m[1].matchAll(/:\s*'((?:\\.|[^'\\])*)'/g)) out.push(e[1].replace(/\\(['"\\])/g, '$1'));
  for (const m of src.matchAll(/\/\* i18n-lijst:(\d+)[^*]*\*\/\s*(?:export )?const \w+ = \[([\s\S]*?)\];/g)) { const n = +m[1]; for (const r of m[2].matchAll(/\[([^\[\]]*)\]/g)) { const v = strs(r[1])[n]; if (v) out.push(v); } }
  return out;
}
const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walk(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
export function report() {
  const files = walk(path.join(ROOT, 'src')).filter(f => !f.endsWith(path.join('core', 'i18n.js'))); const keys = new Set(), txs = new Set();
  for (const f of files) { const s = fs.readFileSync(f, 'utf8'); for (const x of lazyTexts(s)) txs.add(x); for (const m of s.matchAll(/\bt\('([a-zA-Z0-9_.]+)'/g)) keys.add(m[1]); for (const m of s.matchAll(/\b_t\((['"])((?:\\.|(?!\1).)*)\1/g)) txs.add(m[2].replace(/\\(['"\\])/g, '$1')); }
  const nl = J('data/i18n/nl.json'), res = { keysUsed: keys.size, txUsed: txs.size, missingKeysNl: [...keys].filter(k => !k.endsWith('.') && !(k in nl)), langs: {} };
  for (const L of LANGS) { const d = J(`data/i18n/${L}.json`), tx = J(`data/i18n/text/${L}.json`); res.langs[L] = { missingKeys: Object.keys(nl).filter(k => !(k in d)), missingTx: [...txs].filter(s => !(s in tx)), unusedTx: Object.keys(tx).filter(s => !txs.has(s)).length }; }
  const conv = fs.existsSync(path.join(ROOT, 'tools/i18n/converted.json')) ? J('tools/i18n/converted.json') : [];
  res.converted = conv; res.hardcoded = {}; let total = 0;
  for (const f of files) { const rel = path.relative(ROOT, f); const n = scan(fs.readFileSync(f, 'utf8')); total += n.length; if (conv.includes(rel) && n.length) res.hardcoded[rel] = n; }
  res.candidatesTotal = total; return res;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const a = process.argv.slice(2);
  if (a[0] === '--scan') { const r = scan(fs.readFileSync(path.resolve(a[1]), 'utf8')); for (const x of r) console.log(`${x.line}\t${x.kind}\t${x.text}`); console.error(r.length + ' kandidaten'); process.exit(0); }
  const r = report(); const bad = r.missingKeysNl.length + Object.values(r.langs).reduce((n, l) => n + l.missingKeys.length + l.missingTx.length, 0) + Object.values(r.hardcoded).reduce((n, l) => n + l.length, 0);
  console.log(JSON.stringify({ keysUsed: r.keysUsed, txUsed: r.txUsed, missingKeysNl: r.missingKeysNl.length, langs: Object.fromEntries(Object.entries(r.langs).map(([k, v]) => [k, { missingKeys: v.missingKeys.length, missingTx: v.missingTx.length, unusedTx: v.unusedTx }])), converted: r.converted.length, hardcodedInConverted: Object.fromEntries(Object.entries(r.hardcoded).map(([k, v]) => [k, v.length])), candidatesTotal: r.candidatesTotal }, null, 1));
  if (a.includes('--strict') && bad) process.exit(1);
}
