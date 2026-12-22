// 9.8 Dynamic Events – opvolgvertraging (oorzaak doorgegeven), drukte-piek → langere halteertijd, soorten uitschakelbaar
import test from 'node:test';
import assert from 'node:assert/strict';
import { trainAhead, ownCause, attributeWait, accountWait, surgeAt } from '../src/traffic/dynamic98.js';
import { Disruptions, EVENT_KINDS } from '../src/traffic/events.js';
import { buildWorld, buildTraffic } from './simHarness.mjs';

const mk = (id, s, dir = 1, extra = {}) => ({ id, sFront: s, dir, len: 100, get rearS() { return this.sFront - this.dir * this.len; }, state: 'run', delay: 0, phys: { v: 0, powerCap: null }, ...extra });
test('oorzaak: trein vóór je in dezelfde richting, grondoorzaak wordt door de keten doorgegeven', () => {
  const A = mk('A', 5000, 1, { defectUntil: 1e9 }), B = mk('B', 4000), C = mk('C', 3000), X = mk('X', 4500, -1), far = mk('F', 20000);
  const trains = [A, B, C, X, far];
  assert.equal(trainAhead(trains, B).id, 'A'); assert.equal(trainAhead(trains, C).id, 'B'); assert.equal(trainAhead(trains, A), null, 'F ligt 15 km verder: buiten bereik');
  assert.equal(ownCause(A, 100), 'defect');
  accountWait(B, attributeWait(trains, B, 100), 2); assert.deepEqual([B.delayCause.kind, B.delayCause.by, B.delayCause.root, B.delayCause.depth], ['knockOn', 'A', 'defect', 1]);
  accountWait(C, attributeWait(trains, C, 100), 3); assert.deepEqual([C.delayCause.by, C.delayCause.root, C.delayCause.depth], ['B', 'defect', 2], 'domino: grondoorzaak van A komt bij C');
  accountWait(C, attributeWait(trains, C, 101), 3); assert.equal(C.lost.knockOn, 6);
  assert.equal(attributeWait(trains, B, 100, true).kind, 'signalFailure'); assert.equal(attributeWait([A], A, 100).kind, 'signal');
  assert.equal(ownCause(mk('Z', 0, 1, { phys: { powerCap: null } }), 0), 'traffic', 'powerCap null (na einde storing) is geen defect');
});

test('drukte-piek: factor alleen op dat station; meer instappers en langere halteertijd', () => {
  assert.equal(surgeAt({ crowdSurge: { a: 2.2 } }, 'a'), 2.2); assert.equal(surgeAt({ crowdSurge: { a: 2.2 } }, 'b'), 1); assert.equal(surgeAt(null, 'a'), 1);
  const run = (surge) => { const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 8 * 3600, { dayType: 'weekday' });
    if (surge) { w.ctx.crowdSurge = {}; for (const st of w.infra.stations) w.ctx.crowdSurge[st.id] = 2.5; }
    const seen = new Set(); for (let i = 0; i < 2400; i++) { tr.step(0.5); for (const t of tr.trains) if (t.paxFlow && !t.run.freight) seen.add(t.paxFlow); }
    const f = [...seen]; return { board: f.reduce((a, x) => a + x.board, 0), s: f.reduce((a, x) => a + x.s, 0), n: f.length }; };
  const a = run(false), b = run(true);
  assert.ok(a.n > 3 && b.n > 3, `genoeg halteringen (${a.n}/${b.n})`);
  assert.ok(b.board / b.n > 1.25 * a.board / a.n, `instappers (begrensd door capaciteit 1,5 × zitplaatsen) ${(a.board / a.n).toFixed(1)} → ${(b.board / b.n).toFixed(1)}`);
  assert.ok(b.s / b.n > a.s / a.n, `halteertijd ${(a.s / a.n).toFixed(1)} → ${(b.s / b.n).toFixed(1)} s`);
});

test('gebeurtenissen: crowding start/eindigt, uitgeschakelde soorten komen nooit, alles uit = niets', () => {
  assert.ok(EVENT_KINDS.includes('crowding'));
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 9 * 3600);
  const D = new Disruptions(tr, { seed: 5 }); D.forceStart('crowding'); const e = D.active.find(x => x.kind === 'crowding');
  assert.ok(e && e.factor >= 1.6 && e.factor <= 2.8); assert.equal(w.ctx.crowdSurge[e.station], e.factor); D.end(e); assert.equal(w.ctx.crowdSurge[e.station], undefined);
  const off = EVENT_KINDS.filter(k => k !== 'tsr'); const D2 = new Disruptions(tr, { seed: 7, rate: 3, off });
  for (let i = 0; i < 40; i++) { D2.next = 0; D2.update(1); } assert.ok(D2.log.length > 5 && D2.log.every(x => x.kind === 'tsr'), D2.log.map(x => x.kind).join());
  const D3 = new Disruptions(tr, { seed: 7, rate: 3, off: EVENT_KINDS }); for (let i = 0; i < 20; i++) { D3.next = 0; D3.update(1); } assert.equal(D3.log.length, 0);
  const D4 = new Disruptions(tr, { seed: 7, enabled: false }); for (let i = 0; i < 20; i++) { D4.next = 0; D4.update(1); } assert.equal(D4.log.length, 0, 'globale schakelaar uit');
});

test('opvolgvertraging in de echte verkeerssimulatie: wachtende treinen krijgen een oorzaak, geen SPAD', () => {
  const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 7.5 * 3600, { dayType: 'weekday' }); let spad = 0; tr.on((type) => { if (type === 'spad') spad++; });
  const D = new Disruptions(tr, { seed: 3 }); let causes = 0, knock = 0;
  for (let i = 0; i < 4800; i++) { tr.step(0.5); if (i === 200) { const c = tr.trains.filter(t => t.state === 'run' && Math.abs(t.phys.v) > 10 && !t.player); if (c[0]) { D.start({ kind: 'defect', train: c[0].id, until: tr.time + 900 }); c[0].defectUntil = tr.time + 900; } }
    for (const t of tr.trains) if (t.waitSignal > 0) { if (t.delayCause) causes++; if (t.delayCause?.kind === 'knockOn') knock++; } }
  assert.equal(spad, 0); assert.ok(causes > 0, 'wachtende treinen hebben een oorzaak'); console.log('  wachtseconden met oorzaak', causes / 2, 'waarvan opvolging', knock / 2);
});
