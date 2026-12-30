// 9.7 Career 4.0 – scherm, examens, diensten starten en afronden. Logica: gameplay/career4.js.
// Alle lonen zijn virtueel spelgeld (economy.earn); geen echt geld.
import { _t, trMap } from '../core/i18n.js';
import { iconText } from './icons.js';
import * as K from '../gameplay/career4.js';
import { earn } from '../gameplay/economy.js';
import { fmtTime } from '../core/util.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const KIND = trMap({ early: 'Vroege dienst', late: 'Late dienst', night: 'Nachtdienst' });
const MODE = { driver: 'driver', conductor: 'conductor', dispatcher: 'dispatcher' };
const hh = (h) => fmtTime(Math.round(h * 3600)).slice(0, 5);
export const roleName = (D, r, grade) => (D.roles[r].grades ? _t(D.roles[r].grades[grade || 0].nl) : _t(D.roles[r].name.nl));
const licName = (app, k) => { const [t, id] = k.includes(':') ? k.split(':') : ['', k]; return t === 'route' ? ((app.data.index || []).find(r => r.id === id)?.name || id) : id; };

export function career4Html(app) {
  const D = app.data.career4; if (!D) return '';
  const C = app.saves.career(), S = K.state(C), dz = K.dossier(C, D), E = K.employers(D, app.data.index || []);
  const R = S.employer ? K.roster(C, D, app.data.index || [], app.data.trains.trains) : null; app.saves.saveCareer(C);
  const roleSel = K.ROLES.map(r => `<option value="${r}" ${r === S.role ? 'selected' : ''}>${_t(D.roles[r].name.nl)}</option>`).join('');
  const exams = ['theory_conductor', 'theory_dispatcher'].map(x => `<button data-c4exam="${x}">${x === 'theory_conductor' ? _t('Theorie treinbegeleider') : _t('Theorie treindienstleider')}${(C.passed || []).includes(x) ? ' ✓' : ''}</button>`).join('');
  const prac = ['conductor', 'dispatcher'].map(r => S.roles[r].grade >= 1 ? `<span class="muted">${_t(D.roles[r].name.nl)}: ${_t('praktijk ✓')}</span>` : `<button data-c4prac="${r}" ${K.hasTheory(C, D, r) ? '' : 'disabled'}>${_t('Praktijkexamen')} ${D.roles[r].name.nl.toLowerCase()}</button>`).join(' ');
  const shifts = R ? R.shifts.map(s => { const done = S.done.includes(s.id), rt = (app.data.index || []).find(r => r.id === s.cfg?.route);
    return `<div>${done ? '✅' : '▫️'} <b>${esc(s.date)}</b> · ${KIND[s.kind]} ${hh(s.start)}–${hh(s.end)} (${_t('pauze')} ${hh(s.brk.at)}, ${s.brk.min} min) · ${esc(rt?.name || '—')}${s.cfg ? ` · ${esc(app.data.trains.trains.find(t => t.id === s.cfg.trainId)?.name || '')}` : ''} · ± € ${K.wage(C, D, s, 70).toFixed(2)} ${done || !s.cfg ? '' : `<button data-c4shift="${s.id}">${_t('Dienst starten')}</button>`}</div>`; }).join('') : '<p class="muted">' + _t('Nog geen werkgever: solliciteer hieronder.') + '</p>';
  return `<h4>${_t('🧑‍✈️ Loopbaan 4.0')}</h4>
    <div class="rank">${dz.employer ? `<b>${esc(_t(dz.employer.name))}</b> · ${esc(roleName(D, S.role, S.roles[S.role].grade))} · € ${K.hourly(C, D).toFixed(2)}${_t('/u (spelgeld)')}` : _t('Geen werkgever')}</div>
    <div class="row"><select id="c4Emp">${E.map(e => `<option value="${e.id}" ${e.id === S.employer ? 'selected' : ''}>${esc(_t(e.name))} (${e.routes} ${_t('routes')})</option>`).join('')}</select><select id="c4Role">${roleSel}</select><button id="c4Apply">${S.employer ? _t('Solliciteren / wisselen') : _t('Solliciteren')}</button></div>
    <div class="row">${exams}</div><div class="row">${prac}</div>
    <h4>${_t('📅 Dienstrooster week')} ${esc(R?.week || '')}</h4><div class="reports">${shifts}</div>
    <h4>${_t('🪪 Bevoegdheden')}</h4><p>${_t('Treintypes:')} ${dz.lic.types.map(esc).join(', ') || '—'}<br>${_t('Routekennis:')} ${dz.lic.routes.map(k => esc(licName(app, 'route:' + k))).join(', ') || '—'}<br>${_t('Internationaal:')} ${dz.lic.countries.map(esc).join(', ') || '—'}</p>
    <p class="muted small">${_t('Routekennis na 2 foutloze ritten, internationale bevoegdheid na 2 ritten met ≥ 2 sterren in dat land. Zonder bevoegdheid rij je een begeleide leerrit (spelen blijft mogelijk).')}</p>
    <h4>${_t('📈 Beoordelingen en loon')}</h4><div class="reports">${dz.reviews.map(r => `<div>${esc(_t(D.roles[r.role].name.nl))}: <b>${r.grade}</b> ${_t('(gemiddeld')} ${r.avg}${r.spads ? ', ' + _t('STS') : ''})</div>`).join('') || '—'}${dz.pay.map(p => `<div>${esc(p.date)} · ${KIND[p.kind]} · ${p.hours} u · € ${p.eur.toFixed(2)}</div>`).join('')}</div>
    <p>${_t('Totaal:')} ${_t('{n} diensten · {h} u · € {p} spelgeld', { n: dz.shifts, h: dz.hours, p: dz.totalPay.toFixed(2) })}</p>
    <details><summary>${_t('Persoonlijk dossier')}</summary><div class="reports">${dz.log.slice().reverse().map(l => `<div><small>${new Date(l.t).toLocaleDateString()}</small> ${esc(l.txt)}</div>`).join('') || '—'}</div></details>`;
}

