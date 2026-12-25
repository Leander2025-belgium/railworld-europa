// 9.7 Living Passengers 7.0 — persistent reizigersregister (puur, ook headless bruikbaar).
// Elke reiziger heeft een identiteit (herkomst, bestemming, eventuele overstap, klasse, leeftijdscategorie, bagage,
// uiterlijk-seed, wagen, zitplaats of staanplaats) die tijdens de hele rit behouden blijft. Reizigers verdwijnen niet
// meer bij het instappen: ze zitten in een wagen, stappen uit aan hun bestemming of stappen over op een andere trein.
// De werkelijke bezetting bepaalt de treinmassa, de halteertijd (in-/uitstapstroom per deur) en het reizigerscomfort.
import { mulberry } from '../core/util.js';
import { boardingDemand, serviceKind, stationWeight, minConnection } from './demand.js';
import { surgeAt } from '../traffic/dynamic98.js';
import { dwellPlan, doorGeometry } from './doorFlow.js';
import { doorProfile } from '../trains/doors.js';

// wagens zonder reizigerszitplaatsen: locomotieven, goederenwagens, tenders, ICE/TGV-motorwagens
// (codes zoals in trains/builder.js; achtervoegsel R = gekeerde wagen)
const NONPAX = /^(br\d|taurus|hle|wag_|tender|lineas)|pc$/;
// restauratie-/barrijtuigen: geen vaste zitplaatsen in het register (wel staanplaatsen)
const DINING = /^(ice1r|ice4r|tee_r|ice3b|e320b|icetb|tgvddb|tgvrb)$|bistro$/;
const FIRST = /^(ice1a|ice3e|e320e|icete|ice4e|tgvdd1|tgvr1|m7a|ic_a|ec_a|tee_a)$/;
const base = c => String(c).replace(/R$/, '');
export const LUGGAGE = ['none', 'bag', 'backpack', 'suitcase', 'bike', 'stroller', 'wheelchair'];
const ACC = { none: null, bag: 'bag', backpack: 'backpack', suitcase: 'suitcase', bike: 'suitcase', stroller: 'suitcase', wheelchair: null };
export const accFor = (lug) => ACC[lug] ?? null;

// zitplaatsverdeling per wagen (index = positie in de formatie, zoals de 3D-weergave)
export function carPlan(spec) {
  const f = spec?.formation || []; const seats = spec?.seats || 0; const out = [];
  const paxIdx = f.map((c, i) => (NONPAX.test(base(c)) ? -1 : i)).filter(i => i >= 0);
  if (!seats) return out;
  if (!paxIdx.length) { out.push({ ci: 0, first: false, seats, stand: Math.round(seats * 0.5), dining: false }); return out; }
  const seatCars = paxIdx.filter(i => !DINING.test(base(f[i]))); const per = Math.max(1, Math.round(seats / Math.max(1, seatCars.length)));
  const regional = /regional|sbahn|local/.test(spec.cat || '') || !spec.cat; const standF = regional ? 0.7 : 0.3;
  let left = seats;
  for (const i of paxIdx) {
    const dining = DINING.test(base(f[i])); const s = dining ? 0 : Math.min(left, i === seatCars[seatCars.length - 1] ? left : per); left -= s;
    out.push({ ci: i, first: FIRST.test(base(f[i])), seats: s, stand: Math.round((dining ? per * 0.4 : s) * standF), dining });
  }
  return out;
}

