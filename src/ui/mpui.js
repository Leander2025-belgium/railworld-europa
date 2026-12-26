// 9.7 Multiplayer Alpha – lobby: sessie aanmaken of deelnemen (code of uitnodigingslink), spelerslijst, rollen, klaar, chat, start.
// Verbindt alleen met de server die de speler zelf opgeeft (standaard localhost); er staat geen productie-URL in de game.
import { _t } from '../core/i18n.js';
import { MpClient, DEFAULT_URL, savedConn } from '../net/mpClient.js';
import { installMpGame, roleNl } from '../net/mpGame.js';
import { compat } from '../core/compat.js';
import { fmtTime, parseTime } from '../core/util.js';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const LS = { get: (k, d) => { try { return localStorage.getItem(k) ?? d; } catch (e) { return d; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* geblokkeerd */ } } };
const WX = ['clear', 'cloudy', 'lightRain', 'heavyRain', 'fog', 'snow', 'storm'];
export function mpScreen(ui) {
  let el = document.getElementById('mpScreen');
  if (!el) { el = document.createElement('section'); el.id = 'mpScreen'; el.className = 'screen panel'; el.hidden = true; el.innerHTML = '<h2>' + _t('👥 Multiplayer (alpha)') + '</h2><div id="mpBody"></div><button data-back>' + _t('Terug') + '</button>'; document.getElementById('careerScreen').after(el);
    el.querySelector('[data-back]').onclick = () => { if (ui.app.mpClient && ui.app.mpClient.lobby?.status !== 'running') { ui.app.mpClient.leave(); ui.app.mpClient = null; } ui.show('menu'); }; }
  ui.show('mpScreen'); const app = ui.app; const body = el.querySelector('#mpBody');
  const C = app.mpClient; if (C && C.state !== 'idle' && C.code) return lobby(ui, body, C);
  const D = app.data, RI = D.index.find(r => r.id === D.routeId) || {}, sts = D.route.stations.filter(s => s.layout), trains = D.trains.trains.filter(tr => compat(tr, RI, {}).ok && tr.cat !== 'freight');
  const inviteCode = new URLSearchParams(location.search).get('mp') || ''; const sv = savedConn();
  body.innerHTML = `<p class="muted small">${_t('Besloten sessie voor 2–8 spelers op je eigen multiplayerserver (alpha, eerst lokaal testen). Rollen: machinist, conducteur, reiziger, treindienstleider.')}</p>
    <div class="grid2"><div><label>${_t('Server')}<input id="mpUrl" value="${esc(LS.get('rw.mp.url', DEFAULT_URL))}"></label><label>${_t('Je naam')}<input id="mpName" maxlength="24" value="${esc(LS.get('rw.mp.name', ''))}"></label>
      ${sv ? `<button id="mpResume" class="primary">${_t('↻ Opnieuw verbinden met')} ${esc(sv.code)}</button>` : ''}
      <h3>${_t('Deelnemen')}</h3><label>${_t('Sessiecode')}<input id="mpCode" maxlength="6" value="${esc(inviteCode)}" style="text-transform:uppercase"></label><button id="mpJoin">${_t('Deelnemen')}</button></div>
    <div><h3>${_t('Nieuwe sessie (')}${esc(RI.name || D.routeId)})</h3>
      <label>${_t('Trein')}<select id="mpTrain">${trains.map(x => `<option value="${esc(x.id)}" ${x.id === RI.defaultTrain ? 'selected' : ''}>${esc(x.name)}</option>`).join('')}</select></label>
      <label>${_t('Van')}<select id="mpFrom">${sts.map(s => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('')}</select></label>
      <label>${_t('Naar')}<select id="mpTo">${sts.map((s, i) => `<option value="${esc(s.id)}" ${i === sts.length - 1 ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <label>${_t('Tijd')}<input id="mpTime" type="time" value="08:00"></label><label>${_t('Weer')}<select id="mpWx">${WX.map(w => `<option>${w}</option>`).join('')}</select></label>
      <button id="mpCreate" class="primary">${_t('Sessie aanmaken')}</button></div></div><p id="mpErr" class="bad"></p>`;
  const $ = (s) => body.querySelector(s); const fail = (e) => { $('#mpErr').textContent = e.message || String(e); };
  const pre = () => { const url = $('#mpUrl').value.trim(), name = $('#mpName').value.trim(); if (!/^wss?:\/\//.test(url)) throw new Error(_t('Server-URL moet met ws:// of wss:// beginnen')); if (!name) throw new Error(_t('Geef een naam op')); LS.set('rw.mp.url', url); LS.set('rw.mp.name', name); return { url, name }; };
  const go = async (fn) => { try { const { url, name } = pre(); const c = new MpClient(url); const w = await fn(c, name); app.mpClient = c; if (w.status === 'running') return startGame(ui, c, { cfg: w.cfg, clock: w.clock, players: w.players }); lobby(ui, body, c); } catch (e) { fail(e); } };
  $('#mpCreate').onclick = () => { const from = $('#mpFrom').value, to = $('#mpTo').value; const order = D.route.waypoints.map(w => w.station); if (from === to) return fail(new Error(_t('Van en naar zijn gelijk')));
    go((c, name) => c.create(name, { route: D.routeId, trainId: $('#mpTrain').value, from, to, dir: order.indexOf(to) > order.indexOf(from) ? 1 : -1, time: parseTime($('#mpTime').value + ':00'), weather: $('#mpWx').value, season: 'summer' })); };
  $('#mpJoin').onclick = () => go((c, name) => c.join($('#mpCode').value, name));
  if (sv) $('#mpResume').onclick = async () => { try { const c = new MpClient(sv.url); const w = await c.resume(sv.code, sv.token); app.mpClient = c; if (w.status === 'running') return startGame(ui, c, { cfg: w.cfg, clock: w.clock, players: w.players, train: w.train }); lobby(ui, body, c); } catch (e) { fail(e); } };
}
function lobby(ui, body, C) {
  const app = ui.app; const me = () => C.lobby.players.find(p => p.id === C.me.id) || {}; const chat = [];
  const render = () => { const L = C.lobby, host = me().host, link = location.origin + location.pathname + '?mp=' + L.code;
    // lobby-updates tekenen alles opnieuw: een half getypt chatbericht en de focus blijven behouden
    const old = body.querySelector('#mpSay'), draft = old?.value || '', hadFocus = !!old && document.activeElement === old;
    body.innerHTML = `<div class="ticket"><b>${_t('Sessie')} ${esc(L.code)}</b> · ${esc(L.cfg.route)} · ${fmtTime(L.cfg.time).slice(0, 5)} · ${esc(L.cfg.weather)} · <span>${esc(C.state)}</span><br>${_t('Uitnodigen: deel de code of de link')} <input id="mpLink" readonly value="${esc(link)}" style="width:60%"> <button id="mpCopy">${_t('Kopieer')}</button></div>
      <h3>${_t('Spelers (')}${L.players.length}/8)</h3><table>${L.players.map(p => `<tr><td>${p.online ? '🟢' : '⚪'} ${esc(p.name)}${p.host ? ' 👑' : ''}${p.id === C.me.id ? _t(' (jij)') : ''}</td><td>${roleNl(p.role)}</td><td>${p.host ? '' : p.ready ? _t('✔ klaar') : '…'}</td><td>${host && p.id !== C.me.id ? `<button data-kick="${esc(p.id)}">${_t('Verwijder')}</button>` : ''}</td></tr>`).join('')}</table>
      <h3>${_t('Jouw rol')}</h3><div class="row">${['driver', 'conductor', 'passenger', 'dispatcher'].map(r => `<button data-role="${r}" ${me().role === r ? 'class="primary"' : ''}>${roleNl(r)}</button>`).join('')}</div>
      <div class="row">${host ? `<button id="mpStart" class="primary">${_t('▶ Start sessie')}</button>` : `<button id="mpReady" class="primary">${me().ready ? _t('Niet klaar') : _t('✔ Klaar')}</button>`}<button id="mpLeave">${_t('Verlaten')}</button></div>
      <h3>${_t('Chat')}</h3><div id="mpLog" style="max-height:140px;overflow:auto">${chat.slice(-30).map(m => `<div><b>${esc(m.name)}:</b> ${esc(m.text)}</div>`).join('')}</div><input id="mpSay" maxlength="300" placeholder="Bericht… (Enter)"><p id="mpErr" class="bad"></p>`;
    const $ = (s) => body.querySelector(s);
    $('#mpCopy').onclick = () => { $('#mpLink').select(); try { navigator.clipboard?.writeText($('#mpLink').value); } catch (e) { /* geen klembord */ } ui.toast(_t('Link gekopieerd'), 'good'); };
    body.querySelectorAll('[data-role]').forEach(b => b.onclick = () => C.send({ t: 'role', role: b.dataset.role }));
    body.querySelectorAll('[data-kick]').forEach(b => b.onclick = () => C.send({ t: 'kick', id: b.dataset.kick }));
    if ($('#mpStart')) $('#mpStart').onclick = () => C.send({ t: 'start' }); if ($('#mpReady')) $('#mpReady').onclick = () => C.send({ t: 'ready', ready: !me().ready });
    $('#mpLeave').onclick = () => { C.leave(); app.mpClient = null; ui.show('menu'); };
    const say = $('#mpSay'); say.value = draft; if (hadFocus) { say.focus(); say.setSelectionRange(draft.length, draft.length); } say.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter' && say.value.trim()) { C.send({ t: 'chat', text: say.value }); say.value = ''; } }; };
  const offs = [C.on('lobby', render), C.on('close', render), C.on('resumed', render), C.on('chat', (m) => { chat.push(m); render(); body.querySelector('#mpSay')?.focus(); }), C.on('err', (m) => { const e = body.querySelector('#mpErr'); if (e) e.textContent = m.msg; }),
    C.on('kicked', () => { ui.toast(_t('Je bent uit de sessie verwijderd'), 'bad'); app.mpClient = null; ui.show('menu'); }),
    C.on('started', (m) => { offs.forEach(f => f()); startGame(ui, C, m); })];
  render();
}
async function startGame(ui, C, m) {
  const app = ui.app, cfg = m.cfg, my = (m.players || C.lobby.players).find(p => p.id === C.me.id) || { role: 'passenger' }; const role = my.role;
  if (app.data.routeId !== cfg.route) await app.selectRoute(cfg.route);
  const mode = role === 'driver' ? 'driver' : role === 'conductor' ? 'conductor' : role === 'dispatcher' ? 'dispatcher' : 'passenger';
  await app.start({ mode, route: cfg.route, trainId: cfg.trainId, from: cfg.from, to: cfg.to, dir: cfg.dir, time: cfg.time, season: cfg.season, weather: cfg.weather, dynamicWeather: false, seed: cfg.seed, dayType: cfg.dayType, traffic: true, events: false, world: 'sim', prepTime: 150, mp: { role, code: C.code } });
  if (!app.game?.running) return; C.send({ t: 'clock' }); const mp = installMpGame(app, app.game, C, { cfg, clock: m.clock ?? null });
  if (m.train?.s != null && app.game.mpTrain?.remote) Object.assign(app.game.mpTrain.remote, { s: m.train.s, v: m.train.v, doors: m.train.doors, at: app.game.time });
  ui.toast(`👥 Multiplayer: ${_t('je bent')} ${roleNl(role)}`, 'good'); return mp;
}
