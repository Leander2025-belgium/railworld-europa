// 9.7 Career 4.0: loopbaan voor machinist, treinbegeleider en treindienstleider.
// Pure logica (geen DOM): werkgevers, sollicitaties, opleiding, bevoegdheden (treintype, routekennis, land),
// dienstroosters (vroeg/laat/nacht met pauzes), loon in VIRTUEEL spelgeld, beoordelingen, promoties, dossier.
// Staat leeft in het bestaande loopbaanbestand (saves.career()) onder C.c4; de 8.x–9.6-velden blijven ongewijzigd.
import { _t } from '../core/i18n.js';
import { seeded } from './contracts.js';
import { randomService } from './scenarios.js';

export const ROLES = ['driver', 'conductor', 'dispatcher'];
export const SHIFTS = { early: { start: 5.5, len: 8 }, late: { start: 13.5, len: 8 }, night: { start: 21.5, len: 8 } };
const ROUTE_KNOW_TRIPS = 2, COUNTRY_TRIPS = 2, TYPE_TRIPS = 1, REVIEW_EVERY = 5;

export function state(C) {
  C.c4 ||= {};
  const S = C.c4;
  S.role ||= 'driver'; S.employer ??= null; S.apps ||= []; S.dossier ||= [];
  S.roles ||= {}; for (const r of ROLES) S.roles[r] ||= { grade: 0, xp: 0, shifts: 0 };
  S.lic ||= {}; S.lic.types ||= {}; S.lic.routes ||= {}; S.lic.countries ||= {};
  S.roster ||= null; S.done ||= []; S.pay ||= []; S.reviews ||= []; S.scores ||= [];
  return S;
}
const note = (S, txt, now) => { S.dossier.push({ t: now ?? Date.now(), txt }); if (S.dossier.length > 200) S.dossier.shift(); };

// ---- werkgevers en sollicitaties ----
export function employers(D, index = []) {
  return D.employers.map(e => ({ ...e, routes: index.filter(r => !r.journey && (r.countries || [r.country]).includes(e.cc)).length })).filter(e => e.routes > 0);
}
// theorie voor een rol behaald? (machinist: het bestaande theorie-examen)
export function hasTheory(C, D, role) { return (C.passed || []).includes(D.roles[role].exam); }
export function practicalOk(S, role) { return role === 'driver' ? true : S.roles[role].grade >= 1; }
// solliciteren: zonder theorie → opleiding (status 'training'); met theorie → aangenomen
export function apply(C, D, empId, role, now) {
  const S = state(C), E = D.employers.find(e => e.id === empId); if (!E || !ROLES.includes(role)) return { ok: false, why: 'unknown' };
  if (S.employer === empId && S.role === role) return { ok: false, why: 'already' };
  const theory = hasTheory(C, D, role), status = theory ? 'hired' : 'training';
  const app = { emp: empId, role, status, at: now ?? Date.now() }; S.apps.push(app); if (S.apps.length > 40) S.apps.shift();
  if (status === 'hired') {
    const prev = S.employer; S.employer = empId; S.role = role; S.roster = null;
    note(S, `${prev && prev !== empId ? _t('Werkgever gewisseld naar') : _t('Aangenomen bij')} ${_t(E.name)} ${_t('als')} ${_t(D.roles[role].name.nl)}`, now);
  } else note(S, _t('Sollicitatie {emp} ({role}): eerst opleiding en theorie-examen', { emp: _t(E.name), role: _t(D.roles[role].name.nl) }), now);
  return { ok: true, status };
}
// theorie-examen voor treinbegeleider of treindienstleider afleggen (antwoorden = gekozen indexen)
export function gradeTheory(C, D, examId, answers) {
  const Q = D.questions[examId]; if (!Q) return { ok: false, why: 'unknown' };
  const right = Q.reduce((n, q, i) => n + (answers[i] === q.ok ? 1 : 0), 0), pass = right >= D.exams[examId].pass;
  if (pass && !(C.passed ||= []).includes(examId)) { C.passed.push(examId); note(state(C), _t('Theorie-examen {id} geslaagd ({ok}/{n})', { id: examId, ok: right, n: Q.length })); }
  return { ok: true, right, total: Q.length, pass };
}

