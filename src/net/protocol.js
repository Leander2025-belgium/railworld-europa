// Multiplayer-voorbereiding (nog geen netwerkverbinding in het spel): compacte snapshots en deltas van de gedeelde
// wereldtoestand (treinen, seinen, wissels/rijwegen, dienstregelingafwijkingen, spelers) + een lokale loopback-transport.
// Een toekomstige server kan deze berichten 1-op-1 doorsturen; de simulatie is deterministisch per seed.
export const MSG = { SNAPSHOT: 'snap', DELTA: 'delta', INPUT: 'input', ROLE: 'role' };
export const ROLES = ['driver', 'conductor', 'passenger', 'dispatcher'];
export function worldSnapshot(game) {
  const tr = game.traffic; return { t: tr.time, trains: tr.trains.map(x => [x.id, +x.sFront.toFixed(2), +x.phys.v.toFixed(3), x.dir, x.doors, x.state, Math.round(x.delay)]), routes: tr.ilk.snapshot().routes, signals: game.infra.signals.filter(s => s.failed || s.hold || s.zs1).map(s => [s.id, s.failed, s.hold, s.zs1]), players: [game.player?.snapshot?.() || null], weather: game.weather?.snapshot() };
}
export function diff(prev, cur) { if (!prev) return { full: cur }; const ch = {}; const pm = new Map(prev.trains.map(x => [x[0], x])); ch.trains = cur.trains.filter(x => { const p = pm.get(x[0]); return !p || p.some((v, i) => v !== x[i]); }); ch.gone = prev.trains.filter(x => !cur.trains.some(y => y[0] === x[0])).map(x => x[0]); ch.t = cur.t; return ch; }
export class LoopbackTransport { constructor() { this.handlers = []; this.sent = 0; } send(type, payload) { this.sent++; const msg = JSON.parse(JSON.stringify({ type, payload })); for (const h of this.handlers) h(msg); } on(h) { this.handlers.push(h); } }
