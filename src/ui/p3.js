// 7.2 (P3): schermen voor uitdagingen, willekeurige dienst, scenario-editor en livrei-editor.
import { t, _t } from '../core/i18n.js';
import { fmtTime, parseTime } from '../core/util.js';
import { compat } from '../core/compat.js';
import { settings } from '../core/settings.js';
import { CHALLENGES, scenarioName, GOALS, SEASONS, WEATHERS, evaluateGoals, passed, loadScenarios, saveScenario, deleteScenario, bestScores, recordResult, exportJSON, importJSON, toStartCfg, randomService, sanitizeScenario } from '../gameplay/scenarios.js';
import { PRESETS, LIVERY_KEYS, customLiveries, setLivery, applyLiveries, cleanLivery } from '../trains/liveries.js';
import { clearTemplateCache } from '../trains/builder.js';
import { studioHtml, readStudio, drawPreview, showValidation, studioHistory, studioDefaults } from './studioui.js';
import { routeGeom } from '../gameplay/studio.js';

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const goalTxt = (goals) => Object.entries(goals || {}).map(([k, v]) => t('goal.' + k, { v })).join(' · ') || t('p3.noGoals');
const routeName = (app, id) => app.data.index.find(r => r.id === id)?.name || id;
const trainName = (app, id) => app.data.trains.trains.find(x => x.id === id)?.name || id;
const download = (name, text) => { const a = document.createElement('a'); a.download = name; a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };

// ---------- uitdagingen + eigen scenario's ----------
export function challengesScreen(ui) {
  const app = ui.app; ui.show('p3Screen'); const best = bestScores();
  const card = (s, own) => { const b = best[s.id]; return `<div class="p3card"><h3>${esc(scenarioName(s))}</h3><div class="muted small">${esc(routeName(app, s.route))}<br>${esc(trainName(app, s.trainId))} · ${fmtTime(s.time).slice(0, 5)} · ${t('season.' + s.season)} · ${t('weather.' + s.weather)}</div>
    <div class="goals">🎯 ${esc(goalTxt(s.goals))}</div><div class="best">${b ? (b.ok ? '🏆 ' : '') + t('p3.best', { v: b.total, d: b.date }) : t('p3.notPlayed')}</div>
    <div class="row"><button class="primary" data-play="${esc(s.id)}">▶ ${t('p3.play')}</button>${own ? `<button data-edit="${esc(s.id)}">✎</button><button data-exp="${esc(s.id)}">${_t('⤓ JSON')}</button><button data-del="${esc(s.id)}">🗑</button>` : ''}</div></div>`; };
  const own = loadScenarios();
  $('#p3Body').innerHTML = `<h2>🏁 ${t('menu.challenges')}</h2><p class="muted">${t('p3.chIntro')}</p><div class="p3list">${CHALLENGES.map(s => card(s, false)).join('')}</div>
    <h2>📁 ${t('p3.own')}</h2>${own.length ? `<div class="p3list">${own.map(s => card(s, true)).join('')}</div>` : `<p class="muted">${t('p3.noOwn')}</p>`}
    <div class="row"><button id="p3New">＋ ${t('menu.scenEditor')}</button><label class="btnlike">⤒ ${t('p3.import')}<input id="p3Imp" type="file" accept=".json,application/json" hidden></label></div>`;
  const all = [...CHALLENGES, ...own]; const find = id => all.find(s => s.id === id);
  $('#p3Body').querySelectorAll('[data-play]').forEach(b => b.onclick = () => playScenario(app, find(b.dataset.play)));
  $('#p3Body').querySelectorAll('[data-edit]').forEach(b => b.onclick = () => scenarioEditor(ui, find(b.dataset.edit)));
  $('#p3Body').querySelectorAll('[data-exp]').forEach(b => b.onclick = () => { const s = find(b.dataset.exp); download((s.id || 'scenario') + '.json', exportJSON(s)); });
  $('#p3Body').querySelectorAll('[data-del]').forEach(b => b.onclick = () => { deleteScenario(b.dataset.del); challengesScreen(ui); });
  $('#p3New').onclick = () => scenarioEditor(ui);
  $('#p3Imp').onchange = async (e) => { const f = e.target.files[0]; if (!f) return; try { const s = importJSON(await f.text()); if (!app.data.index.some(r => r.id === s.route)) throw new Error(t('p3.unknownRoute') + ' ' + s.route); saveScenario(s); ui.toast('✔ ' + esc(s.name), 'good'); challengesScreen(ui); } catch (err) { ui.toast(t('p3.importErr') + ': ' + err.message, 'bad'); } };
}
export async function playScenario(app, s) {
  try { await app.selectRoute(s.route); } catch (e) { app.ui.toast(t('err.route') + ': ' + e.message, 'bad'); return; }
  app.start(toStartCfg(s));
}
// na de rit: doelen evalueren en tonen (wordt vanuit App.finishDrive aangeroepen)
export function scenarioResult(ui, sc, report) {
  const res = evaluateGoals(sc.goals, report); const ok = passed(res); recordResult(sc.id, report, ok);
  const html = `<h3>${ok ? '🏆 ' + t('p3.passed') : '❌ ' + t('p3.failed')} – ${esc(scenarioName(sc))}</h3><ul class="goalres">${res.map(r => `<li class="${r.ok ? 'ok' : 'no'}">${t('goal.' + r.key, { v: r.target })}: <b>${r.value}</b></li>`).join('')}</ul>`;
  const card = document.querySelector('#modal .card'); if (card) { const d = document.createElement('div'); d.className = 'scenRes'; d.innerHTML = html; card.insertBefore(d, card.querySelector('.row')); }
  return { res, ok };
}

