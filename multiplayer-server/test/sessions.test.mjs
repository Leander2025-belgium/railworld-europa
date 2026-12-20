import test from 'node:test'; import assert from 'node:assert/strict';
import { Hub, LIMITS } from '../src/sessions.mjs';
const mk = () => { let t = 1e6; const H = new Hub({ now: () => t, trains: new Map([['nmbs_m7', { vmax: 160 }]]) }); return { H, adv: (ms) => { t += ms; } }; };
const cfg = { route: 'oostende-brussel', trainId: 'nmbs_m7', from: 'oostende', time: 8 * 3600 };
const setup = () => { const { H, adv } = mk(); const a = H.create('Anna', cfg); const S = a.session, A = a.player; const B = H.join(S.code, 'Bert').player; return { H, adv, S, A, B }; };
const msg = (acts) => acts.map(a => a.msg).filter(Boolean);
test('sessie aanmaken, deelnemen, rollen, lobby, starten', () => {
  const { H, S, A, B } = setup(); assert.match(S.code, /^[A-Z2-9]{6}$/); assert.equal(A.role, 'driver'); assert.equal(B.role, 'conductor'); assert.equal(S.host, A.id);
  assert.equal(H.join(S.code, 'anna').ok, false, 'dubbele naam'); assert.equal(H.join('XXXXXX', 'Z').ok, false);
  assert.equal(msg(H.handle(S, B, { t: 'role', role: 'driver' }))[0].code, 'role', 'machinist al bezet');
  assert.equal(msg(H.handle(S, B, { t: 'start' }))[0].code, 'host'); assert.equal(msg(H.handle(S, A, { t: 'start' }))[0].code, 'ready');
  H.handle(S, B, { t: 'ready', ready: true }); const st = msg(H.handle(S, A, { t: 'start' }))[0]; assert.equal(st.t, 'started'); assert.equal(st.cfg.seed, S.cfg.seed); assert.equal(S.status, 'running');
  assert.equal(msg(H.handle(S, B, { t: 'role', role: 'passenger' }))[0].code, 'state', 'geen rolwissel tijdens het spel');
});
test('maximaal 8 spelers, minstens 2 om te starten', () => { const { H } = mk(); const { session: S, player: A } = H.create('H', cfg); assert.equal(msg(H.handle(S, A, { t: 'start' }))[0].code, 'players');
  for (let i = 0; i < 7; i++) assert.ok(H.join(S.code, 'P' + i).ok); assert.equal(H.join(S.code, 'P9').code, 'full'); });
