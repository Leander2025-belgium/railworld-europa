// 10.0 Passenger Experience 3.0: zitplaatskeuze op basis van de echte samenstelling
import test from 'node:test'; import assert from 'node:assert/strict'; import fs from 'node:fs';
import { coachesOf, seatPlan, pickSeat, bestCoach, coachOfCar, guidance, RESERVATION } from '../src/gameplay/seatPlan.js';
const D = JSON.parse(fs.readFileSync(new URL('../data/trains.json', import.meta.url))); const T = Array.isArray(D) ? D : (D.trains || Object.values(D));
const by = id => T.find(t => t.id === id);

test('M7: locomotief telt niet als rijtuig, m7a is eerste klasse, zitplaatsen kloppen met het totaal', () => {
  const c = coachesOf(by('nmbs_m7')); assert.equal(c.length, 5); assert.ok(!c.some(x => /hle18/.test(x.code)));
  assert.equal(c.find(x => x.code === 'm7a').cls, 1); assert.equal(c.filter(x => x.cls === 1).length, 1);
  assert.ok(Math.abs(c.reduce((a, x) => a + x.seats, 0) - by('nmbs_m7').seats) <= c.length);
});
test('reservering alleen bij producten die dat kennen', () => {
  for (const p of ['ICE', 'EST', 'TGV', 'RJ', 'NJ']) assert.ok(RESERVATION.test(p), p);
  for (const p of ['IC', 'L', 'S', 'SPR', 'RE', 'P']) assert.ok(!RESERVATION.test(p), p);
  assert.equal(seatPlan({ id: 'IC 501', load: 0.5 }, by('nmbs_m7'), 'IC').reservation, false);
  assert.equal(seatPlan({ id: 'ICE 15', load: 0.5 }, by('ice3'), 'ICE').reservation, true);
});
test('gewone NMBS-IC: rijtuigkeuze zonder plaatsnummer of reservering', () => {
  const plan = seatPlan({ id: 'IC 515', load: 0.5 }, by('nmbs_m7'), 'IC'); const r = pickSeat(plan, 2, 2);
  assert.equal(r.reserved, false); assert.equal(r.seat, null); assert.equal(r.coach, 2);
  assert.doesNotMatch(guidance(r, 1).text, /plaats/); assert.doesNotMatch(guidance(r, 2).text, /plaats/);
});
test('plaats kiezen: klasse wordt gerespecteerd, geen dubbele plaats, vol rijtuig geweigerd, deterministisch', () => {
  const plan = seatPlan({ id: 'ICE 15', load: 0.6 }, by('ice3'), 'ICE'); const second = plan.coaches.find(c => c.cls === 2);
  const a = pickSeat(plan, second.no, 2); assert.ok(a.seat >= 11 && a.reserved); const b = pickSeat(plan, second.no, 2, [a]); assert.notEqual(a.seat, b.seat);
  assert.deepEqual(pickSeat(seatPlan({ id: 'ICE 15', load: 0.6 }, by('ice3'), 'ICE'), second.no, 2), a);
  assert.ok(pickSeat(plan, second.no, 1).error); const full = { ...plan, coaches: plan.coaches.map(c => ({ ...c, free: 0 })) }; assert.ok(pickSeat(full, second.no, 2).error);
  const m7 = seatPlan({ id: 'IC 501', load: 0.9 }, by('nmbs_m7'), 'IC'); assert.equal(bestCoach(m7, 1).code, 'm7a'); assert.notEqual(bestCoach(m7, 2).code, 'm7a');
});
test('begeleiding in de trein: rijtuignummer uit auto-index en looprichting', () => {
  const s = by('nmbs_m7'); assert.equal(coachOfCar(s, 0), 1); assert.equal(coachOfCar(s, 4), 5);
  assert.match(guidance({ coach: 4, seat: 21, reserved: false }, 2).text, /2 rijtuigen naar achteren/); assert.ok(guidance({ coach: 2, seat: 21, reserved: true }, 2).here);
});
test('UI en passagiersmodus gebruiken het stoelplan', () => {
  const ui = fs.readFileSync(new URL('../src/ui/ui.js', import.meta.url), 'utf8'), ps = fs.readFileSync(new URL('../src/gameplay/passenger.js', import.meta.url), 'utf8');
  assert.match(ui, /seatChooser\(tk\)/); assert.match(ui, /data-tr=/); assert.match(ps, /guidance\(tk\.seat, coachOfCar/);
});