export class PaxLedger {
  constructor(traffic) {
    this.traffic = traffic; this.seq = 0; this.waiting = new Map(); // station → overstappers [{pax, since, visual}]
    this.stats = { created: 0, boarded: 0, alighted: 0, transfers: 0, transferOk: 0, gaveUp: 0, carriedOff: 0 };
  }
  get infra() { return this.traffic.ctx.infra; }
  rndFor(t) { if (!t._paxRnd) { let h = 0x5a17; for (const ch of String(t.id ?? t.uid)) h = Math.imul(h ^ ch.charCodeAt(0), 2654435761) >>> 0; t._paxRnd = mulberry(h); } return t._paxRnd; } // eigen RNG: verstoort de verkeers-RNG niet
  // gewicht van een bestemming: grotere stations trekken meer reizigers; eindpunt extra
  weight(stop, last) { const st = this.infra.stationById[stop.station]; const cat = st?.cat ?? 1; return (st && st.passenger === false ? 0 : 1 + cat * 1.5) + (last ? 3 : 0); }
  pickDest(t, fromIdx, r) {
    const st = t.run.stops; const cand = []; let W = 0;
    for (let i = fromIdx + 1; i < st.length; i++) { const w = this.weight(st[i], i === st.length - 1); if (w > 0) { cand.push([i, w]); W += w; } }
    if (t.run.endEdge || t.run.throughNext) { const w = 4; cand.push([-1, w]); W += w; } // reist verder dan het routegebied (9.7.1: of dan dit deel van een doorgaande dienst)
    if (!cand.length) return null; let x = r() * W; for (const [i, w] of cand) { x -= w; if (x <= 0) return i; } return cand[cand.length - 1][0];
  }
  // overstapbestemming: een station dat een andere rit vanaf `stationId` bedient en dat deze trein niet meer aandoet
  transferDest(t, stationId, r) {
    const mine = new Set(t.run.stops.map(s => s.station)); const opts = [];
    for (const run of this.traffic.runs) { if (run === t.run || run.freight || run.cancelled) continue; const k = run.stops.findIndex(s => s.station === stationId); if (k < 0) continue; for (let i = k + 1; i < run.stops.length; i++) if (!mine.has(run.stops[i].station)) opts.push(run.stops[i].station); if (opts.length > 40) break; }
    return opts.length ? opts[Math.floor(r() * opts.length)] : null;
  }
  // nieuwe reiziger die in station `fromId` instapt in trein t (fromIdx = index van die halte in de rit)
  make(t, fromId, fromIdx = t.stopIdx, rIn = null) {
    const r = rIn || this.rndFor(t); const di = this.pickDest(t, fromIdx, r); if (di == null) return null;
    let d = di < 0 ? null : t.run.stops[di].station, x = null;
    if (d && r() < 0.12) { const td = this.transferDest(t, d, r); if (td) { x = d; d = td; } }
    const ar = r(); const age = ar < 0.09 ? 0 : ar < 0.8 ? 1 : 2; // kind / volwassene / senior
    const lr = r(); const lug = age === 0 ? 'none' : lr < 0.006 ? 'wheelchair' : lr < 0.025 ? 'bike' : lr < 0.04 ? 'stroller' : lr < 0.22 ? 'suitcase' : lr < 0.42 ? 'bag' : lr < 0.6 ? 'backpack' : 'none';
    const plan = t._plan || (t._plan = carPlan(t.spec)); const hasFirst = plan.some(c => c.first);
    const tk = r(); const kind = tk < 0.86 ? 'valid' : tk < 0.92 ? 'wrongClass' : tk < 0.97 ? 'expired' : 'none';
    const p = { id: ++this.seq, o: fromId, d, x, cls: hasFirst && r() < 0.13 ? 1 : 2, age, lug, seed: (r() * 2 ** 31) | 0,
      speed: lug === 'wheelchair' ? 0.9 : age === 2 ? 0.95 + r() * 0.2 : age === 0 ? 1.2 + r() * 0.2 : 1.2 + r() * 0.35,
      car: -1, seat: -1, state: 'platform', help: age === 2 && r() < 0.25 || lug === 'wheelchair' || r() < 0.03, ticket: null, kg: 0 };
    p.ticket = { kind, cls: kind === 'wrongClass' ? 2 : p.cls, checked: false };
    p.kg = 78 + (lug === 'suitcase' ? 18 : lug === 'bike' ? 20 : lug === 'stroller' ? 12 : lug === 'wheelchair' ? 25 : lug === 'none' ? 0 : 5);
    this.stats.created++; return p;
  }
  occOf(t, ci) { const occ = t._occ || (t._occ = new Map()); let o = occ.get(ci); if (!o) { o = { used: new Set(), stand: 0 }; occ.set(ci, o); } return o; }
  // alleen een zitplaats zoeken (eigen klasse; 1e-klasreizigers mogen uitwijken naar 2e klasse)
  seatOnly(t, p) {
    const plan = t._plan || (t._plan = carPlan(t.spec)); const r = this.rndFor(t); const order = plan.slice().sort(() => r() - 0.5);
    const tryCars = (pred) => { for (const c of order) { if (!pred(c)) continue; const o = this.occOf(t, c.ci); if (o.used.size >= c.seats) continue; let k = Math.floor(r() * c.seats); while (o.used.has(k)) k = (k + 1) % c.seats; o.used.add(k); p.car = c.ci; p.seat = k; p.state = 'seated'; return true; } return false; };
    return tryCars(c => !c.dining && (p.cls === 1 ? c.first : !c.first)) || (p.cls === 1 && tryCars(c => !c.dining));
  }
  // zitplaats, anders staanplaats (wagen met de meeste vrije staanruimte; bij overvol toch instappen, comfort daalt)
  seat(t, p) {
    const plan = t._plan || (t._plan = carPlan(t.spec)); if (!plan.length) return false; if (this.seatOnly(t, p)) return true;
    let best = plan[0], bf = -1e9; for (const c of plan) { const f = c.stand - this.occOf(t, c.ci).stand; if (f > bf) { bf = f; best = c; } }
    this.occOf(t, best.ci).stand++; p.car = best.ci; p.seat = -1; p.state = 'standing'; return true;
  }
  unseat(t, p) { const o = t._occ?.get(p.car); if (o) { if (p.seat >= 0) o.used.delete(p.seat); else o.stand = Math.max(0, o.stand - 1); } p.car = -1; p.seat = -1; }
  // staande reizigers nemen na een halte een vrijgekomen zitplaats in
  reseat(t) { for (const p of t.pax) { if (p.state !== 'standing') continue; const ci = p.car; this.unseat(t, p); if (!this.seatOnly(t, p)) { this.occOf(t, ci).stand++; p.car = ci; p.seat = -1; p.state = 'standing'; } } }
  boardPax(t, p) {
    if (!t.pax) this.seed(t, true); this.seat(t, p); t.pax.push(p); this.stats.boarded++;
    const w = this.waiting.get(p.o); if (w) { const i = w.findIndex(e => e.pax === p); if (i >= 0) { w.splice(i, 1); this.stats.transferOk++; } }
    if (t.paxPending > 0) t.paxPending--; this.sync(t);
  }
  // overstapper wordt zichtbaar door de stationsmenigte gevolgd (niet meer abstract laten instappen) of weer losgelaten
  adoptTransfer(stId, p) { const e = this.waiting.get(stId)?.find(x => x.pax === p); if (e) e.visual = true; }
  releaseTransfer(stId, p) { const e = this.waiting.get(stId)?.find(x => x.pax === p); if (e) e.visual = false; }
  // treinbezetting bij het verschijnen (aan de vertrekhalte of rijdend na warmStart)
  seed(t, empty = false) {
    t.pax = []; t._occ = new Map(); t._plan = carPlan(t.spec); t.paxPending = 0;
    t._payKg = (t.spec?.phys?.payloadT || 0) * (t.load ?? 0.5) * 1000; // zoals TrainPhysics bij de aanmaak
    if (empty || t.run?.freight || !t._plan.length) { this.sync(t); return; }
    const r = this.rndFor(t); const n = Math.round((t.spec.seats || 0) * (t.load ?? 0.5)); const stops = t.run.stops;
    const lastServed = Math.max(0, t.stopIdx - 1);
    for (let k = 0; k < n; k++) {
      const oi = t.state === 'dwell' || t.stopIdx === 0 ? 0 : Math.floor(r() * (lastServed + 1)); // al ingestapt aan een eerdere halte
      const p = this.make(t, stops[oi]?.station ?? null, Math.max(oi, t.stopIdx - (t.state === 'dwell' ? 0 : 1)), r); if (!p) continue;
      this.seat(t, p); t.pax.push(p);
    }
    this.sync(t);
  }
  // reizigers die aan station `id` de trein verlaten (bestemming of overstap)
  alightingAt(t, id, final) { return (t.pax || []).filter(p => final ? true : p.d === id || p.x === id); }
  stationOf(t) { const stop = t.run.stops[t.stopIdx]; if (!stop) return null; const st = this.infra.stationById[stop.station]; if (!st) return null; const tr = t.assign[st.id]; const s0 = tr ? tr.stopS : st.s; return Math.abs(t.sFront - s0) < Math.max(400, t.len + 100) ? { stop, st } : null; }
  // deuren open aan een halte: uitstappen, overstappers wachten, nieuwe instappers bepalen, halteertijd volgens de stroom
  doorsOpen(t) {
    if (!t.pax) this.seed(t); const here = this.stationOf(t); t.lastAlight = []; if (!here || t.run.freight) return;
    if (t._paxAt === t.stopIdx) return; t._paxAt = t.stopIdx; // één keer per halte (bv. deur heropend)
    const { stop, st } = here; const T = this.traffic.time; const final = t.stopIdx >= t.run.stops.length - 1 && !t.run.endEdge && !t.run.throughNext; // 9.7.1: overgang naar het volgende deel = geen eindpunt
    const out = this.alightingAt(t, st.id, final);
    const arrTrack = t.assign?.[st.id]?.id ?? null;
    for (const p of out) { this.unseat(t, p); p.state = 'alighted'; if (p.x === st.id && p.d) { p.x = null; p.o = st.id; p.state = 'transfer'; const w = this.waiting.get(st.id) || []; w.push({ pax: p, since: T, visual: false, track: arrTrack }); this.waiting.set(st.id, w); this.stats.transfers++; } else this.stats.alighted++; }
    t.pax = t.pax.filter(p => !out.includes(p)); t.lastAlight = out;
    if (out.length) this.reseat(t); // 10.0: staande reizigers nemen meteen de vrijgekomen zitplaatsen in (niet pas bij vertrek)
    // instappers: overstappers met een bestemming verder op deze rit + vraag volgens uur en stationsgrootte
    let nB = 0;
    if (!final) {
      const rest = new Set(t.run.stops.slice(t.stopIdx + 1).map(s => s.station)); const w = this.waiting.get(st.id) || [];
      const myTrack = t.assign?.[st.id]?.id ?? null, samePl = (a, b) => a != null && b != null && (a === b || (st.platforms || []).some(pl => pl.tracks?.some(x => x.id === a) && pl.tracks?.some(x => x.id === b)));
      for (const e of w.slice()) { if (T - e.since > 7200) { w.splice(w.indexOf(e), 1); this.stats.gaveUp++; continue; }
        // 9.8: overstappers halen de trein alleen als de minimale overstaptijd (wandelen naar het andere perron) verstreken is
        if (!e.visual && rest.has(e.pax.d)) { if (T - e.since < minConnection(st, samePl(e.track, myTrack))) { this.stats.mctMissed = (this.stats.mctMissed || 0) + 1; continue; } this.seat(t, e.pax); t.pax.push(e.pax); w.splice(w.indexOf(e), 1); this.stats.boarded++; this.stats.transferOk++; nB++; } }
      // 9.8 Passenger Engine 3.0: vraag volgens uur, dagtype, stationsgewicht, soort dienst en spitsrichting (demand.js)
      const cap = t.spec.seats || 0; const r = this.rndFor(t), stops = t.run.stops, sw = (x) => stationWeight(this.infra.stationById[x.station] || {});
      const toBig = stops.slice(t.stopIdx + 1).some(x => sw(x) > sw(stop) * 1.2), dayType = this.traffic.ctx?.dayType && this.traffic.ctx.dayType !== 'weekday' ? 'weekend' : 'weekday';
      const want = boardingDemand({ cap, onboard: t.pax.length, st, T, dayType, kind: serviceKind(t.spec, t.run), toBig, base: (t.load ?? 0.5) * 0.9 + 0.05, r }) * surgeAt(this.traffic.ctx, st.id); // 9.8: drukte-piek
      const room = Math.max(0, Math.round(cap * 1.5) - t.pax.length); t.paxPending = Math.min(want, room); nB += t.paxPending; this.lastDemand = { st: st.id, want, toBig, dayType };
    } else t.paxPending = 0;
    // 9.8 halteertijd per deur: eerst uitstappen, dan instappen; tijd per reiziger volgens deurbreedte, treden, bagage en drukte (doorFlow.js)
    const doors = Math.max(2, (t._plan || []).filter(c => !c.dining).length * 2), DP = t.doorProf || doorProfile(t.spec), geo = doorGeometry(t.spec, DP);
    const nT = Math.max(0, Math.min(t.pax.length, nB - (t.paxPending || 0))), boardList = (nT ? t.pax.slice(-nT) : []).concat(Array.from({ length: t.paxPending || 0 }, (_, k) => ({ lug: k % 6 === 0 ? 'suitcase' : k % 3 === 0 ? 'bag' : 'none', age: k % 9 === 0 ? 2 : 1 })));
    const occ = this.occupancy(t), crowd = occ.seats ? (t.pax.length + (t.paxPending || 0)) / occ.seats : 0;
    const plan = dwellPlan({ alight: out, board: boardList, doors, geo, prof: DP, crowd, minDwell: 0 });
    const flow = Math.max(8, DP.open + 1.5 + plan.busiest);
    t.paxFlow = { alight: out.length, board: nB, doors, s: Math.round(flow), busiest: plan.busiest, perDoor: plan.doors.map(d => d.busy), alightFirst: +plan.alightFirstUntil.toFixed(1), geo };
    if (!t.player || t.autopilot) t.dwellUntil = Math.max(t.dwellUntil || 0, T + flow);
    this.sync(t);
  }
  // vertrek: wie nog niet (zichtbaar) instapte, stapt abstract in; staande reizigers zoeken een vrijgekomen zitplaats
  depart(t) {
    if (!t.pax || t.run.freight) return; const here = t.run.stops[t.stopIdx];
    const r = this.rndFor(t);
    for (let k = 0; k < (t.paxPending || 0); k++) { const p = this.make(t, here?.station ?? null, t.stopIdx, r); if (!p) break; this.seat(t, p); t.pax.push(p); this.stats.boarded++; }
    t.paxPending = 0; this.reseat(t); this.sync(t);
  }
  release(t) { if (t.pax?.length) this.stats.carriedOff += t.pax.length; t.pax = []; }
  occupancy(t) {
    const pax = t.pax || []; let seated = 0, standing = 0; for (const p of pax) p.state === 'standing' ? standing++ : seated++;
    const plan = t._plan || []; const seats = plan.reduce((a, c) => a + c.seats, 0), stand = plan.reduce((a, c) => a + c.stand, 0);
    // comfort 0..1: lege trein 1; volle zitplaatsen −0.15; staande reizigers drukken het comfort, overvol (boven staancapaciteit) sterk
    const fs = seats ? seated / seats : 0, st = stand ? standing / stand : (standing ? 2 : 0);
    const comfort = Math.max(0, Math.min(1, 1 - 0.15 * fs - 0.45 * Math.min(1, st) - 0.4 * Math.max(0, st - 1)));
    return { total: pax.length, seated, standing, seats, stand, load: seats ? pax.length / seats : 0, comfort: +comfort.toFixed(3) };
  }
  // massa en compatibele teller bijwerken
  sync(t) {
    const pax = t.pax || []; t.passengers = pax.length; let kg = 0; for (const p of pax) kg += p.kg;
    const per = (t.spec?.phys?.payloadT || 0) * 1000 / Math.max(1, t.spec?.seats || 1); // schaal van de trein (payloadT/zitplaats)
    const newKg = t.spec?.phys?.payloadT ? kg * (per / 80) : 0;
    if (t.phys && t._payKg != null && !t.run?.freight && (t._plan || []).length) { t.phys.mass += newKg - t._payKg; t._payKg = newKg; }
    t.paxVer = (t.paxVer || 0) + 1;
  }
  // samenvatting voor UI/tests
  summary() { let onboard = 0; for (const t of this.traffic.trains) onboard += t.pax?.length || 0; let wait = 0; for (const w of this.waiting.values()) wait += w.length; return { onboard, waiting: wait, ...this.stats }; }
}
