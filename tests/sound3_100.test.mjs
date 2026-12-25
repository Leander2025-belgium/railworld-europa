// 10.0 Sound Engine 3.0: treinspecifieke klankprofielen
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { trainSound, motorTones3, carrierHz, doorWarnSequence, TRAIN_SOUND, DOOR_WARN } from '../src/audio/soundEngine3.js';
const CAT = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url), 'utf8')).trains; const T = (id) => CAT.find(x => x.id === id);
test('alle vastgelegde treintypes bestaan in de catalogus', () => { for (const id of Object.keys(TRAIN_SOUND)) assert.ok(T(id), id); });
test('verschillende treinen klinken verschillend: Desiro ML (Siemens) ≠ ICNG (Alstom) ≠ AM80 (chopper) ≠ AM96 (GTO)', () => {
  const sig = (id) => { const p = trainSound(T(id)); return JSON.stringify(motorTones3(p, 12, 0.8, 0).map(t => Math.round(t.f))) + p.conv; };
  const s = ['nmbs_am08', 'ns_icng', 'nmbs_am80', 'nmbs_am96'].map(sig); assert.equal(new Set(s).size, 4, s.join(' | '));
  assert.equal(trainSound(T('nmbs_am80')).drive, 'chopper'); assert.equal(trainSound(T('nmbs_am08')).conv, 'siemens_igbt'); assert.equal(trainSound(T('tgv_duplex')).conv, 'alstom_igbt');
});
test('Siemens-draaggolf stijgt in trappen bij het optrekken en verdwijnt bij synchrone sturing', () => {
  const f = [0, 5, 10, 20, 35, 60].map(v => carrierHz('siemens_igbt', v)); assert.deepEqual(f.slice(0, 5), [560, 560, 740, 980, 1250]); assert.equal(f[5], null);
  const p = trainSound(T('nmbs_am08')); assert.ok(motorTones3(p, 10, 1, 0).some(t => t.kind === 'carrier')); assert.ok(!motorTones3(p, 90, 1, 0).some(t => t.kind === 'carrier'));
});
test('stilstand zonder tractie: geen omvormertoon; maximaal drie tonen (mixer)', () => {
  for (const id of ['nmbs_am08', 'ns_icng', 'nmbs_am80', 'ice4']) { const tt = motorTones3(trainSound(T(id)), 0, 0, 0); assert.ok(tt.length <= 3); assert.ok(tt.every(t => t.g === 0 || t.kind === 'gear'), id); }
});
test('deurwaarschuwing per vervoerder; hoorn per land; eigen hoorn uit de catalogus heeft voorrang', () => {
  assert.equal(trainSound(T('nmbs_m7')).door, DOOR_WARN.NMBS); assert.equal(trainSound(T('ice4')).door, DOOR_WARN.DB); assert.equal(trainSound(T('ns_virm')).door, DOOR_WARN.NS);
  const sq = doorWarnSequence(trainSound(T('tgv_duplex'))); assert.equal(sq.length, 2); assert.ok(sq[1].t > sq[0].t);
  assert.equal(doorWarnSequence(trainSound(T('nmbs_am96'))).length, DOOR_WARN.NMBS.n);
  assert.notDeepEqual(trainSound(T('ns_icng')).horn, trainSound(T('ice4')).horn); assert.deepEqual(trainSound({ id: 'x', country: 'DE', horn: [1, 2], built: 2000 }).horn, [1, 2]);
});
test('onbekende trein valt terug op Sound Engine 2.0 (bouwjaarregel) en blijft eerlijk gelabeld', () => {
  const p = trainSound({ id: 'onbekend', built: 1980, traction: 'electric' }); assert.equal(p.specific, false); assert.equal(p.drive, 'dc');
  const src = fs.readFileSync(new URL('../src/audio/soundEngine3.js', import.meta.url), 'utf8'); assert.match(src, /MODELPARAMETERS/); assert.match(src, /GEEN[\s/]+opnames/);
});
