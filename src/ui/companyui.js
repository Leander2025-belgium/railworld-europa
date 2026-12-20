// 9.7 Railway Company Manager – scherm (hoofdmenu → Maatschappij) en RailPhone-app. Logica: gameplay/company.js.
// Uitsluitend virtueel spelgeld; los van de persoonlijke portemonnee. Geen echt geld, geen microtransacties.
import * as Co from '../gameplay/company.js';

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const eur = (x) => '€ ' + Math.round(x).toLocaleString('nl-BE');
const WHY = { funds: 'onvoldoende kasgeld', inuse: 'al ingezet', tooMany: 'te veel ritten voor deze route', depot: 'eerst een depot bouwen', staff: 'geen technici', loco: 'kies een goederenlocomotief', unknown: 'onbekend' };
let tab = 'overview';

export function companyHtml(app) {
  const c = Co.load(); const D = app.data, specs = D.trains.trains, index = (D.index || []).filter(r => !r.journey && r.km);
  if (!c) return `<p>Richt een eigen <b>fictieve</b> spoorwegmaatschappij op. Je krijgt ${eur(Co.START_CASH)} virtueel startkapitaal. Geen echt geld.</p>
    <div class="row"><input id="coName" value="Mijn Spoorwegen" maxlength="40"><button class="primary" id="coNew">Oprichten</button></div>`;
  const st = Co.stats(c), need = Co.staffNeed(c, index, specs), last = c.history.at(-1), spec = (u) => specs.find(s => s.id === u.trainId);
  const tabs = [['overview', 'Overzicht'], ['fleet', 'Vloot'], ['staff', 'Personeel'], ['services', 'Diensten'], ['freight', 'Goederen'], ['finance', 'Financiën']]
    .map(([k, n]) => `<button data-cotab="${k}" class="${k === tab ? 'on' : ''}">${n}</button>`).join('');
  let body = '';
  if (tab === 'overview') body = `<div class="stats"><div><b>${eur(c.cash)}</b><span>kas</span></div><div><b>${c.fleet.length}</b><span>treinen</span></div><div><b>${c.services.length}</b><span>diensten</span></div><div><b>${Math.round(c.sat * 100)} %</b><span>tevredenheid</span></div><div><b>${Math.round(st.rel * 100)} %</b><span>betrouwbaarheid (30 d)</span></div><div><b>${Math.round(st.load * 100)} %</b><span>bezetting (30 d)</span></div><div><b>${st.pax.toLocaleString('nl-BE')}</b><span>reizigers (30 d)</span></div><div><b>${eur(st.profit)}</b><span>resultaat (30 d)</span></div></div>
    ${last ? `<p>Gisteren (dag ${last.day}): ${last.trips} ritten, ${last.cancelled} uitgevallen, ${last.pax} reizigers, resultaat <b>${eur(last.profit)}</b>.</p>` : '<p class="muted">Nog geen dag gesimuleerd.</p>'}
    <h4>Logboek</h4><div class="reports">${c.log.slice(-8).reverse().map(l => `<div>Dag ${l.d}: ${esc(l.txt)}</div>`).join('') || '—'}</div>`;
  if (tab === 'fleet') body = `<div class="reports">${c.fleet.map(u => { const s = spec(u), used = c.services.find(x => x.unit === u.id) || c.freight.active.find(x => x.unit === u.id);
      return `<div><b>${u.id}</b> ${esc(s?.name)} · ${u.how === 'buy' ? 'eigendom' : 'lease ' + eur(Co.leasePerDay(s)) + '/dag'} · ${Math.round(u.km).toLocaleString('nl-BE')} km · slijtage ${Math.round(u.wear * 100)} %${u.state === 'maint' ? ' · <i>in onderhoud</i>' : ''}${used ? ' · ingezet' : ''}
      <button data-comaint="${u.id}" ${u.state === 'maint' ? 'disabled' : ''}>Onderhoud</button><button data-cosell="${u.id}" ${used ? 'disabled' : ''}>${u.how === 'buy' ? 'Verkopen' : 'Lease stoppen'}</button></div>`; }).join('') || '<p class="muted">Nog geen treinen.</p>'}</div>
    <h4>Materieel kopen of leasen</h4><div class="row"><select id="coSpec">${specs.filter(s => s.cat !== 'historic').map(s => `<option value="${s.id}">${esc(s.name)} · ${s.seats || 0} pl. · ${eur(Co.price(s))}</option>`).join('')}</select><button id="coBuy">Kopen</button><button id="coLease">Leasen</button></div>
    <h4>Depots</h4><p>${c.depots.map(d => `${d.cc} (${d.slots} plaatsen)`).join(', ') || '—'}</p><div class="row"><select id="coDepot">${[...new Set(index.map(r => r.country))].sort().map(cc => `<option>${cc}</option>`).join('')}</select><button id="coBuildDepot">Depot bouwen (${eur(Co.DEPOT_PRICE)})</button></div>`;
  if (tab === 'staff') body = `<table>${Object.entries(Co.STAFF).map(([k, s]) => `<tr><td>${s.label}</td><td><b>${c.staff[k]}</b> / nodig ${need[k]}</td><td>${eur(s.wage)}/dag</td><td><button data-cohire="${k}" data-n="1">+1</button><button data-cohire="${k}" data-n="-1" ${c.staff[k] ? '' : 'disabled'}>−1</button><button data-cohire="${k}" data-n="${Math.max(0, need[k] - c.staff[k])}" ${need[k] > c.staff[k] ? '' : 'disabled'}>tekort aanvullen</button></td></tr>`).join('')}</table>
    <p class="muted small">Te weinig machinisten of begeleiders → ritten vallen uit. Te weinig technici → onderhoud blijft liggen.</p>`;
  if (tab === 'services') { const free = c.fleet.filter(u => !c.services.some(s => s.unit === u.id) && !c.freight.active.some(f => f.unit === u.id) && spec(u)?.cat !== 'freight');
    body = `<div class="reports">${c.services.map(s => { const R = index.find(r => r.id === s.route); return `<div><b>${s.id}</b> ${esc(R?.name)} · ${s.unit} (${esc(spec(c.fleet.find(u => u.id === s.unit) || {})?.name)}) · ${s.perDay}× heen/terug vanaf ${s.start}u · tarief ×${s.fare} <button data-codel="${s.id}">Schrappen</button></div>`; }).join('') || '<p class="muted">Nog geen diensten.</p>'}</div>
    <h4>Nieuwe dienst</h4><div class="row"><select id="coRoute">${index.map(r => `<option value="${r.id}">${esc(r.name)} (${Math.round(r.km)} km)</option>`).join('')}</select><select id="coUnit">${free.map(u => `<option value="${u.id}">${u.id} ${esc(spec(u)?.name)}</option>`).join('')}</select></div>
    <div class="row"><label>Ritten/dag <input id="coPer" type="number" min="1" max="20" value="6" style="width:4em"></label><label>Eerste vertrek <input id="coStart" type="number" min="4" max="12" value="6" style="width:4em"></label><label>Tarief ×<input id="coFare" type="number" step="0.1" min="0.6" max="1.6" value="1" style="width:4em"></label><button id="coAdd" ${free.length ? '' : 'disabled'}>Toevoegen</button></div>`; }
  if (tab === 'freight') { const locos = c.fleet.filter(u => spec(u)?.cat === 'freight' && !c.freight.active.some(f => f.unit === u.id) && !c.services.some(s => s.unit === u.id));
    body = `<h4>Lopende contracten</h4><div class="reports">${c.freight.active.map(f => `<div>${f.id} · ${f.tonnes} t ${esc(f.goods)} · ${esc(f.name)} · ${f.unit} · leveren tegen dag ${f.due} · ${eur(f.pay)}</div>`).join('') || '—'}</div>
    <h4>Aanbod vandaag</h4><div class="reports">${(c.freight.offers.length ? c.freight.offers : Co.freightOffers(c, index)).map((o, i) => `<div>${o.tonnes} t ${esc(o.goods)} · ${esc(o.name)} · ${o.days} dagen · <b>${eur(o.pay)}</b> <select data-coloco="${i}">${locos.map(u => `<option value="${u.id}">${u.id} ${esc(spec(u)?.name)}</option>`).join('')}</select><button data-cofr="${i}" ${locos.length ? '' : 'disabled'}>Aannemen</button></div>`).join('')}</div>
    <p class="muted small">Voltooid: ${c.freight.done}. Een goederenlocomotief (categorie goederen) is nodig. Te laat = boete 20 %.</p>`; }
  if (tab === 'finance') body = `<table><tr><th>Dag</th><th>Ritten</th><th>Reizigers</th><th>Opbrengst</th><th>OD-vergoeding</th><th>Goederen</th><th>Energie</th><th>Personeel</th><th>Onderhoud</th><th>Lease</th><th>Spoor</th><th>Resultaat</th></tr>
    ${c.history.slice(-14).reverse().map(d => `<tr><td>${d.day}</td><td>${d.trips}${d.cancelled ? ` (−${d.cancelled})` : ''}</td><td>${d.pax}</td><td>${eur(d.rev)}</td><td>${eur(d.pso)}</td><td>${eur(d.freightRev)}</td><td>${eur(d.energy)}</td><td>${eur(d.staff)}</td><td>${eur(d.maint)}</td><td>${eur(d.lease)}</td><td>${eur(d.track)}</td><td><b>${eur(d.profit)}</b></td></tr>`).join('')}</table>
    <p class="muted small">Model: vraag per halte volgens stationsgrootte en uur, tarief per km, vergoeding openbare dienst per trein-km, energie ${Co.ENERGY_EUR_KWH} €/kWh, gebruiksvergoeding ${Co.TRACK_EUR_KM} €/trein-km. Geen echte marktgegevens.</p>`;
  return `<div class="rank"><b>${esc(c.name)}</b> · dag ${c.day} · ${eur(c.cash)}</div><div class="seg">${tabs}</div><div id="coBody">${body}</div>
    <div class="row"><button class="primary" id="coDay">▶ Volgende dag simuleren</button><button id="coWeek">▶▶ 7 dagen</button><button id="coReset">Maatschappij opheffen</button></div>`;
}

