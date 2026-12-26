// 9.7 Life Simulation – koppeling met de game (behoeften verlopen in speltijd, slapen, eten, kleding op de avatar,
// agendaherinneringen) en de RailPhone-apps Ik, Agenda, Reishistoriek en Statistieken. Logica: gameplay/life.js.
import { _t } from '../core/i18n.js';
import * as L from '../gameplay/life.js';
import * as H from '../gameplay/housing.js';
import * as K4 from '../gameplay/career4.js';
import * as Co from '../gameplay/company.js';
import { phoneMessage } from './railphone.js';
import { fmtTime } from '../core/util.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const EAT_HERE = new Set(['eatery', 'restaurant', 'bar', 'bistro', 'coffee']);
export const gameDate = (g) => { const d = new Date(); d.setUTCDate(d.getUTCDate() + (g?.daysPassed || 0)); return d.toISOString().slice(0, 10); }; // speldag = vandaag + geslapen dagen
const hourOf = (g) => (((g?.time || 0) % 86400) + 86400) % 86400 / 3600;

// aankoop in een winkel: ter plaatse consumeren (horeca) of in de inventaris
export function lifeBought(type, name, ui) {
  const s = L.state(), k = L.itemKind(name);
  if (EAT_HERE.has(type) && (k.kind === 'food' || k.kind === 'drink')) { L.eat(s, name); ui?.toast?.(`🍽 ${name}: ${_t('verzadiging {f} %, energie {e} %', { f: Math.round(s.food), e: Math.round(s.energy) })}`, 'info'); }
  else L.addItem(s, name);
  L.saveState(s);
}
// elke ~2 s vanuit de hoofdlus
let last = 0, warned = '';
export function lifeTick(app) {
  const g = app.game; if (!g || !g.running) return; const now = performance.now(); if (now - last < 2000) return; last = now;
  const s = L.state(); L.tick(s, g.time, { working: g.mode === 'driver' || g.mode === 'conductor' || g.mode === 'dispatcher' });
  // slapen: duur meten tussen begin en einde van game.citySleep
  if (g.citySleep && s.sleepFrom == null) s.sleepFrom = g.time;
  if (!g.citySleep && s.sleepFrom != null) { const hrs = ((g.time - s.sleepFrom) % 86400 + 86400) % 86400 / 3600; L.sleep(s, hrs); s.t = g.time; s.sleepFrom = null; }
  const w = L.warnings(s).join(' '); if (w && w !== warned) app.ui.toast('⚠ ' + w, 'info'); warned = w;
  // agenda
  const C = app.saves?.career(), D = app.data?.career4, R = C && D ? K4.state(C).roster : null, date = gameDate(g), HS = H.state();
  for (const e of L.due(s, date, hourOf(g), L.dayAgenda(s, date, { roster: R, hotel: HS.hotel, home: null }))) { app.ui.toast('📅 ' + e.text + ' (' + fmtTime(Math.round(e.hour * 3600), false) + ')', 'info'); phoneMessage('Agenda', e.text, g.time); }
  L.saveState(s); outfit(g, s);
}
// kleding: kleur van jas/bovenstuk op de eenvoudige avatar (het geanimeerde model heeft één vaste textuur)
function outfit(g, s) { const av = g.avatar; if (!av) return; const top = s.worn.coat || s.worn.top, col = top ? L.CLOTHES[top].color : 0x2c5d8f; const body = av.children[0]; if (body?.material && body.material.color.getHex() !== col) body.material.color.setHex(col); }
// rit afgerond (machinist/begeleider) of reis als reiziger
export function lifeTrip(app, trip) { const s = L.state(); L.addTrip(s, trip); L.saveState(s); }

