// 9.3: RailPhone 1.0 – vergrendelscherm + startscherm met apps. Vervangt de 8.x-smartphone (die blijft bereikbaar als
// app "Vervoer": planner, vertrekken, live rit, routekaart). Alle betalingen gebruiken virtueel spelgeld (economy.js);
// er zijn geen echte betalingen, accounts of aankopen met echt geld.
import { _t, trMap } from '../core/i18n.js';
import { iconize } from './icons.js';
import { balance, transactions, fmtEur, grant93 } from '../gameplay/economy.js';
import * as H from '../gameplay/housing.js';
import { fmtTime } from '../core/util.js';
import { dailyContracts, today } from '../gameplay/contracts.js';
import * as K4 from '../gameplay/career4.js';
import { startShift, roleName } from './career4ui.js';
import { companyPhone, companyPhoneDay } from './companyui.js';
import { meApp, agendaApp, historyApp, statsApp, lifeAct } from './lifeui.js';
import { tramApp, tramAct, tramWire } from './transitui.js';

/* i18n-lijst:2 – labels worden bij gebruik met _t() vertaald */
/* i18n-lijst:2 – app-namen worden bij gebruik met _t() vertaald */
const APPS = [['map', '🗺', 'Kaart'], ['transport', '🚆', 'Vervoer'], ['tram', '🚋', 'Tram & metro'], ['tickets', '🎫', 'Tickets'], ['weather', '⛅', 'Weer'], ['bank', '🏦', 'Bank'], ['camera', '📷', 'Camera'],
  ['gallery', '🖼', 'Galerij'], ['hotels', '🏨', 'Hotels'], ['homes', '🏠', 'Woningen'], ['jobs', '💼', 'Jobs'], ['roster', '📅', 'Dienstrooster'], ['company', '🏢', 'Bedrijf'], ['me', '🧍', 'Ik'], ['agenda', '🗓', 'Agenda'], ['history', '🧾', 'Reishistoriek'], ['stats', '📊', 'Statistieken'], ['messages', '💬', 'Berichten'], ['settings', '⚙', 'Instellingen']];
const GKEY = 'rw.gallery', WXI = { clear: '☀', cloudy: '☁', overcast: '☁', rain: '🌧', heavyRain: '🌧', storm: '⛈', fog: '🌫', snow: '❄', hail: '🌨', drizzle: '🌦' }, WXN = trMap({ clear: 'Helder', cloudy: 'Bewolkt', overcast: 'Zwaar bewolkt', rain: 'Regen', heavyRain: 'Zware regen', storm: 'Storm', fog: 'Mist', snow: 'Sneeuw', hail: 'Hagel', drizzle: 'Motregen' });
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const gal = () => { try { return JSON.parse(localStorage.getItem(GKEY) || '[]'); } catch (e) { return []; } };
const msgs = []; export const phoneMessage = (from, text, time) => { msgs.push({ from, text, time }); if (msgs.length > 60) msgs.shift(); };