export function wireCompany(ui, root, rerender) {
  const app = ui.app, specs = app.data.trains.trains, index = (app.data.index || []).filter(r => !r.journey && r.km), q = (s) => root.querySelector(s);
  const done = (r, okTxt) => { ui.toast(r.ok ? okTxt : 'Niet gelukt: ' + (WHY[r.why] || r.why || ''), r.ok ? 'good' : 'bad'); };
  const withC = (fn) => { const c = Co.load(); if (!c) return; fn(c); Co.save(c); rerender(); };
  q('#coNew') && (q('#coNew').onclick = () => { Co.save(Co.fresh((q('#coName').value || 'Mijn Spoorwegen').slice(0, 40))); tab = 'overview'; rerender(); });
  root.querySelectorAll('[data-cotab]').forEach(b => b.onclick = () => { tab = b.dataset.cotab; rerender(); });
  q('#coBuy') && (q('#coBuy').onclick = () => withC(c => done(Co.buy(c, specs.find(s => s.id === q('#coSpec').value), 'buy'), 'Gekocht')));
  q('#coLease') && (q('#coLease').onclick = () => withC(c => done(Co.buy(c, specs.find(s => s.id === q('#coSpec').value), 'lease'), 'Geleased')));
  q('#coBuildDepot') && (q('#coBuildDepot').onclick = () => withC(c => done(Co.buildDepot(c, q('#coDepot').value), 'Depot gebouwd')));
  root.querySelectorAll('[data-comaint]').forEach(b => b.onclick = () => withC(c => done(Co.maintain(c, b.dataset.comaint), 'Onderhoud gepland')));
  root.querySelectorAll('[data-cosell]').forEach(b => b.onclick = () => withC(c => done(Co.sell(c, b.dataset.cosell, specs), 'Afgehandeld')));
  root.querySelectorAll('[data-cohire]').forEach(b => b.onclick = () => withC(c => Co.hire(c, b.dataset.cohire, +b.dataset.n)));
  root.querySelectorAll('[data-codel]').forEach(b => b.onclick = () => withC(c => Co.removeService(c, b.dataset.codel)));
  q('#coAdd') && (q('#coAdd').onclick = () => withC(c => { const r = Co.addService(c, { route: q('#coRoute').value, unit: q('#coUnit').value, perDay: +q('#coPer').value, start: +q('#coStart').value, fare: +q('#coFare').value }, index); done(r, 'Dienst toegevoegd'); if (r.why === 'tooMany') ui.toast('Maximaal ' + r.max + ' ritten per dag op deze route', 'info'); }));
  root.querySelectorAll('[data-cofr]').forEach(b => b.onclick = () => withC(c => { const offers = c.freight.offers.length ? c.freight.offers : (c.freight.offers = Co.freightOffers(c, index)); const o = offers[+b.dataset.cofr]; const r = Co.acceptFreight(c, o, q(`[data-coloco="${b.dataset.cofr}"]`)?.value, specs); if (r.ok) offers.splice(+b.dataset.cofr, 1); done(r, 'Contract aangenomen'); }));
  const sim = (n) => withC(c => { let d; for (let i = 0; i < n; i++) d = Co.simulateDay(c, index, specs); ui.toast(`Dag ${d.day}: ${d.trips} ritten, resultaat € ${Math.round(d.profit).toLocaleString('nl-BE')}`, d.profit >= 0 ? 'good' : 'bad'); });
  q('#coDay') && (q('#coDay').onclick = () => sim(1)); q('#coWeek') && (q('#coWeek').onclick = () => sim(7));
  q('#coReset') && (q('#coReset').onclick = () => { if (confirm('Maatschappij en alle gegevens ervan wissen?')) { try { localStorage.removeItem(Co.KEY); } catch (e) { /* */ } rerender(); } });
}

