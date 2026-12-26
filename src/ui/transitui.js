// 9.7 RailPhone-app "Tram & metro": vertrekken aan de dichtstbijzijnde haltes en de multimodale planner (trein → te voet → tram/metro).
// Lijnen, haltes en lijnkleuren komen uit OpenStreetMap (data/world/transit); frequenties zijn benaderd en zo gelabeld.
import { _t } from '../core/i18n.js';
import { fmtTime } from '../core/util.js';
import { networks, plan, playerPos, planOut, journeyAlerts } from '../gameplay/transitPlan.js';
import { phoneMessage } from './railphone.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const badge = (ref, mode, colour) => `<span class="rpLine" style="background:${esc(colour || (mode === 'subway' ? '#0a5ea8' : '#f0c419'))};color:#fff;padding:0 5px;border-radius:4px;font-weight:700">${mode === 'subway' ? 'M' : ''}${esc(ref || '?')}</span>`;
const S = (ui) => (ui.rp.tram ||= { ni: 0, to: '', res: null, out: '', outRes: null });
const fmtLeg = (l) => l.kind === 'train' ? `<div class="conn">🚆 <b>${fmtTime(l.dep, false)}</b>${l.delay > 60 ? ` <span class="bad">+${Math.round(l.delay / 60)}'</span>` : ''} ${esc(l.trains.join(' + '))} ${l.track ? _t('spoor') + ' ' + esc(l.track) : ''}${l.changes ? ' · ' + _t('{n} overstap(pen)', { n: l.changes }) : ''}<br>${esc(l.from)} → ${esc(l.to)} (${_t('aank.')} ${fmtTime(l.arr + (l.delay || 0), false)}) <button data-rp="tramtix" data-f="${esc(l.fromId)}" data-t="${esc(l.toId)}">${_t('🎫 Ticket')}</button> <button data-rp="jwatch" data-tr="${esc(l.trains[0])}" data-k="${esc(l.track ?? '')}" data-d="${l.delay || 0}" data-st="${esc(l.fromId)}">${_t('🔔 Volgen')}</button></div>`
  : l.kind === 'walk' ? `<div class="conn">🚶 ${l.m} m ${_t('te voet naar')} <b>${esc(l.to)}</b> (± ${Math.max(1, Math.round((l.arr - l.dep) / 60))} min)</div>`
  : `<div class="conn">${badge(l.ref, l.mode, l.colour)} <b>${fmtTime(l.dep, false)}</b> ${_t('richting')} ${esc(l.dest)}<br>${esc(l.from)} → ${esc(l.to)} · ${_t('{n} halte(s)', { n: l.n })} · ${_t('aank.')} ${fmtTime(l.arr, false)} <small class="muted">${_t('(benadering)')}</small></div>`;
