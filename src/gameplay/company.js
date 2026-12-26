// 9.7 Railway Company Manager – eigen FICTIEVE spoorwegmaatschappij met uitsluitend virtueel spelgeld.
// Geen echt geld, geen gokmechanismen, geen microtransacties. Pure logica (geen DOM); opslag via load()/save().
// Model (eenvoudig en uitlegbaar, geen gemeten marktdata):
//  - vraag per rit = Σ haltes (20 + 40 × stationscategorie) × uurfactor (spits/dal/nacht) × tevredenheid × prijsfactor
//  - opbrengst = reizigers × gemiddelde reisafstand × tarief per km + vergoeding openbare dienst per trein-km (regionaal/S-Bahn/IC);
//    goederen = vaste contractprijs bij levering
//  - kosten = energie (kWh/trein-km × energieprijs) + personeel (dagloon) + onderhoud (per km) + lease + depots + gebruiksvergoeding spoor
//  - slijtage stijgt per km; boven 80 % kans op defect (rit vervalt); onderhoud in een depot zet slijtage terug
import { _t } from '../core/i18n.js';
import { seeded } from './contracts.js';

export const KEY = 'rw.company';
export const START_CASH = 40e6, PSO_EUR_KM = { regional: 7, sbahn: 8, ic: 3 }, ENERGY_EUR_KWH = 0.12, TRACK_EUR_KM = 3.2, DEPOT_EUR_DAY = 2500, DEPOT_PRICE = 2.5e6, DEPOT_SLOTS = 6;
export const STAFF = { /* label: vertaald bij weergave (_t) */ driver: { wage: 260, label: 'Machinisten' }, conductor: { wage: 210, label: 'Treinbegeleiders' }, mechanic: { wage: 230, label: 'Technici' }, dispatcher: { wage: 280, label: 'Verkeersleiders' } };
const CAT = { hst: { price: 32e6, kwh: 22, maint: 3.1, fare: 0.16 }, ic: { price: 14e6, kwh: 15, maint: 1.9, fare: 0.12 }, regional: { price: 9e6, kwh: 11, maint: 1.4, fare: 0.11 },
  sbahn: { price: 7e6, kwh: 9, maint: 1.2, fare: 0.1 }, freight: { price: 4.5e6, kwh: 18, maint: 1.6, fare: 0 }, historic: { price: 1.2e6, kwh: 14, maint: 4.5, fare: 0.14 } };
const r2 = (x) => Math.round(x * 100) / 100;

export function fresh(name = _t('Mijn Spoorwegen')) {
  return { v: 1, name, day: 1, cash: START_CASH, fleet: [], staff: { driver: 0, conductor: 0, mechanic: 0, dispatcher: 0 }, depots: [], services: [], freight: { offers: [], active: [], done: 0 },
    sat: 0.7, history: [], log: [], seq: 1 };
}
export function load(store = globalThis.localStorage) { try { const c = JSON.parse(store?.getItem(KEY) || 'null'); if (c && c.v === 1) return c; } catch (e) { /* leeg */ } return null; }
export function save(c, store = globalThis.localStorage) { try { store?.setItem(KEY, JSON.stringify(c)); return true; } catch (e) { return false; } }
const log = (c, txt) => { c.log.push({ d: c.day, txt }); if (c.log.length > 120) c.log.shift(); };