// ---------- willekeurige dienst ----------
export async function randomRide(app) {
  const D = app.data; const cfg = randomService(D.index, D.trains.trains, Math.random, { sandbox: !!settings.sandbox }); if (!cfg) return app.ui.toast(t('p3.noRandom'), 'bad');
  try { await app.selectRoute(cfg.route); } catch (e) { return app.ui.toast(t('err.route') + ': ' + e.message, 'bad'); }
  const term = app.data.route.stations.filter(s => s.layout); cfg.from = (cfg.dir > 0 ? term[0] : term.at(-1))?.id; cfg.mode = 'driver';
  app.ui.toast('🎲 ' + routeName(app, cfg.route) + ' · ' + trainName(app, cfg.trainId) + ' · ' + fmtTime(cfg.time).slice(0, 5) + ' · ' + t('weather.' + cfg.weather), 'info');
  app.start(cfg);
}

// ---------- scenario-editor ----------
export async function scenarioEditor(ui, base, keepHist = false) {
  const app = ui.app; const D = app.data; ui.show('p3Screen');
  const s = base && !base.builtin ? { ...base } : base ? { ...base, id: 'sc-' + Date.now().toString(36), name: base.name + ' (kopie)', builtin: false } : { id: 'sc-' + Date.now().toString(36), name: t('p3.newName'), route: D.routeId, trainId: '', from: '', to: null, dir: 1, time: 8 * 3600, season: 'summer', weather: 'clear', dynamicWeather: false, difficulty: 'advanced', traffic: true, events: false, goals: { minTotal: 70 } };
  if (D.routeId !== s.route) { try { await app.selectRoute(s.route); } catch (e) { s.route = D.routeId; } }
  const R = app.data; const RI = R.index.find(r => r.id === s.route) || {}; const st = R.route.stations.filter(x => x.layout);
  const trains = R.trains.trains.filter(tr => compat(tr, RI, { sandbox: !!settings.sandbox }).ok); if (!trains.some(x => x.id === s.trainId)) s.trainId = (trains.find(x => x.id === RI.defaultTrain) || trains[0])?.id || '';
  if (!st.some(x => x.id === s.from)) s.from = st[0]?.id; if (s.to && !st.some(x => x.id === s.to)) s.to = null;
  const opt = (arr, sel) => arr.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
  $('#p3Body').innerHTML = `<h2>✎ ${t('menu.scenEditor')}</h2><div class="grid2"><div>
    <label>${t('p3.name')}<input id="eName" maxlength="80" value="${esc(s.name)}"></label>
    <label>${t('setup.route')}<select id="eRoute">${opt(R.index.filter(r => !r.journey).map(r => [r.id, r.name + ' · ' + r.km + ' km']), s.route)}</select></label>
    <label>${t('p3.train')}<select id="eTrain">${opt(trains.map(x => [x.id, x.name]), s.trainId)}</select></label>
    <label>${t('setup.from')}<select id="eFrom">${opt(st.map(x => [x.id, x.name]), s.from)}</select></label>
    <label>${t('setup.to')}<select id="eTo"><option value="">${t('setup.auto')}</option>${opt(st.map(x => [x.id, x.name]), s.to)}</select></label>
    <label>${t('setup.time')}<input id="eTime" type="time" value="${fmtTime(s.time).slice(0, 5)}"></label>
    <label>${t('setup.season')}<select id="eSeason">${opt(SEASONS.map(x => [x, t('season.' + x)]), s.season)}</select></label>
    <label>${t('setup.weather')}<select id="eWeather">${opt(WEATHERS.map(x => [x, t('weather.' + x)]), s.weather)}</select></label>
    <label>${t('setup.difficulty')}<select id="eDiff">${opt(['beginner', 'advanced', 'realistic', 'expert'].map(x => [x, t('diff.' + x)]), s.difficulty)}</select></label>
    <label class="chk"><input id="eDyn" type="checkbox" ${s.dynamicWeather ? 'checked' : ''}> ${t('setup.dynamic')}</label><label class="chk"><input id="eTraffic" type="checkbox" ${s.traffic ? 'checked' : ''}> ${t('setup.traffic')}</label><label class="chk"><input id="eEvents" type="checkbox" ${s.events ? 'checked' : ''}> ${t('setup.events')}</label>
    </div><div><h3>🎯 ${t('p3.goals')}</h3><p class="muted small">${t('p3.goalHint')}</p>${Object.keys(GOALS).map(k => `<label>${t('goal.' + k, { v: '…' })}<input type="number" min="0" max="100" data-goal="${k}" value="${s.goals?.[k] ?? ''}"></label>`).join('')}</div></div>
    ${studioHtml(s, R, trains)}
    <div class="row"><button class="primary" id="eSave">💾 ${t('p3.save')}</button><button id="ePlay">▶ ${t('p3.saveplay')}</button><button id="eExp">${_t('⤓ JSON')}</button><button id="eList">🏁 ${t('menu.challenges')}</button></div>`;
  const read = () => { const goals = {}; document.querySelectorAll('[data-goal]').forEach(i => { if (i.value !== '') goals[i.dataset.goal] = +i.value; });
    const from = $('#eFrom').value, to = $('#eTo').value || null; const order = R.route.waypoints.map(w => w.station); const dir = to ? (order.indexOf(to) > order.indexOf(from) ? 1 : -1) : (st.at(-1)?.id === from ? -1 : 1);
    return sanitizeScenario({ ...s, name: $('#eName').value, route: $('#eRoute').value, trainId: $('#eTrain').value, from, to, dir, time: parseTime($('#eTime').value + ':00'), season: $('#eSeason').value, weather: $('#eWeather').value, difficulty: $('#eDiff').value, dynamicWeather: $('#eDyn').checked, traffic: $('#eTraffic').checked, events: $('#eEvents').checked, goals, ...readStudio(s.stopPlan?.stops || st.map(x => x.id)) }); };
  $('#eRoute').onchange = () => scenarioEditor(ui, { ...read(), route: $('#eRoute').value, from: '', to: null, trainId: '' });
  // 9.7 Studio: validatie, voorvertoning, ongedaan maken/opnieuw; elke wijziging wordt een momentopname
  const cmp = (tr) => compat(tr, RI, { sandbox: !!settings.sandbox }).ok, G = routeGeom(R.route);
  if (!keepHist) { studioHistory.u = []; studioHistory.r = []; studioHistory.push(read()); } // bij hertekenen (undo/redo/toevoegen) geen nieuwe momentopname: anders gaat 'opnieuw' verloren
  const refresh = (v) => { drawPreview(v, R); return showValidation(v, R, R.trains.trains, cmp); }; refresh(s);
  const rerender = (v) => scenarioEditor(ui, { ...v, builtin: false }, true);
  $('#p3Body').onchange = (e) => { if (e.target.id === 'eRoute' || e.target.type === 'file') return; const v = read(); const structural = e.target.matches('.d-kind,#spOn,.s-dir'); studioHistory.push(v); if (structural) return rerender(v); refresh(v); const u = $('#stUndo'); if (u) u.disabled = !studioHistory.canUndo; };
  $('#stAddW').onclick = () => { const v = read(); v.weatherPlan.push(studioDefaults.w()); studioHistory.push(v); rerender(v); };
  $('#stAddD').onclick = () => { const v = read(); v.disruptions.push(studioDefaults.d(G)); studioHistory.push(v); rerender(v); };
  $('#stAddS').onclick = () => { const v = read(); v.services.push(studioDefaults.s(G, v.trainId)); studioHistory.push(v); rerender(v); };
  document.querySelectorAll('[data-sdel]').forEach(b => b.onclick = () => { const v = read(); v[b.dataset.sdel].splice(+b.dataset.i, 1); studioHistory.push(v); rerender(v); });
  const undo = () => { const v = studioHistory.undo(); if (v) rerender(v); }, redo = () => { const v = studioHistory.redo(); if (v) rerender(v); };
  $('#stUndo').onclick = undo; $('#stRedo').onclick = redo;
  $('#p3Body').onkeydown = (e) => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && e.target.tagName !== 'INPUT') { e.preventDefault(); e.shiftKey ? redo() : undo(); } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && e.target.tagName !== 'INPUT') { e.preventDefault(); redo(); } };
  const okToSave = (v) => { const errs = refresh(v).filter(x => x.level === 'error'); if (errs.length) { ui.toast('⛔ ' + esc(errs[0].msg), 'bad'); return false; } return true; };
  $('#eSave').onclick = () => { const v = read(); if (!okToSave(v)) return; saveScenario(v); ui.toast('💾 ' + esc(v.name), 'good'); };
  $('#ePlay').onclick = () => { const v = read(); if (!okToSave(v)) return; saveScenario(v); playScenario(app, v); };
  $('#eExp').onclick = () => { const v = read(); download(v.id + '.json', exportJSON(v)); };
  $('#eList').onclick = () => challengesScreen(ui);
}

