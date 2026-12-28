// 10.1 Train Experience: controle op alle treinen uit data/trains.json (regressiebewaking, geen visuele beoordeling).
// Elke trein heeft een cabinetype; elk reizigersrijtuig heeft een doorloopbaar interieur (motorwagens zonder reizigers en de
// tender van de stoomloc uitgezonderd); elk reizigersrijtuig heeft deuren, behalve restauratierijtuigen en de bekende uitzondering
// FLIRT-tussenrijtuig 'flrm' (open punt in docs/TRAINS-10.1.md: deurposities nog niet tegen een referentie gecontroleerd).
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
const TR = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url), 'utf8')); const T = TR.trains; for (const t of T) t.carLengths = TR.carLengths;
const NO_PAX = new Set(['pc', 'tender']); const KNOWN_NO_DOOR = new Set(['flrm']);
test('alle treinen: cabinetype, interieur per reizigersrijtuig, deuren', async () => {
  const { carDef } = await import('../src/trains/builder.js'); const noInt = [], noDoor = [], noCab = [];
  for (const t of T) {
    if (!['ice', 'loco', 'emu', 'steam', 'tgv'].includes(t.cab)) noCab.push(t.id);
    if (t.cat === 'freight') continue;
    for (const c of new Set(t.formation || [])) { const d = carDef(c, t); assert.ok(d, t.id + ': rijtuig ' + c + ' heeft een definitie');
      if (['loco', 'wagon', 'hood', 'steam'].includes(d.kind) || NO_PAX.has(d.kind)) continue;
      if (!d.interior) noInt.push(t.id + ':' + c);
      else if (!(d.doors || []).length && !/restaurant|bistro/.test(d.interior) && !KNOWN_NO_DOOR.has(c.replace(/R$/, ''))) noDoor.push(t.id + ':' + c); }
  }
  assert.deepEqual(noCab, [], 'treinen zonder cabinetype'); assert.deepEqual(noInt, [], 'reizigersrijtuigen zonder interieur'); assert.deepEqual(noDoor, [], 'reizigersrijtuigen zonder deuren');
  assert.ok(T.length >= 190, 'aantal treinen: ' + T.length);
});
