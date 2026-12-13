// 9.3: open-wereldinteracties in de stad: inchecken aan de hoteldeur, thuiskomen aan de eigen voordeur, slapen
// (tijdversnelling tot 07:00; NIET in Live-modus, waar de tijd de echte klok volgt), starten vanuit de eigen woning.
import * as H from './housing.js';
import { grant93, snapshot as econSnap, restore as econRestore } from './economy.js';
import { phoneMessage } from '../ui/railphone.js';
import { bus } from '../core/util.js';

export function installOpenWorld(game) {
  // savegame (9.3): portemonnee, woning/hotel en de plek van de speler (stad of station). Oudere saves hebben dit niet → genegeerd.
  const R = game.cfg.restore?.openWorld; if (R) { econRestore(R.wallet); H.restore(R.housing); }
  grant93(); // eenmalig startkapitaal in spelgeld (open wereld)
  game.openWorldSnapshot = () => ({ v: 1, wallet: econSnap(), housing: H.state(), pos: game.player?.snapshot?.() || null });
  game.openWorldRestorePos = () => { const p = R?.pos; if (!p) return 'none'; if (p.kind === 'city') return game.world?.city ? (game.enterCity(p.p.x, p.p.z, p.yaw) ? 'city' : 'fail') : false;
    if (p.kind === 'station') { const sv = game.stationViews.get(p.st); if (!sv) return false; game.player.enterStation(sv, p.p.x, p.p.y, p.p.z, p.yaw); game.cam.yaw = p.yaw; return 'station'; } return 'none'; };
  const toast = (text, kind = 'info') => bus.emit('toast', { text, kind });
  const near = (d, r = 6) => { const P = game.player; return d && P.space?.kind === 'city' && Math.hypot(P.p.x - d.x, P.p.z - d.z) < r; };
  // extra interacties bovenop de winkels (cityInteract.js)
  game.openWorldInteractables = (P) => { const S = H.state(), out = [];
    if (S.hotel && !S.hotel.out && S.hotel.door) out.push({ kind: S.hotel.inn ? 'hotelRoom' : 'hotelDesk', name: S.hotel.name, x: S.hotel.door.x, z: S.hotel.door.z, y: P.p.y });
    if (S.home?.door) out.push({ kind: 'home', name: S.home.street || '', x: S.home.door.x, z: S.home.door.z, y: P.p.y });
    return out; };
  game.openWorldInteract = (it) => {
    if (it.kind === 'hotelDesk') { const r = H.checkIn(); if (r.ok) { toast('🏨 Ingecheckt – ' + it.name + ' (kamersleutel ontvangen)', 'good'); phoneMessage(it.name, 'Welkom! Je kamer is klaar. Slapen kan via RailPhone → Hotels of hier aan de deur (E).', game.time); } return true; }
    if (it.kind === 'hotelRoom') { game.sleepAt('hotel'); return true; }
    if (it.kind === 'home') { game.sleepAt('home'); return true; }
    return false; };
  // slapen: alleen bij de deur van de eigen woning of het hotel (na inchecken)
  game.sleepAt = (where) => { const S = H.state(), door = where === 'hotel' ? S.hotel?.door : S.home?.door; if (!near(door, 8)) return { ok: false, why: 'far' };
    const r = H.sleepPlan(game, where); if (!r.ok) { if (r.why === 'live') toast('Live-modus: de tijd volgt de echte klok – slapen versnelt de tijd niet', 'bad'); return r; }
    // slapen = korte versnelling (beeld dooft uit), daarna een echte tijdsprong naar 07:00: de dienstregeling wordt op dat tijdstip
    // opnieuw opgewarmd (ook over middernacht: nieuwe dienstdag). Werkt even snel op trage en snelle hardware.
    game.citySleep = { until: r.until, prev: game.timeScale, where, t0: performance.now() }; game.timeScale = Math.max(game.timeScale, 60); toast(`😴 Slapen tot 07:00 (${r.hours} u)`, 'info'); return r; };
  game.wakeAt = (until) => { const day = 86400, T = until % day; game.daysPassed = (game.daysPassed || 0) + Math.floor(until / day) - Math.floor(game.time / day);
    const nd = Math.floor(until / day) - Math.floor(game.time / day); if (nd > 0 && typeof game.day === 'number') game.day = (game.day + nd - 1) % 365 + 1; // zonnestand: volgende dag
    game.traffic.resetDay(T); game.time = T; game.accum = 0; };
  game.openWorldTick = () => { const s = game.citySleep; if (!s) return; if (!s.done && game.time < s.until && performance.now() - s.t0 > 2500) { game.wakeAt(s.until); s.done = true; }
    if (s.done || game.time >= s.until) { game.timeScale = s.prev; game.citySleep = null; toast('☀ Goedemorgen – 07:00', 'good'); if (s.where === 'hotel' && (H.state().hotel?.left ?? 0) <= 0) phoneMessage('Hotel', 'Je verblijf is voorbij: check uit via RailPhone → Hotels.', game.time); } };
  // starten vanuit de eigen woning (cfg.startAt === 'home'): voor de voordeur op de echte stoep
  game.startAtHome = () => { const S = H.state(); if (!S.home?.door || !game.enterCity) return false; return game.enterCity(S.home.door.x, S.home.door.z, S.home.door.yaw); };
}