// ---- bevoegdheden ----
const famOf = (trains, id) => trains.find(t => t.id === id)?.family || id;
export function recordTrip(C, { route, countries = [], trainId, trains = [], stars = 0, spad = false, home = null }) {
  const S = state(C), L = S.lic; if (spad || stars < 1) return { gained: [] };
  const gained = [], fam = famOf(trains, trainId);
  const t = L.types[fam] = (L.types[fam] || 0) + 1; if (t === TYPE_TRIPS) gained.push('type:' + fam);
  const r = L.routes[route] ||= { trips: 0 }; r.trips++; r.last = Date.now(); if (r.trips === ROUTE_KNOW_TRIPS) gained.push('route:' + route);
  for (const cc of countries) { if (cc === home) continue; if (stars < 2) continue; const c = L.countries[cc] = (L.countries[cc] || 0) + 1; if (c === COUNTRY_TRIPS) gained.push('country:' + cc); }
  for (const g of gained) note(S, _t('Bevoegdheid behaald:') + ' ' + g);
  return { gained };
}
// mag de speler deze rit zelfstandig rijden? Ontbrekende bevoegdheden = begeleide leerrit (blokkeert het spel niet)
export function check(C, D, career, { route, countries = [], trainId, trains = [] }) {
  const S = state(C), L = S.lic, missing = [], E = D.employers.find(e => e.id === S.employer), home = E?.cc;
  const allowed = new Set(career.ranks.slice(0, (C.rank || 0) + 1).flatMap(r => r.trains)); if (!allowed.has(trainId)) missing.push('rank');
  if (!(L.types[famOf(trains, trainId)] >= TYPE_TRIPS)) missing.push('type');
  if (!(L.routes[route]?.trips >= ROUTE_KNOW_TRIPS)) missing.push('route');
  for (const cc of countries) if (cc !== home && !(L.countries[cc] >= COUNTRY_TRIPS)) missing.push('country:' + cc);
  return { solo: missing.length === 0, missing };
}

