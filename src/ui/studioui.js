// 9.7 Studio-panelen in de scenario-editor: weerscenario, verstoringen, eigen treinservices, dienstregeling eigen trein,
// validatie, voorvertoning (traject met stations, verstoringen en weerlijn) en ongedaan maken/opnieuw (Ctrl+Z / Ctrl+Y).
import { t, _t, trMap } from '../core/i18n.js';
import { fmtTime, parseTime } from '../core/util.js';
import { STUDIO_KINDS, validate, routeGeom, History } from '../gameplay/studio.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WX = ['clear', 'cloudy', 'lightRain', 'heavyRain', 'thunder', 'fog', 'snow', 'freezingRain', 'storm'];
const KN = trMap({ tsr: 'Snelheidsbeperking', lowAdhesion: 'Gladde sporen (blad)', catenary: 'Spanningsloze sectie', signalFailure: 'Seinstoring', playerDefect: 'Vermogensdefect eigen trein', doorFault: 'Deurstoring eigen trein', delay: 'Vertraging andere trein', cancel: 'Afgeschafte trein' });
const POS = new Set(['tsr', 'lowAdhesion', 'catenary', 'signalFailure']);
export const studioHistory = new History();
const opt = (arr, sel) => arr.map(([v, l]) => `<option value="${esc(v)}" ${String(v) === String(sel) ? 'selected' : ''}>${esc(l)}</option>`).join('');
export function studioHtml(s, R, trains) {
  const G = routeGeom(R.route), st = G.stations, km = (G.L / 1000).toFixed(1), wxo = WX.map(x => [x, t('weather.' + x)]);
  const wrow = (w, i) => `<div class="row st-w" data-i="${i}"><input type="number" class="w-at" min="0" max="600" value="${w.at}" style="width:70px"> ${_t('min')} <select class="w-type">${opt(wxo, w.type)}</select><button data-sdel="weatherPlan" data-i="${i}">✕</button></div>`;
  const drow = (d, i) => `<div class="row st-d" data-i="${i}"><input type="number" class="d-at" min="0" max="600" value="${d.at}" style="width:60px"> ${_t('min')} <select class="d-kind">${opt(STUDIO_KINDS.map(k => [k, KN[k]]), d.kind)}</select>${POS.has(d.kind) ? ` km <input type="number" class="d-km" step="0.1" min="0" max="${km}" value="${d.km}" style="width:70px"> ${_t('lengte')} <input type="number" class="d-len" min="50" max="10000" value="${d.len}" style="width:70px"> m` : ''}${d.kind === 'tsr' ? ` <input type="number" class="d-v" min="10" max="200" value="${d.v}" style="width:60px"> km/h` : ''} duur <input type="number" class="d-dur" min="1" max="600" value="${d.dur}" style="width:60px"> ${_t('min')}<button data-sdel="disruptions" data-i="${i}">✕</button></div>`;
  const srow = (x, i) => `<div class="p3card st-s" data-i="${i}"><b>${_t('Eigen dienst')} ${i + 1}</b> <button data-sdel="services" data-i="${i}">✕</button><br><select class="s-train">${opt(trains.map(q => [q.id, q.name]), x.trainId)}</select> <select class="s-dir">${opt([[1, '→ ' + (st.at(-1)?.name || '')], [-1, '→ ' + (st[0]?.name || '')]], x.dir)}</select>
    ${_t('vertrek')} <input type="time" class="s-time" value="${fmtTime(x.time).slice(0, 5)}"> ${_t('ritten')} <input type="number" class="s-count" min="1" max="30" value="${x.count}" style="width:55px"> ${_t('om de')} <input type="number" class="s-every" min="5" max="240" value="${x.every}" style="width:60px"> ${_t('min')}
    <div class="small">${(x.dir === 1 ? st : st.slice().reverse()).map(q => `<label class="chk"><input type="checkbox" class="s-stop" value="${esc(q.id)}" ${x.stops.includes(q.id) ? 'checked' : ''}> ${esc(q.name)}</label>`).join(' ')}</div></div>`;
  const sp = s.stopPlan; const useSp = !!sp;
  return `<div class="studio"><h3>${_t('🛠 Studio')}</h3><div class="row"><button id="stUndo" ${studioHistory.canUndo ? '' : 'disabled'}>${_t('↶ Ongedaan maken')}</button><button id="stRedo" ${studioHistory.canRedo ? '' : 'disabled'}>${_t('↷ Opnieuw')}</button></div>
    <canvas id="stPrev" width="760" height="150" style="width:100%;max-width:760px;background:#0f1720;border-radius:8px"></canvas>
    <div id="stVal"></div>
    <div class="grid2"><div><h4>${_t('🌦 Weerscenario')}</h4><p class="muted small">${_t('Weerwissels op een minuut na de start (0 = meteen).')}</p>${(s.weatherPlan || []).map(wrow).join('')}<button id="stAddW">${_t('＋ Weerwissel')}</button>
      <h4>${_t('🕒 Dienstregeling eigen trein')}</h4><label class="chk"><input type="checkbox" id="spOn" ${useSp ? 'checked' : ''}> ${_t('Eigen haltes en halteertijd (anders: standaard van het materieel)')}</label>
      ${useSp ? `<label>${_t('Halteertijd (s)')}<input type="number" id="spDwell" min="20" max="600" value="${sp.dwell}"></label><div class="small">${st.map(q => `<label class="chk"><input type="checkbox" class="sp-stop" value="${esc(q.id)}" ${sp.stops.includes(q.id) ? 'checked' : ''}> ${esc(q.name)}</label>`).join(' ')}</div>` : ''}</div>
    <div><h4>${_t('⚠ Verstoringen')}</h4><p class="muted small">${_t('Traject')} ${km} km. ${_t('Positie in km vanaf het begin van de route.')}</p>${(s.disruptions || []).map(drow).join('')}<button id="stAddD">${_t('＋ Verstoring')}</button></div></div>
    <h4>${_t('🚆 Eigen treinservices')}</h4><p class="muted small">${_t('Extra treinen in de dienstregeling (rijden als AI-verkeer, echte rijtijden uit de fysica).')}</p>${(s.services || []).map(srow).join('')}<button id="stAddS">${_t('＋ Eigen dienst')}</button></div>`;
}
export function readStudio(prevStops) {
  const q = (sel, root = document) => [...root.querySelectorAll(sel)];
  const weatherPlan = q('.st-w').map(r => ({ at: +r.querySelector('.w-at').value, type: r.querySelector('.w-type').value }));
  const disruptions = q('.st-d').map(r => { const v = (c, d) => r.querySelector(c) ? +r.querySelector(c).value : d; return { at: v('.d-at', 0), kind: r.querySelector('.d-kind').value, km: v('.d-km', 5), len: v('.d-len', 800), v: v('.d-v', 40), dur: v('.d-dur', 20) }; });
  const services = q('.st-s').map(r => ({ trainId: r.querySelector('.s-train').value, dir: +r.querySelector('.s-dir').value, time: parseTime(r.querySelector('.s-time').value + ':00'), count: +r.querySelector('.s-count').value, every: +r.querySelector('.s-every').value, stops: q('.s-stop', r).filter(c => c.checked).map(c => c.value) }));
  const on = document.getElementById('spOn')?.checked; const stopPlan = on ? { stops: document.querySelector('.sp-stop') ? q('.sp-stop').filter(c => c.checked).map(c => c.value) : (prevStops || []), dwell: +(document.getElementById('spDwell')?.value || 60) } : null;
  return { weatherPlan, disruptions, services, stopPlan };
}
export function drawPreview(s, R) {
  const cv = document.getElementById('stPrev'); if (!cv) return; const c = cv.getContext('2d'), W = cv.width, H = cv.height, G = routeGeom(R.route); if (!G.L) return; const X = (m) => 20 + (W - 40) * m / G.L;
  c.clearRect(0, 0, W, H); c.strokeStyle = '#8aa'; c.lineWidth = 3; c.beginPath(); c.moveTo(X(0), 60); c.lineTo(X(G.L), 60); c.stroke(); c.font = '11px sans-serif';
  const sel = new Set([s.from, s.to].filter(Boolean)); const plan = s.stopPlan ? new Set(s.stopPlan.stops) : null;
  G.stations.forEach((q, i) => { const x = X(q.s); c.fillStyle = sel.has(q.id) ? '#ffd23f' : plan?.has(q.id) ? '#6fdc8c' : '#cfd8dc'; c.beginPath(); c.arc(x, 60, sel.has(q.id) ? 6 : 4, 0, 7); c.fill(); c.save(); c.translate(x, i % 2 ? 76 : 48); c.rotate(i % 2 ? 0.5 : -0.5); c.fillStyle = '#cfd8dc'; c.fillText(q.name, 0, 0); c.restore(); });
  for (const d of s.disruptions || []) { c.fillStyle = '#ff6b6b'; if (POS.has(d.kind)) { const x0 = X(d.km * 1000), x1 = Math.max(x0 + 3, X(d.km * 1000 + d.len)); c.fillRect(x0, 54, x1 - x0, 12); c.fillText('⚠ ' + d.at + "'", x0, 100); } else c.fillText(`⚠ ${KN[d.kind]} @${d.at}'`, 24, 112 + (s.disruptions.indexOf(d) % 2) * 0); }
  const wp = s.weatherPlan || []; const span = Math.max(60, ...wp.map(w => w.at + 20)); c.fillStyle = '#9ad'; c.fillText('Weer:', 20, 138); wp.forEach(w => c.fillText(`${w.at}' ${t('weather.' + w.type)}`, 60 + (W - 140) * w.at / span, 138));
  (s.services || []).forEach((x, i) => { const ss = x.stops.map(id => G.stations.find(q => q.id === id)?.s).filter(v => v != null); if (ss.length < 2) return; c.strokeStyle = ['#4fc3f7', '#ba68c8', '#ffb74d'][i % 3]; c.lineWidth = 2; c.beginPath(); c.moveTo(X(Math.min(...ss)), 30 - i * 5); c.lineTo(X(Math.max(...ss)), 30 - i * 5); c.stroke(); });
}
export function showValidation(s, R, trains, compatFn) {
  const v = validate(s, { route: routeGeom(R.route), trains, compat: compatFn }); const el = document.getElementById('stVal'); if (el) el.innerHTML = v.length ? v.map(x => `<div class="${x.level === 'error' ? 'bad' : 'muted'} small">${x.level === 'error' ? '⛔' : '⚠'} ${esc(x.msg)}</div>`).join('') : '<div class="small" style="color:var(--ok)">' + _t('✔ Scenario geldig') + '</div>';
  return v; }
export const studioDefaults = { w: () => ({ at: 15, type: 'heavyRain' }), d: (G) => ({ at: 5, kind: 'tsr', km: +((G.L / 1000) / 2).toFixed(1), len: 800, v: 40, dur: 20 }), s: (G, trainId) => ({ trainId, dir: 1, time: 9 * 3600, count: 2, every: 60, stops: G.stations.map(q => q.id) }) };