// hoofdmenuscherm
export function companyScreen(ui) {
  let el = document.getElementById('companyScreen');
  if (!el) { el = document.createElement('section'); el.id = 'companyScreen'; el.className = 'screen panel'; el.hidden = true; el.innerHTML = '<h2>🏢 Spoorwegmaatschappij</h2><div id="companyBody"></div><button data-back>Terug</button>'; document.getElementById('careerScreen').after(el);
    el.querySelector('[data-back]').onclick = () => ui.show('menu'); }
  ui.show('companyScreen'); const body = el.querySelector('#companyBody'); const render = () => { body.innerHTML = companyHtml(ui.app); wireCompany(ui, body, render); }; render();
}
// RailPhone-app: samenvatting + volgende dag (zelfde gegevens)
export function companyPhone(app) {
  const c = Co.load(); if (!c) return '<p>Je hebt nog geen maatschappij. Richt er een op via hoofdmenu → Maatschappij.</p>';
  const st = Co.stats(c), last = c.history.at(-1);
  return `<div class="ticket"><b>${esc(c.name)}</b><br>Dag ${c.day} · kas ${eur(c.cash)}<br>${c.fleet.length} treinen · ${c.services.length} diensten · tevredenheid ${Math.round(c.sat * 100)} %</div>`
    + (last ? `<p>Gisteren: ${last.trips} ritten (${last.cancelled} uitgevallen), ${last.pax} reizigers, resultaat <b>${eur(last.profit)}</b></p>` : '')
    + `<p>30 dagen: ${eur(st.profit)} · betrouwbaarheid ${Math.round(st.rel * 100)} %</p><button data-rp="coday">▶ Volgende dag</button>`;
}
export function companyPhoneDay(app) { const c = Co.load(); if (!c) return null; const d = Co.simulateDay(c, (app.data.index || []).filter(r => !r.journey && r.km), app.data.trains.trains); Co.save(c); return d; }
