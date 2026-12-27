// 10.0 RailPhone 3.0: Europese reisplanner in de RailPhone (offline, alle 175 routes; zie gameplay/europlanner.js)
import { _t } from '../core/i18n.js';
import { loadPlanner, findNode, journeys, classifyChanges } from '../gameplay/europlanner.js';
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const hm = (s) => { const d = Math.floor(s / 86400), x = s % 86400; return `${String(Math.floor(x / 3600)).padStart(2, '0')}:${String(Math.floor(x / 60) % 60).padStart(2, '0')}${d ? ` <sup>+${d}</sup>` : ''}`; };
export function europeSection(ui) {
  const g = ui.g, here = g.infra?.stations?.find(s => s.id === (g.player?.space?.sv?.st?.id)) || null;
  return `<details class="eu" id="euBox"><summary>🌍 ${_t('Heel Europa (offline)')}</summary><datalist id="euNames"></datalist>
  <label>${_t('Van')}<input id="euFrom" list="euNames" value="${esc(here?.name || '')}" autocomplete="off"></label><label>${_t('Naar')}<input id="euTo" list="euNames" autocomplete="off"></label>
  <button id="euGo">${_t('Zoeken')}</button><div id="euRes" class="muted">${_t('Reisnetwerk van alle speelbare routes; overstappen tussen routes en te voet tussen nabije stations.')}</div>
  <small class="muted" id="euSrc">${_t('Bronnen dienstregeling: gtfs.de (DELFI, CC BY 4.0), OVapi (NL), iRail (NMBS/SNCB); ◐ = gegenereerd naar typisch patroon.')}</small></details>`;
}
// 10.1: per overgang tonen of het een echte overstap is of een interne routegrens die in het spel doorgaand berijdbaar is
function changeNote(c) {
  return c.kind === 'journey'
    ? `<small class="good">⇢ ${_t('routegrens in {at}: in het spel als één doorgaande rit berijdbaar ({name}), zonder laadscherm', { at: esc(c.at), name: esc(c.name) })}</small>`
    : `<small class="muted">↔ ${_t('echte overstap in {at}', { at: esc(c.at) })}${c.wait > 0 ? ' · ' + _t('{m} min', { m: Math.round(c.wait / 60) }) : ''}</small>`;
}
export function renderJourneys(js, P = null) {
  if (!js.length) return '<p>' + _t('Geen verbinding gevonden in het speelbare netwerk (alleen bestaande spoorlijnen van het spel).') + '</p>';
  return js.map(j => { const CH = P ? classifyChanges(P, j) : []; let ci = 0; const real = CH.filter(c => c.kind === 'transfer').length;
    return `<div class="conn"><b>${hm(j.dep)} → ${hm(j.arr)}</b> · ${Math.round((j.arr - j.dep) / 60)} min · ${P && real < j.changes ? _t('{n}× echte overstap', { n: real }) : _t('{n}× overstappen', { n: j.changes })}${j.estimated ? ' · <i title="' + _t('Minstens één deel volgt de gegenereerde dienstregeling') + '">' + _t('◐ deels geschat') + '</i>' : ''}<br>${j.legs.map(l => l.walk
    ? `🚶 ${hm(l.dep)} ${_t('te voet naar')} ${esc(l.toName)} (${Math.round((l.arr - l.dep) / 60)} min)`
    : `${ci > 0 && CH[ci - 1] ? changeNote(CH[ci - 1]) + '<br>' : ''}🚆 ${hm(l.dep)} <b>${esc(l.train)}</b>${l.track ? ` sp. ${esc(l.track)}` : ''} ${esc(l.fromName)} → ${esc(l.toName)} ${hm(l.arr)}${l.gen ? ' ◐' : ''}${l.through ? ' <small class="good">' + _t('(zelfde trein over een routegrens)') + '</small>' : ''}${(ci++, '')}`).join('<br>')}${CH.length && !real ? '<br><small class="good">' + _t('Geen echte overstap: volledig doorgaand te berijden.') + '</small>' : ''}</div>`; }).join('');
}
export async function wireEurope(ui) {
  const box = document.getElementById('euBox'); if (!box) return; let P = null;
  const load = async () => { if (P) return P; document.getElementById('euRes').textContent = _t('Reisnetwerk laden…'); P = await loadPlanner(); const dl = document.getElementById('euNames'); if (dl && !dl.children.length) dl.innerHTML = [...new Set(P.nodes.map(n => n[1]))].sort().map(n => `<option value="${esc(n)}">`).join(''); document.getElementById('euRes').textContent = ''; return P; };
  box.addEventListener('toggle', () => { if (box.open) load().catch(e => { document.getElementById('euRes').textContent = _t('Reisnetwerk niet beschikbaar: ') + e.message; }); });
  document.getElementById('euGo').onclick = async () => { const P = await load(); const f = findNode(P, document.getElementById('euFrom').value), t = findNode(P, document.getElementById('euTo').value);
    const out = document.getElementById('euRes'); if (f == null || t == null) { out.textContent = _t('Onbekend station.'); return; }
    const t0 = ((ui.g?.time ?? 8 * 3600) % 86400); out.innerHTML = renderJourneys(journeys(P, f, t, t0, 4), P); };
}
