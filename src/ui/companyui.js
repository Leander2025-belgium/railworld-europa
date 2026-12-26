// 9.7 Railway Company Manager – scherm (hoofdmenu → Maatschappij) en RailPhone-app. Logica: gameplay/company.js.
// Uitsluitend virtueel spelgeld; los van de persoonlijke portemonnee. Geen echt geld, geen microtransacties.
import { _t, fmt, trMap, locale } from '../core/i18n.js';
import * as Co from '../gameplay/company.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = (x) => fmt.money(Math.round(x), 0);
const WHY = trMap({ funds: 'onvoldoende kasgeld', inuse: 'al ingezet', tooMany: 'te veel ritten voor deze route', depot: 'eerst een depot bouwen', staff: 'geen technici', loco: 'kies een goederenlocomotief', unknown: 'onbekend' });
let tab = 'overview';

export function companyHtml(app) {
  const c = Co.load(); const D = app.data, specs = D.trains.trains, index = (D.index || []).filter(r => !r.journey && r.km);
  if (!c) return `<p>${_t('Richt een eigen')} <b>${_t('fictieve')}</b> ${_t('spoorwegmaatschappij op. Je krijgt')} ${eur(Co.START_CASH)} ${_t('virtueel startkapitaal. Geen echt geld.')}</p>
    <div class="row"><input id="coName" value="Mijn Spoorwegen" maxlength="40"><button class="primary" id="coNew">${_t('Oprichten')}</button></div>`;
  const st = Co.stats(c), need = Co.staffNeed(c, index, specs), last = c.history.at(-1), spec = (u) => specs.find(s => s.id === u.trainId);
  const tabs = [['overview', _t('Overzicht')], ['fleet', _t('Vloot')], ['staff', _t('Personeel')], ['services', _t('Diensten')], ['freight', _t('Goederen')], ['finance', _t('Financiën')]]
    .map(([k, n]) => `<button data-cotab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('');
  let body = '';
  if (tab === 'overview') body = `<div class="stats"><div><b>${eur(c.cash)}</b><span>${_t('kas')}</span></div><div><b>${c.fleet.length}</b><span>${_t('treinen')}</span></div><div><b>${c.services.length}</b><span>${_t('diensten')}</span></div><div><b>${Math.round(c.sat * 100)} %</b><span>${_t('tevredenheid')}</span></div><div><b>${Math.round(st.rel * 100)} %</b><span>${_t('betrouwbaarheid (30 d)')}</span></div><div><b>${Math.round(st.load * 100)} %</b><span>${_t('bezetting (30 d)')}</span></div><div><b>${st.pax.toLocaleString('nl-BE')}</b><span>${_t('reizigers (30 d)')}</span></div><div><b>${eur(st.profit)}</b><span>${_t('resultaat (30 d)')}</span></div></div>
    ${last ? `<p>${_t('Gisteren (dag')} ${last.day}): ${_t('{t} ritten, {c} uitgevallen, {p} reizigers, resultaat', { t: last.trips, c: last.cancelled, p: last.pax })} <b>${eur(last.profit)}</b>.</p>` : '<p class="muted">' + _t('Nog geen dag gesimuleerd.') + '</p>'}
    <h4>${_t('Logboek')}</h4><div class="reports">${c.log.slice(-8).reverse().map(l => `<div>${_t('Dag')} ${l.d}: ${esc(l.txt)}</div>`).join('') || '—'}</div>`;
  if (tab === 'fleet') body = `<div class="reports">${c.fleet.map(u => { const s = spec(u), used = c.services.find(x => x.unit === u.id) || c.freight.active.find(x => x.unit === u.id);
      return `<div><b>${u.id}</b> ${esc(s?.name)} · ${u.how === 'buy' ? _t('eigendom') : _t('lease') + ' ' + eur(Co.leasePerDay(s)) + _t('/dag')} · ${fmt.num(u.km)} km · ${_t('slijtage')} ${Math.round(u.wear * 100)} %${u.state === 'maint' ? ' · <i>' + _t('in onderhoud') + '</i>' : ''}${used ? ' · ' + _t('ingezet') : ''}
      <button data-comaint="${u.id}" ${u.state === 'maint' ? 'disabled' : ''}>${_t('Onderhoud')}</button><button data-cosell="${u.id}" ${used ? 'disabled' : ''}>${u.how === 'buy' ? _t('Verkopen') : _t('Lease stoppen')}</button></div>`; }).join('') || '<p class="muted">' + _t('Nog geen treinen.') + '</p>'}</div>
    <h4>${_t('Materieel kopen of leasen')}</h4><div class="row"><select id="coSpec">${specs.filter(s => s.cat !== 'historic').map(s => `<option value="${s.id}">${esc(s.name)} · ${s.seats || 0} pl. · ${eur(Co.price(s))}</option>`).join('')}</select><button id="coBuy">${_t('Kopen')}</button><button id="coLease">${_t('Leasen')}</button></div>
    <h4>${_t('Depots')}</h4><p>${c.depots.map(d => `${d.cc} (${_t('{n} plaatsen', { n: d.slots })})`).join(', ') || '—'}</p><div class="row"><select id="coDepot">${[...new Set(index.map(r => r.country))].sort().map(cc => `<option>${cc}</option>`).join('')}</select><button id="coBuildDepot">${_t('Depot bouwen (')}${eur(Co.DEPOT_PRICE)})</button></div>`;
  if (tab === 'staff') body = `<table>${Object.entries(Co.STAFF).map(([k, s]) => `<tr><td>${_t(s.label)}</td><td><b>${c.staff[k]}</b> ${_t('/ nodig')} ${need[k]}</td><td>${eur(s.wage)}/${_t('dag')}</td><td><button data-cohire="${k}" data-n="1">+1</button><button data-cohire="${k}" data-n="-1" ${c.staff[k] ? '' : 'disabled'}>−1</button><button data-cohire="${k}" data-n="${Math.max(0, need[k] - c.staff[k])}" ${need[k] > c.staff[k] ? '' : 'disabled'}>${_t('tekort aanvullen')}</button></td></tr>`).join('')}</table>
    <p class="muted small">${_t('Te weinig machinisten of begeleiders → ritten vallen uit. Te weinig technici → onderhoud blijft liggen.')}</p>`;
  if (tab === 'services') { const free = c.fleet.filter(u => !c.services.some(s => s.unit === u.id) && !c.freight.active.some(f => f.unit === u.id) && spec(u)?.cat !== 'freight');
    body = `<div class="reports">${c.services.map(s => { const R = index.find(r => r.id === s.route); return `<div><b>${s.id}</b> ${esc(R?.name)} · ${s.unit} (${esc(spec(c.fleet.find(u => u.id === s.unit) || {})?.name)}) · ${_t('{n}× heen/terug vanaf {h}u · tarief ×{f}', { n: s.perDay, h: s.start, f: s.fare })} <button data-codel="${s.id}">${_t('Schrappen')}</button></div>`; }).join('') || '<p class="muted">' + _t('Nog geen diensten.') + '</p>'}</div>
    <h4>${_t('Nieuwe dienst')}</h4><div class="row"><select id="coRoute">${index.map(r => `<option value="${r.id}">${esc(r.name)} (${Math.round(r.km)} km)</option>`).join('')}</select><select id="coUnit">${free.map(u => `<option value="${u.id}">${u.id} ${esc(spec(u)?.name)}</option>`).join('')}</select></div>
    <div class="row"><label>${_t('Ritten/dag')} <input id="coPer" type="number" min="1" max="20" value="6" style="width:4em"></label><label>${_t('Eerste vertrek')} <input id="coStart" type="number" min="4" max="12" value="6" style="width:4em"></label><label>${_t('Tarief ×')}<input id="coFare" type="number" step="0.1" min="0.6" max="1.6" value="1" style="width:4em"></label><button id="coAdd" ${free.length ? '' : 'disabled'}>${_t('Toevoegen')}</button></div>`; }
  if (tab === 'freight') { const locos = c.fleet.filter(u => spec(u)?.cat === 'freight' && !c.freight.active.some(f => f.unit === u.id) && !c.services.some(s => s.unit === u.id));
    body = `<h4>${_t('Lopende contracten')}</h4><div class="reports">${c.freight.active.map(f => `<div>${f.id} · ${f.tonnes} t ${esc(f.goods)} · ${esc(f.name)} · ${f.unit} · ${_t('leveren tegen dag {d}', { d: f.due })} · ${eur(f.pay)}</div>`).join('') || '—'}</div>
    <h4>${_t('Aanbod vandaag')}</h4><div class="reports">${(c.freight.offers.length ? c.freight.offers : Co.freightOffers(c, index)).map((o, i) => `<div>${o.tonnes} t ${esc(o.goods)} · ${esc(o.name)} · ${_t('{n} dagen', { n: o.days })} · <b>${eur(o.pay)}</b> <select data-coloco="${i}">${locos.map(u => `<option value="${u.id}">${u.id} ${esc(spec(u)?.name)}</option>`).join('')}</select><button data-cofr="${i}" ${locos.length ? '' : 'disabled'}>${_t('Aannemen')}</button></div>`).join('')}</div>
    <p class="muted small">${_t('Voltooid:')} ${c.freight.done}. ${_t('Een goederenlocomotief (categorie goederen) is nodig. Te laat = boete 20 %.')}</p>`; }
  if (tab === 'finance') body = `<table><tr><th>${_t('Dag')}</th><th>${_t('Ritten')}</th><th>${_t('Reizigers')}</th><th>${_t('Opbrengst')}</th><th>${_t('OD-vergoeding')}</th><th>${_t('Goederen')}</th><th>${_t('Energie')}</th><th>${_t('Personeel')}</th><th>${_t('Onderhoud')}</th><th>${_t('Lease')}</th><th>${_t('Spoor')}</th><th>${_t('Resultaat')}</th></tr>
    ${c.history.slice(-14).reverse().map(d => `<tr><td>${d.day}</td><td>${d.trips}${d.cancelled ? ` (−${d.cancelled})` : ''}</td><td>${d.pax}</td><td>${eur(d.rev)}</td><td>${eur(d.pso)}</td><td>${eur(d.freightRev)}</td><td>${eur(d.energy)}</td><td>${eur(d.staff)}</td><td>${eur(d.maint)}</td><td>${eur(d.lease)}</td><td>${eur(d.track)}</td><td><b>${eur(d.profit)}</b></td></tr>`).join('')}</table>
    <p class="muted small">${_t('Model: vraag per halte volgens stationsgrootte en uur, tarief per km, vergoeding openbare dienst per trein-km, energie')} ${Co.ENERGY_EUR_KWH} €/kWh, ${_t('gebruiksvergoeding')} ${Co.TRACK_EUR_KM} ${_t('€/trein-km. Geen echte marktgegevens.')}</p>`;
  return `<div class="rank"><b>${esc(c.name)}</b> ${_t('· dag')} ${c.day} · ${eur(c.cash)}</div><div class="seg">${tabs}</div><div id="coBody">${body}</div>
    <div class="row"><button class="primary" id="coDay">${_t('▶ Volgende dag simuleren')}</button><button id="coWeek">${_t('▶▶ 7 dagen')}</button><button id="coReset">${_t('Maatschappij opheffen')}</button></div>`;
}

export function wireCompany(ui, root, rerender) {
  const app = ui.app, specs = app.data.trains.trains, index = (app.data.index || []).filter(r => !r.journey && r.km), q = (s) => root.querySelector(s);
  const done = (r, okTxt) => { ui.toast(r.ok ? okTxt : _t('Niet gelukt: ') + (WHY[r.why] || r.why || ''), r.ok ? 'good' : 'bad'); };
  const withC = (fn) => { const c = Co.load(); if (!c) return; fn(c); Co.save(c); rerender(); };
  q('#coNew') && (q('#coNew').onclick = () => { Co.save(Co.fresh((q('#coName').value || _t('Mijn Spoorwegen')).slice(0, 40))); tab = 'overview'; rerender(); });
  root.querySelectorAll('[data-cotab]').forEach(b => b.onclick = () => { tab = b.dataset.cotab; rerender(); });
  q('#coBuy') && (q('#coBuy').onclick = () => withC(c => done(Co.buy(c, specs.find(s => s.id === q('#coSpec').value), 'buy'), _t('Gekocht'))));
  q('#coLease') && (q('#coLease').onclick = () => withC(c => done(Co.buy(c, specs.find(s => s.id === q('#coSpec').value), 'lease'), _t('Geleased'))));
  q('#coBuildDepot') && (q('#coBuildDepot').onclick = () => withC(c => done(Co.buildDepot(c, q('#coDepot').value), _t('Depot gebouwd'))));
  root.querySelectorAll('[data-comaint]').forEach(b => b.onclick = () => withC(c => done(Co.maintain(c, b.dataset.comaint), _t('Onderhoud gepland'))));
  root.querySelectorAll('[data-cosell]').forEach(b => b.onclick = () => withC(c => done(Co.sell(c, b.dataset.cosell, specs), _t('Afgehandeld'))));
  root.querySelectorAll('[data-cohire]').forEach(b => b.onclick = () => withC(c => Co.hire(c, b.dataset.cohire, +b.dataset.n)));
  root.querySelectorAll('[data-codel]').forEach(b => b.onclick = () => withC(c => Co.removeService(c, b.dataset.codel)));
  q('#coAdd') && (q('#coAdd').onclick = () => withC(c => { const r = Co.addService(c, { route: q('#coRoute').value, unit: q('#coUnit').value, perDay: +q('#coPer').value, start: +q('#coStart').value, fare: +q('#coFare').value }, index); done(r, _t('Dienst toegevoegd')); if (r.why === 'tooMany') ui.toast(_t('Maximaal {n} ritten per dag op deze route', { n: r.max }), 'info'); }));
  root.querySelectorAll('[data-cofr]').forEach(b => b.onclick = () => withC(c => { const offers = c.freight.offers.length ? c.freight.offers : (c.freight.offers = Co.freightOffers(c, index)); const o = offers[+b.dataset.cofr]; const r = Co.acceptFreight(c, o, q(`[data-coloco="${b.dataset.cofr}"]`)?.value, specs); if (r.ok) offers.splice(+b.dataset.cofr, 1); done(r, _t('Contract aangenomen')); }));
  const sim = (n) => withC(c => { let d; for (let i = 0; i < n; i++) d = Co.simulateDay(c, index, specs); ui.toast(`${_t('Dag')} ${d.day}: ${_t('{t} ritten, resultaat', { t: d.trips })} € ${Math.round(d.profit).toLocaleString(locale())}`, d.profit >= 0 ? 'good' : 'bad'); });
  q('#coDay') && (q('#coDay').onclick = () => sim(1)); q('#coWeek') && (q('#coWeek').onclick = () => sim(7));
  q('#coReset') && (q('#coReset').onclick = () => { if (confirm(_t('Maatschappij en alle gegevens ervan wissen?'))) { try { localStorage.removeItem(Co.KEY); } catch (e) { /* */ } rerender(); } });
}

// hoofdmenuscherm
export function companyScreen(ui) {
  let el = document.getElementById('companyScreen');
  if (!el) { el = document.createElement('section'); el.id = 'companyScreen'; el.className = 'screen panel'; el.hidden = true; el.innerHTML = '<h2>' + _t('🏢 Spoorwegmaatschappij') + '</h2><div id="companyBody"></div><button data-back>' + _t('Terug') + '</button>'; document.getElementById('careerScreen').after(el);
    el.querySelector('[data-back]').onclick = () => ui.show('menu'); }
  ui.show('companyScreen'); const body = el.querySelector('#companyBody'); const render = () => { body.innerHTML = companyHtml(ui.app); wireCompany(ui, body, render); }; render();
}
// RailPhone-app: samenvatting + volgende dag (zelfde gegevens)
export function companyPhone(app) {
  const c = Co.load(); if (!c) return '<p>' + _t('Je hebt nog geen maatschappij. Richt er een op via hoofdmenu → Maatschappij.') + '</p>';
  const st = Co.stats(c), last = c.history.at(-1);
  return `<div class="ticket"><b>${esc(c.name)}</b><br>${_t('Dag')} ${c.day} · ${_t('kas')} ${eur(c.cash)}<br>${_t('{f} treinen · {s} diensten · tevredenheid', { f: c.fleet.length, s: c.services.length })} ${Math.round(c.sat * 100)} %</div>`
    + (last ? `<p>${_t('Gisteren:')} ${_t('{t} ritten, {c} uitgevallen, {p} reizigers, resultaat', { t: last.trips, c: last.cancelled, p: last.pax })} <b>${eur(last.profit)}</b></p>` : '')
    + `<p>${_t('30 dagen:')} ${eur(st.profit)} · ${_t('betrouwbaarheid')} ${Math.round(st.rel * 100)} %</p><button data-rp="coday">${_t('▶ Volgende dag')}</button>`;
}
export function companyPhoneDay(app) { const c = Co.load(); if (!c) return null; const d = Co.simulateDay(c, (app.data.index || []).filter(r => !r.journey && r.km), app.data.trains.trains); Co.save(c); return d; }