// ---------- livrei-editor ----------
const sideSvg = (l) => `<svg viewBox="0 0 320 90" width="100%" style="max-width:480px"><rect x="2" y="70" width="316" height="6" fill="#333"/><path d="M10 18 H270 Q312 20 316 62 V66 H10 Z" fill="${l.body}"/><path d="M270 18 Q312 20 316 62 V66 H286 V22 Z" fill="${l.front}"/>${[30, 80, 130, 180, 230].map(x => `<rect x="${x}" y="28" width="34" height="18" rx="3" fill="${l.window}"/>`).join('')}<rect x="290" y="26" width="18" height="16" rx="3" fill="${l.window}"/><rect x="10" y="54" width="306" height="6" fill="${l.stripe}"/><circle cx="50" cy="72" r="7" fill="#222"/><circle cx="70" cy="72" r="7" fill="#222"/><circle cx="250" cy="72" r="7" fill="#222"/><circle cx="270" cy="72" r="7" fill="#222"/></svg>`;
export function liveryEditor(ui, trainId) {
  const app = ui.app; ui.show('p3Screen'); const T = app.data.trains.trains; const tr = T.find(x => x.id === trainId) || T[0]; const cur = customLiveries();
  const base = tr._livery0 || tr.livery; const lv = { ...base, ...cleanLivery(cur[tr.id] || {}) };
  $('#p3Body').innerHTML = `<h2>🎨 ${t('menu.livEditor')}</h2><p class="muted small">${t('p3.livHint')}</p>
    <label>${t('p3.train')}<select id="lTrain">${T.map(x => `<option value="${esc(x.id)}" ${x.id === tr.id ? 'selected' : ''}>${esc(x.name)}${cur[x.id] ? ' 🎨' : ''}</option>`).join('')}</select></label>
    <div id="lPrev">${sideSvg(lv)}</div><div class="livgrid">${LIVERY_KEYS.map(k => `<label>${t('liv.' + k)}</label><input type="color" data-k="${k}" value="${lv[k] || '#888888'}">`).join('')}</div>
    <div class="row">${Object.keys(PRESETS).map(p => `<button data-p="${p}">${t('liv.p.' + p)}</button>`).join('')}</div>
    <div class="row"><button class="primary" id="lSave">💾 ${t('p3.save')}</button><button id="lReset">↺ ${t('p3.reset')}</button></div>`;
  const val = () => { const o = {}; document.querySelectorAll('#p3Body [data-k]').forEach(i => o[i.dataset.k] = i.value); return o; };
  const prev = () => { $('#lPrev').innerHTML = sideSvg(val()); };
  document.querySelectorAll('#p3Body [data-k]').forEach(i => i.oninput = prev);
  document.querySelectorAll('#p3Body [data-p]').forEach(b => b.onclick = () => { const P = PRESETS[b.dataset.p]; document.querySelectorAll('#p3Body [data-k]').forEach(i => { if (P[i.dataset.k]) i.value = P[i.dataset.k]; }); prev(); });
  $('#lTrain').onchange = (e) => liveryEditor(ui, e.target.value);
  const commit = (v) => { setLivery(tr.id, v); applyLiveries(T); clearTemplateCache(); liveryEditor(ui, tr.id); };
  $('#lSave').onclick = () => { commit(val()); ui.toast('🎨 ' + esc(tr.name), 'good'); };
  $('#lReset').onclick = () => commit(null);
}

