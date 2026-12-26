import { _t } from '../core/i18n.js';
// 10.0 Passenger Experience 3.0: zitplaatskeuze.
// Stoelplan per trein uit de echte samenstelling in data/trains.json (formation + totaal zitplaatsen). Reserveren kan alleen
// bij producten die in werkelijkheid reserveringen kennen (ICE, Eurostar, TGV, Railjet, EC/ECE); NMBS/NS/S-treinen hebben
// vrije plaatskeuze — daar kiest de speler een rijtuig op basis van de (gesimuleerde) bezetting.
// Benaderd: verdeling van de zitplaatsen over de rijtuigen (gelijk), welke rijtuigen eerste klasse zijn (code-heuristiek) en
// de bezetting per rijtuig (rond de gesimuleerde treinbezetting). Zuiver: geen DOM, geen three.js.

export const RESERVATION = /^(ICE|EUR|EST|TGV|OUIGO|Avant|TLK|RJ|RJX|EC|ECE|THA|NJ)$/i;
const LOCO = /^(hle|br1\d\d|br18|re4|re460|vectron|taurus|e464|lineas|loco|lok|class\d)/i;

// passagiersrijtuigen uit de samenstelling (locomotieven eruit); eerste klasse benaderd uit de rijtuigcode
export function coachesOf(spec) {
  const f = (spec && spec.formation) || []; const pax = f.filter(c => !(spec.loco && String(c).startsWith(spec.loco)) && !LOCO.test(String(c)));
  const n = Math.max(1, pax.length), per = Math.max(8, Math.round((spec?.seats || 60 * n) / n));
  const first = pax.map(c => /(^|[^a-z])a$|a$/i.test(String(c).replace(/R$/, '')) && !/ctrl$/i.test(c)); // m7a, …a = A-rijtuig (1e klasse)
  if (!first.some(Boolean) && n >= 3 && /hst|ic|regional/.test(spec?.cat || '')) first[0] = 'mixed'; // gemengd 1e/2e in het kopwagenrijtuig
  return pax.map((code, i) => ({ no: i + 1, code: String(code), cls: first[i] === true ? 1 : first[i] === 'mixed' ? 12 : 2, seats: per }));
}

// deterministische spreiding (zelfde trein → zelfde stoelplan)
function hash(str) { let h = 2166136261; for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) / 4294967295; }

export function seatPlan(train, spec, product) {
  const load = Math.max(0, Math.min(1, train?.load ?? 0.5)), id = String(train?.id ?? 'x');
  const reservation = RESERVATION.test(String(product || train?.run?.product || ''));
  const coaches = coachesOf(spec).map((c, i) => { const k = c.cls === 1 ? 0.55 : 1; const v = 0.7 + 0.6 * hash(id + ':' + i); // kop/staart iets drukker bij de perrontoegang
    const occ = Math.max(0, Math.min(0.98, load * k * v)); return { ...c, occ, free: Math.max(0, Math.round(c.seats * (1 - occ))) }; });
  return { train: id, reservation, coaches, note: reservation ? _t('reservering (plaatsnummer)') : _t('vrije plaatskeuze — rijtuig met bezettingsindicatie'), estimated: true };
}

// stoelnummer in een rijtuig: echt nummerbereik per rijtuig (11–…), eerste vrije in een vaste, deterministische volgorde
export function pickSeat(plan, coachNo, cls, taken = []) {
  const c = plan.coaches.find(x => x.no === coachNo); if (!c) return null;
  if (cls === 1 && c.cls === 2) return { error: _t('Dit rijtuig heeft alleen 2e klasse') };
  if (cls === 2 && c.cls === 1) return { error: _t('Dit rijtuig is 1e klasse') };
  if (c.free <= 0) return { error: _t('Rijtuig vol') };
  // vrije plaatskeuze (NMBS IC/L/S, NS, regionaal): geen plaatsnummer — in werkelijkheid bestaat daar geen plaatsreservering
  if (!plan.reservation) return { coach: coachNo, seat: null, reserved: false, cls: c.cls === 12 ? cls : c.cls };
  const used = new Set(taken.filter(t => t.coach === coachNo).map(t => t.seat)); const start = 11 + Math.floor(hash(plan.train + ':s' + coachNo) * Math.max(1, c.seats - c.free));
  for (let k = 0; k < c.seats; k++) { const seat = 11 + ((start - 11 + k) % c.seats); if (!used.has(seat)) return { coach: coachNo, seat, reserved: plan.reservation, cls: c.cls === 12 ? cls : c.cls }; }
  return { error: _t('Rijtuig vol') };
}

// beste rijtuig voor de gekozen klasse (laagste bezetting)
export function bestCoach(plan, cls) { const ok = plan.coaches.filter(c => cls === 1 ? c.cls !== 2 : c.cls !== 1); return ok.sort((a, b) => a.occ - b.occ)[0] || null; }

// begeleiding in de trein: rijtuignummer van auto-index ci in de getoonde samenstelling (locomotieven tellen niet mee)
export function coachOfCar(spec, ci) { const f = (spec && spec.formation) || []; let no = 0; for (let i = 0; i <= ci && i < f.length; i++) if (!(spec.loco && String(f[i]).startsWith(spec.loco)) && !LOCO.test(String(f[i]))) no++; return no || null; }
export function guidance(seat, curCoach) {
  if (!seat || !curCoach) return null; const d = seat.coach - curCoach;
  if (d === 0) return { here: true, text: seat.reserved ? `${_t('U bent in rijtuig')} ${seat.coach} — ${_t('plaats')} ${seat.seat}` : `${_t('U bent in rijtuig')} ${seat.coach} (${_t('gekozen rijtuig')})` };
  return { here: false, text: _t(seat.reserved ? (Math.abs(d) > 1 ? 'Uw plaats {p} in rijtuig {c}: nog {n} rijtuigen {dir} (u bent in rijtuig {cur})' : 'Uw plaats {p} in rijtuig {c}: nog {n} rijtuig {dir} (u bent in rijtuig {cur})') : (Math.abs(d) > 1 ? 'Uw rijtuig {c}: nog {n} rijtuigen {dir} (u bent in rijtuig {cur})' : 'Uw rijtuig {c}: nog {n} rijtuig {dir} (u bent in rijtuig {cur})'), { p: seat.seat, c: seat.coach, n: Math.abs(d), dir: d > 0 ? _t('naar achteren') : _t('naar voren'), cur: curCoach }) };
}
