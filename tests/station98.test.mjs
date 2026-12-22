// 9.8 Station Experience 2.0 – klokken, verwachte tijden, doorrijdende treinen, omroepplanning en lokale talen (headless)
import test from 'node:test';
import assert from 'node:assert/strict';
import { clockAngles, clockStyle, drawClock, expectedDeparture, syncDeparture, passingTrains, planStationAnnouncements } from '../src/stations/experience98.js';
import { stationText } from '../src/gameplay/announce.js';
import { Announcer, PRIO } from '../src/audio/announcer.js';
import { buildWorld, buildTraffic } from './simHarness.mjs';

const hms = (h, m, s) => h * 3600 + m * 60 + s;
test('klok: nevenklok (minuut verspringt) en Zwitserse stop-to-go-secondewijzer', () => {
  const a = clockAngles(hms(10, 8, 30)); assert.equal(a.m, 48); assert.equal(a.s, 180); assert.ok(Math.abs(a.h - (10 + 8 / 60) * 30 % 360) < 1e-9);
  assert.equal(clockAngles(hms(10, 8, 59.9)).m, 48, 'minutenwijzer staat stil binnen de minuut'); assert.equal(clockAngles(hms(10, 9, 0)).m, 54, 'en verspringt op de minuut');
  assert.equal(clockAngles(hms(23, 59, 59)).h, (11 + 59 / 60) * 30); assert.equal(clockAngles(hms(24, 0, 0)).h, 0);
  assert.equal(clockAngles(hms(10, 0, 29.25), 'sbb').s, 180, 'SBB: rond in 58,5 s'); assert.equal(clockAngles(hms(10, 0, 59), 'sbb').s, 0, 'SBB: wacht bovenaan'); assert.equal(clockAngles(hms(10, 0, 58.5), 'sbb').s, 0);
  assert.equal(clockStyle('CH'), 'sbb'); assert.equal(clockStyle('BE'), 'slave');
  // tekenen: de wijzers worden met de juiste hoeken geroteerd (opgenomen context)
  const rot = []; const g = new Proxy({}, { get: (t, k) => k === 'rotate' ? r => rot.push(+(r * 180 / Math.PI).toFixed(6)) : (k in t ? t[k] : () => {}), set: (t, k, v) => (t[k] = v, true) });
  drawClock(g, 128, clockAngles(hms(10, 8, 30)), 'slave'); const hands = rot.slice(60); assert.deepEqual(hands.map(x => Math.round(x)), [304, 48, 180]);
});

test('klok in de game: gedeelde textuur wordt elke speltijdseconde hertekend, stijl volgt het land', async () => {
  const calls = { n: 0 };
  globalThis.document ??= { createElement: () => ({ width: 0, height: 0, getContext: () => new Proxy({}, { get: (t, k) => k in t ? t[k] : () => { calls.n++; }, set: (t, k, v) => (t[k] = v, true) }) }) };
  const { clockMat, tickClocks, clockState } = await import('../src/stations/oostende40.js');
  const m = clockMat(); assert.ok(m.map); const v0 = m.map.version;
  assert.equal(tickClocks(hms(8, 0, 0), 'BE'), true); assert.equal(tickClocks(hms(8, 0, 0.5), 'BE'), false, 'zelfde seconde: niet opnieuw');
  assert.equal(tickClocks(hms(8, 0, 1), 'BE'), true); assert.ok(m.map.version > v0, 'textuur gemarkeerd voor upload');
  tickClocks(hms(8, 0, 1), 'CH'); assert.equal(clockState().style, 'sbb');
});

test('verwachte vertrektijd: nooit in het verleden, niet vóór het einde van de halte, afgeschaft = geen tijd', () => {
  const dp = { time: 1000, delay: 0, boarding: true };
  assert.equal(expectedDeparture(dp, 900, { state: 'dwell', dwellUntil: 1060 }), 1060, 'trein staat langer aan het perron');
  assert.equal(expectedDeparture({ time: 1000, delay: 120 }, 900), 1120);
  assert.equal(expectedDeparture({ time: 1000, delay: 0 }, 1200), 1200, 'geplande tijd voorbij, nog niet vertrokken');
  assert.equal(expectedDeparture({ time: 1000, delay: 0, cancelled: true }, 900), null);
  assert.equal(syncDeparture({ time: 1000, delay: 0 }, 1300).delay, 300);
});