// ---- vloot ----
export function catOf(spec) { return CAT[spec?.cat] || CAT.regional; }
export function price(spec) { const k = catOf(spec), seats = spec.seats || 300; return Math.round(k.price * (0.7 + Math.min(1.2, seats / 600) * 0.5) / 1000) * 1000; }
export const leasePerDay = (spec) => Math.round(price(spec) * 0.00028);
export function buy(c, spec, how = 'buy') {
  if (!spec) return { ok: false, why: 'unknown' }; const p = price(spec);
  if (how === 'buy' && c.cash < p) return { ok: false, why: 'funds' }; if (how === 'lease' && c.cash < leasePerDay(spec) * 30) return { ok: false, why: 'funds' };
  if (how === 'buy') c.cash = r2(c.cash - p);
  const u = { id: 'U' + c.seq++, trainId: spec.id, how, km: 0, wear: 0, state: 'ok', since: c.day }; c.fleet.push(u); log(c, `${how === 'buy' ? _t('Gekocht') : _t('Geleased')}: ${spec.name} (${u.id})`); return { ok: true, unit: u };
}
export function sell(c, unitId, specs) {
  const i = c.fleet.findIndex(u => u.id === unitId); if (i < 0) return { ok: false }; const u = c.fleet[i];
  if (c.services.some(s => s.unit === unitId)) return { ok: false, why: 'inuse' };
  const spec = specs.find(s => s.id === u.trainId); let back = 0; if (u.how === 'buy') { back = Math.round(price(spec) * Math.max(0.3, 0.75 - u.km / 4e6)); c.cash = r2(c.cash + back); }
  c.fleet.splice(i, 1); log(c, `${u.how === 'buy' ? 'Verkocht' : _t('Lease beëindigd')}: ${u.id}${back ? _t(' voor € ') + back : ''}`); return { ok: true, back };
}
export function maintain(c, unitId) {
  const u = c.fleet.find(x => x.id === unitId); if (!u) return { ok: false }; if (!c.depots.length) return { ok: false, why: 'depot' };
  if (c.staff.mechanic < 1) return { ok: false, why: 'staff' }; u.state = 'maint'; log(c, `${_t('Onderhoud gepland:')} ${u.id}`); return { ok: true };
}
// ---- personeel, depots ----
export function hire(c, role, n = 1) { if (!STAFF[role]) return { ok: false }; c.staff[role] = Math.max(0, c.staff[role] + n); log(c, `${n > 0 ? _t('Aangenomen') : _t('Ontslagen')}: ${Math.abs(n)} ${_t(STAFF[role].label).toLowerCase()}`); return { ok: true }; }
export function buildDepot(c, cc) { if (c.cash < DEPOT_PRICE) return { ok: false, why: 'funds' }; c.cash = r2(c.cash - DEPOT_PRICE); c.depots.push({ cc, slots: DEPOT_SLOTS }); log(c, `${_t('Depot gebouwd (')}${cc})`); return { ok: true }; }

// ---- diensten ----
// perDay = aantal ritten heen en terug; start = eerste vertrek (uur); fare = tarieffactor 0.6..1.6 t.o.v. het standaardtarief
export function addService(c, { route, unit, perDay = 8, start = 6, fare = 1 }, index) {
  const R = index.find(r => r.id === route), u = c.fleet.find(x => x.id === unit); if (!R || !u) return { ok: false, why: 'unknown' };
  if (c.services.some(s => s.unit === unit)) return { ok: false, why: 'inuse' };
  const hrs = (R.km / 80 + 0.25) * 2; const max = Math.floor(18 / Math.max(0.5, hrs)); if (perDay > max) return { ok: false, why: 'tooMany', max };
  const s = { id: 'S' + c.seq++, route, unit, perDay, start, fare: Math.max(0.6, Math.min(1.6, fare)) }; c.services.push(s); log(c, _t('Dienst {id}: {route}, {n}× heen en terug', { id: s.id, route: R.name, n: perDay })); return { ok: true, service: s };
}
export function removeService(c, id) { const i = c.services.findIndex(s => s.id === id); if (i < 0) return { ok: false }; c.services.splice(i, 1); log(c, `Dienst ${id} geschrapt`); return { ok: true }; }
// benodigd personeel per dag (8-uursdiensten); reizigersdiensten met begeleider
export function staffNeed(c, index, specs) {
  const need = { driver: 0, conductor: 0, mechanic: Math.ceil(c.fleet.length / 6), dispatcher: c.services.length ? 1 + Math.floor(c.services.length / 8) : 0 };
  for (const s of c.services) { const R = index.find(r => r.id === s.route); const hrs = (R.km / 80 + 0.25) * 2 * s.perDay; const shifts = Math.ceil(hrs / 7.5); need.driver += shifts; const sp = specs.find(x => x.id === c.fleet.find(u => u.id === s.unit)?.trainId); if (sp?.cat !== 'freight') need.conductor += shifts; }
  for (const f of c.freight.active) need.driver += 1; return need;
}
// ---- goederen ----
export function freightOffers(c, index, day = c.day) {
  const rng = seeded('fr|' + day), R = index.filter(r => !r.journey && r.km > 30), out = [];
  for (let i = 0; i < 3 && R.length; i++) { const r = R[Math.floor(rng() * R.length)], t = Math.round(600 + rng() * 1600), days = 2 + Math.floor(rng() * 4);
    out.push({ id: `F${day}-${i}`, route: r.id, name: r.name, tonnes: t, days, pay: Math.round(t * r.km * (0.045 + rng() * 0.02)), goods: ['staal', 'containers', 'graan', 'auto\'s', 'chemie', 'hout'][Math.floor(rng() * 6)] }); }
  return out;
}
export function acceptFreight(c, offer, unitId, specs) {
  const u = c.fleet.find(x => x.id === unitId), sp = specs.find(s => s.id === u?.trainId); if (!u || sp?.cat !== 'freight') return { ok: false, why: 'loco' };
  if (c.services.some(s => s.unit === unitId) || c.freight.active.some(f => f.unit === unitId)) return { ok: false, why: 'inuse' };
  c.freight.active.push({ ...offer, unit: unitId, due: c.day + offer.days, left: 1 }); log(c, `${_t('Goederencontract')} ${offer.id}: ${offer.tonnes} t ${offer.goods}`); return { ok: true };
}