// ---- RailPhone-apps ----
const bar = (v) => `<div style="background:#2a3340;border-radius:4px;height:8px;margin:4px 0"><div style="width:${Math.round(v)}%;height:8px;border-radius:4px;background:${v > 50 ? 'var(--ok,#4c8)' : v > 25 ? '#e0a030' : '#d05050'}"></div></div>`;
export function meApp(ui) {
  const s = L.state(), inv = Object.entries(s.inv);
  return `<div class="ticket">${_t('Stemming:')} <b>${L.mood(s)}</b><br>${_t('Energie')} ${Math.round(s.energy)} %${bar(s.energy)}${_t('Verzadiging')} ${Math.round(s.food)} %${bar(s.food)}</div>`
    + L.warnings(s).map(w => `<p>⚠ ${esc(w)}</p>`).join('')
    + `<h4>${_t('Inventaris')}</h4>` + (inv.length ? inv.map(([n, c]) => { const k = L.itemKind(n), worn = k.kind === 'clothes' && s.worn[k.slot] === n;
      return `<div class="conn">${esc(n)} × ${c} ${k.kind === 'food' || k.kind === 'drink' ? `<button data-rp="lifeuse" data-n="${esc(n)}">${k.kind === 'food' ? 'Eten' : 'Drinken'}</button>` : k.kind === 'clothes' ? `<button data-rp="lifeuse" data-n="${esc(n)}">${worn ? _t('Uittrekken') : _t('Dragen')}</button>` : ''}</div>`; }).join('') : '<p class="muted small">' + _t('Leeg. Koop iets in een winkel (spelgeld).') + '</p>')
    + `<h4>${_t('Draagt')}</h4><p>${Object.values(s.worn).filter(Boolean).map(esc).join(', ') || '—'}</p><p class="muted small">${_t('Kleur van jas/bovenstuk zichtbaar op de eenvoudige avatar (derde persoon).')}</p>`;
}
export function agendaApp(ui) {
  const g = ui.g, app = ui.app, s = L.state(), date = gameDate(g), C = app.saves?.career(), D = app.data?.career4, R = C && D ? K4.state(C).roster : null, HS = H.state();
  const items = L.dayAgenda(s, date, { roster: R, hotel: HS.hotel, home: HS.home }); const up = s.agenda.filter(e => e.date > date).slice(0, 6);
  return `<h4>${_t('Vandaag (')}${esc(date)})</h4>` + (items.map(e => `<div class="conn"><b>${fmtTime(Math.round(e.hour * 3600), false)}</b> ${esc(e.text)}${e.kind === 'own' ? ` <button data-rp="lifedel" data-id="${e.id}">✕</button>` : ''}${e.kind === 'shift' && e.place ? ` <button data-rp="plan">${_t('Route naar werk')}</button>` : ''}</div>`).join('') || '<p class="muted">' + _t('Niets gepland.') + '</p>')
    + (up.length ? `<h4>${_t('Later')}</h4>` + up.map(e => `<div class="conn">${esc(e.date)} ${fmtTime(Math.round(e.hour * 3600), false)} ${esc(e.text)} <button data-rp="lifedel" data-id="${e.id}">✕</button></div>`).join('') : '')
    + `<h4>${_t('Afspraak toevoegen')}</h4><input id="agDate" type="date" value="${date}"><input id="agHour" type="time" value="12:00"><input id="agText" placeholder=_t('Bv. lunch in Brugge') maxlength="80"><button data-rp="lifeadd">${_t('Toevoegen')}</button>`;
}
export function historyApp(ui) {
  const s = L.state(), st = L.tripStats(s);
  return `<div class="ticket">${_t('{n} ritten · {km} km · {d} als personeel · {r} als reiziger', { n: st.n, km: st.km, d: st.driven, r: st.rode })}<br>${_t('Landen:')} ${st.countries.join(', ') || '—'}</div>`
    + (s.trips.slice().reverse().slice(0, 25).map(t => `<div class="conn">${new Date(t.at).toLocaleDateString()} · ${t.role === 'passenger' ? '🧳' : t.role === 'conductor' ? '🎫' : '🚆'} ${esc(t.title || '')}<br><small>${t.km ? Math.round(t.km) + ' km' : ''}${t.stars != null ? ' · ' + '★'.repeat(t.stars) : ''}</small></div>`).join('') || '<p class="muted">' + _t('Nog geen ritten.') + '</p>');
}
export function statsApp(ui) {
  const app = ui.app, C = app.saves?.career(), s = L.state(), co = Co.load(), st = C?.stats || {};
  const D = app.data?.career4, dz = C && D ? K4.dossier(C, D) : null, cs = co ? Co.stats(co) : null;
  const rows = [[_t('Rang machinist'), _t(app.data?.career?.ranks?.[C?.rank || 0]?.name?.nl || '—')], ['XP', C?.xp ?? 0], [_t('Kilometers gereden'), Math.round(st.km || 0)], [_t('Haltes'), st.stops || 0], [_t('Stipt (≤ 1 min)'), st.onTime || 0], [_t('STS-passages'), st.spads || 0], [_t('Diensten (Loopbaan 4.0)'), dz?.shifts ?? 0], [_t('Verdiend loon (spelgeld)'), dz ? '€ ' + dz.totalPay.toFixed(2) : '—'], [_t('Nachten geslapen'), s.days], [_t('Reizen in geschiedenis'), s.trips.length]];
  if (cs) rows.push([_t('Maatschappij: dagen'), co.day - 1], [_t('Maatschappij: reizigers (30 d)'), cs.pax], [_t('Maatschappij: resultaat (30 d)'), '€ ' + Math.round(cs.profit)]);
  return `<table>${rows.map(([k, v]) => `<tr><td>${esc(k)}</td><td style="text-align:right"><b>${esc(v)}</b></td></tr>`).join('')}</table>`;
}
export function lifeAct(ui, a, d) {
  const s = L.state();
  if (a === 'lifeuse') { const r = L.use(s, d.n); L.saveState(s); ui.toast(r.ok ? (r.worn != null ? (r.worn ? _t('Aangetrokken:') : _t('Uitgetrokken:')) + ' ' + d.n : _t('Verzadiging {f} %, energie {e} %', { f: Math.round(s.food), e: Math.round(s.energy) })) : _t('Niet mogelijk'), r.ok ? 'good' : 'bad'); return ui.phone('me'); }
  if (a === 'lifeadd') { const date = document.getElementById('agDate').value, [hh, mm] = (document.getElementById('agHour').value || '12:00').split(':').map(Number), text = document.getElementById('agText').value.trim(); const r = L.addEvent(s, { date, hour: hh + mm / 60, text }); L.saveState(s); if (!r.ok) ui.toast(_t('Vul een tekst in'), 'bad'); return ui.phone('agenda'); }
  if (a === 'lifedel') { L.removeEvent(s, d.id); L.saveState(s); return ui.phone('agenda'); }
}