export function tramApp(ui) {
  const g = ui.g, nets = networks(g), st = S(ui); if (!nets.length) return '<p>' + _t('Er is op deze route geen tram- of metronet geladen (alleen steden met echte OSM-lijnen: Oostende-Kusttram, Gent, Antwerpen, Brussel, Luik).') + '</p>';
  const pos = playerPos(g); if (st.ni >= nets.length) st.ni = 0; if (pos) { const i = nets.findIndex(n => n.city.contains(pos.x, pos.z)); if (i >= 0 && st.auto !== false) st.ni = i; }
  const { k, city } = nets[st.ni]; const inCity = pos && city.contains(pos.x, pos.z); const names = k.stopNames();
  let deps = ''; if (inCity) { const near = k.stopsNear(pos.x, pos.z, 600).filter((n, i, a) => a.findIndex(m => m.st.name === n.st.name) === i).slice(0, 3);
    deps = near.length ? near.map(n => { const d = k.departures(n.st.name, g.time, 2).slice(0, 5); return `<div class="conn"><b>🚏 ${esc(n.st.name)}</b> · ${Math.round(n.d)} m<br>${d.map(x => `${badge(x.ref, x.mode, x.L.colour)} ${esc(x.dest)} · ${Math.max(0, Math.round((x.time - g.time) / 60))} min`).join('<br>') || '<small class="muted">' + _t('Geen vertrekken meer vandaag') + '</small>'}</div>`; }).join('') : '<p class="muted small">' + _t('Geen halte binnen 600 m.') + '</p>'; }
  const r = st.res; let res = '';
  if (r?.error) res = `<p class="bad">${esc(r.error)}</p>`;
  else if (r) res = `<div class="ticket"><b>${fmtTime(r.dep, false)} → ${fmtTime(r.arr, false)}</b> (${Math.round((r.arr - r.dep) / 60)} min)</div>` + r.legs.map((l, i) => l.kind === 'train' ? `<div class="conn">🚆 <b>${fmtTime(l.dep, false)}</b> ${esc(l.trains.join(' + '))} ${l.track ? _t('spoor') + ' ' + esc(l.track) : ''}<br>${esc(l.from)} → ${esc(l.to)} (${_t('aank.')} ${fmtTime(l.arr, false)}) <button data-rp="tramtix" data-f="${esc(l.fromId)}" data-t="${esc(l.toId)}">${_t('🎫 Treinticket')}</button></div>`
    : l.kind === 'walk' ? `<div class="conn">🚶 ${l.m} m ${_t('te voet naar')} <b>${esc(l.to)}</b> (± ${Math.max(1, Math.round((l.arr - l.dep) / 60))} min)</div>`
    : `<div class="conn">${badge(l.ref, l.mode, l.colour)} <b>${fmtTime(l.dep, false)}</b> ${_t('richting')} ${esc(l.dest)}<br>${esc(l.from)} → ${esc(l.to)} · ${_t('{n} halte(s)', { n: l.n })} · ${_t('aank.')} ${fmtTime(l.arr, false)}</div>`).join('') + `<p class="muted small">${esc(r.note || '')}</p>`;
  const o = st.outRes; let outH = ''; if (o?.error) outH = `<p class="bad">${esc(o.error)}</p>`; else if (o) outH = `<div class="ticket"><b>${_t('vertrek nu → aank.')} ${fmtTime(o.arr, false)}</b></div>` + o.legs.map(fmtLeg).join('') + (o.alternatives?.length ? `<h5>${_t('Alternatieven')}</h5>` + o.alternatives.map(fmtLeg).join('') : '');
  const stations = (g.infra?.stations || []).filter(s => s.passenger);
  const journey = `<h4>${_t('Deur tot bestemming (te voet · tram · trein)')}</h4><label>${_t('Naar station')} <select id="joTo">${stations.map(s => `<option value="${esc(s.id)}" ${s.id === st.out ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label><button class="primary" data-rp="jplan">${_t('Plan reis')}</button>${outH}<p class="muted small">${_t('Treintijden en vertragingen: dienstregeling van de simulatie (gesimuleerd). Tram/bus: benaderde frequentie, geen officiële dienstregeling.')}</p>`;
  return `<label>${_t('Net')} <select id="trNet">${nets.map((n, i) => `<option value="${i}" ${i === st.ni ? 'selected' : ''}>${esc(n.k.label)}</option>`).join('')}</select></label>`
    + (inCity ? `<h4>${_t('Vertrekken in de buurt')}</h4>${deps}` : `<p class="muted small">${_t('Je bent niet in')} ${esc(city.name || city.id)}: ${_t('de planner neemt eerst de trein naar het station daar.')}</p>`)
    + `<h4>${_t('Reisplanner (deur tot halte)')}</h4><label>${_t('Naar halte')} <select id="trTo">${names.map(n => `<option ${n.name === st.to ? 'selected' : ''} value="${esc(n.name)}">${esc(n.name)}${n.refs.length ? ' (' + esc(n.refs.join(', ')) + ')' : ''}</option>`).join('')}</select></label><button class="primary" data-rp="tramplan">${_t('Zoek route')}</button>${res}`
    + journey + `<p class="muted small">${_t('Lijnen en haltes: © OpenStreetMap-bijdragers (ODbL). Treinen: dienstregeling van de simulatie.')} ${esc(k.note || '')}</p>`;
}
export function tramWire(ui, el) { const s = el.querySelector('#trNet'); if (s) s.onchange = () => { const st = S(ui); st.ni = +s.value; st.auto = false; st.res = null; st.to = ''; ui.phone('tram'); }; }
export function tramAct(ui, a, d) {
  const st = S(ui);
  if (a === 'tramplan') { st.to = document.getElementById('trTo')?.value || ''; st.res = plan(ui.g, ui, st.ni, st.to); return ui.phone('tram'); }
  if (a === 'jplan') { st.out = document.getElementById('joTo')?.value || ''; st.outRes = planOut(ui.g, ui, st.out); return ui.phone('tram'); }
  if (a === 'jwatch') { watchJourney(ui, { train: d.tr, track: d.k || null, delay: +d.d || 0, st: d.st }); ui.toast?.(_t('🔔 Je krijgt meldingen bij vertraging, spoorwijziging of afschaffing van trein ') + d.tr, 'info'); return true; }
  if (a === 'tramtix') { ui.buyTicket?.(d.f, d.t, 2); return ui.phone('tram'); }
}

// gevolgde reis: elke 5 s (echte tijd) vergelijken met de actuele vertrekinformatie van de simulatie
export function watchJourney(ui, w) { const g = ui.g; ui.rp.watch = w; if (ui.rp.watchTimer) clearInterval(ui.rp.watchTimer);
  ui.rp.watchTimer = setInterval(() => { const W = ui.rp.watch; if (!W || !ui.g || ui.g !== g) { clearInterval(ui.rp.watchTimer); return; } let deps = []; try { deps = g.departures(W.st, 7200, 40); } catch (e) { }
    if (!deps.some(x => x.train === W.train) && g.time > 0) { const run = g.runs?.find(r => r.id === W.train); const sp = run?.stops.find(s => s.station === W.st); if (sp && sp.dep != null && g.time > sp.dep + 120) { clearInterval(ui.rp.watchTimer); ui.rp.watch = null; return; } }
    for (const a of journeyAlerts(W, deps)) { ui.toast?.('🔔 ' + a.text, a.kind === 'cancel' ? 'bad' : 'info'); phoneMessage('RailPhone', a.text, g.time); } }, 5000); }
