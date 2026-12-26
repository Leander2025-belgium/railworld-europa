// RC2 Language Engine 3.0 – controle op basis van een echte JavaScript-parser (acorn, zie vendor/LICENSE-acorn.txt).
// Vindt elke Nederlandse tekst in src/ die niet vertaald wordt en elke _t()-oproep op moduleniveau (die wordt uitgevoerd vóór
// het taalbestand geladen is en blijft dan Nederlands, ook na een taalwissel).
//   node tools/i18n/scan2.mjs            → samenvatting + lijst van niet-geclassificeerde teksten
//   node tools/i18n/scan2.mjs --all      → alle kandidaten met hun classificatie
// Een kandidaat is in orde als hij (a) in een per-taaltabel staat (object met sleutels nl + fr/de/en), of (b) in
// tools/i18n/exceptions.json staat met een reden (eigen naam, bewust in de landstaal, alleen ontwikkelaarslog, …).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import * as acorn from './vendor/acorn.mjs'; import * as walk from './vendor/acorn-walk.mjs';
import { looksDutch, dutchWord, lazyTexts } from './check.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TR = new Set(['_t', 't']);
const LANGKEYS = new Set(['nl', 'fr', 'de', 'en', 'da', 'sv', 'cs', 'pl', 'hu', 'it', 'es']);
const keyName = (p) => p && p.type === 'Property' ? (p.key.type === 'Identifier' ? p.key.name : p.key.value) : null;
/* sleutels die in ALLE taalbestanden staan: een tekst die de waarde is van zo'n sleutel (terugvaltabellen HINT_NL, AUTH_NL …,
   of lijsten ['sleutel', 'terugval'] die met tt() gelezen worden) wordt via de sleutel vertaald */
const JL = (f) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const KEYS = (() => { const sets = ['fr', 'de', 'en'].map(L => new Set(Object.keys(JL(`data/i18n/${L}.json`)))); return new Set([...sets[0]].filter(k => sets.every(x => x.has(k)))); })();
/* korte, ondubbelzinnig Nederlandse functiewoorden en eenheden ('als', 'nog', '/u spelgeld') die looksDutch (≥ 4 letters, geen paden) mist */
const SHORTNL = /(^|[\s(·])(als|naar|nog|geen|niet|bij|uur|zijn|wordt|praktijk|spelgeld|dagen|keer|deze|zonder|gereden|rijdt|vertrek|aankomst|spoor|perron|van|met|het|een|ontbreken|bestanden|halte(?:\(s\)|s)?|aank\.|klasse|slijtage|stand|pauze|eigendom|focus|verberg|foto|vignet)(?=[\s.,:;)!?·]|$)|^\/u\b/i;
/* één los woord telt alleen als het in een template staat of met spaties aan andere tekst geplakt wordt (' als ', `${n} bestanden`) */
export const shortNl = (x, raw = x, tpl = false) => SHORTNL.test(x) && (!/^[\w.$-]+$/.test(x.trim()) || tpl || /^\s|\s$/.test(raw));
const RAW = process.argv.includes('--ruw');
const stripHtml = (s) => s.replace(/<[^>]*>/g, ' ').replace(/&[a-z]+;/g, ' ');

function classifyCtx(anc, node) {
  // anc: voorouders (laatste = node). Geeft { translated, langmap, moduleLevel, reason }
  let moduleLevel = true;
  for (let i = anc.length - 2; i >= 0; i--) { const a = anc[i];
    if (/Function/.test(a.type)) { moduleLevel = false; break; } }
  const parent = anc[anc.length - 2], gp = anc[anc.length - 3];
  // vertaald: argument van _t()/t(), of terugvaltekst van tt('sleutel', 'tekst') / tx(...)
  for (let i = anc.length - 2; i >= Math.max(0, anc.length - 4); i--) { const a = anc[i];
    if (a.type === 'CallExpression') { const c = a.callee, nm = c.type === 'Identifier' ? c.name : c.type === 'MemberExpression' && !c.computed ? c.property.name : '';
      if (TR.has(nm) && a.arguments[0] && (a.arguments[0] === anc[i + 1] || a.arguments[0] === node)) return { translated: true, moduleLevel };
      if (['tt', 'tx', 'T'].includes(nm) && a.arguments[1] && (a.arguments[1] === anc[i + 1] || a.arguments[1] === node)) return { translated: true, moduleLevel };
      if (/^(log|warn|info|error|debug)$/.test(nm) && c.type === 'MemberExpression' && c.object.name === 'console') return { skip: 'console' };
      if (/^(querySelector|querySelectorAll|getElementById|addEventListener|removeEventListener|setAttribute|getAttribute|getItem|setItem|removeItem|import|fetch|postMessage|matchMedia)$/.test(nm)) return { skip: 'api' };
      break; } }
  for (let i = anc.length - 2; i >= 0; i--) { const a = anc[i]; if (/Function/.test(a.type)) break; if (a.type === 'CallExpression' && a.callee.type === 'Identifier' && a.callee.name === 'trMap') return { translated: true, lazy: true }; }
  if (parent?.type === 'Property' && parent.key === node) return { skip: 'key' };
  if (parent?.type === 'Property' && parent.value === node && KEYS.has(keyName(parent))) return { translated: true, viaKey: true };
  if (parent?.type === 'ArrayExpression' && parent.elements.indexOf(node) > 0 && parent.elements[0]?.type === 'Literal' && KEYS.has(parent.elements[0].value)) return { translated: true, viaKey: true };
  if (parent?.type === 'ImportDeclaration' || parent?.type === 'ExportNamedDeclaration' || parent?.type === 'ImportExpression') return { skip: 'import' };
  if (parent?.type === 'BinaryExpression' && /^(===|!==|==|!=|in)$/.test(parent.operator)) return { skip: 'compare' };
  if (parent?.type === 'SwitchCase') return { skip: 'case' };
  if (parent?.type === 'MemberExpression' && parent.property === node) return { skip: 'member' };
  // per-taaltabel: een voorouder-object met eigenschap nl/fr/de/en en minstens één broer uit die set
  for (let i = anc.length - 2; i > 0; i--) { const a = anc[i], o = anc[i - 1];
    if (a.type === 'Property' && o.type === 'ObjectExpression' && LANGKEYS.has(keyName(a))) { const ks = o.properties.map(keyName).filter(k => LANGKEYS.has(k)); if (ks.length >= 2) return { langmap: keyName(a), moduleLevel }; } }
  return { moduleLevel };
}

