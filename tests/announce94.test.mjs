// 9.4 F15: stationsomroepen in de taal van het station (geen Duitse omroepen meer in Belgische stations)
import test from 'node:test'; import assert from 'node:assert/strict';
import { stationLangs, stationText, boardLabels, noteText } from '../src/gameplay/announce.js';
const S = (name, cc, lat, lon) => ({ name, cc, lat, lon });
test('Belgische taalregio’s', () => {
  assert.deepEqual(stationLangs(S('Oostende', 'BE', 51.229, 2.927)), ['nl']);
  assert.deepEqual(stationLangs(S('Brugge', 'BE', 51.197, 3.217)), ['nl']);
  assert.deepEqual(stationLangs(S('Leuven', 'BE', 50.881, 4.717)), ['nl']);
  assert.deepEqual(stationLangs(S('Landen', 'BE', 50.748, 5.08)), ['nl']);
  assert.deepEqual(stationLangs(S('Liège-Guillemins', 'BE', 50.624, 5.566)), ['fr']);
  assert.deepEqual(stationLangs(S('Namur', 'BE', 50.469, 4.863)), ['fr']);
  assert.deepEqual(stationLangs(S('La Hulpe', 'BE', 50.738, 4.497)), ['fr']);
  assert.deepEqual(stationLangs(S('Moeskroen', 'BE', 50.74, 3.228)), ['fr']);
  assert.deepEqual(stationLangs(S('Brussel-Zuid', 'BE', 50.836, 4.335)), ['fr', 'nl']);
  assert.deepEqual(stationLangs(S('Schaerbeek - Schaarbeek', 'BE', 50.878, 4.379)), ['fr', 'nl']);
  assert.deepEqual(stationLangs(S('Hergenrath', 'BE', 50.709, 6.043)), ['de']);
  assert.deepEqual(stationLangs(S('Welkenraedt', 'BE', 50.659, 5.976)), ['fr']);
});
test('andere landen', () => {
  assert.deepEqual(stationLangs(S('Hamburg Hbf', 'DE', 53.55, 10.0)), ['de']);
  assert.deepEqual(stationLangs(S('Amsterdam Centraal', 'NL', 52.37, 4.9)), ['nl']);
  assert.deepEqual(stationLangs(S('Lausanne', 'CH', 46.517, 6.629)), ['fr']);
  assert.deepEqual(stationLangs(S('Sion', 'CH', 46.227, 7.359)), ['fr']);
  assert.deepEqual(stationLangs(S('Salgesch', 'CH', 46.309, 7.579)), ['de']);
  assert.deepEqual(stationLangs(S('Bellinzona', 'CH', 46.195, 9.03)), ['it']);
  assert.deepEqual(stationLangs(S('Zürich HB', 'CH', 47.378, 8.539)), ['de']);
  assert.deepEqual(stationLangs(S('Villars-sur-Glâne', 'CH', 46.79, 7.116)), ['fr']);
});
test('omroepteksten en borden zonder Duits in Vlaanderen', () => {
  const o = S('Oostende', 'BE', 51.229, 2.927);
  const a = stationText('arriving', o, { st: 'Oostende', side: 'right' });
  assert.equal(a.length, 1); assert.equal(a[0].voice, 'nl-BE'); assert.match(a[0].text, /We naderen Oostende\. Uitstappen aan de rechterkant\./);
  assert.doesNotMatch(a[0].text, /Kürze|Ausstieg|Gleis/);
  const b = stationText('platformChange', S('Brussel-Zuid', 'BE', 50.836, 4.335), { from: 3, to: 5, train: 'IC', dest: 'Gent' });
  assert.deepEqual(b.map(x => x.voice), ['fr-BE', 'nl-BE']); assert.match(b[0].text, /voie 3/); assert.match(b[1].text, /spoor 3/);
  assert.equal(boardLabels(o).title, 'Vertrek / Departures'); assert.equal(boardLabels(o).track, 'Spoor');
  assert.equal(boardLabels(S('Brussel-Zuid', 'BE', 50.836, 4.335)).title, 'Départ / Vertrek');
  assert.equal(noteText(o, 'cancelled'), 'Afgeschaft');
  for (const k of ['arriving', 'terminus', 'next', 'welcome', 'delay', 'platformChange', 'bistro', 'ctrlAsk', 'ctrlOk']) for (const cc of ['DE', 'NL', 'FR', 'IT', 'DK', 'SE', 'PL', 'CZ', 'HU', 'ES', 'GB', 'LU', 'AT']) {
    const r = stationText(k, S('X', cc, 50, 5), { st: 'X', side: 'left', min: 5, line: 'IC', dest: 'Y', from: 1, to: 2, train: 'IC' }); assert.ok(r[0].text && !/\{\w+\}/.test(r[0].text), k + ' ' + cc); }
});
