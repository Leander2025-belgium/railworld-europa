// 9.7 Living Passengers 7.0 — reizigers in de treinwagens volgen het reizigersregister (src/passengers/ledger.js).
// Voor alle spelmodi (machinist, reiziger, conducteur): dezelfde persoon, zitplaats, ticket en bestemming tijdens de hele rit;
// bij nadering van hun halte staan uitstappers op en wachten ze bij de deur; ingestapte perronreizigers verschijnen in de wagen.
import { accFor } from './ledger.js';
import { bus, listenOn } from '../core/util.js';

export function installTrainPax(game) {
  // 9.7 Living Passengers 7.0: de reizigers in de wagen zijn de echte reizigers uit het register (zelfde persoon, zitplaats,
  // ticket en bestemming tijdens de hele rit); bij nadering van hun halte staan ze op en wachten ze bij de deur.
  const lookPax = (p, o) => ({ seed: p.seed, child: p.age === 0, acc: accFor(p.lug), ...(p.age === 2 ? { hair: 0xbfbfbf } : {}), ...o });
  const standSpot = (I, k, c, near) => { const deck = I.decks?.find(d => d.mid)?.y; if (near != null) { const ds = (c.doors || []).map(dr => dr.d.x); const dx = ds.length ? ds.reduce((b, x) => Math.abs(x - near) < Math.abs(b - near) ? x : b, ds[0]) : near; return { x: dx + ((k % 3) - 1) * 0.45, y: deck ?? I.fy ?? 0, z: ((k >> 1) % 2 ? 0.25 : -0.25) }; }
    const s = I.seats[(k * 7 + 3) % Math.max(1, I.seats.length)]; return s ? { x: s.x + 0.4, y: s.y, z: (k % 2 ? 0.18 : -0.18) } : { x: 0, y: I.fy ?? 0, z: 0 }; };
  // 9.7.1: het register nummert zitplaatsen per rijtuig volgens de echte capaciteit (bv. M7 128/rijtuig), het 3D-interieur heeft er
  // soms minder (M7 88). Elke gemodelleerde stoel j staat voor de registerplaatsen [j·cap/n, (j+1)·cap/n); precies één ervan wordt
  // getoond. Zo volgt de zichtbare bezetting de echte bezettingsgraad (60 % bezet → ~60 % van de modelstoelen), blijft elke reiziger
  // op dezelfde stoel, en zijn er nooit twee op één stoel. Niet getoonde zittende reizigers worden geteld (c.unseated).
  // (Een eerdere 9.7.1-versie gaf elke zittende reiziger een modelstoel: bij 60 % bezetting raakte het model bijna vol en vond de
  // speler geen vrije stoel meer – gevonden met e2e journey93.)
  const modelSeat = (c, I, p) => { const n = I.seats.length; if (!n || p.seat == null || p.seat < 0) return null; c.seatOf ??= new Map(); c.seatTaken ??= new Set();
    let k = c.seatOf.get(p.id); if (k != null) return I.seats[k];
    const cap = c._cap || 0;
    if (cap > n) { if (p.seat >= cap) { c.unseated = (c.unseated || 0) + 1; return null; } const j = Math.floor(p.seat * n / cap); if (Math.floor((p.seat + 1) * n / cap) <= j || c.seatTaken.has(j)) { c.unseated = (c.unseated || 0) + 1; return null; } c.seatOf.set(p.id, j); c.seatTaken.add(j); return I.seats[j]; }
    for (let j = 0; j < n; j++) { const q = (p.seat + j) % n; if (!c.seatTaken.has(q)) { c.seatOf.set(p.id, q); c.seatTaken.add(q); return I.seats[q]; } }
    c.unseated = (c.unseated || 0) + 1; return null; };
  game.syncCarPax = (view, c, I, ci) => {
    const sim = view.sim; const L = game.traffic?.ledger; if (!L || !sim.pax) return false;
    if (c._cap == null) c._cap = (sim._plan || []).find(q => q.ci === ci)?.seats || 0; c.unseated = 0;
    c.npcs = c.npcs || []; c.paxNpc = c.paxNpc || new Map();
    const nx = sim.nextStop; const dNx = nx && sim.state === 'run' ? Math.abs((game.infra.stationById[nx.station]?.s ?? 1e9) - sim.sFront) : 1e9;
    const soon = nx && dNx < 700 && Math.abs(sim.phys.v) < 25; // vlak voor de halte: uitstappers staan op
    const want = sim.pax.filter(p => p.car === ci); const ids = new Set(want.map(p => p.id));
    const drop = (id, n) => { if (n.seat && n.seat.occupied === n) n.seat.occupied = false; game.crowd.remove(n); c.paxNpc.delete(id); const i = c.npcs.indexOf(n); if (i >= 0) c.npcs.splice(i, 1); };
    for (const [id, n] of c.paxNpc) if (!ids.has(id)) drop(id, n);
    if (c.seatOf) for (const id of [...c.seatOf.keys()]) if (!ids.has(id) || want.find(q => q.id === id)?.state !== 'seated') { c.seatTaken?.delete(c.seatOf.get(id)); c.seatOf.delete(id); }
    let k = 0, standing = 0;
    for (const p of want) {
      const leaving = soon && (p.d === nx.station || p.x === nx.station);
      const seat = !leaving && p.state === 'seated' ? modelSeat(c, I, p) : null;
      const sitOk = seat && game.player?.sitting !== seat && !(seat.occupied && seat.occupied !== c.paxNpc.get(p.id));
      if (!sitOk && !leaving && p.state === 'seated') { const n = c.paxNpc.get(p.id); if (n) drop(p.id, n); continue; } // zitplaats niet gemodelleerd (bv. ander dek)
      if (!sitOk && ++standing > 40) { const n = c.paxNpc.get(p.id); if (n) drop(p.id, n); continue; } // zichtbare staanders begrensd (prestaties)
      const pose = sitOk ? 'sit' : 'stand'; const key = pose + (sitOk ? ':' + p.seat : leaving ? ':door' : ':aisle');
      let n = c.paxNpc.get(p.id); if (n && n._k === key) continue; if (n) drop(p.id, n);
      let o; if (sitOk) o = { pose: 'sit', carRef: c.body, lx: seat.x - seat.face * 0.08, ly: seat.y, lz: seat.z, lyaw: seat.face > 0 ? Math.PI / 2 : -Math.PI / 2 };
      else { const sp = standSpot(I, k++, c, leaving ? (seat?.x ?? I.seats[p.seat]?.x ?? 0) : null); o = { pose: 'stand', carRef: c.body, lx: sp.x, ly: sp.y, lz: sp.z, lyaw: leaving ? (sp.z > 0 ? -Math.PI / 2 : Math.PI / 2) : (k % 2 ? 0 : Math.PI) }; }
      n = game.crowd.spawn(lookPax(p, o)); n._k = key; n.pax = p; n.ticket = p.ticket; n.help = p.help; n.seat = sitOk ? seat : null; if (sitOk) seat.occupied = n;
      c.paxNpc.set(p.id, n); c.npcs.push(n);
    }
    c.paxVer = sim.paxVer; c.paxSoon = soon; return true;
  };
  game.syncTrainPax = (view) => { for (let i = 0; i < view.cars.length; i++) { const c = view.cars[i]; if (!c.I) continue; if (c.paxVer === view.sim.paxVer && !!c.paxSoon === !!(view.sim.nextStop && view.sim.state === 'run' && Math.abs((game.infra.stationById[view.sim.nextStop.station]?.s ?? 1e9) - view.sim.sFront) < 700 && Math.abs(view.sim.phys.v) < 25)) continue; game.syncCarPax(view, c, c.I, i); } };
  game.populateCar = (view, c, I, ci) => { game.syncCarPax(view, c, I, ci); };
  game.releaseTrainNPCs = (view) => { for (const c of view.cars) { for (const p of c.npcs || []) game.crowd.remove(p); c.npcs = []; c.paxNpc?.clear(); c.seatOf?.clear(); c.seatTaken?.clear(); c.paxVer = null; } };
  listenOn(game, 'traffic:despawn', ({ train }) => { if (game !== globalThis.__game) return; const v = game.views.get(train.id); if (v) game.releaseTrainNPCs(v); });
}
