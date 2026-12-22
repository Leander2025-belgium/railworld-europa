// 9.8 Graphics: regressietests voor de Blender-treinmodellen, perroninrichting, cabinedetail, gevelvariatie en terreinmacrodetail.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import crypto from 'node:crypto';

const DOC = { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k === 'measureText' ? () => ({ width: 10 }) : /Gradient|Pattern/.test(k) ? () => ({ addColorStop() { } }) : k === 'createImageData' ? (w, h) => ({ data: new Uint8ClampedArray(w * h * 4) }) : () => { }, set: () => true }) }) };
globalThis.document ??= DOC;
const glbJson = (f) => { const b = fs.readFileSync(f); const n = b.readUInt32LE(12); return JSON.parse(b.subarray(20, 20 + n).toString('utf8')); };
const MAN = JSON.parse(fs.readFileSync('assets/trains/manifest.json', 'utf8'));
const NEW = { nmbs_m7: ['m7ctrl', 'm7'], nmbs_am08: ['dhce', 'dhcm'], ice408: ['ice3e', 'ice3m', 'ice3b'] };

test('9.8 Blender-treinmodellen: manifest, sha256, LOD-reeks en GLB-structuur zoals de bestaande pijplijn', () => {
  for (const [tid, codes] of Object.entries(NEW)) for (const code of codes) {
    const m = MAN.models.find(x => x.key === tid + ':' + code); assert.ok(m, 'manifest mist ' + tid + ':' + code); assert.equal(m.blender98, true);
    const f = 'assets/trains/' + m.file; const buf = fs.readFileSync(f); assert.equal(crypto.createHash('sha256').update(buf).digest('hex'), m.sha256, 'sha256 ' + f);
    assert.equal(m.triangles.length, 3); assert.ok(m.triangles[0] > 40000, 'LOD0 gedetailleerd'); assert.ok(m.triangles[0] > m.triangles[1] * 4 && m.triangles[1] > m.triangles[2] * 3, 'LOD-reeks daalt sterk');
    const j = glbJson(f); const names = j.nodes.map(n => n.name); for (const n of ['LOD0', 'LOD1', 'LOD2', 'WHEELSET', 'DOOR']) assert.ok(names.includes(n), n + ' in ' + f);
    const root = j.nodes[j.scenes[0].nodes[0]]; assert.equal(root.name, tid + ':' + code); const ex = root.extras; assert.equal(ex.id, tid + ':' + code); assert.equal(ex.license, 'CC0-1.0');
    assert.ok(Array.isArray(ex.windows) && ex.windows.length >= 6, 'ramen voor doorkijk/interieur'); assert.ok(ex.lods.every((l, i) => l.name === 'LOD' + i));
    const mats = j.materials.map(x => x.name); for (const n of ['paint', 'glass', 'bogie', 'wheel']) assert.ok(mats.includes(n), 'materiaal ' + n);
    if (/ctrl|e$/.test(code)) { assert.ok(ex.lights.w.length >= 2, 'koplampen'); assert.ok(Array.isArray(ex.cabEye), 'cabine-oog'); assert.ok(mats.includes('lampHead')); }
    assert.ok(j.meshes.some(me => me.primitives.some(p => p.attributes.COLOR_0 != null)), 'livrei als vertexkleur (eigen livrei blijft werken)');
  }
  const a = MAN.models.find(x => x.key === 'nmbs_m7:m7a'); assert.equal(a.aliasOf, 'nmbs_m7:m7'); assert.equal(a.sha256, MAN.models.find(x => x.key === 'nmbs_m7:m7').sha256);
});