test('servergestuurde validatie: trein, deuren, vertreksein, rijwegen, posities', () => {
  const { H, adv, S, A, B } = setup(); const C = H.join(S.code, 'Cleo').player; H.handle(S, C, { t: 'role', role: 'dispatcher' }); H.handle(S, B, { t: 'ready', ready: true }); H.handle(S, C, { t: 'ready', ready: true }); H.handle(S, A, { t: 'start' });
  assert.equal(msg(H.handle(S, B, { t: 'train', s: 100, v: 0 }))[0].code, 'role', 'conducteur mag de trein niet sturen');
  assert.equal(msg(H.handle(S, A, { t: 'train', s: 100, v: 0 }))[0].t, 'train'); adv(1000);
  assert.equal(msg(H.handle(S, A, { t: 'train', s: 2000, v: 10 }))[0].code, 'train', 'sprong van 1900 m in 1 s geweigerd'); assert.equal(S.train.s, 100);
  assert.equal(msg(H.handle(S, A, { t: 'train', s: 108, v: 60 }))[0].code, 'train', '216 km/u boven vmax M7 (160)');
  assert.equal(msg(H.handle(S, A, { t: 'train', s: 108, v: 8 }))[0].t, 'train');
  assert.equal(msg(H.handle(S, B, { t: 'doors', open: true }))[0].code, 'doors', 'niet openen tijdens het rijden'); adv(1000); H.handle(S, A, { t: 'train', s: 110, v: 0 });
  assert.equal(msg(H.handle(S, C, { t: 'doors', open: true }))[0].code, 'role'); assert.equal(msg(H.handle(S, B, { t: 'doors', open: true }))[0].open, true);
  assert.equal(msg(H.handle(S, B, { t: 'depart' }))[0].code, 'doors', 'eerst deuren dicht'); H.handle(S, B, { t: 'doors', open: false }); assert.equal(msg(H.handle(S, B, { t: 'depart' }))[0].t, 'depart');
  assert.equal(msg(H.handle(S, A, { t: 'depart' }))[0].code, 'role');
  assert.equal(msg(H.handle(S, B, { t: 'route', kind: 'entry', from: 'S1', to: 'S2', train: 'IC 1' }))[0].code, 'role'); assert.equal(msg(H.handle(S, C, { t: 'route', kind: 'entry', from: 'S1', to: 'S2', train: 'IC 1' }))[0].t, 'route');
  H.handle(S, B, { t: 'pos', x: 0, y: 0, z: 0, yaw: 0, space: 'city' }); adv(1000); assert.equal(msg(H.handle(S, B, { t: 'pos', x: 500, y: 0, z: 0, yaw: 0, space: 'city' }))[0].code, 'pos', '500 m/s te voet');
  assert.equal(msg(H.handle(S, B, { t: 'pos', x: 10, y: 0, z: 0, yaw: 0, space: 'city' }))[0].t, 'pos');
  assert.equal(msg(H.handle(S, B, { t: 'pos', x: 900, y: 0, z: 0, yaw: 0, space: 'city', jump: true }))[0].t, 'pos', 'herstel/teleport mag 1×/10 s'); assert.equal(msg(H.handle(S, B, { t: 'pos', x: 5, y: 0, z: 0, yaw: 0, space: 'city', jump: true }))[0].code, 'pos');
  assert.equal(msg(H.handle(S, A, { t: 'pos', x: NaN, y: 0, z: 0, yaw: 0 }))[0].code, 'pos');
});
test('chat: opgeschoond, begrensd, gelimiteerd; misbruik → verbinding sluiten', () => {
  const { H, S, A } = setup(); const c = msg(H.handle(S, A, { t: 'chat', text: '<b>hallo</b>\u0007' + 'x'.repeat(500) }))[0]; assert.equal(c.text.length, LIMITS.chat); assert.ok(!/[<>\u0007]/.test(c.text));
  for (let i = 0; i < 4; i++) H.handle(S, A, { t: 'chat', text: 'a' }); assert.equal(msg(H.handle(S, A, { t: 'chat', text: 'b' }))[0].code, 'rate');
  let closed = false; for (let i = 0; i < 80 && !closed; i++) closed = H.handle(S, A, { t: 'x' }).some(a => a.close === A.id); assert.ok(closed, 'na herhaald misbruik wordt de verbinding gesloten');
});
test('opnieuw verbinden met token binnen de wachttijd; daarna plaats vrij; lege sessie wordt opgeruimd', () => {
  const { H, adv, S, A, B } = setup(); H.disconnect(S, B); assert.equal(H.resume(S.code, 'fout').ok, false); const r = H.resume(S.code, B.token); assert.ok(r.ok && r.player === B && B.online && B.role === 'conductor');
  H.disconnect(S, B); adv(LIMITS.grace + 1000); H.sweep(); assert.ok(!S.players.has(B.id)); H.disconnect(S, A); adv(LIMITS.idle + LIMITS.grace + 1000); H.sweep(); assert.ok(!H.sessions.has(S.code));
});
test('klok en weer zijn van de server', () => { const { H, adv, S, A, B } = setup(); H.handle(S, B, { t: 'ready', ready: true }); H.handle(S, A, { t: 'start' }); adv(60000); assert.equal(H.gameTime(S), 8 * 3600 + 60);
  assert.equal(msg(H.handle(S, B, { t: 'weather', weather: 'snow' }))[0].code, 'host'); assert.equal(msg(H.handle(S, A, { t: 'weather', weather: 'snow' }))[0].weather, 'snow'); assert.equal(msg(H.handle(S, A, { t: 'weather', weather: 'lava' }))[0].code, 'weather'); });