export function wireCareer4(ui, root) {
  const app = ui.app, D = app.data.career4; if (!D || !root) return;
  const q = (s) => root.querySelector(s);
  q('#c4Apply') && (q('#c4Apply').onclick = () => { const C = app.saves.career(), r = K.apply(C, D, q('#c4Emp').value, q('#c4Role').value); app.saves.saveCareer(C);
    ui.toast(!r.ok ? (r.why === 'already' ? _t('Je werkt daar al in die functie') : _t('Sollicitatie mislukt')) : r.status === 'hired' ? _t('Aangenomen') : _t('Eerst opleiding: leg het theorie-examen af'), r.ok ? 'good' : 'bad'); ui.career(); });
  root.querySelectorAll('[data-c4exam]').forEach(b => b.onclick = () => theory4(ui, b.dataset.c4exam));
  root.querySelectorAll('[data-c4prac]').forEach(b => b.onclick = () => practicalStart(ui, b.dataset.c4prac));
  root.querySelectorAll('[data-c4shift]').forEach(b => b.onclick = () => { const C = app.saves.career(), sh = K.state(C).roster?.shifts.find(s => s.id === b.dataset.c4shift); if (sh) startShift(ui, sh); });
}

export function theory4(ui, examId) {
  const D = ui.app.data.career4, Q = D.questions[examId], order = Q.map((_, i) => i).sort(() => Math.random() - 0.5), ans = []; let i = 0;
  const ask = () => {
    if (i >= order.length) { const C = ui.app.saves.career(), r = K.gradeTheory(C, D, examId, ans); ui.app.saves.saveCareer(C);
      ui.modal(`<h3>${r.pass ? _t('Geslaagd') : _t('Niet geslaagd')}</h3><p>${r.right}/${r.total} (${_t('nodig:')} ${D.exams[examId].pass})</p><button class="primary" id="mOk">OK</button>`); document.getElementById('mOk').onclick = () => { ui.closeModal(); ui.career(); }; return; }
    const qi = order[i], qq = Q[qi], opts = qq.a.map((a, k) => [a, k]).sort(() => Math.random() - 0.5);
    ui.modal(`<div class="muted">${i + 1}/${order.length}</div><h3>${esc(_t(qq.q.nl))}</h3>${opts.map(([a, k]) => `<button class="answer" data-k="${k}">${esc(_t(a.nl))}</button>`).join('')}`);
    document.querySelectorAll('.answer').forEach(b => b.onclick = () => { ans[qi] = +b.dataset.k; i++; ask(); });
  };
  ask();
}

async function launch(ui, cfg) {
  const app = ui.app; try { await app.selectRoute(cfg.route); } catch (e) { return ui.toast(_t('Route niet geladen: ') + e.message, 'bad'); }
  const term = app.data.route.stations.filter(s => s.layout); cfg.from ||= (cfg.dir > 0 ? term[0] : term.at(-1))?.id;
  if (cfg.mode === 'dispatcher') cfg.from = term[Math.floor(term.length / 2)]?.id || cfg.from;
  document.getElementById('phone')?.setAttribute('hidden', ''); app.start(cfg);
}
export function startShift(ui, sh) { return launch(ui, { ...sh.cfg, mode: MODE[sh.role], shift: { id: sh.id, role: sh.role } }); }
function practicalStart(ui, role) {
  const app = ui.app, C = app.saves.career(), S = K.state(C), D = app.data.career4, E = D.employers.find(e => e.id === S.employer);
  const idx = (app.data.index || []).filter(r => !r.journey && r.km && (!E || (r.countries || [r.country]).includes(E.cc)));
  const R = idx[Math.floor(Math.random() * idx.length)]; if (!R) return ui.toast(_t('Geen route beschikbaar'), 'bad');
  const tr = app.data.trains.trains.find(t => t.id === R.defaultTrain) || app.data.trains.trains[0];
  launch(ui, { route: R.id, trainId: tr.id, dir: 1, time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, traffic: true, events: false, difficulty: 'advanced', mode: MODE[role], practical4: role });
}