export function scanFile(file) {
  const src = fs.readFileSync(file, 'utf8'); let ast;
  try { ast = acorn.parse(src, { ecmaVersion: 'latest', sourceType: 'module', locations: true, allowHashBang: true }); } catch (e) { return { error: e.message, items: [], frozen: [] }; }
  const items = [], frozen = [], lazy = new Set(lazyTexts(src)); /* trMap-waarden en i18n-lijst-labels: vertaald bij gebruik */
  walk.fullAncestor(ast, (node, _st, anc) => {
    if (node.type === 'CallExpression' && node.callee.type === 'Identifier' && node.callee.name === '_t') {
      if (!anc.slice(0, -1).some(a => /Function/.test(a.type)) && classifyCtx(anc, node).langmap !== 'nl') frozen.push({ line: node.loc.start.line, text: node.arguments[0]?.value ?? node.arguments[0]?.quasis?.[0]?.value.cooked ?? '?' });
      return; }
    let texts = [];
    if (node.type === 'Literal' && typeof node.value === 'string') texts = [node.value];
    else if (node.type === 'TemplateElement') texts = [node.value.cooked ?? node.value.raw];
    else return;
    if (node.type === 'Literal' && lazy.has(node.value)) return;
    const raw = texts[0]; const plain = stripHtml(raw).replace(/\s+/g, ' ').trim();
    if (/\b(vec[234]|uniform|varying|gl_FragColor|smoothstep)\b|#include|#define|\bfract\(/.test(raw)) return; /* GLSL/WGSL-shaderbron */
    if (!plain || !(RAW ? /[a-zà-ÿ]{3,}/i.test(plain) && / /.test(plain) && !/[{};=<>]|^[\w-]+(\s[\w-]+)*$/.test(plain) || looksDutch(plain, true) || dutchWord(plain) || shortNl(plain, raw, node.type === 'TemplateElement') : (looksDutch(plain, true) || dutchWord(plain) || shortNl(plain, raw, node.type === 'TemplateElement')))) return;
    const a = node.type === 'TemplateElement' ? anc.slice(0, -1) : anc; const ctx = classifyCtx(node.type === 'TemplateElement' ? [...a, node] : anc, node.type === 'TemplateElement' ? a[a.length - 1] : node);
    if (ctx.translated || ctx.skip) return;
    items.push({ line: node.loc.start.line, text: plain.slice(0, 300), langmap: ctx.langmap || null, moduleLevel: !!ctx.moduleLevel, template: node.type === 'TemplateElement' });
  });
  return { items, frozen };
}
const walkDir = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => e.isDirectory() ? walkDir(path.join(d, e.name)) : e.name.endsWith('.js') ? [path.join(d, e.name)] : []);
export function loadExceptions() { const f = path.join(ROOT, 'tools/i18n/exceptions.json'); return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { rules: [] }; }
export function matchException(ex, rel, text, line) { return ex.rules.find(r => (!r.lines || (line >= r.lines[0] && line <= r.lines[1])) && (r.file === rel || (r.file.endsWith('/') && rel.startsWith(r.file))) && (r.all || (r.text && text.includes(r.text)) || (r.re && new RegExp(r.re).test(text)))) || null; }
export function report2() {
  const ex = loadExceptions(), out = { files: 0, candidates: 0, langmap: 0, excepted: 0, byReason: {}, unclassified: [], frozen: [], parseErrors: [], lazyTexts: [] };
  for (const f of walkDir(path.join(ROOT, 'src'))) { const rel = path.relative(path.join(ROOT, 'src'), f).split(path.sep).join('/'); if (rel === 'core/i18n.js') continue; out.files++;
    const r = scanFile(f); if (r.error) { out.parseErrors.push(rel + ': ' + r.error); continue; }
    for (const z of r.frozen) out.frozen.push({ file: rel, ...z });
    for (const it of r.items) { out.candidates++; if (it.langmap) { out.langmap++; continue; } const m = matchException(ex, rel, it.text, it.line); if (m && m.lazy) out.lazyTexts.push(it.text); if (m) { out.excepted++; out.byReason[m.reason] = (out.byReason[m.reason] || 0) + 1; continue; } out.unclassified.push({ file: rel, ...it }); } }
  return out;
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const r = report2();
  console.log(JSON.stringify({ files: r.files, candidates: r.candidates, perTaaltabel: r.langmap, uitzondering: r.excepted, perReden: r.byReason, nietGeclassificeerd: r.unclassified.length, moduleNiveauT: r.frozen.length, parseFouten: r.parseErrors }, null, 1));
  const show = process.argv.includes('--all') ? r.unclassified : r.unclassified.slice(0, 400);
  for (const u of show) console.log(`${u.file}:${u.line}\t${u.moduleLevel ? 'MODULE' : 'fn'}\t${u.template ? 'tpl' : 'str'}\t${u.text.slice(0, 140)}`);
  for (const z of r.frozen) console.log(`BEVROREN _t ${z.file}:${z.line}\t${String(z.text).slice(0, 100)}`);
}