export function installRailPhone(ui) {
  const legacy = ui.phone.bind(ui); ui.phoneLegacy = legacy; ui.rp = { locked: true, app: null };
  ui.phone = function (tab) {
    const g = this.g, el = document.getElementById('phone'); if (!el || !g) return; if (g.mode === 'passenger') grant93();
    if (tab && tab !== 'home' && !APPS.some(a => a[0] === tab)) { this.rp.locked = false; legacy(tab); addHome(this, el); return; } // 8.x-tabs (plan, deps, live, map)
    el.hidden = false; const R = this.rp; if (tab) { R.locked = false; R.app = tab === 'home' ? null : tab; }
    const time = fmtTime(g.time, false), wx = [WXI[g.weather?.type] || '☀', WXN[g.weather?.type] || g.weather?.type || '']; /* RC2: weernaam bij weergave vertalen */
    const top = `<div class="phtop">${time} <span>📶 🔋 ${fmtEur(balance())}</span></div>`;
    if (R.locked) { el.innerHTML = `<div class="rpLock"><div class="rpClock">${time}</div><div class="rpDate">${wx[0]} ${esc(wx[1])}${g.liveWx?.temp != null ? ' · ' + Math.round(g.liveWx.temp) + ' °C' : ''}</div><div class="rpNote">${msgs.length ? '💬 ' + esc(msgs[msgs.length - 1].text) : ''}</div><button class="primary rpUnlock" data-rp="unlock">${_t('🔓 Ontgrendelen')}</button></div><button class="phclose">✕</button>`; iconize(el); wire(this, el); return; }
    let body = '';
    if (!R.app) body = `<div class="rpGrid">${APPS.map(([k, ic, n]) => `<button class="rpApp" data-app="${k}"><span>${ic}</span>${_t(n)}</button>`).join('')}</div>`;
    else body = `<div class="rpBar"><button data-app="home">‹</button><b>${_t(APPS.find(a => a[0] === R.app)?.[2] || '')}</b></div><div class="phbody">${appBody(this, R.app)}</div>`;
    el.innerHTML = top + body + `<button class="phclose">✕</button>`; iconize(el); wire(this, el); if (R.app === 'map') drawMap(this); if (R.app === 'tram') tramWire(this, el);
  };
}
function addHome(ui, el) { const b = document.createElement('button'); b.className = 'rpHomeBtn'; b.textContent = '⌂'; b.onclick = () => ui.phone('home'); el.appendChild(b); }
function wire(ui, el) {
  el.querySelector('.phclose').onclick = () => { el.hidden = true; ui.rp.locked = true; ui.rp.app = null; };
  el.querySelectorAll('[data-app]').forEach(b => b.onclick = () => { const a = b.dataset.app; if (a === 'transport') { ui.rp.app = null; ui.phone('plan'); } else if (a === 'tickets') ui.phone('tickets'); else ui.phone(a); });
  el.querySelectorAll('[data-rp]').forEach(b => b.onclick = () => act(ui, b.dataset.rp, b.dataset));
}
function cityPos(g) { const P = g.player; if (P?.space?.kind === 'city') return { x: P.p.x, z: P.p.z }; if (P?.space?.kind === 'station') { const w = P.space.sv.toWorld(P.p.x, P.p.y, P.p.z); return { x: w.x, z: w.z }; } const c = g.cameraWorld?.(); return c ? { x: c.x, z: c.z } : { x: 0, z: 0 }; }
function appBody(ui, app) {
  const g = ui.g, L = g.world?.city, S = H.state(), pos = cityPos(g);
  switch (app) {
    case 'map': return `<canvas id="rpMap" width="300" height="300"></canvas><p class="muted small">${_t('Gebouwen en straten: Overture Maps (ODbL/CDLA). ● jij · ■ station')}${S.home ? ' · ⌂ ' + _t('thuis') : ''}${S.hotel && !S.hotel.out ? ' · H ' + _t('hotel') : ''}</p>`;
    case 'weather': { const w = g.weather, wx = [WXI[w?.type] || '', WXN[w?.type] || w?.type || '']; return `<div class="rpBig">${wx[0]}</div><p><b>${esc(wx[1])}</b>${g.liveWx ? `<br>${Math.round(g.liveWx.temp)} °C · ${_t('wind')} ${Math.round(g.liveWx.wind)} km/h<br><small class="muted">${esc(g.liveWx.source)}</small>` : `<br><small class="muted">${g.worldMode === 'live' ? _t('Live-weer niet beschikbaar (offline of geblokkeerd)') : _t('Simulatieweer (geen live gegevens)')}</small>`}</p><p class="muted small">${_t('Seizoen:')} ${esc(w?.season || '')} · ${_t('nat wegdek')} ${Math.round((w?.wet || 0) * 100)}%</p>`; }
    case 'bank': return `<div class="rpBig">${fmtEur(balance())}</div><p class="muted small">${_t('Virtueel spelgeld – geen echt geld, geen echte betalingen.')}</p><table>${transactions(25).map(t => `<tr><td>${esc(t.l)}</td><td style="text-align:right;color:${t.a < 0 ? 'var(--red)' : 'var(--ok)'}">${t.a < 0 ? '−' : '+'}${fmtEur(Math.abs(t.a)).slice(2)}</td></tr>`).join('') || '<tr><td>' + _t('Nog geen transacties') + '</td></tr>'}</table>`;
    case 'camera': return `<p>${_t('Maak een foto van wat je nu ziet (zonder HUD). Foto’s blijven lokaal op dit toestel.')}</p><button class="primary" data-rp="shoot">${_t('📷 Foto maken')}</button>`;
    case 'gallery': { const G = gal(); return G.length ? `<div class="rpGal">${G.map((p, i) => `<img src="${p.d}" title="${esc(p.c)}" data-i="${i}">`).join('')}</div><button data-rp="galclear">${_t('Galerij wissen')}</button>` : '<p>' + _t('Nog geen foto’s.') + '</p>'; }
    case 'hotels': { const list = H.hotels(L, pos.x, pos.z); const hs = S.hotel && !S.hotel.out ? S.hotel : null;
      return (hs ? `<div class="ticket"><b>${esc(hs.name)}</b><br>${hs.inn ? _t('Ingecheckt') : _t('Geboekt – check in aan de hoteldeur (E)')} · ${_t('nog {n} nacht(en)', { n: hs.left })}<br>${hs.inn ? `<button data-rp="sleep" data-w="hotel">${_t('😴 Slapen tot 07:00')}</button> <button data-rp="checkout">${_t('Uitchecken')}</button>` : ''}</div>` : '') +
        (list.length ? list.map(h => `<div class="conn"><b>${esc(h.name)}</b> · ${h.d} m<br><small>${esc(h.street || '')}</small><br>${fmtEur(h.night)} ${_t('/ nacht')} <button data-rp="book" data-id="${h.id}" ${hs ? 'disabled' : ''}>${_t('Boek 1 nacht')}</button></div>`).join('') : '<p>' + _t('Geen hotels in deze stad geladen.') + '</p>') + '<p class="muted small">' + _t('Hotelnamen zijn fictief; de gebouwen zijn echte hotelgebouwen uit Overture.') + '</p>'; }
    case 'homes': { const list = H.properties(L, pos.x, pos.z); const hm = S.home;
      return (hm ? `<div class="ticket"><b>⌂ ${esc(hm.street || _t('Jouw woning'))}</b><br>${hm.how === 'buy' ? _t('Eigendom') : _t('Gehuurd')} · ${hm.m2} m² · ${_t('verdieping')} ${hm.floor}<br><button data-rp="sleep" data-w="home">${_t('😴 Slapen tot 07:00')}</button></div>` : '') +
        (list.length ? list.map(p => `<div class="conn"><b>${esc(p.street || _t('Appartement'))}</b> · ${p.m2} m² · ${p.rooms} ${_t('slpk')}${p.sea ? _t(' · zeezicht') : ''}<br><small>${p.d} m · ${_t('verdieping')} ${p.floor}</small><br><button data-rp="rent" data-id="${p.id}">${_t('Huur')} ${fmtEur(p.rent)}/mnd</button> <button data-rp="buyhome" data-id="${p.id}">${_t('Koop')} ${fmtEur(p.buy)}</button></div>`).join('') : '<p>' + _t('Geen woningaanbod in deze stad geladen.') + '</p>') + '<p class="muted small">' + _t('Echte appartementsgebouwen; prijzen zijn fictief spelgeld.') + '</p>'; }
    case 'jobs': return jobsApp(ui);
    case 'roster': return rosterApp(ui);
    case 'company': return companyPhone(ui.app);
    case 'me': return meApp(ui);
    case 'agenda': return agendaApp(ui);
    case 'history': return historyApp(ui);
    case 'stats': return statsApp(ui);
    case 'tram': return tramApp(ui);
    case 'messages': return msgs.length ? msgs.slice().reverse().map(m => `<div class="conn"><b>${esc(m.from)}</b> <small class="muted">${m.time != null ? fmtTime(m.time, false) : ''}</small><br>${esc(m.text)}</div>`).join('') : '<p>' + _t('Geen berichten.') + '</p>';
    case 'settings': { const O = globalThis.__RW_ONLINE; // 9.6: echte account-/cloudstatus i.p.v. vaste tekst
      const acc = O && (O.mode === 'online' || O.mode === 'offline') ? `<p>${_t('Account:')} <b>${esc(O.user?.username || '—')}</b> · ${O.mode === 'online' ? 'online' : _t('offline (laatst gesynchroniseerd)')}</p><button data-rp="cloud">${_t('☁ Account en Cloud Save')}</button>` : '<p>' + _t('Lokaal spel: geen account aangemeld. Voortgang blijft op dit toestel.') + '</p>';
      return `<button data-rp="lock">${_t('🔒 Vergrendelen')}</button>${acc}<p class="muted small">${_t('Grafische instellingen, taal en besturing: hoofdmenu → Instellingen.')}</p>`; }
  }
  return '';
}
async function act(ui, a, d) {
  const g = ui.g, L = g.world?.city, pos = cityPos(g), toast = (t, k) => ui.toast(t, k);
  if (a === 'unlock') { ui.rp.locked = false; ui.rp.app = null; return ui.phone(); }
  if (a === 'lock') { ui.rp.locked = true; return ui.phone(); }
  if (a === 'book') { const h = H.hotels(L, pos.x, pos.z).find(x => x.id === d.id); if (!h) return; const r = H.bookHotel(h, 1, g.time); if (r.ok) { phoneMessage(h.name, `${_t('Boeking bevestigd: 1 nacht. Check in aan de ingang (')}${h.street || _t('hotel')}).`, g.time); toast('🏨 ' + _t('Geboekt') + ' – ' + h.name, 'good'); g.cityMarkers?.(); } else toast(r.why === 'funds' ? _t('Onvoldoende spelgeld') : _t('Je hebt al een hotelboeking'), 'bad'); return ui.phone('hotels'); }
  if (a === 'checkout') { const r = H.checkOut(); toast(r.ok ? 'Uitgecheckt' : _t('Niet ingecheckt'), r.ok ? 'good' : 'bad'); return ui.phone('hotels'); }
  if (a === 'rent' || a === 'buyhome') { const p = H.properties(L, pos.x, pos.z).find(x => x.id === d.id); if (!p) return; const r = H.takeHome(p, a === 'rent' ? 'rent' : 'buy', g.time); if (r.ok) { phoneMessage(_t('Immo Kust'), `${_t('Sleutels klaar:')} ${p.street}. ${_t('Welkom thuis!')}`, g.time); toast('🏠 ' + (a === 'rent' ? _t('Gehuurd') : _t('Gekocht')) + ': ' + (p.street || _t('woning')), 'good'); } else toast(r.why === 'funds' ? _t('Onvoldoende spelgeld') : _t('Dit is al je woning'), 'bad'); return ui.phone('homes'); }
  if (a === 'sleep') { const r = g.sleepAt ? g.sleepAt(d.w) : { ok: false, why: 'na' }; if (!r.ok) toast(r.why === 'live' ? _t('Live-modus: de tijd volgt de echte klok – slapen versnelt de tijd niet') : r.why === 'far' ? _t('Ga eerst naar binnen (bij de deur staan)') : r.why === 'checkin' ? _t('Eerst inchecken aan de hoteldeur') : _t('Niet mogelijk'), 'bad'); else { document.getElementById('phone').hidden = true; } return; }
  if (a === 'shoot') { const el = document.getElementById('phone'); el.hidden = true; await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); try { g.r.render(); const src = g.r.capture ? await g.r.capture() : g.r.renderer.domElement; const c = document.createElement('canvas'), k = 320 / Math.max(1, src.width); c.width = 320; c.height = Math.max(1, Math.round(src.height * k)); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); const G = gal(); G.unshift({ d: c.toDataURL('image/jpeg', 0.8), c: fmtTime(g.time, false), t: Date.now() }); try { localStorage.setItem(GKEY, JSON.stringify(G.slice(0, 24))); } catch (e) { /* vol */ } toast(_t('📷 Foto bewaard in Galerij'), 'good'); } catch (e) { toast(_t('Foto mislukt: ') + e.message, 'bad'); } el.hidden = false; return ui.phone('gallery'); }
  if (a === 'job') { const app = ui.app, C = app.saves.career(); const c = dailyContracts(app.data.index || [], app.data.trains.trains, today(), C.rank)[+d.i]; if (c) return ui.acceptContract(c); return; }
  if (a === 'plan') { ui.rp.app = null; return ui.phone('plan'); }
  if (a && a.startsWith('life')) return lifeAct(ui, a, d);
  if (a && (a.startsWith('tram') || a === 'jplan' || a === 'jwatch')) return tramAct(ui, a, d);
  if (a === 'coday') { const d = companyPhoneDay(ui.app); if (d) toast(_t('Dag {d}: resultaat € {p}', { d: d.day, p: Math.round(d.profit) }), d.profit >= 0 ? 'good' : 'bad'); return ui.phone('company'); }
  if (a === 'shift4') { const C = ui.app.saves.career(), sh = K4.state(C).roster?.shifts.find(s => s.id === d.id); if (sh) return startShift(ui, sh); return; }
  if (a === 'cloud') { document.getElementById('phone').hidden = true; document.getElementById('btnCloud')?.click(); return; }
  if (a === 'galclear') { localStorage.removeItem(GKEY); return ui.phone('gallery'); }
}
function drawMap(ui) {
  const g = ui.g, cv = document.getElementById('rpMap'); if (!cv) return; const c = cv.getContext('2d'), L = g.world?.city, pos = cityPos(g), S = 300, R = 260, k = S / (2 * R);
  c.fillStyle = '#e9e4da'; c.fillRect(0, 0, S, S); const X = (x) => (x - pos.x) * k + S / 2, Z = (z) => (z - pos.z) * k + S / 2;
  const city = L?.cities.find(ci => ci.contains(pos.x, pos.z, 300));
  if (!city) { c.fillStyle = '#333'; c.font = '13px system-ui'; c.fillText(_t('Geen stadsgegevens hier – zie Vervoer → kaart'), 14, 150); return; }
  const cells = city.cellsAround(pos.x, pos.z, 2); const poly = (P) => { c.beginPath(); P.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.closePath(); };
  const seen = new Set(); for (const ce of cells) for (const p of ce.poly) { if (seen.has(p) || p.kind === 'land') continue; seen.add(p); c.fillStyle = p.kind === 'sea' || p.kind === 'water' ? '#9cc3dc' : p.kind === 'sand' ? '#ecdcb0' : /grass|park|garden|pitch/.test(p.kind) ? '#c5dcb0' : '#ddd6c8'; poly(p.P); c.fill(); }
  c.lineCap = 'round'; for (const ce of cells) for (const r of ce.r) { c.strokeStyle = r.t === 'rail' ? (r.cls === 'tram' ? '#c05a2a' : '#555') : '#fff'; c.lineWidth = r.t === 'rail' ? 1.5 : Math.max(1, r.w * k); c.beginPath(); r.P.forEach(([x, z], i) => i ? c.lineTo(X(x), Z(z)) : c.moveTo(X(x), Z(z))); c.stroke(); }
  c.fillStyle = '#b9ad9a'; for (const ce of cells) for (const b of ce.b) { poly(b.P); c.fill(); }
  const S0 = H.state(); const mark = (dd, ch, col) => { if (!dd) return; c.fillStyle = col; c.font = 'bold 14px system-ui'; c.fillText(ch, X(dd.x) - 5, Z(dd.z) + 5); };
  for (const [, sv] of g.stationViews || []) { c.fillStyle = '#c00'; c.fillRect(X(sv.ox) - 5, Z(sv.oz) - 5, 10, 10); }
  mark(S0.home?.door, '⌂', '#14306a'); if (S0.hotel && !S0.hotel.out) mark(S0.hotel.door, 'H', '#7a1f1f');
  c.fillStyle = '#1565ff'; c.beginPath(); c.arc(S / 2, S / 2, 5, 0, 7); c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 2; c.stroke();
}
// 9.6 Career 2.0: echte loopbaangegevens (rang, XP, opdrachten van vandaag, laatste ritten); aannemen start de dienst
const KIND = trMap({ dienst: 'Dienst', stipt: 'Stipte dienst', nacht: 'Nachtdienst', winter: 'Winterdienst' });
function jobsApp(ui) {
  const app = ui.app; if (!app?.saves || !app.data?.career) return '<p>' + _t('Loopbaangegevens niet geladen.') + '</p>';
  const C = app.saves.career(), D = app.data.career, rk = D.ranks[C.rank], nx = D.ranks[C.rank + 1], nm = (r) => _t(r.name.nl || Object.values(r.name)[0]);
  const pct = nx ? Math.min(100, Math.round(C.xp / Math.max(1, nx.needXp) * 100)) : 100;
  const cts = dailyContracts(app.data.index || [], app.data.trains.trains, today(), C.rank);
  const routeName = (id) => (app.data.index || []).find(r => r.id === id)?.name || id, trainName = (id) => app.data.trains.trains.find(x => x.id === id)?.name || id;
  return `<div class="ticket"><b>${esc(nm(rk))}</b> · ${C.xp} XP<div style="background:#2a3340;border-radius:4px;height:8px;margin:6px 0"><div style="width:${pct}%;height:8px;border-radius:4px;background:var(--ok,#4c8)"></div></div>`
    + (nx ? `<small>${_t('Volgende rang:')} ${esc(nm(nx))} ${_t('bij')} ${nx.needXp} XP${nx.exam ? _t(' + examen (carrièrescherm)') : ''}</small>` : '<small>' + _t('Hoogste rang bereikt') + '</small>') + `</div>`
    + `<h4>${_t('📋 Opdrachten van vandaag')}</h4>` + (cts.map((c, i) => { const done = (C.contracts?.done || []).includes(c.id);
      return `<div class="conn">${done ? '✅' : '▫️'} <b>${KIND[c.kind] || c.kind}</b> · ${esc(routeName(c.cfg.route))}<br><small>${esc(trainName(c.cfg.trainId))} · ${fmtTime(c.cfg.time).slice(0, 5)} · ${_t('min.')} ${'★'.repeat(c.minStars)}${c.punctual ? ' · ≥' + Math.round(c.punctual * 100) + _t('% stipt') : ''}</small><br><b>+${fmtEur(c.bonus)}</b> · +${c.xp} XP ${done ? '' : `<button data-rp="job" data-i="${i}">${_t('Aannemen')}</button>`}</div>`; }).join('') || '<p>' + _t('Geen opdrachten beschikbaar.') + '</p>')
    + `<h4>${_t('Laatste ritten')}</h4>` + ((C.reports || []).slice(-4).reverse().map(r => `<div class="conn">${esc(r.date)} · ${esc(r.train)} · ${Math.round(r.km)} km · ${'★'.repeat(r.stars || 0)}</div>`).join('') || '<p class="muted small">' + _t('Nog geen ritten.') + '</p>')
    + `<p class="muted small">${_t('Ritloon en bonussen worden als virtueel spelgeld op je Bank-rekening gezet. Geen echt geld.')}</p>`;
}
// 9.7 Career 4.0: dienstrooster van deze week + loon en beoordeling (zelfde gegevens als het loopbaanscherm)
const KIND4 = trMap({ early: 'Vroeg', late: 'Laat', night: 'Nacht' });
function rosterApp(ui) {
  const app = ui.app, D = app.data?.career4; if (!D || !app.saves) return '<p>' + _t('Loopbaangegevens niet geladen.') + '</p>';
  const C = app.saves.career(), S = K4.state(C); if (!S.employer) return '<p>' + _t('Je hebt nog geen werkgever. Solliciteer via Loopbaan (hoofdmenu).') + '</p>';
  const R = K4.roster(C, D, app.data.index || [], app.data.trains.trains); app.saves.saveCareer(C); const dz = K4.dossier(C, D), hh = (h) => fmtTime(Math.round(h * 3600), false);
  return `<div class="ticket"><b>${esc(_t(dz.employer.name))}</b><br>${esc(roleName(D, S.role, S.roles[S.role].grade))} · € ${K4.hourly(C, D).toFixed(2)}${_t('/u spelgeld')}</div>`
    + `<h4>${_t('Week')} ${esc(R.week)} · ${KIND4[R.kind]}</h4>` + R.shifts.map(s => { const done = S.done.includes(s.id), rt = (app.data.index || []).find(r => r.id === s.cfg?.route);
      return `<div class="conn">${done ? '✅' : '▫️'} <b>${esc(s.date)}</b> ${hh(s.start)}–${hh(s.end)}<br><small>${_t('pauze')} ${hh(s.brk.at)} (${s.brk.min} min) · ${esc(rt?.name || '')}</small>${done || !s.cfg ? '' : `<br><button data-rp="shift4" data-id="${s.id}">${_t('Dienst starten')}</button>`}</div>`; }).join('')
    + (dz.reviews.length ? `<p>${_t('Laatste beoordeling:')} <b>${dz.reviews.at(-1).grade}</b></p>` : '') + `<p class="muted small">${_t('{n} diensten · € {p} verdiend (spelgeld)', { n: dz.shifts, p: dz.totalPay.toFixed(2) })}</p>`;
}