// ---- één dag simuleren ----
const HOURF = (h) => (h > 6.5 && h < 9) || (h > 16 && h < 19) ? 1.3 : h < 6 || h > 22 ? 0.4 : 1;
export function simulateDay(c, index, specs) {
  const rng = seeded('day|' + c.day + '|' + c.name), d = { day: c.day, pax: 0, trips: 0, cancelled: 0, rev: 0, pso: 0, freightRev: 0, energy: 0, staff: 0, maint: 0, lease: 0, depots: 0, track: 0, kwh: 0, load: 0, crowded: 0 };
  const need = staffNeed(c, index, specs), short = {}; for (const k in need) short[k] = need[k] > 0 ? Math.min(1, c.staff[k] / need[k]) : 1;
  const crewOk = Math.min(short.driver, short.conductor || 1), loads = [];
  for (const s of c.services) {
    const R = index.find(r => r.id === s.route), u = c.fleet.find(x => x.id === s.unit), sp = specs.find(x => x.id === u?.trainId); if (!R || !u || !sp) continue;
    if (u.state === 'maint') { d.cancelled += s.perDay * 2; continue; }
    const k = catOf(sp), cap = (sp.seats || 300) * 1.3, sts = R.start?.length ? R.start : [{ cat: 1 }, { cat: 1 }], avgKm = R.km * 0.42;
    for (let i = 0; i < s.perDay * 2; i++) {
      const h = (s.start + i * (16 / Math.max(1, s.perDay * 2))) % 24;
      if (rng() > crewOk) { d.cancelled++; continue; }                                  // personeelstekort
      if (u.wear > 0.8 && rng() < (u.wear - 0.8) * 1.5) { d.cancelled++; continue; }       // defect
      const dem = sts.reduce((a, st) => a + 20 + 40 * (st.cat ?? 1), 0) * HOURF(h) * (0.5 + c.sat * 0.7) * Math.pow(1 / s.fare, 0.6) * (0.85 + rng() * 0.3) * (c.day % 7 === 6 || c.day % 7 === 0 ? 0.65 : 1); // dag 6/7 = weekend
      const pax = Math.round(Math.min(cap, dem)); loads.push(pax / (sp.seats || 300)); if (pax / (sp.seats || 300) > 1.05) d.crowded++;
      d.pax += pax; d.trips++; d.rev += pax * avgKm * k.fare * s.fare; d.pso += R.km * (PSO_EUR_KM[sp.cat] || 0); d.kwh += R.km * k.kwh; d.maint += R.km * k.maint; d.track += R.km * TRACK_EUR_KM; u.km += R.km; u.wear = Math.min(1, u.wear + R.km / 120000);
    }
  }
  // goederen: elk actief contract = 1 rit per dag; geleverd bij aankomst, boete bij te laat
  for (const f of c.freight.active.slice()) {
    const R = index.find(r => r.id === f.route), u = c.fleet.find(x => x.id === f.unit), sp = specs.find(x => x.id === u?.trainId); if (!R || !u) continue;
    if (u.state === 'maint' || rng() > short.driver) { if (c.day >= f.due) { c.freight.active.splice(c.freight.active.indexOf(f), 1); log(c, _t('Goederencontract {id} niet geleverd (boete)', { id: f.id })); d.freightRev -= Math.round(f.pay * 0.2); } continue; }
    d.kwh += R.km * catOf(sp).kwh * 1.4; d.maint += R.km * catOf(sp).maint; d.track += R.km * TRACK_EUR_KM * 1.5; u.km += R.km; u.wear = Math.min(1, u.wear + R.km / 100000);
    c.freight.active.splice(c.freight.active.indexOf(f), 1); c.freight.done++; d.freightRev += f.pay; log(c, _t('Goederencontract {id} geleverd: € {p}', { id: f.id, p: f.pay }));
  }
  // onderhoud: eenheden in 'maint' staan de hele dag in het depot en komen 's avonds terug, max. slots per depot
  let slots = c.depots.reduce((a, x) => a + x.slots, 0) * Math.min(1, short.mechanic || 0);
  for (const u of c.fleet) if (u.state === 'maint') { if (slots >= 1) { slots--; const sp = specs.find(s => s.id === u.trainId); d.maint += Math.round(catOf(sp).maint * 900 + u.wear * 40000); u.wear = 0; u.state = 'ok'; } }
  d.energy = d.kwh * ENERGY_EUR_KWH; for (const k in c.staff) d.staff += c.staff[k] * STAFF[k].wage;
  d.lease = c.fleet.filter(u => u.how === 'lease').reduce((a, u) => a + leasePerDay(specs.find(s => s.id === u.trainId)), 0); d.depots = c.depots.length * DEPOT_EUR_DAY;
  d.load = loads.length ? loads.reduce((a, x) => a + x, 0) / loads.length : 0;
  const planned = d.trips + d.cancelled, rel = planned ? d.trips / planned : 1;
  const target = Math.max(0, Math.min(1, 0.35 + 0.5 * rel - 0.25 * (planned ? d.crowded / planned : 0) + 0.15 * (1.2 - c.services.reduce((a, s) => a + s.fare, 0) / Math.max(1, c.services.length))));
  c.sat = r2(c.sat + (target - c.sat) * 0.3);
  for (const k of ['rev', 'pso', 'freightRev', 'energy', 'staff', 'maint', 'lease', 'depots', 'track']) d[k] = Math.round(d[k]);
  d.cost = d.energy + d.staff + d.maint + d.lease + d.depots + d.track; d.profit = d.rev + d.pso + d.freightRev - d.cost; d.sat = c.sat; d.rel = r2(rel); d.load = r2(d.load);
  c.cash = r2(c.cash + d.profit); c.history.push(d); if (c.history.length > 120) c.history.shift(); c.day++; c.freight.offers = freightOffers(c, index);
  if (c.cash < 0) log(c, _t('Negatieve kaspositie: verkoop materieel of schrap verlieslatende diensten'));
  return d;
}
export function stats(c) {
  const H = c.history.slice(-30), sum = (k) => H.reduce((a, d) => a + d[k], 0);
  return { days: H.length, pax: sum('pax'), profit: sum('profit'), rev: sum('rev') + sum('pso') + sum('freightRev'), cost: sum('cost'), trips: sum('trips'), cancelled: sum('cancelled'),
    rel: H.length ? r2(sum('trips') / Math.max(1, sum('trips') + sum('cancelled'))) : 1, load: H.length ? r2(sum('load') / H.length) : 0, kwh: sum('kwh') };
}
