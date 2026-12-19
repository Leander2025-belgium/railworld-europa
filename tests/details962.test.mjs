// 9.6.2 The Details Update — treinbestemmingsborden en stationsborden (zuivere inhoudsfuncties)
import test from 'node:test';
import assert from 'node:assert/strict';
import { styleFor, displayContent, displayLang, displayBrightness, scrollOff } from '../src/trains/displays.js';
import { boardStyle, boardRow, boardRows, boardWords, hm } from '../src/stations/boards.js';

const run = { id: 'IC 1234', num: 1234, product: 'IC', dest: 'Eupen', stops: [
  { station: 'ost', name: 'Oostende', arr: null, dep: 36000 }, { station: 'brg', name: 'Brugge', arr: 36900, dep: 36960 },
  { station: 'gnt', name: 'Gent-Sint-Pieters', arr: 38000, dep: 38060 }, { station: 'bru', name: 'Brussel-Zuid', arr: 40000, dep: 40100 }, { station: 'eup', name: 'Eupen', arr: 46000, dep: null }] };

test('styleFor: herkenbare stijl per land', () => {
  assert.equal(styleFor('nmbs_m7').id, 'BE'); assert.equal(styleFor('ns_virm').id, 'NL'); assert.equal(styleFor('ice3').id, 'DE');
  assert.equal(styleFor('tgv_duplex').id, 'FR'); assert.equal(styleFor('onbekend', 'FR').id, 'FR'); assert.equal(styleFor('onbekend').id, 'XX');
});
test('front: badge + bestemming, pagina via tussenstations', () => {
  const c = displayContent(run, { stopIdx: 1, state: 'run', delay: 0 }, 'front', 36500, 'nl');
  assert.equal(c.badge, 'IC 1234'); assert.deepEqual(c.lines, ['Eupen']); assert.equal(c.pages.length, 2); assert.match(c.pages[1][0], /Brugge.*Gent.*Brussel/);
});
test('side: vertraging in de lichtkrant, enkel vanaf 2 min', () => {
  assert.match(displayContent(run, { stopIdx: 1, state: 'run', delay: 300 }, 'side', 0, 'nl').scroll, /\+5/);
  assert.doesNotMatch(displayContent(run, { stopIdx: 1, state: 'run', delay: 60 }, 'side', 0, 'nl').scroll, /\+1/);
});
test('inside: volgende halte, bij stilstand huidige halte; eindpunt', () => {
  assert.match(displayContent(run, { stopIdx: 2, state: 'run', delay: 0 }, 'inside', 37000, 'nl').lines[0], /Gent/);
  assert.equal(displayContent(run, { stopIdx: 2, state: 'dwell', delay: 0 }, 'inside', 37000, 'nl').lines[0], 'Gent-Sint-Pieters');
  const end = displayContent(run, { stopIdx: 4, state: 'dwell', delay: 0 }, 'front', 46000, 'nl'); assert.ok(end.terminus); assert.equal(end.badge, null);
});
test('afgeschaft, goederen, gewijzigde bestemming, talen', () => {
  assert.equal(displayContent({ ...run, cancelled: true }, { stopIdx: 1 }, 'front', 0, 'nl').lines.length, 1);
  assert.equal(displayContent({ ...run, freight: true }, { stopIdx: 1 }, 'side', 0, 'de').badge, null);
  const ch = displayContent({ ...run, destPlanned: 'Welkenraedt' }, { stopIdx: 1, state: 'run' }, 'front', 0, 'nl'); assert.equal(ch.pages.length, 2);
  const fr = displayContent(run, { stopIdx: 1, state: 'run' }, 'inside', 0, 'fr'), de = displayContent(run, { stopIdx: 1, state: 'run' }, 'inside', 0, 'de');
  assert.notEqual(fr.lines[0], de.lines[0]);
  assert.equal(displayLang(styleFor('nmbs_m7'), { cc: 'BE', name: 'Liège-Guillemins' }) !== undefined, true);
});
test('helderheid dag/nacht en lichtkrant beweegt', () => {
  assert.ok(displayBrightness(0) > displayBrightness(1)); assert.notEqual(scrollOff(0, 400, 300), scrollOff(2, 400, 300));
});
test('stationsborden: stijl per land, gelokaliseerde vertraging (niet meer altijd Duits)', () => {
  assert.equal(boardStyle({ cc: 'NL' }).id, 'NL'); assert.equal(boardStyle({ cc: 'FR' }).id, 'FR'); assert.equal(boardStyle({ cc: 'DE' }).id, 'DE');
  const dp = { time: 36000, delay: 420, train: 'IC 1234', dest: 'Eupen', via: 'Brugge – Gent', track: 3 };
  assert.match(boardRow(dp, boardWords({ cc: 'NL' })).status, /vertraging/); assert.match(boardRow(dp, boardWords({ cc: 'FR' })).status, /retard/);
  assert.match(boardRow(dp, boardWords({ cc: 'DE' })).status, /später/); assert.equal(boardRow(dp, boardWords({ cc: 'NL' })).expected, hm(36420));
});
test('stationsborden: afgeschaft, spoorwijziging, binnenrijdend, instappen', () => {
  const w = boardWords({ cc: 'NL' }), b = { time: 36000, delay: 0, train: 'L 1', dest: 'Gent', track: 4 };
  assert.equal(boardRow({ ...b, cancelled: true }, w).tone, 'bad'); assert.match(boardRow({ ...b, changedFrom: 2 }, w).status, /→ 4/);
  assert.match(boardRow({ ...b, arriving: true }, w).status, /binnen/); assert.equal(boardRow({ ...b, boarding: true }, w).tone, 'ok');
  assert.equal(boardRows([b, b, b], w, 2).length, 2);
});

