// 9.8 Routegegevens-update: nieuwe OSM-gegevens (kilometerpalen, wissels) van routes uitleveren ZONDER volledige nieuwe release.
// Een pakket bevat alleen data/routes/<id>.json + data/packs/manifest.json (nieuwe SHA-256's, zodat gecachte wereldpakketten
// in browsers automatisch bijwerken), met ROUTEDATA.json (basisversie, commits, bestandslijst met SHA-256) en SHA256SUMS.
//
//   node tools/routedata/routedata.mjs build --base <commit|tag> [--out <map>]  pakket maken t.o.v. de basis (standaard de 9.8-commit)
//   node tools/routedata/routedata.mjs verify <pakketmap>                    pakket controleren (hashes, alleen toegestane bestanden)
//   node tools/routedata/routedata.mjs apply <pakketmap> [--game <map>]     lokaal installeren (uitgepakte ZIP op Mac/pc), met back-up
//   node tools/routedata/routedata.mjs rollback <back-upmap> [--game <map>] back-up terugzetten
// Op de server: deploy/scripts/route-data-update.sh (nieuwe release met alleen deze bestanden vervangen, terugdraaibaar).
// Weigert alles wat geen routegegevens zijn: code, modellen, texturen of servercode veranderen alleen via een volledige release.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';

