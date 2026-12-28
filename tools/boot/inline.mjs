// 10.0.1: zet src/boot/boot.inline.js als inline script in index.html (tussen de rw-boot-markeringen).
// Inline omdat online alles behalve index.html en sw.js pas na inloggen geladen mag worden (licentiecontrole per bestand),
// terwijl het laadscherm, de foutmelding en de diagnose ook vóór en zonder de gamecode moeten werken.
// Gebruik: node tools/boot/inline.mjs [--check]   (--check: alleen controleren, exit 1 als index.html verouderd is)
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const A = '<!-- rw-boot:start (gegenereerd uit src/boot/boot.inline.js door tools/boot/inline.mjs; niet hier bewerken) -->', Z = '<!-- rw-boot:end -->';
const src = fs.readFileSync(path.join(ROOT, 'src/boot/boot.inline.js'), 'utf8');
if (/<\/script/i.test(src)) throw new Error('boot.inline.js mag geen </script bevatten');
const block = `${A}\n<script>\n${src.trimEnd()}\n</script>\n${Z}`;
const f = path.join(ROOT, 'index.html'); const html = fs.readFileSync(f, 'utf8');
const i = html.indexOf('<!-- rw-boot:start'), j = html.indexOf(Z);
let out;
if (i >= 0 && j > i) out = html.slice(0, i) + block + html.slice(j + Z.length);
else { const k = html.indexOf('<!-- 9.4 Online-poort'); if (k < 0) throw new Error('ankerpunt (online-poort) niet gevonden'); out = html.slice(0, k) + block + '\n' + html.slice(k); }
if (process.argv.includes('--check')) { if (out !== html) { console.error('index.html is verouderd: node tools/boot/inline.mjs'); process.exit(1); } console.log('boot inline ok'); }
else { fs.writeFileSync(f, out); console.log('index.html bijgewerkt (' + src.length + ' tekens opstartscript)'); }