// ---- omroepbeheer (announcer.js) ----
import { Announcer, PRIO, estimateSeconds } from '../src/audio/announcer.js';
const part = (text) => [{ lang: 'nl', voice: 'nl-BE', text }];
test('omroep: nooit overlap – volgende pas na einde van de vorige', () => {
  const played = []; let done = null; const A = new Announcer({ play: (it, d) => { played.push(it.key); done = d; }, speaking: () => false }, { gap: 1 });
  A.push({ key: 'a', parts: part('Eerste omroep') }, 0); A.push({ key: 'b', parts: part('Tweede omroep') }, 0);
  A.tick(0); assert.deepEqual(played, ['a']); A.tick(0.5); assert.deepEqual(played, ['a']); // a speelt nog
  done(); A.tick(0.6); A.tick(1.0); assert.deepEqual(played, ['a']); A.tick(1.7); assert.deepEqual(played, ['a', 'b']); // pauze na a
});
test('omroep: geen herhaling binnen de afkoeltijd, wel daarna', () => {
  const A = new Announcer(null, { cooldown: 100 }); assert.equal(A.push({ key: 'x', parts: part('t') }, 0), 'queued'); assert.equal(A.push({ key: 'x', parts: part('t') }, 10), 'dup');
  A.tick(0); A.tick(estimateSeconds({ parts: part('t') }) + 1); assert.equal(A.push({ key: 'x', parts: part('t') }, 50), 'dup'); assert.equal(A.push({ key: 'x', parts: part('t') }, 150), 'queued');
});
test('omroep: veiligheid gaat voor, verlopen info wordt overgeslagen, onhoorbaar kanaal speelt niet', () => {
  const played = []; const A = new Announcer({ play: (it, d) => { played.push(it.key); d(); } }, { gap: 0, maxAge: 30, audible: (it) => it.channel !== 'cab' });
  A.push({ key: 'info', parts: part('i'), prio: PRIO.info }, 0); A.push({ key: 'veilig', parts: part('v'), prio: PRIO.safety }, 0); A.push({ key: 'cab', channel: 'cab', parts: part('c'), prio: PRIO.service }, 0);
  A.tick(0); assert.equal(played[0], 'veilig'); A.tick(100); assert.ok(!played.includes('info')); assert.ok(!played.includes('cab'));
});
test('omroepteksten: let op de opening en binnenrijdende trein in NL/FR/DE/EN', async () => {
  const { stationText } = await import('../src/gameplay/announce.js');
  const nl = stationText('mindGap', { cc: 'NL' })[0].text, fr = stationText('mindGap', { cc: 'FR' })[0].text, de = stationText('stArriving', { cc: 'DE' }, { track: 3, train: 'ICE 5', dest: 'Köln' })[0].text, en = stationText('mindGap', { cc: 'GB' })[0].text;
  assert.match(nl, /perron/); assert.match(fr, /quai/); assert.match(de, /Gleis 3.*ICE 5.*Köln/); assert.match(en, /gap/);
  const bxl = stationText('stDelay', { cc: 'BE', name: 'Brussel-Zuid - Bruxelles-Midi' }, { train: 'IC 1', dest: 'Gent', time: '10:00', min: 7 }); assert.equal(bxl.length, 2); // tweetalig Brussel
});