test('omroepplanning: binnenrijdend (veiligheid), vertraging per 5 min, afgeschaft, vertrek, doorrijdende trein', () => {
  const now = 36000;
  const deps = [{ trainId: 'A', time: now + 120, delay: 0, arriving: true }, { trainId: 'B', time: now + 300, delay: 600 }, { trainId: 'C', time: now + 600, delay: 0, cancelled: true },
    { trainId: 'D', time: now + 100, delay: 0, boarding: true }, { trainId: 'E', time: now + 3000, delay: 900 }];
  const plan = planStationAnnouncements({ deps, now, passing: [{ trainId: 'F', eta: 50, track: '3' }, { trainId: 'G', eta: 200 }], stId: 'X' });
  const by = Object.fromEntries(plan.map(p => [p.d.trainId, p]));
  assert.equal(by.A.kind, 'stArriving'); assert.equal(by.A.prio, PRIO.safety);
  assert.equal(by.B.kind, 'stDelay'); assert.match(by.B.key, /^dl2\|/);
  assert.equal(by.C.kind, 'stCancelled'); assert.equal(by.D.kind, 'stDepart'); assert.ok(!by.E, 'vertraging pas omroepen binnen 15 min');
  assert.equal(by.F.kind, 'stPassingTrack'); assert.equal(by.F.prio, PRIO.safety); assert.ok(!by.G, 'nog te ver weg');
  // de omroepwachtrij speelt veiligheid eerst en dubbels niet
  const A = new Announcer(null, { gap: 0 }); for (const p of plan) A.push({ parts: [{ text: p.kind + p.d.trainId }], key: p.key, prio: p.prio, maxAge: p.maxAge }, now);
  for (const p of plan) assert.equal(A.push({ parts: [{ text: 'x' }], key: p.key, prio: p.prio }, now + 5), 'dup');
  const first = A.tick(now); assert.equal(first.prio, PRIO.safety);
});

test('lokale taal: Brussel tweetalig FR+NL, Vlaanderen NL, Wallonië FR, Duitsland DE; doorrijomroep met spoor', () => {
  const bxl = { name: 'Bruxelles-Central - Brussel-Centraal', cc: 'BE', lat: 50.845, lon: 4.357 }, ost = { name: 'Oostende', cc: 'BE', lat: 51.228, lon: 2.925 }, nam = { name: 'Namur', cc: 'BE', lat: 50.468, lon: 4.862 }, ac = { name: 'Aachen Hbf', cc: 'DE', lat: 50.768, lon: 6.091 };
  assert.deepEqual(stationText('stPassingTrack', bxl, { track: 3 }).map(p => p.lang), ['fr', 'nl']);
  assert.match(stationText('stPassingTrack', bxl, { track: 3 })[0].text, /voie 3/i);
  assert.match(stationText('stPassing', ost)[0].text, /rijdt door/); assert.equal(stationText('stPassing', ost)[0].voice, 'nl-BE');
  assert.match(stationText('stPassing', nam)[0].text, /sans arrêt/); assert.match(stationText('stPassingTrack', ac, { track: 2 })[0].text, /Gleis 2/);
  assert.match(stationText('stDelay', ost, { train: 'IC 1234', dest: 'Eupen', time: '10:12', min: 10 })[0].text, /10 minuten vertraging/);
});

test('echte route: doorrijdende treinen herkend (stoppen daar niet), verwachte tijden van stilstaande treinen kloppen', () => {
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 7 * 3600, { dayType: 'weekday' });
  const stations = w.ctx.infra.stations.filter(s => s.passenger !== false); let found = 0, checked = 0;
  for (let i = 0; i < 7200; i++) { tr.step(0.5); if (i % 60) continue;
    for (const st of stations) for (const p of passingTrains(tr.trains, st)) { found++; const t = tr.byId.get(p.trainId); assert.ok(!t.run.stops.slice(t.stopIdx).some(x => x.station === st.id), 'stopt niet'); assert.ok(p.dist >= 0 && p.dist <= 2500 && p.eta > 0); }
    for (const t of tr.trains) if (t.state === 'dwell' && t.run.stops[t.stopIdx]?.dep != null) { checked++; const e = expectedDeparture({ time: t.run.stops[t.stopIdx].dep, delay: t.delay, boarding: true }, tr.time, t); assert.ok(e >= tr.time && e >= (t.dwellUntil ?? 0)); }
  }
  assert.ok(found > 0 && checked > 10, JSON.stringify({ found, checked }));
});

test('regressie 9.8: Game.start genereert de dienstregeling (geen code achter een commentaar op dezelfde regel)', async () => {
  const fs = await import('node:fs'); const src = fs.readFileSync(new URL('../src/gameplay/game.js', import.meta.url), 'utf8');
  const line = src.split('\n').find(l => l.includes('this.runs = generateTimetable(')); assert.ok(line, 'aanroep aanwezig');
  const i = line.indexOf('//'); assert.ok(i < 0 || i > line.indexOf('this.runs = generateTimetable('), 'niet uitgecommentarieerd');
});
