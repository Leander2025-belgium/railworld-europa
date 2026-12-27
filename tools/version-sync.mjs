// 9.7.1 één versiebron: package.json (root) → game (src/core/version.js, index.html), platformserver, desktopapp, website.
// Gebruik: node tools/version-sync.mjs [--check]   (--check: niets schrijven, exit 1 bij verschil)
// De multiplayerserver heeft een eigen alfa-versie (eigen protocol); die wordt alleen gewijzigd als zijn protocol verandert.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'); const P = (f) => path.join(ROOT, f);
const V = JSON.parse(fs.readFileSync(P('package.json'), 'utf8')).version; const short = V.replace(/\.0$/, '');
const check = process.argv.includes('--check'); const diffs = [];
function edit(file, fn) { const old = fs.readFileSync(P(file), 'utf8'), neu = fn(old); if (neu !== old) { diffs.push(file); if (!check) fs.writeFileSync(P(file), neu); } }
const jsonVer = (key = 'version', val = V) => (s) => s.replace(new RegExp(`("${key}"\\s*:\\s*")[^"]*(")`), `$1${val}$2`);
edit('src/core/version.js', () => `// Gegenereerd door tools/version-sync.mjs uit package.json – niet met de hand wijzigen.\nexport const VERSION = '${V}';\nexport const VERSION_SHORT = '${short}';\n`);
edit('index.html', (s) => s.replace(/(<span class="pill">)[^<]*(<\/span>)/, `$1${short}$2`).replace(/(<h2>RAILWORLD EUROPE )[^<]*(<\/h2>)/, `$1${short}$2`).replace(/<title>RAILWORLD EUROPE [^<]*<\/title>/, `<title>RAILWORLD EUROPE ${short}</title>`).replace(/<meta name="rw-version" content="[^"]*">/, `<meta name="rw-version" content="${V}">`));
edit('platform-server/package.json', jsonVer());
/* 10.1 Stability Engine 7.0: ook de installatiehandleidingen en de titel van de README volgen de centrale versie (vroeger bleven die op een oudere RC staan) */
const VER_RE = /(9\.\d+(?:\.\d+)?|10\.\d+\.\d+(?:-[a-z]+\.\d+)?)/;
const zipNames = (s) => s.replace(new RegExp('RAILWORLD-EUROPE-' + VER_RE.source + '(?=[-/`. )]|$)', 'gm'), `RAILWORLD-EUROPE-${V}`).replace(new RegExp('v' + VER_RE.source + '-full-', 'g'), `v${V}-full-`);
const title = (s) => s.replace(new RegExp('^(# (?:RailWorld Europe|RAILWORLD EUROPE) )' + VER_RE.source), `$1${V}`);
for (const f of ['INSTALL.md', 'INSTALL-macOS.md']) edit(f, (s) => title(zipNames(s)).replace(new RegExp('(tonen \\*\\*)' + VER_RE.source + '(\\*\\*)'), `$1${V}$3`));
edit('README.md', (s) => title(s));
edit('platform/desktop/package.json', jsonVer());
edit('website/build.json', jsonVer('version', short));
console.log(`versie ${V}: ${diffs.length ? (check ? 'VERSCHILLEN in ' : 'bijgewerkt: ') + diffs.join(', ') : 'alles gelijk'}`);
if (check && diffs.length) process.exit(1);