// ---- Door System 6.0 ----
import { doorProfile, doorStagger, doorAtPlatform, DOOR_TYPES } from '../src/trains/doors.js';
test('deuren: type en tijden per treintype', () => {
  assert.equal(doorProfile({ cat: 'freight' }).type, 'none'); assert.equal(doorProfile({ cat: 'historic' }).type, 'swing');
  assert.ok(doorProfile({ cat: 'hst' }).close > doorProfile({ cat: 'sbahn' }).close); assert.ok(doorProfile({ cat: 'regional', built: 2018, id: 'nmbs_m7' }).warn > 0);
  assert.equal(doorProfile({ cat: 'ic', built: 1995, id: 'nmbs_i11' }).type, 'slide');
  for (const k of Object.keys(DOOR_TYPES)) assert.ok(DOOR_TYPES[k].open > 0 && DOOR_TYPES[k].close > 0);
});
test('deuren: niet allemaal tegelijk, selectieve vrijgave langs het perron', () => {
  const st = new Set(); for (let c = 0; c < 4; c++) for (let d = 0; d < 4; d++) { const v = doorStagger(c, d); assert.ok(v >= 0 && v < 0.6); st.add(v.toFixed(3)); } assert.ok(st.size > 10);
  assert.ok(doorAtPlatform(150, [100, 300])); assert.ok(!doorAtPlatform(320, [100, 300])); assert.ok(doorAtPlatform(320, null));
});
test('deuren: sluitwaarschuwing vóór het sluiten, tractie vergrendeld tot dicht (simulatie)', async () => {
  const { buildWorld, buildTraffic } = await import('./simHarness.mjs');
  const W = buildWorld('oostende-brussel'); const { tr: TR } = buildTraffic(W, 8 * 3600);
  const sim = TR.trains.find(t => !t.run.freight && t.spec.cat !== 'historic'); assert.ok(sim, 'reizigerstrein');
  sim.doors = 1; sim.doorTarget = 0; const ev = []; const em = TR.emit.bind(TR); TR.emit = (k, d) => { if (d === sim) ev.push([k, +TR.time.toFixed(1), +sim.doors.toFixed(2)]); return em(k, d); };
  for (let i = 0; i < 200 && sim.doors > 0; i++) TR.stepTrain(sim, 0.1), TR.time += 0.1;
  const w = ev.find(e => e[0] === 'doorsWarn'), c = ev.find(e => e[0] === 'doorsClosed'); assert.ok(w, 'waarschuwing'); assert.ok(c && c[1] - w[1] >= sim.doorProf.warn + sim.doorProf.close - 0.3, JSON.stringify(ev));
});

import { coastDistanceKm, coastFactor, birdFactor } from '../src/audio/ambience.js';
import { eyeAdapt } from '../src/world/tunnelLight.js';
test('9.6.2 Sound 5.0: kust bij Oostende, niet in Brussel/Brugge; vogels alleen overdag en droog', () => {
  assert.ok(coastDistanceKm(51.228, 2.925) < 1.2, 'Oostende aan zee');
  assert.ok(coastDistanceKm(50.836, 4.336) > 60, 'Brussel-Zuid ver van zee');
  const st = (lat, lon) => [{ s: 1000, lat, lon }];
  assert.ok(coastFactor(st(51.228, 2.925), 1000) > 0.8);
  assert.equal(coastFactor(st(51.197, 3.217), 1000), 0, 'Brugge station: geen branding');
  assert.equal(coastFactor(st(51.228, 2.925), 9000), 0, 'ver langs het spoor');
  assert.ok(birdFactor(0, 0, 0, 0) > 0.5); assert.equal(birdFactor(1, 0, 0, 0), 0); assert.equal(birdFactor(0, 1, 0, 0), 0); assert.equal(birdFactor(0, 0, 0, 1), 0);
});
test('9.6.2 Tunnel 3.0: geleidelijke oogadaptatie zonder flits', () => {
  const o = {}; eyeAdapt(o, 0, 0.016); let a = 0; for (let i = 0; i < 30; i++) a = eyeAdapt(o, 0.9, 0.016); // 0,5 s na inrijden
  assert.ok(a > 0.05 && a < 0.5, 'nog niet volledig aangepast: ' + a);
  for (let i = 0; i < 600; i++) a = eyeAdapt(o, 0.9, 0.016); assert.ok(a > 0.85);
  for (let i = 0; i < 600; i++) { a = eyeAdapt(o, 0.1, 0.016); assert.ok(a <= 0.1 + 0.25 + 1e-9, 'nooit meer dan 0,25 boven de diepte'); }
  assert.equal(eyeAdapt({ _eye: 0 }, 1, 0.016), 1, 'teleport volgt direct');
});