// ---- dienstrooster ----
export const weekOf = (d = new Date()) => { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate())); const day = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - day); return t.toISOString().slice(0, 10); };
// werkdagen ma–vr; ploeg wisselt per week (vroeg → laat → nacht); pauze 30 min na de eerste helft (>6 u werk)
export function roster(C, D, index, trains, week = weekOf()) {
  const S = state(C); if (!S.employer) return null; if (S.roster?.week === week && S.roster.emp === S.employer && S.roster.role === S.role) return S.roster;
  const E = D.employers.find(e => e.id === S.employer), rng = seeded(week + '|' + S.employer + '|' + S.role);
  const wn = Math.floor(Date.parse(week) / 604800000), kind = ['early', 'late', 'night'][wn % 3];
  const mine = index.filter(r => !r.journey && r.km && (r.countries || [r.country]).includes(E.cc));
  const shifts = []; for (let d = 0; d < 5; d++) {
    const date = new Date(Date.parse(week) + d * 86400000).toISOString().slice(0, 10), sh = SHIFTS[kind];
    const own = trains.filter(t => t.country === E.cc), cfg = mine.length ? randomService(mine, own.length ? own : trains, rng) || randomService(mine, trains, rng) : null; // materieel van het eigen land if (cfg) cfg.time = Math.round((sh.start + 0.75) * 3600) % 86400;
    if (cfg && kind === 'night') cfg.weather = 'clear';
    shifts.push({ id: `${week}:${S.employer}:${S.role}:${d}`, date, kind, start: sh.start, end: (sh.start + sh.len) % 24, hours: sh.len,
      brk: { at: (sh.start + sh.len / 2) % 24, min: 30 }, role: S.role, cfg, place: cfg ? (mine.find(r => r.id === cfg.route)?.from || '') : '' });
  }
  S.roster = { week, emp: S.employer, role: S.role, kind, shifts }; return S.roster;
}
export function hourly(C, D, role = state(C).role) {
  const S = state(C), E = D.employers.find(e => e.id === S.employer) || { wage: 1 }, R = D.roles[role];
  const lvl = role === 'driver' ? (C.rank || 0) : S.roles[role].grade; return Math.round(R.hourly[Math.min(lvl, R.hourly.length - 1)] * E.wage * 100) / 100;
}
// loon voor een dienst: uren × uurloon, nachttoeslag 25 %, weekendtoeslag 15 %; prestatie bepaalt de bonus (max 10 %)
export function wage(C, D, shift, score = 70) {
  const base = hourly(C, D, shift.role) * shift.hours, night = shift.kind === 'night' ? 0.25 : 0, wd = new Date(shift.date + 'T12:00:00Z').getUTCDay(), we = wd === 0 || wd === 6 ? 0.15 : 0;
  const bonus = Math.max(0, Math.min(0.1, (score - 60) / 400)); return Math.round(base * (1 + night + we + bonus) * 100) / 100;
}
// dienst afronden met een score (0-100): loon, XP, statistiek, beoordeling elke 5 diensten, promotie
export function completeShift(C, D, shiftId, { score, spad = false, label = '' }, now) {
  const S = state(C), sh = S.roster?.shifts.find(s => s.id === shiftId); if (!sh) return { ok: false, why: 'unknown' };
  if (S.done.includes(shiftId)) return { ok: false, why: 'done' };
  S.done.push(shiftId); if (S.done.length > 120) S.done.shift();
  const sc = spad ? Math.min(score, 30) : score, pay = wage(C, D, sh, sc), R = S.roles[sh.role]; R.shifts++; R.xp += Math.round(40 + sc);
  S.scores.push({ role: sh.role, score: sc, spad, at: now ?? Date.now() }); if (S.scores.length > 60) S.scores.shift();
  S.pay.push({ id: shiftId, date: sh.date, kind: sh.kind, hours: sh.hours, eur: pay, label }); if (S.pay.length > 60) S.pay.shift();
  note(S, _t('Dienst {d} ({k}) afgerond: score {s}, loon € {p}', { d: sh.date, k: sh.kind, s: Math.round(sc), p: pay.toFixed(2) }), now);
  let review = null, promoted = false;
  if (R.shifts % REVIEW_EVERY === 0) { review = makeReview(S, sh.role, now); promoted = maybePromote(S, D, sh.role, now); }
  return { ok: true, pay, xp: Math.round(40 + sc), review, promoted };
}
function makeReview(S, role, now) {
  const last = S.scores.filter(s => s.role === role).slice(-REVIEW_EVERY), avg = last.reduce((a, s) => a + s.score, 0) / Math.max(1, last.length), spads = last.filter(s => s.spad).length;
  const grade = spads ? 'D' : avg >= 85 ? 'A' : avg >= 72 ? 'B' : avg >= 60 ? 'C' : 'D', rv = { role, avg: Math.round(avg), spads, grade, at: now ?? Date.now() };
  S.reviews.push(rv); if (S.reviews.length > 30) S.reviews.shift(); note(S, _t('Beoordeling {r}: {g} (gemiddeld {a})', { r: role, g: grade, a: rv.avg }), now); return rv;
}
function maybePromote(S, D, role, now) {
  if (role === 'driver') return false; // machinist: rangen + praktijkexamens van het bestaande systeem
  const R = S.roles[role], P = D.promote, nx = R.grade + 1, grades = D.roles[role].grades; if (nx >= grades.length || nx < 2) return false;
  const rv = S.reviews.filter(r => r.role === role).slice(-1)[0]; if (R.shifts >= P.shifts[nx] && rv && rv.avg >= P.minReview[nx] && !rv.spads) { R.grade = nx; note(S, `Promotie: ${grades[nx].nl}`, now); return true; }
  return false;
}
// praktijkexamen treinbegeleider (rit in conducteurmodus) of treindienstleider (dienstleidersessie)
export function practical(C, D, role, { stars = 0, score = 0, minutes = 0, spad = false }, now) {
  const S = state(C), R = S.roles[role], P = D.roles[role].practical; if (!P || R.grade >= 1) return { ok: false, why: R.grade >= 1 ? 'done' : 'na' };
  if (!hasTheory(C, D, role)) return { ok: false, why: 'theory' };
  const pass = !spad && (role === 'conductor' ? stars >= P.minStars : score >= P.minScore && minutes >= P.minMinutes);
  if (pass) { R.grade = 1; note(S, _t('Praktijkexamen {r} geslaagd', { r: _t(D.roles[role].name.nl) }), now); }
  return { ok: true, pass };
}
// score voor een dienst als treindienstleider: gemeten op het echte verkeer (vertraging bij begin en einde, conflicten, STS)
export function dispatchScore({ minutes = 0, delayStart = 0, delayEnd = 0, routesSet = 0, conflicts = 0, spads = 0 }) {
  if (minutes < 1) return 0; const trend = Math.max(-30, Math.min(30, (delayStart - delayEnd) / 6)); // seconden gemiddelde vertraging gewonnen
  const s = 65 + trend + Math.min(10, routesSet) - conflicts * 4 - spads * 40; return Math.max(0, Math.min(100, Math.round(s)));
}
// alles samen voor het dossier/de RailPhone
export function dossier(C, D) {
  const S = state(C), E = D.employers.find(e => e.id === S.employer);
  const totalPay = S.pay.reduce((a, p) => a + p.eur, 0), hours = S.pay.reduce((a, p) => a + p.hours, 0);
  return { employer: E || null, role: S.role, roles: S.roles, lic: { types: Object.keys(S.lic.types).filter(k => S.lic.types[k] >= TYPE_TRIPS), routes: Object.keys(S.lic.routes).filter(k => S.lic.routes[k].trips >= ROUTE_KNOW_TRIPS), countries: Object.keys(S.lic.countries).filter(k => S.lic.countries[k] >= COUNTRY_TRIPS) },
    reviews: S.reviews.slice(-5), pay: S.pay.slice(-10), totalPay: Math.round(totalPay * 100) / 100, hours, shifts: S.done.length, log: S.dossier.slice(-20) };
}
