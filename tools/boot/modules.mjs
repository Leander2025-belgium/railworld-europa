// 10.0.2: modulegraaf van src/main.js zonder afhankelijkheden. Schrijft src/modules.json:
//   static: alle bestanden die de browser laadt vóór main.js kan starten (statische imports, recursief, via de importmap van index.html)
//   dynamic: bestanden die pas later met import() geladen worden; edges: per bestand zijn statische imports (voor de importketen in Diagnose).
// Controleert: ontbrekende bestanden, hoofdlettergebruik, absolute paden (breken onder /play/), bare specifiers buiten de importmap,
// named imports die het doelbestand niet exporteert, top-level await. Gebruik: node tools/boot/modules.mjs [--check]
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const IM = JSON.parse(fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').match(/<script type="importmap">([\s\S]*?)<\/script>/)[1]).imports;
// commentaar en tekst van strings/templates/regex verwijderen met behoud van lengte; string-inhoud blijft bewaard in een lijst
export function strip(src, blankStrings = false) {
  let o = '', i = 0; const n = src.length; let prevSig = '';
  const regexOk = () => /^$|[(,=:[!&|?{};+\-*%<>~^]$/.test(prevSig) || /\b(return|typeof|case|do|else|in|of|void|yield|await|delete|new)$/.test(o.trimEnd());
  while (i < n) { const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { while (i < n && src[i] !== '\n') { o += ' '; i++; } continue; }
    if (c === '/' && d === '*') { while (i < n && !(src[i] === '*' && src[i + 1] === '/')) { o += src[i] === '\n' ? '\n' : ' '; i++; } o += '  '; i += 2; continue; }
    if (c === '"' || c === "'") { let j = i + 1; while (j < n && src[j] !== c) { if (src[j] === '\\') j++; j++; } o += blankStrings ? c + src.slice(i + 1, j).replace(/[^\n]/g, ' ') + c : src.slice(i, j + 1); i = j + 1; prevSig = c; continue; } // strings: inhoud behouden (specifiers) of blanken
    if (c === '`') { let j = i + 1, depth = 0; o += '`'; while (j < n) { if (src[j] === '\\') { o += '  '; j += 2; continue; } if (!depth && src[j] === '`') break; if (src[j] === '$' && src[j + 1] === '{') { depth++; o += '${'; j += 2; continue; } if (depth && src[j] === '}') { depth--; o += '}'; j++; continue; } o += depth ? src[j] : (src[j] === '\n' ? '\n' : ' '); j++; } o += '`'; i = j + 1; prevSig = '`'; continue; }
    if (c === '/' && regexOk()) { let j = i + 1, cls = false; while (j < n && (cls || src[j] !== '/') && src[j] !== '\n') { if (src[j] === '\\') j++; else if (src[j] === '[') cls = true; else if (src[j] === ']') cls = false; j++; } o += ' '.repeat(j - i + 1); i = j + 1; prevSig = 'r'; continue; }
    o += c; if (!/\s/.test(c)) prevSig = c; i++; }
  return o;
}
const realCase = (abs) => { const rel = path.relative(ROOT, abs).split(path.sep); let cur = ROOT; for (const part of rel) { if (!fs.existsSync(cur) || !fs.readdirSync(cur).includes(part)) return false; cur = path.join(cur, part); } return fs.statSync(cur).isFile(); };
function resolve(spec, from) {
  if (spec.startsWith('./') || spec.startsWith('../')) return { file: path.resolve(path.dirname(from), spec) };
  if (spec.startsWith('/')) return { err: 'absoluut pad (breekt onder /play/): ' + spec };
  if (/^[a-z]+:/i.test(spec)) return { err: 'URL-import: ' + spec };
  if (IM[spec]) return { file: path.resolve(ROOT, IM[spec]) };
  const pre = Object.keys(IM).filter((k) => k.endsWith('/') && spec.startsWith(k)).sort((a, b) => b.length - a.length)[0];
  return pre ? { file: path.resolve(ROOT, IM[pre] + spec.slice(pre.length)) } : { err: 'bare specifier niet in de importmap: ' + spec };
}
function scan(file) {
  const src = fs.readFileSync(file, 'utf8'), S = strip(src), s = strip(src, true); const imports = [], exports = new Set(), star = []; let m;
  const spec = (m, g) => { const q = m.index + m[0].lastIndexOf(m[g]); return S.slice(q, q + m[g].length).trim(); }; // specifier uit de versie mét stringinhoud
  const line = (idx) => s.slice(0, idx).split('\n').length;
  const reImp = /\bimport\s*(?:([\w$]+)\s*,?\s*)?(?:\{([^}]*)\}|\*\s*as\s+[\w$]+)?\s*(?:from\s*)?(['"])([^'"]*)\3/g;
  while ((m = reImp.exec(s))) { if (/\.\s*$/.test(s.slice(Math.max(0, m.index - 3), m.index))) continue; const names = []; if (m[1]) names.push('default'); if (m[2]) m[2].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => names.push(x.split(/\s+as\s+/)[0].trim()));
    imports.push({ spec: spec(m, 4), names, kind: 'static', line: line(m.index) }); }
  const reExpFrom = /\bexport\s*(\*\s*(?:as\s+([\w$]+)\s*)?|\{([^}]*)\})\s*from\s*(['"])([^'"]*)\4/g;
  while ((m = reExpFrom.exec(s))) { const names = []; if (m[3]) m[3].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => { const [a, b] = x.split(/\s+as\s+/).map((y) => y.trim()); names.push(a); exports.add(b || a); });
    else if (m[2]) exports.add(m[2]); else star.push(spec(m, 5)); imports.push({ spec: spec(m, 5), names, kind: 'static', line: line(m.index) }); }
  const reDyn = /\bimport\s*\(\s*(['"])([^'"]*)\1\s*[,)]/g; while ((m = reDyn.exec(s))) imports.push({ spec: spec(m, 2), names: [], kind: 'dynamic', line: line(m.index) });
  const reDynT = /\bimport\s*\(\s*`/g; while ((m = reDynT.exec(s))) imports.push({ spec: null, names: [], kind: 'dynamic-template', line: line(m.index) });
  const reDecl = /\bexport\s+(?:async\s+)?(?:function\s*\*?|class|const|let|var)\s+([\w$]+)/g; while ((m = reDecl.exec(s))) exports.add(m[1]);
  const reDecls = /\bexport\s+(?:const|let|var)\s+/g; while ((m = reDecls.exec(s))) { let d = 0; for (let i = m.index + m[0].length; i < s.length; i++) { const c = s[i];
      if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (!d) break; d--; } else if (!d && c === ';') break;
      else if (!d && c === ',') { const k = /^\s*([\w$]+)\s*=/.exec(s.slice(i + 1, i + 200)); if (k) exports.add(k[1]); } else if (!d && c === '\n' && /^\s*(export|import|function|class|const|let|var|if|for|while)\b/.test(s.slice(i + 1, i + 40)) && !/,\s*$/.test(s.slice(m.index, i))) break; } }
  const reVar = /\bexport\s+(?:const|let|var)\s+\{([^}]*)\}/g; while ((m = reVar.exec(s))) m[1].split(',').forEach((x) => { const k = x.split(':').pop().split('=')[0].trim(); if (k) exports.add(k); });
  const reList = /\bexport\s*\{([^}]*)\}(?!\s*from)/g; while ((m = reList.exec(s))) m[1].split(',').map((x) => x.trim()).filter(Boolean).forEach((x) => exports.add(x.split(/\s+as\s+/).pop().trim()));
  if (/\bexport\s+default\b/.test(s)) exports.add('default');
  // top-level await: 'await' op accoladediepte 0 (buiten functies/klassen/blokken)
  let depth = 0, tla = 0; for (let i = 0; i < s.length; i++) { const c = s[i]; if (c === '{' || c === '(') depth++; else if (c === '}' || c === ')') depth--; else if (!depth && s.startsWith('await', i) && !/[\w$]/.test(s[i - 1] || '') && !/[\w$]/.test(s[i + 5] || '')) { tla = line(i); break; } }
  return { imports, exports, star, tla };
}
export function build() {
  const mods = new Map(), problems = []; const main = path.join(ROOT, 'src/main.js');
  const visit = (f) => { if (mods.has(f)) return; const m = scan(f); mods.set(f, m); if (m.tla) problems.push(`${rel(f)}:${m.tla} top-level await`);
    for (const im of m.imports) { if (im.kind === 'dynamic-template') { if (!/vendor\//.test(rel(f))) problems.push(`${rel(f)}:${im.line} import() met template-string: niet na te gaan`); continue; } const r = resolve(im.spec, f); if (r.err) { problems.push(`${rel(f)}:${im.line} ${r.err}`); continue; }
      if (!realCase(r.file)) { problems.push(`${rel(f)}:${im.line} ontbreekt of verkeerd hoofdlettergebruik: ${im.spec} → ${rel(r.file)}`); continue; }
      im.res = r.file; visit(r.file); } };
  const rel = (f) => path.relative(ROOT, f).split(path.sep).join('/'); visit(main);
  const allEx = (f, seen = new Set()) => { if (seen.has(f)) return new Set(); seen.add(f); const m = mods.get(f), out = new Set(m.exports); for (const sp of m.star) { const r = resolve(sp, f); if (r.file && mods.has(r.file)) allEx(r.file, seen).forEach((x) => x !== 'default' && out.add(x)); } return out; };
  for (const [f, m] of mods) for (const im of m.imports) if (im.res && im.names.length && !/vendor\//.test(rel(im.res))) { const ex = allEx(im.res); im.names.forEach((nm) => { if (!ex.has(nm)) problems.push(`${rel(f)}:${im.line} '${nm}' wordt niet geëxporteerd door ${im.spec}`); }); }
  const stat = new Set(); const walk = (f) => { if (stat.has(f)) return; stat.add(f); mods.get(f).imports.filter((i) => i.kind === 'static' && i.res).forEach((i) => walk(i.res)); }; walk(main);
  const dyn = [...mods.keys()].filter((f) => !stat.has(f));
  const edges = {}; for (const f of mods.keys()) edges[rel(f)] = [...new Set(mods.get(f).imports.filter((i) => i.res).map((i) => (i.kind === 'dynamic' ? '?' : '') + rel(i.res)))];
  return { static: [...stat].map(rel).sort(), dynamic: dyn.map(rel).sort(), edges, problems };
}
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const g = build(); const out = JSON.stringify({ note: 'gegenereerd door tools/boot/modules.mjs – niet met de hand wijzigen', static: g.static, dynamic: g.dynamic, edges: g.edges });
  const P = path.join(ROOT, 'src/modules.json');
  if (g.problems.length) { console.error('PROBLEMEN IN DE MODULEGRAAF:\n' + g.problems.join('\n')); process.exit(1); }
  if (process.argv.includes('--check')) { const cur = fs.existsSync(P) ? fs.readFileSync(P, 'utf8') : ''; if (cur !== out) { console.error('src/modules.json is verouderd: node tools/boot/modules.mjs'); process.exit(1); } console.log('modules.json actueel'); }
  else { fs.writeFileSync(P, out); console.log(`src/modules.json: ${g.static.length} statisch, ${g.dynamic.length} dynamisch`); }
}