// ---------- 8.0 (P2): vrije internationale reisplanner ----------
export async function journeyPlanner(ui) {
  const app = ui.app; const D = app.data; ui.show('p3Screen'); const { planJourney } = await import('../gameplay/planner.js');
  let conn; try { conn = await (await fetch('data/routes/connections.json')).json(); } catch (e) { return ui.toast(_t('connections.json ontbreekt'), 'bad'); }
  const routes = D.index.filter(r => !r.journey && r.start); const opts = routes.map(r => `<optgroup label="${esc(r.name)}">${r.start.map(s => `<option value="${r.id}|${s.id}">${esc(s.name)}</option>`).join('')}</optgroup>`).join('');
  $('#p3Body').innerHTML = `<h2>🗺 ${t('menu.planner') !== 'menu.planner' ? t('menu.planner') : _t('Reisplanner')}</h2><p class="muted">${_t('Kies een vertrek- en aankomststation op eender welke route. De planner zoekt een doorgaande reis over echte overstapstations en controleert elke overgang (geen sprong, knik of kopmaken).')}</p>
    <div class="grid2"><label>${_t('Van')}<select id="jpFrom">${opts}</select></label><label>${_t('Naar')}<select id="jpTo">${opts}</select></label></div>
    <div class="row4" style="margin-top:10px"><button id="jpGo" class="primary">${_t('Zoeken')}</button></div><div id="jpRes" style="margin-top:12px"></div>`;
  const pick = (id) => { const [route, station] = $(id).value.split('|'); return { route, station }; };
  try { $('#jpFrom').value = 'oostende-brussel|oostende'; $('#jpTo').value = 'koeln-frankfurt|frankfurt-main-hbf'; } catch (e) { /* standaardkeuze ontbreekt */ }
  $('#jpGo').onclick = async () => {
    const from = pick('#jpFrom'), to = pick('#jpTo'); $('#jpRes').innerHTML = '<p class="muted">' + _t('Bezig met plannen…') + '</p>';
    if (from.route === to.route) { $('#jpRes').innerHTML = `<p>${_t('Beide stations liggen op dezelfde route.')}</p><button id="jpStart" class="primary">${_t('Start rit')}</button>`; $('#jpStart').onclick = async () => { await app.selectRoute(from.route); app.start({ mode: 'driver', route: from.route, from: from.station, to: to.station, trainId: D.index.find(r => r.id === from.route)?.defaultTrain, time: 9 * 3600, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false, sandbox: !!settings.sandbox }); }; return; }
    const r = await planJourney({ conn, index: D.index, trains: D.trains.trains, load: async (id) => (await fetch('data/routes/' + id + '.json')).json() }, from, to);
    if (!r.entry) { // 9.7.1: geen naadloos tracé (bv. kopmaken in Frankfurt Hbf) → doorgaande rit in delen met overgang tijdens de halte
      const fail = `<p class="bad">${_t('Geen naadloze doorgaande reis:')} ${esc(r.reason)}</p>${r.tried.map(x => `<div class="muted">✗ ${esc(x.chain)} – ${esc(x.reason)}</div>`).join('')}`;
      const { planThrough } = await import('../gameplay/through.js'); const termini = (await (await fetch('data/termini.json')).json().catch(() => ({ stations: {} }))).stations;
      const destName = D.index.find(i => i.id === to.route)?.start?.find(s => s.id === to.station)?.name || to.station; const trainId = D.index.find(i => i.id === from.route)?.defaultTrain;
      const P = await planThrough({ conn, index: D.index, trains: D.trains.trains, termini, load: async (id) => (await fetch('data/routes/' + id + '.json')).json() }, { route: from.route, from: from.station, dir: 1, dest: destName, trainId: null }).catch(e => ({ reachable: false, reason: e.message, legs: [] }));
      if (!P.reachable || P.legs.length < 2) { $('#jpRes').innerHTML = fail + (P.reason ? `<div class="muted">✗ ${esc(P.reason)}</div>` : ''); return; }
      $('#jpRes').innerHTML = fail + `<div class="card" style="margin-top:8px"><b>${_t('Doorgaande rit in')} ${P.legs.length} delen</b> ${_t('– zelfde trein, overgang tijdens de halte')}${P.reversals?.length ? _t(' (kopmaken in ') + P.reversals.map(x => esc(P.legs.find(L => L.from === x.station)?.startName || x.station)).join(', ') + ')' : ''}<br><span class="muted">${P.legs.map(L => esc(L.startName || L.from) + ' → ' + esc(L.endName || L.to)).join(' ⟶ ')}</span></div><div class="row4" style="margin-top:8px"><button id="jpThrough" class="primary">${_t('Rijden (machinist)')}</button></div>`;
      $('#jpThrough').onclick = async () => { const L0 = P.legs[0]; const segIdx = P.legs.flatMap(L => L.segments).map(g => D.index.find(i => i.id === g.route)); const okT = (x) => x && segIdx.every(i => i && compat(x, i).ok); const tr = [trainId, ...segIdx.map(i => i?.defaultTrain)].map(id => D.trains.trains.find(x => x.id === id)).find(okT) || D.trains.trains.find(okT); if (!tr) return ui.toast(_t('Geen trein toegelaten op alle delen'), 'bad'); const through = { legIdx: 0, plan: { finalDest: destName, reachable: true, playableEnd: P.playableEnd, reason: null, reversals: P.reversals || [], legs: P.legs.map(L => ({ ...L, segments: L.segments.map(g => ({ route: g.route, from: g.from, to: g.to, dir: g.dir })) })) }, service: { dest: destName, destPlanned: destName, trainId: tr.id } };
        const { registerThrough } = await import('../gameplay/game.js'); registerThrough(D, through); await app.selectRoute(L0.id);
        app.start({ mode: 'driver', route: L0.id, from: L0.from, to: L0.to, dir: L0.dir, through, trainId: tr.id, time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: true, difficulty: 'beginner', traffic: true, events: false, sandbox: !!settings.sandbox }); };
      return; }
    const E = r.entry; $('#jpRes').innerHTML = `<div class="card"><b>${esc(E.name)}</b><br>${E.km} km · ${E.stations} stations · ${E.countries.join(' → ')} · ${_t('trein:')} ${esc(D.trains.trains.find(x => x.id === E.defaultTrain)?.name || E.defaultTrain)}<br><span class="muted">${E.segments.map(g => esc(D.index.find(i => i.id === g.route)?.name || g.route)).join(' ⟶ ')}</span><br><span class="muted">${_t('overgangen:')} ${E.junctions.map(j => `${esc(j.at)} ${j.turnDeg}°`).join(', ')}</span></div>
      <div class="row4" style="margin-top:8px"><button id="jpDrive" class="primary">${_t('Rijden (machinist)')}</button><button id="jpRide">${_t('Meereizen (reiziger)')}</button></div>`;
    const go = async (mode) => { if (!D.journeys.some(j => j.id === E.id)) { D.journeys.push(E); D.index.push(E); } await app.selectRoute(E.id); const st = app.data.route.stations; app.start({ mode, route: E.id, from: st[0].id, to: st.at(-1).id, trainId: E.defaultTrain, dir: 1, time: 9 * 3600, season: 'summer', weather: 'clear', dynamicWeather: true, difficulty: 'beginner', traffic: true, events: false, sandbox: !!settings.sandbox }); };
    $('#jpDrive').onclick = () => go('driver'); $('#jpRide').onclick = () => go('passenger');
  };
}
