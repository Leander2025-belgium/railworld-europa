// 9.3: Kusttram spelen – als reiziger (halte → instappen met spelgeldticket → meerijden in de rijdende tram →
// uitstappen aan een echte halte) en als bestuurder (eigen tram op het echte spoor: W/S tractie/rem, deuren T aan
// een halte, halteren, snelheidsbeperking). Frequentie/vertrektijden: benadering (zie kusttram.js, TRAM_FREQ_NOTE).
import { t, _t } from '../core/i18n.js';
import { pay } from './economy.js';
import { okAt } from '../city/cityNav.js';

import { bus, fmtTime } from '../core/util.js';

const FARE = 2.5;
export function installTramPlay(game) {
  const P = game.player, toast = (text, kind = 'info') => bus.emit('toast', { text, kind });
  const trams = () => game.world?.city?.trams || [];
  // halte-interacties in de buurt
  game.tramInteractables = () => { const out = []; if (P.space?.kind !== 'city' || game.tramRide || game.tramDrive) return out;
    for (const k of trams()) { const all = k.stopsNear(P.p.x, P.p.z, 14); if (!all.length) continue; // alle haltes hier (beide richtingen/lijnen)
      for (const near of all) { const v = (k.last || []).find(q => q.dwell && q.L === near.L && q.stop === near.st && q.id !== 'speler'); if (v) out.push({ kind: 'tramBoard', name: `${k.label}${near.L.ref ? ' ' + (near.L.mode === 'subway' ? 'M' : '') + near.L.ref : ''}: ${near.st.name} → ${near.L.dest}`, x: P.p.x, z: P.p.z, y: P.p.y, k, v, stop: near }); }
      const near = all[0]; out.push({ kind: 'tramInfo', name: near.st.name, x: near.x, z: near.z, y: P.p.y, k, stop: near, d: near.d });
    }
    return out; };
  game.tramInteract = (it) => {
    if (it.kind === 'tramInfo') { const dep = it.k.departures(it.stop.st.name, game.time, 3); toast(`🚋 ${it.stop.st.name}: ${dep.map(d => fmtTime(d.time, false) + ' ' + (d.ref ? (d.mode === 'subway' ? 'M' : '') + d.ref + ' ' : '') + '→ ' + d.dest).join(' · ') || t('tram.none')} (${it.k.note}) · ${t('tram.drive')}`, 'info'); return true; }
    if (it.kind === 'tramBoard') { const r = pay(FARE, `${it.k.label} · ${_t('ticket')} (${_t('spelgeld')})`, 'ticket', game.time); if (!r.ok) { toast(t('tram.noMoney'), 'bad'); return true; }
      game.tramRide = { k: it.k, id: it.v.id, from: it.stop.st.name, eye: P.eye, boarded: game.time, stops: [] }; P.eye = 1.2; toast('🚋 ' + t('tram.boarded', { line: it.k.label + (it.v.L.ref ? ' ' + it.v.L.ref : ''), dest: it.v.L.dest, fare: FARE.toFixed(2) }), 'good'); return true; }
    if (it.kind === 'tramDrive') { const L = it.stop.L; game.tramDrive = { k: it.k, v: { id: 'speler', L, s: it.stop.st.s, dwell: true, stop: it.stop.st }, vel: 0, doors: true, eye: P.eye, next: L.stops.findIndex(s => s === it.stop.st) + 1, log: [] }; P.eye = 1.75;
      toast('🚋 ' + t('tram.driver', { line: it.k.label + (L.ref ? ' ' + L.ref : ''), dest: L.dest }), 'info'); return true; }
    return false; };
  // eigen tram meetekenen
  game.tramExtra = (k) => game.tramDrive && game.tramDrive.k === k ? [game.tramDrive.v] : [];
  const alight = (k, v, st) => { const c = v.L.at(st ? st.s : v.s, {}), nx = -c.tz, nz = c.tx; let spot = null; // eerste beloopbare plek naast het spoor (perron/stoep)
    for (const w of [3, -3, 4, -4, 5, -5, 6, -6, 8, -8]) { const x = c.x + nx * w, z = c.z + nz * w; if (okAt(game.world.city, x, z) != null) { spot = { x, z }; break; } }
    if (!spot) return false; const ok = game.enterCity(spot.x, spot.z, Math.atan2(c.tz, c.tx)); return ok; };
  // per frame (voor P.update): meerijden of besturen
  game.tramFrame = (dt, I) => {
    const R = game.tramRide, D = game.tramDrive;
    if (!R && !D) { if (I.hit('KeyB') && P.space?.kind === 'city') { for (const k of trams()) { const all = k.stopsNear(P.p.x, P.p.z, 14); const near = all.filter(n => n.L.stops.indexOf(n.st) < n.L.stops.length - 1).sort((a, b) => a.d - b.d)[0] || all[0]; /* een lijn die hier niet eindigt */ if (near) { game.tramInteract({ kind: 'tramDrive', k, stop: near }); break; } } } return false; }
    if (R) { const v = (R.k.last || []).find(q => q.id === R.id); if (!v) { const ok = alight(R.k, { L: R.k.lines[0], s: 0 }, null); P.eye = R.eye; game.tramRide = null; toast(ok ? t('tram.endArea') : t('tram.off'), 'info'); return true; }
      const q = R.k.pose(v, 12, 0.55, 0); P.p.x = q.x; P.p.z = q.z; P.p.y = q.y; if (v.dwell && v.stop && R.stops[R.stops.length - 1] !== v.stop.name) R.stops.push(v.stop.name);
      game.navText = v.dwell && v.stop ? `🚋 ${R.k.label}${v.L.ref ? ' ' + v.L.ref : ''} · ${v.stop.name} – ${_t('E: uitstappen')}` : `🚋 ${R.k.label}${v.L.ref ? ' ' + v.L.ref : ''} → ${v.L.dest} · ${_t('volgende halte:')} ${(v.L.stops.find(x => x.s > v.s + 1) || { name: _t('eindpunt') }).name}`;
      if (I.hit('KeyE') || I.hit('PadA')) { if (v.dwell && v.stop) { const ok = alight(R.k, v, v.stop); if (ok) { P.eye = R.eye; game.tramRide = null; toast(t('tram.offAt', { stop: v.stop.name }), 'good'); bus.emit('tram:alighted', { stop: v.stop.name, from: R.from }); } } else toast(t('tram.waitStop'), 'info'); }
      return true; }
    // besturen
    const v = D.v, L = v.L; const fw = (I.down('KeyW') || I.down('ArrowUp') ? 1 : 0) - (I.down('KeyS') || I.down('ArrowDown') ? 1 : 0) + (D.auto || 0);
    const vmax = L.curve(v.s + 15) > 0.004 ? Math.max(5, Math.min(13.9, Math.sqrt(1.1 / L.curve(v.s + 15)))) : 13.9;
    if (D.doors) D.vel = 0; else { D.vel += (fw > 0 ? 1.0 * fw : fw < 0 ? 1.3 * fw : -0.05) * dt; D.vel = Math.max(0, D.vel); if (D.vel > vmax + 0.5) { D.vel -= 1.5 * dt; D.over = (D.over || 0) + dt; } }
    v.s = Math.min(L.L - 1, v.s + D.vel * dt); const nx = L.stops[D.next]; const dn = nx ? nx.s - v.s : Infinity;
    v.dwell = D.vel < 0.05; v.stop = nx && Math.abs(dn) < 6 ? nx : (D.at || null);
    if (I.hit('KeyT')) { if (D.vel > 0.05) toast(t('tram.doorsStill'), 'bad'); else if (!D.doors && nx && Math.abs(dn) < 6) { D.doors = true; D.at = nx; D.log.push({ stop: nx.name, err: +dn.toFixed(1), t: game.time }); D.next++; toast(t('tram.doorsOpen', { stop: nx.name, err: Math.abs(dn).toFixed(1) }), 'good'); } else if (D.doors) { D.doors = false; D.at = null; toast(t('tram.doorsClosed'), 'info'); } else toast(t('tram.noStop'), 'bad'); }
    if (nx && dn < -8) { D.log.push({ stop: nx.name, missed: true }); D.next++; toast(t('tram.missed', { stop: nx.name }), 'bad'); }
    const q = game.world.city.trams[0] === D.k ? D.k.pose(v, 1.6, 0, 0) : D.k.pose(v, 1.6, 0, 0); P.p.x = q.x; P.p.z = q.z; P.p.y = q.y;
    game.navText = `🚋 ${Math.round(D.vel * 3.6)} km/h (max ${Math.round(vmax * 3.6)}) · ${nx ? nx.name + ' ' + Math.max(0, Math.round(dn)) + ' m' : _t('eindpunt')}${D.doors ? ' · ' + _t('deuren open') : ''}`;
    if ((I.hit('KeyE') || I.hit('PadA')) && D.vel < 0.05) { const ok = alight(D.k, v, D.at || null); if (ok) { P.eye = D.eye; game.tramDrive = null; toast(t('tram.stepOff'), 'info'); } }
    return true;
  };
}
