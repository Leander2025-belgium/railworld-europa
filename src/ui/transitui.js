// 9.7 RailPhone-app "Tram & metro": vertrekken aan de dichtstbijzijnde haltes en de multimodale planner (trein → te voet → tram/metro).
// Lijnen, haltes en lijnkleuren komen uit OpenStreetMap (data/world/transit); frequenties zijn benaderd en zo gelabeld.
import { fmtTime } from '../core/util.js';
import { networks, plan, playerPos } from '../gameplay/transitPlan.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const badge = (ref, mode, colour) => `<span class="rpLine" style="background:${esc(colour || (mode === 'subway' ? '#0a5ea8' : '#f0c419'))};color:#fff;padding:0 5px;border-radius:4px;font-weight:700">${mode === 'subway' ? 'M' : ''}${esc(ref || '?')}</span>`;
const S = (ui) => (ui.rp.tram ||= { ni: 0, to: '', res: null });
export function tramApp(ui) {
  const g = ui.g, nets = networks(g), st = S(ui); if (!nets.length) return '<p>Er is op deze route geen tram- of metronet geladen (alleen steden met echte OSM-lijnen: Oostende-Kusttram, Gent, Antwerpen, Brussel, Luik).</p>';
  const pos = playerPos(g); if (st.ni >= nets.length) st.ni = 0; if (pos) { const i = nets.findIndex(n => n.city.contains(pos.x, pos.z)); if (i >= 0 && st.auto !== false) st.ni = i; }
  const { k, city } = nets[st.ni]; const inCity = pos && city.contains(pos.x, pos.z); const names = k.stopNames();
  let deps = ''; if (inCity) { const near = k.stopsNear(pos.x, pos.z, 600).filter((n, i, a) => a.findIndex(m => m.st.name === n.st.name) === i).slice(0, 3);
    deps = near.length ? near.map(n => { const d = k.departures(n.st.name, g.time, 2).slice(0, 5); return `<div class="conn"><b>🚏 ${esc(n.st.name)}</b> · ${Math.round(n.d)} m<br>${d.map(x => `${badge(x.ref, x.mode, x.L.colour)} ${esc(x.dest)} · ${Math.max(0, Math.round((x.time - g.time) / 60))} min`).join('<br>') || '<small class="muted">Geen vertrekken meer vandaag</small>'}</div>`; }).join('') : '<p class="muted small">Geen halte binnen 600 m.</p>'; }
  const r = st.res; let res = '';
  if (r?.error) res = `<p class="bad">${esc(r.error)}</p>`;
  else if (r) res = `<div class="ticket"><b>${fmtTime(r.dep, false)} → ${fmtTime(r.arr, false)}</b> (${Math.round((r.arr - r.dep) / 60)} min)</div>` + r.legs.map((l, i) => l.kind === 'train' ? `<div class="conn">🚆 <b>${fmtTime(l.dep, false)}</b> ${esc(l.trains.join(' + '))} ${l.track ? 'spoor ' + esc(l.track) : ''}<br>${esc(l.from)} → ${esc(l.to)} (aank. ${fmtTime(l.arr, false)}) <button data-rp="tramtix" data-f="${esc(l.fromId)}" data-t="${esc(l.toId)}">🎫 Treinticket</button></div>`
    : l.kind === 'walk' ? `<div class="conn">🚶 ${l.m} m te voet naar <b>${esc(l.to)}</b> (± ${Math.max(1, Math.round((l.arr - l.dep) / 60))} min)</div>`
    : `<div class="conn">${badge(l.ref, l.mode, l.colour)} <b>${fmtTime(l.dep, false)}</b> richting ${esc(l.dest)}<br>${esc(l.from)} → ${esc(l.to)} · ${l.n} halte(s) · aank. ${fmtTime(l.arr, false)}</div>`).join('') + `<p class="muted small">${esc(r.note || '')}</p>`;
  return `<label>Net <select id="trNet">${nets.map((n, i) => `<option value="${i}" ${i === st.ni ? 'selected' : ''}>${esc(n.k.label)}</option>`).join('')}</select></label>`
    + (inCity ? `<h4>Vertrekken in de buurt</h4>${deps}` : `<p class="muted small">Je bent niet in ${esc(city.name || city.id)}: de planner neemt eerst de trein naar het station daar.</p>`)
    + `<h4>Reisplanner (deur tot halte)</h4><label>Naar halte <select id="trTo">${names.map(n => `<option ${n.name === st.to ? 'selected' : ''} value="${esc(n.name)}">${esc(n.name)}${n.refs.length ? ' (' + esc(n.refs.join(', ')) + ')' : ''}</option>`).join('')}</select></label><button class="primary" data-rp="tramplan">Zoek route</button>${res}`
    + `<p class="muted small">Lijnen en haltes: © OpenStreetMap-bijdragers (ODbL). Treinen: dienstregeling van de simulatie. ${esc(k.note || '')}</p>`;
}
export function tramWire(ui, el) { const s = el.querySelector('#trNet'); if (s) s.onchange = () => { const st = S(ui); st.ni = +s.value; st.auto = false; st.res = null; st.to = ''; ui.phone('tram'); }; }
export function tramAct(ui, a, d) {
  const st = S(ui);
  if (a === 'tramplan') { st.to = document.getElementById('trTo')?.value || ''; st.res = plan(ui.g, ui, st.ni, st.to); return ui.phone('tram'); }
  if (a === 'tramtix') { ui.buyTicket?.(d.f, d.t, 2); return ui.phone('tram'); }
}