// index/connections/journeys zijn netwerkbestanden, geen routes: een wijziging daarin vraagt een volledige release
export const ALLOWED = /^data\/routes\/(?!(?:index|connections|journeys)\.json$)[a-z0-9][a-z0-9-]*\.json$|^data\/packs\/manifest\.json$/;
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const git = (args, cwd = ROOT) => execFileSync('git', args, { cwd, encoding: 'utf8' }).trim();
export const versionOf = (game) => { try { return fs.readFileSync(path.join(game, 'src/core/version.js'), 'utf8').match(/VERSION = '([^']+)'/)[1]; } catch { return null; } };

// welke spelbestanden verschillen tussen base en HEAD; alles buiten ALLOWED (en buiten docs/tests/tools/CI) = geen data-update
export function classify(changed) {
  const game = /^(index\.html|sw\.js|src\/|vendor\/|data\/|assets\/|platform-server\/|server\/|multiplayer-server\/|website\/|deploy\/)/;
  const data = changed.filter(p => ALLOWED.test(p)), blocked = changed.filter(p => game.test(p) && !ALLOWED.test(p));
  return { data, blocked };
}
export function checkRoute(buf, file) {
  const j = JSON.parse(buf.toString('utf8')); const id = path.basename(file, '.json');
  if (j.id && j.id !== id) throw new Error(`${file}: id ${j.id} ≠ bestandsnaam`);
  if (!Array.isArray(j.stations) && !Array.isArray(j.waypoints) && !j.segments && !j.parts) throw new Error(`${file}: geen routegegevens`);
  return j;
}
export function build({ base, out, root = ROOT }) {
  const changed = git(['diff', '--name-only', `${base}..HEAD`], root).split('\n').filter(Boolean);
  const { data, blocked } = classify(changed);
  if (blocked.length) throw new Error(`niet alleen routegegevens gewijzigd sinds ${base} (volledige release nodig): ${blocked.slice(0, 8).join(', ')}${blocked.length > 8 ? ' …' : ''}`);
  const routes = data.filter(p => p.startsWith('data/routes/') && fs.existsSync(path.join(root, p)));
  if (!routes.length) throw new Error(`geen gewijzigde routes sinds ${base}`);
  const files = [...routes, 'data/packs/manifest.json'];
  const man = JSON.parse(fs.readFileSync(path.join(root, 'data/packs/manifest.json'), 'utf8'));
  const inMan = new Map(man.packs.flatMap(p => p.files).map(f => [f.p, f.h]));
  const baseVersion = git(['show', `${base}:src/core/version.js`], root).match(/VERSION = '([^']+)'/)[1];
  if (versionOf(root) !== baseVersion) throw new Error(`versie ${versionOf(root)} ≠ basis ${baseVersion}`);
  const stamp = new Date().toISOString().replace(/[-:]/g, '').slice(0, 13).replace('T', '-');
  const dir = out || path.join(root, `RAILWORLD-EUROPE-${baseVersion}-ROUTEDATA-${stamp}`); fs.mkdirSync(dir, { recursive: true });
  const list = [];
  for (const p of files) { const b = fs.readFileSync(path.join(root, p)); if (p.startsWith('data/routes/')) { checkRoute(b, p); if (inMan.get(p) !== sha(b)) throw new Error(`${p}: pakketmanifest niet bijgewerkt (node tools/worldpacks/build.mjs)`); }
    fs.mkdirSync(path.dirname(path.join(dir, 'files', p)), { recursive: true }); fs.writeFileSync(path.join(dir, 'files', p), b); list.push({ p, b: b.length, h: sha(b) }); }
  const meta = { kind: 'railworld-routedata', baseVersion, baseRef: base, baseCommit: git(['rev-parse', base + '^{commit}'], root), commit: git(['rev-parse', 'HEAD'], root), created: new Date().toISOString(),
    routes: routes.map(p => path.basename(p, '.json')), files: list };
  fs.writeFileSync(path.join(dir, 'ROUTEDATA.json'), JSON.stringify(meta, null, 1));
  fs.writeFileSync(path.join(dir, 'SHA256SUMS'), list.map(f => `${f.h}  files/${f.p}`).join('\n') + '\n');
  return { dir, ...meta };
}
export function verify(dir) {
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'ROUTEDATA.json'), 'utf8'));
  if (meta.kind !== 'railworld-routedata') throw new Error('geen routegegevenspakket');
  const errs = [];
  for (const f of meta.files) { if (!ALLOWED.test(f.p) || f.p.includes('..')) { errs.push(`${f.p}: niet toegestaan`); continue; }
    const b = fs.readFileSync(path.join(dir, 'files', f.p)); if (sha(b) !== f.h) errs.push(`${f.p}: SHA-256 klopt niet`); else if (f.p.startsWith('data/routes/')) { try { checkRoute(b, f.p); } catch (e) { errs.push(e.message); } } }
  const extra = []; const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const q = path.join(d, e.name); if (e.isDirectory()) walk(q); else { const rel = path.relative(path.join(dir, 'files'), q).split(path.sep).join('/'); if (!meta.files.some(f => f.p === rel)) extra.push(rel); } } };
  walk(path.join(dir, 'files')); if (extra.length) errs.push('onbekende bestanden in pakket: ' + extra.join(', '));
  if (!meta.files.some(f => f.p === 'data/packs/manifest.json')) errs.push('pakketmanifest ontbreekt');
  if (errs.length) throw new Error(errs.join('\n')); return meta;
}
export function apply(dir, game, { now = new Date() } = {}) {
  const meta = verify(dir); const v = versionOf(game);
  if (v !== meta.baseVersion) throw new Error(`deze installatie is ${v ?? 'onbekend'}, het pakket is voor ${meta.baseVersion}`);
  const bak = path.join(game, 'backups', 'routedata-' + now.toISOString().replace(/[-:]/g, '').slice(0, 15)); fs.mkdirSync(bak, { recursive: true });
  const saved = [];
  for (const f of meta.files) { const dst = path.join(game, f.p); if (fs.existsSync(dst)) { fs.mkdirSync(path.dirname(path.join(bak, f.p)), { recursive: true }); fs.copyFileSync(dst, path.join(bak, f.p)); saved.push(f.p); } }
  fs.writeFileSync(path.join(bak, 'BACKUP.json'), JSON.stringify({ package: path.basename(dir), saved, added: meta.files.map(f => f.p).filter(p => !saved.includes(p)) }, null, 1));
  for (const f of meta.files) { const dst = path.join(game, f.p), tmp = dst + '.rwnew'; fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(path.join(dir, 'files', f.p), tmp); fs.renameSync(tmp, dst); }
  for (const f of meta.files) if (sha(fs.readFileSync(path.join(game, f.p))) !== f.h) throw new Error(`${f.p}: na kopiëren klopt de SHA-256 niet – terugzetten met: rollback ${bak}`);
  return { backup: bak, routes: meta.routes, files: meta.files.length };
}
export function rollback(bak, game) {
  const b = JSON.parse(fs.readFileSync(path.join(bak, 'BACKUP.json'), 'utf8'));
  for (const p of b.saved) fs.copyFileSync(path.join(bak, p), path.join(game, p));
  for (const p of b.added) { if (ALLOWED.test(p)) fs.rmSync(path.join(game, p), { force: true }); }
  return { restored: b.saved.length, removed: b.added.length };
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const [cmd, arg] = process.argv.slice(2); const opt = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
  const game = path.resolve(opt('--game', ROOT));
  try {
    if (cmd === 'build') { const r = build({ base: opt('--base', '0c7ec84d15c50c23f5a69156b74cce0169148c68'), out: opt('--out') }); console.log(`pakket: ${r.dir}\n${r.routes.length} routes, ${r.files.length} bestanden (basis ${r.baseVersion} ${r.baseRef})`); }
    else if (cmd === 'verify') { const m = verify(path.resolve(arg)); console.log(`OK: ${m.routes.length} routes voor ${m.baseVersion}`); }
    else if (cmd === 'apply') { const r = apply(path.resolve(arg), game); console.log(`geïnstalleerd: ${r.routes.length} routes (${r.files} bestanden)\nterugzetten: node tools/routedata/routedata.mjs rollback "${r.backup}"`); }
    else if (cmd === 'rollback') { const r = rollback(path.resolve(arg), game); console.log(`teruggezet: ${r.restored} bestanden, ${r.removed} verwijderd`); }
    else { console.log('gebruik: build --base <tag> [--out map] | verify <map> | apply <map> [--game map] | rollback <back-upmap> [--game map]'); process.exit(2); }
  } catch (e) { console.error('FOUT: ' + e.message); process.exit(1); }
}
