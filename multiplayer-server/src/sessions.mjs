// RailWorld 9.7 Multiplayer Alpha – autoritatieve sessielogica (zonder sockets, volledig testbaar).
// De server is de bron van waarheid voor: sessie/lobby, rollen, speltijd (klok), weer, de toestand van de sessietrein
// (positie, snelheid, deuren), deur- en vertrekacties, rijwegen van de treindienstleider en chat.
// De AI-dienstregeling is deterministisch per seed; de server verdeelt de seed zodat iedereen dezelfde dienstregeling heeft.
import crypto from 'node:crypto';
export const ROLES = ['driver', 'conductor', 'passenger', 'dispatcher'];
export const ROLE_MAX = { driver: 1, dispatcher: 1, conductor: 2, passenger: 8 };
export const WEATHERS = ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunder', 'fog', 'snow', 'freezingRain', 'storm'];
export const SEASONS = ['spring', 'summer', 'autumn', 'winter'];
export const LIMITS = { players: 8, minPlayers: 2, name: 24, chat: 300, grace: 120000, idle: 30 * 60000, walk: 15, rideMax: 100, trainVmax: 100, jumpEvery: 10000 };
const CODE_ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, n);
const idOk = (s) => typeof s === 'string' && /^[\w.-]{1,60}$/.test(s);
const fin = (...v) => v.every(x => typeof x === 'number' && Number.isFinite(x));
export class Rate { constructor(perSec, burst) { this.r = perSec; this.b = burst; this.tok = burst; this.t = 0; } take(now) { if (this.t) this.tok = Math.min(this.b, this.tok + (now - this.t) / 1000 * this.r); this.t = now; if (this.tok < 1) return false; this.tok -= 1; return true; } }
export class Hub {
  constructor(opts = {}) { this.sessions = new Map(); this.now = opts.now || (() => Date.now()); this.maxSessions = opts.maxSessions || 50; this.trains = opts.trains || null; this.log = opts.log || (() => {}); }
  code() { for (let k = 0; k < 50; k++) { const b = crypto.randomBytes(6); const c = [...b].map(x => CODE_ABC[x % CODE_ABC.length]).join(''); if (!this.sessions.has(c)) return c; } throw new Error('geen vrije code'); }
  // ---- sessie aanmaken / deelnemen / hervatten → { ok, player, session } of { ok:false, code, msg }
  create(name, o = {}) {
    if (this.sessions.size >= this.maxSessions) return err('full', 'Maximum aantal sessies bereikt');
    const nm = clean(name, LIMITS.name); if (!nm) return err('name', 'Naam ontbreekt');
    if (!idOk(o.route) || !idOk(o.trainId) || !idOk(o.from)) return err('cfg', 'Route, trein en vertrekstation zijn verplicht');
    const vmaxKmh = this.trains?.get(o.trainId)?.vmax; if (this.trains && !vmaxKmh) return err('cfg', 'Onbekende trein');
    const S = { code: this.code(), status: 'lobby', created: this.now(), emptySince: null, seq: 0,
      cfg: { route: o.route, trainId: o.trainId, from: o.from, to: idOk(o.to) ? o.to : null, dir: o.dir === -1 ? -1 : 1, time: clampInt(o.time, 0, 86399, 8 * 3600), season: SEASONS.includes(o.season) ? o.season : 'summer', weather: WEATHERS.includes(o.weather) ? o.weather : 'clear', seed: 1 + crypto.randomInt(1e6), dayType: ['weekday', 'saturday', 'sunday'].includes(o.dayType) ? o.dayType : 'weekday' },
      vmax: vmaxKmh ? vmaxKmh / 3.6 * 1.08 + 2 : LIMITS.trainVmax, players: new Map(), host: null, clock: null, train: null, chat: [], routes: [] };
    this.sessions.set(S.code, S); const P = this.addPlayer(S, nm); S.host = P.id; P.role = 'driver'; this.log('create', S.code); return { ok: true, player: P, session: S };
  }
  join(code, name) { const S = this.sessions.get(String(code || '').toUpperCase()); if (!S) return err('nosession', 'Sessie niet gevonden');
    const nm = clean(name, LIMITS.name); if (!nm) return err('name', 'Naam ontbreekt'); if (S.players.size >= LIMITS.players) return err('full', 'Sessie is vol (max. 8 spelers)');
    if ([...S.players.values()].some(p => p.name.toLowerCase() === nm.toLowerCase())) return err('name', 'Naam al in gebruik in deze sessie');
    const P = this.addPlayer(S, nm); P.role = S.status === 'lobby' ? this.freeRole(S) : 'passenger'; return { ok: true, player: P, session: S }; }
  resume(code, token) { const S = this.sessions.get(String(code || '').toUpperCase()); if (!S || typeof token !== 'string') return err('nosession', 'Sessie niet gevonden');
    const P = [...S.players.values()].find(p => p.token.length === token.length && crypto.timingSafeEqual(Buffer.from(p.token), Buffer.from(token))); if (!P) return err('token', 'Ongeldige hervattingssleutel');
    P.online = true; P.leftAt = null; S.emptySince = null; return { ok: true, player: P, session: S }; }
  addPlayer(S, name) { const P = { id: 'p' + (++S.seq), name, token: crypto.randomBytes(24).toString('base64url'), role: 'passenger', ready: false, online: true, leftAt: null, pos: null, posAt: 0, jumpAt: 0, strikes: 0, rate: new Rate(30, 60), chatRate: new Rate(1, 5) }; S.players.set(P.id, P); S.emptySince = null; return P; }
  freeRole(S) { for (const r of ['conductor', 'dispatcher', 'passenger']) if (this.count(S, r) < ROLE_MAX[r]) return r; return 'passenger'; }
  count(S, role, except) { let n = 0; for (const p of S.players.values()) if (p.role === role && p !== except) n++; return n; }
  // ---- verbinding weg: plaats blijft LIMITS.grace bewaard (opnieuw verbinden met token)
  disconnect(S, P) { P.online = false; P.leftAt = this.now(); if (![...S.players.values()].some(p => p.online)) S.emptySince = this.now(); }
  sweep() { const t = this.now(), out = [];
    for (const S of this.sessions.values()) { for (const P of [...S.players.values()]) if (!P.online && t - P.leftAt > LIMITS.grace) { S.players.delete(P.id); out.push({ S, left: P }); if (S.host === P.id) S.host = [...S.players.values()].find(p => p.online)?.id || [...S.players.keys()][0] || null; }
      if ((!S.players.size) || (S.emptySince && t - S.emptySince > LIMITS.idle)) { this.sessions.delete(S.code); out.push({ S, closed: true }); } }
    return out; }
  gameTime(S) { if (!S.clock) return S.cfg.time; return S.clock.g0 + (this.now() - S.clock.t0) / 1000; }
  // ---- berichten van een speler; geeft acties terug: [{ to:'all'|'others'|'me'|id, msg }]
  handle(S, P, m) {
    const t = this.now(); if (!m || typeof m !== 'object' || typeof m.t !== 'string') return this.strike(P, 'bad', 'Ongeldig bericht');
    if (!P.rate.take(t)) return this.strike(P, 'rate', 'Te veel berichten');
    const me = (msg) => [{ to: 'me', msg }], all = (msg) => [{ to: 'all', msg }], others = (msg) => [{ to: 'others', msg }], no = (code, msg) => me({ t: 'err', code, msg });
    const host = S.host === P.id, lobby = S.status === 'lobby';
    switch (m.t) {
      case 'role': { if (!lobby) return no('state', 'Rollen kiezen kan alleen in de lobby'); if (!ROLES.includes(m.role)) return no('role', 'Onbekende rol');
        if (this.count(S, m.role, P) >= ROLE_MAX[m.role]) return no('role', 'Deze rol is al bezet'); P.role = m.role; P.ready = false; return all(this.lobbyMsg(S)); }
      case 'ready': P.ready = !!m.ready; return all(this.lobbyMsg(S));
      case 'start': { if (!host) return no('host', 'Alleen de gastheer kan starten'); if (!lobby) return no('state', 'Al gestart');
        const on = [...S.players.values()].filter(p => p.online); if (on.length < LIMITS.minPlayers) return no('players', 'Minstens 2 spelers nodig');
        if (on.some(p => !p.ready && p.id !== S.host)) return no('ready', 'Nog niet iedereen is klaar'); if (this.count(S, 'driver') !== 1) return no('role', 'Er moet precies één machinist zijn');
        S.status = 'running'; S.clock = { g0: S.cfg.time, t0: t }; S.train = { s: null, v: 0, dir: S.cfg.dir, doors: 0, at: t, departOk: false }; return all({ t: 'started', cfg: S.cfg, clock: this.gameTime(S), players: this.players(S) }); }
      case 'kick': { if (!host) return no('host', 'Alleen de gastheer'); const Q = S.players.get(m.id); if (!Q || Q === P) return no('kick', 'Onbekende speler'); S.players.delete(Q.id); return [{ to: Q.id, msg: { t: 'kicked' }, close: Q.id }, ...all(this.lobbyMsg(S))]; }
      case 'chat': { if (!P.chatRate.take(t)) return no('rate', 'Even wachten met chatten'); const text = clean(m.text, LIMITS.chat); if (!text) return []; const c = { t: 'chat', id: P.id, name: P.name, text, at: this.gameTime(S) }; S.chat.push(c); if (S.chat.length > 50) S.chat.shift(); return all(c); }
      case 'weather': { if (!host) return no('host', 'Alleen de gastheer kan het weer wijzigen'); if (!WEATHERS.includes(m.weather)) return no('weather', 'Onbekend weer'); S.cfg.weather = m.weather; return all({ t: 'weather', weather: m.weather }); }
    }
    if (S.status !== 'running') return no('state', 'Sessie nog niet gestart');
    switch (m.t) {
      case 'pos': { if (!fin(m.x, m.y, m.z, m.yaw)) return no('pos', 'Ongeldige positie'); const sp = clean(m.space, 12) || 'world';
        if (P.pos && !m.jump) { const dt = Math.max(0.05, (t - P.posAt) / 1000), d = Math.hypot(m.x - P.pos.x, m.z - P.pos.z), cap = (sp === 'train' || P.pos.space === 'train' ? LIMITS.rideMax : LIMITS.walk) * dt + 3;
          if (d > cap && sp === P.pos.space) return this.strike(P, 'pos', 'Onmogelijke verplaatsing geweigerd', true); }
        if (m.jump) { if (t - P.jumpAt < LIMITS.jumpEvery) return no('pos', 'Te snel opnieuw verplaatst'); P.jumpAt = t; }
        P.pos = { x: m.x, y: m.y, z: m.z, yaw: m.yaw, space: sp }; P.posAt = t; return others({ t: 'pos', id: P.id, ...P.pos }); }
      case 'train': { if (P.role !== 'driver') return no('role', 'Alleen de machinist stuurt de trein'); if (!fin(m.s, m.v) || Math.abs(m.v) > S.vmax) return this.strike(P, 'train', 'Ongeldige treintoestand', true);
        const T = S.train, dt = Math.max(0.05, (t - T.at) / 1000); if (T.s != null && Math.abs(m.s - T.s) > Math.max(Math.abs(m.v), Math.abs(T.v)) * dt + 30) return this.strike(P, 'train', 'Onmogelijke treinsprong geweigerd', true);
        T.s = m.s; T.v = m.v; T.at = t; if (Math.abs(m.v) > 0.3 && T.doors > 0) { T.doors = 0; } return others({ t: 'train', s: T.s, v: T.v, dir: T.dir, doors: T.doors, g: this.gameTime(S) }); }
      case 'doors': { if (P.role !== 'driver' && P.role !== 'conductor') return no('role', 'Alleen machinist of conducteur bedient de deuren'); const T = S.train; if (m.open && Math.abs(T.v) > 0.3) return no('doors', 'Deuren openen kan alleen bij stilstand');
        T.doors = m.open ? 1 : 0; if (!m.open) T.departOk = false; return all({ t: 'doors', open: !!m.open, by: P.id }); }
      case 'depart': { if (P.role !== 'conductor') return no('role', 'Alleen de conducteur geeft het vertreksein'); if (S.train.doors) return no('doors', 'Eerst de deuren sluiten'); if (Math.abs(S.train.v) > 0.3) return no('depart', 'Trein rijdt al'); S.train.departOk = true; return all({ t: 'depart', by: P.id }); }
      case 'route': { if (P.role !== 'dispatcher') return no('role', 'Alleen de treindienstleider zet rijwegen'); if (!idOk(m.from) || !idOk(m.to) || !clean(m.train, 30)) return no('route', 'Ongeldige rijweg'); if (!['entry', 'exit'].includes(m.kind)) return no('route', 'Ongeldige rijweg'); const r = { kind: m.kind, from: m.from, to: m.to, train: clean(m.train, 30), by: P.id, at: this.gameTime(S) }; S.routes.push(r); if (S.routes.length > 200) S.routes.shift(); return all({ t: 'route', ...r }); }
      case 'clock': return me({ t: 'clock', g: this.gameTime(S) });
    }
    return no('type', 'Onbekend berichttype');
  }
  strike(P, code, msg, soft = false) { P.strikes += soft ? 0.5 : 1; const out = [{ to: 'me', msg: { t: 'err', code, msg } }]; if (P.strikes >= 10) out.push({ close: P.id, reason: 'misbruik' }); return out; }
  players(S) { return [...S.players.values()].map(p => ({ id: p.id, name: p.name, role: p.role, ready: p.ready, online: p.online, host: S.host === p.id })); }
  lobbyMsg(S) { return { t: 'lobby', code: S.code, status: S.status, cfg: S.cfg, players: this.players(S) }; }
  welcome(S, P) { return { ...this.lobbyMsg(S), t: 'welcome', you: { id: P.id, token: P.token }, clock: S.status === 'running' ? this.gameTime(S) : null, train: S.train, chat: S.chat.slice(-20), routes: S.routes.slice(-30) }; }
}
const err = (code, msg) => ({ ok: false, code, msg });
const clampInt = (v, lo, hi, d) => { const n = Math.round(+v); return Number.isFinite(n) ? Math.max(lo, Math.min(hi, n)) : d; };
