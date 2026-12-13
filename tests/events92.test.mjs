// 9.2 Dynamic Railway Events: nieuwe soorten, frequentie/moeilijkheid, opruimen na afloop
import test from 'node:test'; import assert from 'node:assert/strict';
import { buildWorld, buildTraffic } from './simHarness.mjs';
import { Disruptions, SEVERITY } from '../src/traffic/events.js';

const setup = (sev = 'normal') => { const w = buildWorld('oostende-brussel'); const { tr } = buildTraffic(w, 9 * 3600); const D = new Disruptions(tr, { seed: 5, severity: sev }); return { w, tr, D }; };

test('slechte adhesie: lokale zone verlaagt de adhesie en verdwijnt na afloop', () => {
  const { w, D } = setup('hard'); D.forceStart('lowAdhesion'); const e = D.active.find(x => x.kind === 'lowAdhesion'); assert.ok(e);
  const mid = (e.s0 + e.s1) / 2; assert.ok(w.ctx.adhesionAt(mid) <= SEVERITY.hard.adh * 1.11); assert.equal(w.ctx.adhesionAt(e.s1 + 50), 1);
  D.end(e); assert.equal(w.ctx.adhesionAt(mid), 1);
});

test('bovenleidingstoring: spanningsloze sectie; fysica krijgt noCatenary', () => {
  const { w, D } = setup(); D.forceStart('catenary'); const e = D.active.find(x => x.kind === 'catenary');
  assert.equal(w.ctx.noPowerAt((e.s0 + e.s1) / 2), true); assert.equal(w.ctx.noPowerAt(e.s0 - 100), false); D.end(e); assert.equal(w.ctx.noPowerAt((e.s0 + e.s1) / 2), false);
});

test('vertraging: extra halteertijd bij een AI-trein', () => {
  const { tr, D } = setup(); D.forceStart('delay'); const e = D.active.find(x => x.kind === 'delay'); assert.ok(e && e.extra >= 120 * 1);
  assert.ok(tr.byId.get(e.train).extraDwell >= e.extra);
});

test('speler-gebeurtenissen zonder speler doen niets; met speler: deurstoring en defecte tractie', () => {
  const { tr, D } = setup(); D.forceStart('doorFault'); assert.equal(D.active.some(x => x.kind === 'doorFault'), false);
  const P = tr.trains.find(t => !t.run.freight); P.player = true;
  D.forceStart('doorFault'); assert.equal(P.doorFaultUntil, Infinity); assert.ok(P.doorFaultT > 0);
  D.forceStart('playerDefect'); assert.equal(P.phys.powerCap, SEVERITY.normal.defect);
  for (const e of D.active.slice()) D.end(e); assert.equal(P.phys.powerCap, null); assert.equal(P.doorFaultUntil, 0);
});

test('moeilijkheid beïnvloedt de duur; frequentie 0 = geen willekeurige gebeurtenissen', () => {
  const a = setup('light'), b = setup('hard'); a.D.forceStart('catenary'); b.D.forceStart('catenary');
  const da = a.D.active[0].until - a.D.active[0].since, db = b.D.active[0].until - b.D.active[0].since; assert.ok(db > da * 1.2, `${da} < ${db}`);
  const { D } = setup(); D.enabled = false; for (let i = 0; i < 100; i++) D.update(60, null); assert.equal(D.active.length, 0);
});