// na een rit (driver/conductor): bevoegdheden, dienst, praktijkexamen treinbegeleider
export function afterDrive(app, { report, sim }) {
  const D = app.data.career4, g = app.game; if (!D || !g || g.cfg?.exam) return [];
  const C = app.saves.career(), S = K.state(C), E = D.employers.find(e => e.id === S.employer), out = [];
  const R = (app.data.index || []).find(r => r.id === g.cfg.route || r.id === app.data.routeId), spad = (report.events || []).some(e => e.kind === 'spad');
  if (g.mode === 'driver' && R) { const r = K.recordTrip(C, { route: R.id, countries: R.countries || [R.country], trainId: sim.spec.id, trains: app.data.trains.trains, stars: report.stars, spad, home: E?.cc }); for (const x of r.gained) out.push('🪪 ' + _t('Bevoegdheid:') + ' ' + x); }
  if (g.cfg.practical4 === 'conductor') { const r = K.practical(C, D, 'conductor', { stars: report.stars, spad }); if (r.ok) out.push(r.pass ? _t('🎓 Praktijkexamen treinbegeleider geslaagd') : _t('🎓 Praktijkexamen niet geslaagd (min. 2 sterren, geen STS)')); }
  if (g.cfg.shift) out.push(...finishShift(app, C, g.cfg.shift.id, { score: report.total, spad, label: sim.spec.name }));
  app.saves.saveCareer(C); return out;
}
function finishShift(app, C, id, res) {
  const D = app.data.career4, r = K.completeShift(C, D, id, res); if (!r.ok) return [];
  earn(r.pay, _t('Loon dienst') + ' ' + id.split(':')[0] + ' (' + (res.label || '') + ')', 'job', app.game?.time); const out = [`💶 ${_t('Dienstloon')} € ${r.pay.toFixed(2)} (${_t('spelgeld')})`];
  if (r.review) out.push(`📈 ${_t('Beoordeling {g} (gemiddeld {a})', { g: r.review.grade, a: r.review.avg })}`); if (r.promoted) out.push('⭐ ' + _t('Promotie!')); return out;
}
// dienstleider: knop "Dienst afsluiten" in het bedieningspaneel (alleen bij een dienst of praktijkexamen)
export function mountDispatchEnd(app, g) {
  const el = document.getElementById('dispatch'); if (!el || !(g.cfg.shift || g.cfg.practical4 === 'dispatcher')) return;
  el.querySelector('.dispEnd')?.remove(); const b = document.createElement('button'); b.className = 'dispEnd primary'; b.innerHTML = iconText(_t('🏁 Dienst afsluiten')); b.style.cssText = 'position:absolute;right:12px;top:12px;z-index:3'; el.appendChild(b);
  b.onclick = () => {
    const st = app.ui.disp.shiftStats(), score = K.dispatchScore(st), D = app.data.career4, C = app.saves.career(), out = [_t('Score {s} · {m} min · {r} rijwegen · vertraging {a} → {b} s', { s: score, m: Math.round(st.minutes), r: st.routesSet, a: Math.round(st.delayStart), b: Math.round(st.delayEnd) })];
    if (g.cfg.practical4 === 'dispatcher') { const r = K.practical(C, D, 'dispatcher', { score, minutes: st.minutes, spad: st.spads > 0 }); if (r.ok) out.push(r.pass ? _t('🎓 Praktijkexamen geslaagd') : _t('🎓 Niet geslaagd (min. {p} punten en {m} min)', { p: D.roles.dispatcher.practical.minScore, m: D.roles.dispatcher.practical.minMinutes })); }
    if (g.cfg.shift) out.push(...finishShift(app, C, g.cfg.shift.id, { score, spad: st.spads > 0, label: 'verkeersleiding' }));
    app.saves.saveCareer(C); app.ui.modal(`<h3>${_t('Dienst afgesloten')}</h3>${out.map(x => `<p>${esc(x)}</p>`).join('')}<button class="primary" id="mOk">OK</button>`);
    document.getElementById('mOk').onclick = () => { app.ui.closeModal(); app.leave?.(); };
  };
}
