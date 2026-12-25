// 10.0 Train Experience 5.0: Blender-reizigers en interieurkit (eigen werk) – modelbestanden en integratie
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const rd = (p) => fs.readFileSync(new URL('../' + p, import.meta.url));
function glbMeshes(buf) { // GLB: header (12) + JSON-chunk
  assert.equal(buf.readUInt32LE(0), 0x46546c67, 'geen GLB'); const len = buf.readUInt32LE(12); const json = JSON.parse(buf.subarray(20, 20 + len).toString('utf8'));
  return Object.fromEntries(json.meshes.map(m => [m.name, m.primitives.map(p => ({ attrs: Object.keys(p.attributes), idx: json.accessors[p.indices]?.count || 0 }))]));
}
test('people100.glb: alle lichaamsdelen + handen, met vertexkleur', () => {
  const M = glbMeshes(rd('assets/models/people/people100.glb'));
  for (const k of ['torso', 'head', 'hair', 'leg', 'arm', 'hand', 'shoe', 'suitcase', 'backpack', 'bag']) { assert.ok(M[k], k); assert.ok(M[k][0].attrs.includes('COLOR_0'), k + ' kleur'); }
  const tris = Object.values(M).flat().reduce((a, p) => a + p.idx / 3, 0); assert.ok(tris < 6000, 'driehoeken ' + tris);
});
test('interior100.glb: stoelen per klasse (bekleding + kuip), rek, plafond, raamomlijsting', () => {
  const M = glbMeshes(rd('assets/models/interior/interior100.glb'));
  for (const k of ['reg', 'ic', 'first']) { assert.ok(M[`seat_${k}_fab`] && M[`seat_${k}_shell`], k); }
  for (const k of ['rack_metal', 'rack_glass', 'ceil_panel', 'ceil_light', 'win_frame']) assert.ok(M[k], k);
  const seatTris = (k) => (M[`seat_${k}_fab`][0].idx + M[`seat_${k}_shell`][0].idx) / 3; assert.ok(seatTris('ic') > 1000 && seatTris('ic') < 8000, 'stoel ' + seatTris('ic'));
});
test('integratie: procedurele terugval blijft, kit vervangt de doosstoelen', () => {
  const pe = rd('src/passengers/people.js').toString(), it = rd('src/trains/interior.js').toString(), m7 = rd('src/trains/interiorM7.js').toString(), kit = rd('src/trains/interiorKit.js').toString(), g = rd('src/gameplay/game.js').toString();
  assert.match(pe, /loadGLB\(/); assert.match(pe, /function partGeos\(\)/); assert.match(pe, /M\.hand\.count = 2 \* n/);
  assert.match(it, /if \(KITON\) kitSeats\.push/); assert.match(it, /else \{ B\.box\(seatM/); assert.match(m7, /if \(kitReady\(\)\) addKitSeats/);
  assert.match(kit, /typeof window === 'undefined'/); assert.match(g, /loadInteriorKit\(\)/);
});
test('blenderscripts aanwezig en reproduceerbaar (eigen werk, geen externe assets)', () => {
  for (const p of ['tools/blender/people100.py', 'tools/blender/interior100.py', 'tools/blender/cab100.py']) { const s = rd(p).toString(); assert.match(s, /eigen werk/); assert.doesNotMatch(s, /import_scene|urllib|http/); }
});
test('cab100.glb: machinistenstoel, plafondpaneel met spots, lessenaarrand; cab.js gebruikt de kit en het daglicht', () => {
  const M = glbMeshes(rd('assets/models/cab/cab100.glb'));
  for (const k of ['cab_seat_fab', 'cab_seat_shell', 'cab_ceil', 'cab_ceil_light', 'cab_edge']) assert.ok(M[k], k);
  const cab = rd('src/trains/cab.js').toString(), k = rd('src/trains/cab100.js').toString();
  assert.match(cab, /buildCab100\(this/); assert.match(cab, /nightCab100\(this, dark/);
  assert.match(k, /multiplyScalar\(e\.k \* day\)/, 'terugkaatsing schaalt met daglicht'); assert.match(k, /typeof window === 'undefined'/);
});
