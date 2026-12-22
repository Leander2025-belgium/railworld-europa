// 9.8 routegegevens-update zonder volledige release: pakket bouwen/controleren/installeren/terugzetten
import test from 'node:test'; import assert from 'node:assert/strict';
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { build, verify, apply, rollback, classify, ALLOWED } from '../tools/routedata/routedata.mjs';
import crypto from 'node:crypto';
const sha = b => crypto.createHash('sha256').update(b).digest('hex');
function repo() {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), 'rd98-')); const g = (...a) => execFileSync('git', a, { cwd: d, stdio: 'pipe' });
  const w = (p, s) => { fs.mkdirSync(path.dirname(path.join(d, p)), { recursive: true }); fs.writeFileSync(path.join(d, p), s); };
  w('src/core/version.js', "export const VERSION = '9.8.0';\n"); w('index.html', '<html></html>');
  w('data/routes/a-b.json', JSON.stringify({ id: 'a-b', waypoints: [[1, 2]] })); w('data/routes/index.json', '[]');
  const man = () => { const f = ['data/routes/a-b.json', 'data/routes/c-d.json'].filter(p => fs.existsSync(path.join(d, p))).map(p => ({ p, b: 1, h: sha(fs.readFileSync(path.join(d, p))) }));
    w('data/packs/manifest.json', JSON.stringify({ packs: [{ id: 'BE', files: f }] })); };
  man(); g('init', '-q'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'add', '-A'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'base'); g('tag', 'v9.8.0');
  return { d, g, w, man, commit: () => { g('add', '-A'); g('-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-qm', 'x'); } };
}
test('ALLOWED: alleen routebestanden en pakketmanifest, geen netwerkbestanden of code', () => {
  for (const p of ['data/routes/oostende-brussel.json', 'data/packs/manifest.json']) assert.ok(ALLOWED.test(p), p);
  for (const p of ['data/routes/index.json', 'data/routes/journeys.json', 'data/routes/connections.json', 'src/main.js', 'data/trains.json', 'data/routes/../x.json', 'assets/a.glb']) assert.ok(!ALLOWED.test(p), p);
  assert.deepEqual(classify(['data/routes/a.json', 'src/x.js', 'docs/y.md']).blocked, ['src/x.js']);
});
test('pakket bouwen, controleren, installeren in een spelmap en terugzetten', () => {
  const R = repo(); const old = fs.readFileSync(path.join(R.d, 'data/routes/a-b.json'));
  R.w('data/routes/a-b.json', JSON.stringify({ id: 'a-b', waypoints: [[1, 2]], milestones: [{ s: 0, km: 1 }], tracksideSource: { fetched: '2027-01-01' } }));
  R.w('data/routes/c-d.json', JSON.stringify({ id: 'c-d', waypoints: [[3, 4]] })); R.man(); R.commit();
  const out = path.join(R.d, 'pkg'); const m = build({ base: 'v9.8.0', out, root: R.d });
  assert.deepEqual(m.routes.sort(), ['a-b', 'c-d']); assert.equal(m.baseVersion, '9.8.0'); assert.equal(m.files.length, 3);
  assert.equal(verify(out).routes.length, 2);
  // spelmap = kopie van de basisversie
  const game = fs.mkdtempSync(path.join(os.tmpdir(), 'rd98g-')); execFileSync('git', ['--work-tree', game, 'checkout', 'v9.8.0', '--', '.'], { cwd: R.d });
  const r = apply(out, game); assert.equal(r.files, 3);
  assert.match(fs.readFileSync(path.join(game, 'data/routes/a-b.json'), 'utf8'), /milestones/); assert.ok(fs.existsSync(path.join(game, 'data/routes/c-d.json')));
  const rb = rollback(r.backup, game); assert.equal(rb.restored, 2); assert.equal(rb.removed, 1);
  assert.deepEqual(fs.readFileSync(path.join(game, 'data/routes/a-b.json')), old); assert.ok(!fs.existsSync(path.join(game, 'data/routes/c-d.json')));
  // gemanipuleerd pakket of verkeerde versie wordt geweigerd
  fs.appendFileSync(path.join(out, 'files/data/routes/c-d.json'), ' '); assert.throws(() => verify(out), /SHA-256/);
  const cd = path.join(out, 'files/data/routes/c-d.json'); fs.writeFileSync(cd, fs.readFileSync(cd, 'utf8').trimEnd()); verify(out);
  fs.writeFileSync(path.join(game, 'src/core/version.js'), "export const VERSION = '9.7.1';\n"); assert.throws(() => apply(out, game), /9\.7\.1/);
});
test('weigert als er sinds de basis ook code veranderde of het manifest verouderd is', () => {
  const R = repo(); R.w('data/routes/a-b.json', JSON.stringify({ id: 'a-b', waypoints: [[9, 9]] })); R.commit();
  assert.throws(() => build({ base: 'v9.8.0', out: path.join(R.d, 'p1'), root: R.d }), /pakketmanifest/);
  R.man(); R.w('src/main.js', '//x'); R.commit();
  assert.throws(() => build({ base: 'v9.8.0', out: path.join(R.d, 'p2'), root: R.d }), /volledige release/);
});
test('serverscript route-data-update.sh bestaat, is uitvoerbaar en wordt door activate_release geïnstalleerd', () => {
  const p = 'deploy/scripts/route-data-update.sh'; assert.ok(fs.statSync(p).mode & 0o111);
  execFileSync('bash', ['-n', p]); assert.match(fs.readFileSync('deploy/scripts/lib.sh', 'utf8'), /multiplayer\.sh route-data-update\.sh; do/);
  const s = fs.readFileSync(p, 'utf8'); for (const k of ['sha256sum -c', 'cp -al', 'activate_release "$CUR"', 'baseVersion']) assert.ok(s.includes(k), k);
  assert.ok(!/db_dump|restore\.sh|\.env"?\s*>/.test(s.replace(/^#.*$/gm, '')), 'raakt database/.env niet aan');
});
test('OSM-importworkflow draait nooit op main; volledige ZIP standaard als concept', () => {
  assert.match(fs.readFileSync('.github/workflows/osm-trackside-import.yml', 'utf8'), /branches-ignore: \[main\]/);
  const z = fs.readFileSync('.github/workflows/release-full-zip.yml', 'utf8'); assert.match(z, /draft:[\s\S]*default: true/); assert.match(z, /VIS=\(--draft\)/);
});