test('9.8 perroninrichting: dicht ritme, botsvolumes, trapzone vrij', async () => {
  const { furnishPlatform } = await import('../src/stations/furnish98.js'); const { Batch } = await import('../src/rendering/geo.js');
  const blocks = []; const sv = { B: new Batch(), st: { id: 'brugge', name: 'Brugge', platLen: 320 }, block: (x0, x1, z0, z1, y0, y1, k) => blocks.push({ x0, x1, z0, z1, k }) };
  const r = furnishPlatform(sv, { id: 'p1', lat0: 4, lat1: 12 }, 0.76, { canopyLen: 176, stairX: -24, style: 'modern', cc: 'BE' });
  assert.ok(r.items >= 18, 'minstens 18 elementen op 320 m (was ~10 in 9.7.1): ' + r.items);
  assert.ok(blocks.length >= 10); assert.ok(!blocks.some(b => b.x1 > -34 && b.x0 < -14), 'trapzone (stairX ±10 m) vrij');
  const again = []; furnishPlatform({ ...sv, B: new Batch(), block: (...a) => again.push(a) }, { id: 'p1', lat0: 4, lat1: 12 }, 0.76, { canopyLen: 176, stairX: -24, style: 'modern', cc: 'BE' });
  assert.equal(again.length, blocks.length, 'deterministisch per station');
  const small = furnishPlatform({ ...sv, B: new Batch() }, { id: 'p2', lat0: 0, lat1: 2.5 }, 0.76, {}); assert.equal(small.items, 0, 'te smalle perrons blijven leeg');
});

test('9.8 cabinedetail: vlaggenschiptreinen, nachtverlichting dimt mee', async () => {
  const { CAB98_TRAINS, nightCab98 } = await import('../src/trains/cab98.js');
  for (const id of ['nmbs_m7', 'nmbs_am08', 'ice408']) assert.ok(CAB98_TRAINS.has(id));
  const m = { emissiveIntensity: 0 }, cab = { night98: [{ m, k: 1, base: 0.1 }], pool98: { intensity: 0 } };
  nightCab98(cab, 0, 1, false); assert.equal(m.emissiveIntensity, 0.1); assert.equal(cab.pool98.intensity, 0);
  nightCab98(cab, 1, 1, true); assert.ok(m.emissiveIntensity > 1); assert.ok(cab.pool98.intensity > 1);
  nightCab98(cab, 1, 0, true); assert.ok(m.emissiveIntensity < 0.5, 'dimmer');
  // paneelmateriaal: eigen kopie (geen lek naar andere cabines), nachtgloed alleen 's nachts
  const shared = { id: 'gedeeld' }, own = { emissiveIntensity: 0 }, mesh = { isMesh: true, material: shared };
  const c2 = { night98: [], panel98: own, panelShared98: shared, group: { traverse: f => f(mesh) } };
  nightCab98(c2, 0, 1, false); assert.equal(mesh.material, own); assert.equal(own.emissiveIntensity, 0); assert.equal(shared.emissiveIntensity, undefined);
  nightCab98(c2, 1, 1, false); assert.ok(own.emissiveIntensity > 0.3);
});

test('9.8 terrein: macrodetail in beide renderers (GLSL en TSL)', () => {
  const g = fs.readFileSync('src/rendering/terrainDetail.js', 'utf8'), n = fs.readFileSync('src/rendering/nodeMats.js', 'utf8');
  assert.match(g, /tdMacro\(tp, far, L0\)/); assert.match(g, /tdAlb\(L0, tp \/ 19\.0\)/);
  assert.match(n, /tdAlb\(L0, tp\.div\(19\)\)/); assert.match(n, /vnoise\(tp\.div\(380\)\)/);
});

test('9.8 gevels: winkelpuien, luiken, gordijnen en kleurspreiding', () => {
  const b = fs.readFileSync('src/world/buildings.js', 'utf8');
  for (const k of ['winkelpuien', 'luiken', 'gordijnen', 'bloembak', 'offsetHSL']) assert.ok(b.includes(k), k);
});

test('9.8 materialenbibliotheek: ballast grijs, beton en donker beton blijven gescande materialen', () => {
  const src = fs.readFileSync('src/rendering/materials.js', 'utf8'); const code = src.split('\n').map(l => l.replace(/\/\/.*$/, '')).join('\n');
  for (const k of ["ballast: ['ballast'", "concrete: ['concrete'", "concreteDark: ['concrete'", "paving: ['paving'"]) assert.ok(code.includes(k), k + ' moet buiten commentaar staan');
  assert.match(code, /ballast: \['ballast', \{ rgb: \[/);
});

test('9.8 geen code achter een regelcommentaar op 9.8-regels (waterkaart wordt gekloond en herhaald)', () => {
  const src = fs.readFileSync('src/city/cityAssets.js', 'utf8'); const line = src.split('\n').find(l => l.includes('waterNormal()'));
  const code = line.replace(/\/\*.*?\*\//g, '').replace(/\/\/.*$/, ''); assert.ok(code.includes('RepeatWrapping'), 'kloon/herhaling staat in commentaar');
});
