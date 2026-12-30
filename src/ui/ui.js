import { iconize, iconText, setIconText } from './icons.js'; // 10.2 Mobile UI 3.0
import { soundCatalog, catalogHtml } from '../audio/catalog.js';
import { VERSION } from '../core/version.js';
import { MEM_IDS, autoProfileId, memDiag, refreshProcMem } from '../core/memory.js';
import { memDiagText } from './memDiagText.js';
import { europeSection, wireEurope } from './europlanUI.js';
import { recent, favs, rideSummary } from './recent.js';
import { trainManual, protectList } from './manual.js';
import { mountMobileControls, unmountMobileControls, isTouchDevice } from './mobile.js';
import { stationText, joinText } from '../gameplay/announce.js';
import * as LIC from '../platform/license.js';
// Gebruikersinterface: hoofdmenu (met live 3D-trein), nieuwe rit, treinencollectie, wereldkaart, carrière,
// instellingen, HUD, smartphone, dialogen, laadscherm en diagnose.
import { CAM_PRESETS, CAM_KEYS } from '../core/motion.js';
import { shopType, isOpen, catalog, wallet, buy, hoursText } from '../gameplay/shops.js';
import { pay } from '../gameplay/economy.js';
import { mountKeyBar, updateKeyBar, keySettingsHtml, wireKeySettings, allBoundKeys, mountFuncRow, updateFuncRow, controlsOverviewHtml, relabelKeyBar } from './keyControls.js';
import { compat } from '../core/compat.js';
import { aspectLabel } from '../signalling/protection.js';
import { DrivingHud, hudModeOf, HUD_MODES } from './drivingHud.js';
import { HUD_LEVELS, hudLevelOf, nextLevel, LAYOUT_KEY } from './hudLayout.js';
import * as THREE from 'three';
import { t, applyI18n, LANGS, loadLang, setLang, _t } from '../core/i18n.js';
import { landmarkFor } from '../stations/landmarks.js';
import { settings, saveSettings, PROFILES, MAIN_PROFILES, gfx } from '../core/settings.js';
import { live } from '../live/liveClient.js';
import { fmtTime, fmtDur, fmtDist, bus, clamp, parseTime } from '../core/util.js';
import { carTemplate } from '../trains/builder.js';
import { loadTrainModels } from '../trains/glbTrains.js';
import { dailyContracts, today } from '../gameplay/contracts.js';
import { career4Html, wireCareer4 } from './career4ui.js';
import { lifeBought } from './lifeui.js';
import { buildHall, applyMood, previewSpec, mountMuseumBar } from './museum.js';
import { ticketPrice } from '../gameplay/passenger.js';
import { seatPlan, pickSeat, bestCoach } from '../gameplay/seatPlan.js';
import { audio } from '../audio/audio.js';

const $ = (s, r = document) => r.querySelector(s);
const h = (tag, attrs = {}, html = '') => { const e = document.createElement(tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); e.innerHTML = html; return e; };
export class UI {
  constructor(app) { this.app = app; this.root = $('#ui'); this.toasts = $('#toasts'); globalThis.addEventListener?.('rw:lang', () => this.onLang()); bus.on('toast', (x) => this.toast(x.text, x.kind)); bus.on('atpChange', (x) => this.toast(t('atp.change', { cc: x.cc, from: x.from, to: x.to }), 'info')); bus.on('announce', (a) => this.announce(a)); bus.on('prompt', (p) => { const el = $('#prompt'); el.textContent = p ? '[E] ' + p : ''; el.hidden = !p; }); bus.on('cabHover', (n) => { const el = $('#prompt'); if (n) { setIconText(el, '🖱 ' + n); el.hidden = false; } }); }
  // RC2 Language Engine 3.0: taal gewisseld zonder herstart → zichtbare schermen opnieuw opbouwen (menu, instellingen, rijdende HUD)
  onLang() {
    const vis = (id) => { const e = $('#' + id); return e && !e.hidden; };
    try { if (vis('menu')) this.menu(); if (vis('settings') || vis('settingsScreen')) this.settingsScreen(); } catch (e) { console.warn('herrenderen na taalwissel', e); }
    try { relabelKeyBar(); } catch (e) { /* geen toetsenbalk */ }
    if (this.dhud && this.g) { const p = $('#hud'), om = this.dhud.onMode; try { this.dhud.destroy(); this.dhud = new DrivingHud(p); this.dhud.onMode = om; } catch (e) { console.warn('HUD na taalwissel', e); } }
  }
  toast(text, kind = 'info') { const e = iconize(h('div', { class: 'toast ' + kind }, text)); this.toasts.prepend(e); setTimeout(() => e.remove(), 5000); while (this.toasts.children.length > 5) this.toasts.lastChild.remove(); }
  announce(a) { const el = $('#announce'); el.innerHTML = (a.de ? `<b>🔊 ${a.de}</b>` : '') + (settings.subtitles && a.txt ? `<div>${a.txt}</div>` : ''); el.hidden = false; clearTimeout(this.annT); this.annT = setTimeout(() => el.hidden = true, 9000); }
  show(id) { for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id; if (id === 'menu' || id === 'collection') { const cv = $('#showroom'), sc = $('#' + id); if (cv && sc && cv.parentElement !== sc) sc.prepend(cv); } } // 8.0: showroom-canvas zichtbaar in de collectie (museum)
  modal(html, cls = '') { const m = $('#modal'); m.innerHTML = `<div class="card ${cls}">${html}</div>`; m.hidden = false; applyI18n(m); return m.firstChild; }
  closeModal() { $('#modal').hidden = true; $('#modal').innerHTML = ''; }
  // ---------------- hoofdmenu ----------------
  menu() {
    this.show('menu'); const latest = this.app.saves.latest(); $('#btnContinue').hidden = !latest;
    const c = this.app.saves.career(); $('#menuCareer').textContent = `${t('career.rank')}: ${this.app.data.career.ranks[c.rank].name[settings.lang] || this.app.data.career.ranks[c.rank].name.nl} · ${c.xp} XP`;
    this.startShowroom(); this.renderRecent();
  }
  // 10.1: de 3D-showroom is optioneel. Lukt WebGL niet (geen WebGL, contextlimiet, noodmodus), dan blijft het menu volledig werken.
  startShowroom() {
    if (this.showroom) { this.showroom.on = true; return; } if (this.showroomError) return;
    if (globalThis.RWBoot?.safe) { this.showroomError = 'noodmodus'; const c = $('#showroom'); if (c) c.hidden = true; return; }
    try { this._startShowroom(); } catch (e) { console.warn('3D-showroom niet beschikbaar, menu werkt verder zonder:', e?.message || e); this.showroomError = String(e?.message || e); this.showroom = null; const c = $('#showroom'); if (c) c.hidden = true; }
  }
  _startShowroom() {
    const cv = $('#showroom'); const r = new THREE.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setPixelRatio(Math.min(devicePixelRatio, 1.5)); r.toneMapping = THREE.ACESFilmicToneMapping; r.outputColorSpace = THREE.SRGBColorSpace;
    const sc = new THREE.Scene(); const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 500); sc.add(new THREE.HemisphereLight(0xdfe8ff, 0x3a2a20, 1.2)); const sun = new THREE.DirectionalLight(0xffd8b0, 3); sun.position.set(-20, 15, 10); sc.add(sun);
    const pm = new THREE.PMREMGenerator(r); const env = new THREE.Scene(); env.background = new THREE.Color(0xa0b8d8); const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 16, 8), new THREE.MeshBasicMaterial({ color: 0xffd8a8, side: THREE.BackSide })); env.add(ball); sc.environment = pm.fromScene(env).texture;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1a1f26, roughness: 0.35, metalness: 0.3 })); sc.add(floor);
    const train = new THREE.Group(); sc.add(train);
    this.showroom = { r, sc, cam, train, on: true, id: null, mood: 1, cars: 2 }; buildHall(this.showroom); applyMood(this.showroom, 1); /* 8.0: museumhal */
    const loop = () => { requestAnimationFrame(loop); const s = this.showroom; if (!s.on) return; const w = cv.clientWidth, hh = cv.clientHeight; if (cv.width !== Math.floor(w * r.getPixelRatio())) { r.setSize(w, hh, false); cam.aspect = w / hh; cam.updateProjectionMatrix(); } s.ang = (s.ang ?? 0.6) + (s.drag || s.spin === false ? 0 : 0.003); cam.position.set(Math.cos(s.ang) * s.dist, 4.2, Math.sin(s.ang) * s.dist); cam.lookAt(s.look || new THREE.Vector3(0, 1.8, 0)); r.render(sc, cam); };
    let dx = null; cv.addEventListener('pointerdown', e => { dx = e.clientX; this.showroom.drag = true; }); addEventListener('pointerup', () => { dx = null; this.showroom.drag = false; }); cv.addEventListener('pointermove', e => { if (dx == null) return; this.showroom.ang += (e.clientX - dx) * 0.01; dx = e.clientX; }); cv.addEventListener('wheel', e => { this.showroom.dist = clamp(this.showroom.dist * (e.deltaY > 0 ? 1.1 : 0.9), 8, 60); }, { passive: true });
    { const T = this.app.data.trains.trains; const ok = (x) => LIC.can('train:' + x.id); this.showTrain((T.slice(2).find(ok) || T.find(ok) || T[2]).id); } loop(); // 9.4: showroom met een trein uit de licentie
  }
  showTrain(id) {
    const s = this.showroom; if (!s) return; const spec = this.app.data.trains.trains.find(x => x.id === id); s.id = id; s.train.clear();
    const sp = { ...previewSpec(spec, s.liv), carLengths: this.app.data.trains.carLengths }; let off = 0;
    // 8.0: GLB-model laden (eenmalig per type) en daarna opnieuw tonen
    if ((gfx().trainGlb ?? 1) > 0 && !s.glbTried?.has(id)) { (s.glbTried ||= new Set()).add(id); loadTrainModels(new Set([id])).then(n => { if (n && s.id === id) this.showTrain(id); }).catch(() => {}); }
    for (const code of spec.formation.slice(0, s.cars || 2)) { const T = carTemplate(code, sp); const g = new THREE.Group(); const b = new THREE.Group(); if (T.flip) b.rotation.y = Math.PI; g.add(b); for (const p of T.parts) b.add(new THREE.Mesh(p.geo, p.mat)); g.position.x = -off - T.L / 2; s.train.add(g); off += T.L + 0.9; }
    s.train.position.x = (spec.formation.length > 1 ? off / 2 : 0) - 4; s.dist = 26; s.look = new THREE.Vector3(0, 2, 0);
  }
  // ---------------- nieuwe rit ----------------
  newRide(mode) {
    this.show('setup'); const D = this.app.data; const career = this.app.saves.career(); const free = this.app.freeMode;
    const allowed = new Set(free ? D.trains.trains.map(x => x.id) : D.career.ranks.slice(0, career.rank + 1).flatMap(r => r.trains));
    const RI = D.index.find(r => r.id === D.routeId) || {}; const term = D.route.stations.filter(s => s.layout);
    const prevT = this.setup?.trainId, okTrain = id => id && LIC.can('train:' + id) && D.trains.trains.some(x => x.id === id && (!!x.narrow === !!RI.narrow));
    const cfg = this.setup = { route: D.routeId, mode: mode || this.setup?.mode || 'driver', trainId: okTrain(prevT) ? prevT : okTrain(RI.defaultTrain) ? RI.defaultTrain : (D.trains.trains.find(x => !!x.narrow === !!RI.narrow && LIC.can('train:' + x.id)) || D.trains.trains.find(x => !!x.narrow === !!RI.narrow) || D.trains.trains[0]).id, dir: 1, from: term[0]?.id, to: '', time: '08:10', season: 'summer', weather: 'clear', dynamicWeather: true, difficulty: settings.difficulty, traffic: true, events: true };
    const opts = (arr, sel) => arr.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('');
    const stations = D.route.stations.filter(s => s.layout).map(s => [s.id, s.name]);
    $('#setupBody').innerHTML = `
      <label class="routepick">${t('setup.route')} <button type="button" id="sFav" class="fav" title="${t('menu.fav')}">${favs.has(D.routeId) ? '★' : '☆'}</button><select id="sRoute">${favs.list().length ? `<optgroup label="★ ${t('menu.favs')}">${D.index.filter(r => favs.has(r.id)).map(r => `<option value="${r.id}" ${r.id === D.routeId ? 'selected' : ''}>★ ${r.name}</option>`).join('')}</optgroup>` : ''}<optgroup label="${t('setup.routes')}">${D.index.filter(r => !r.journey).map(r => `<option value="${r.id}" ${r.id === D.routeId && !favs.has(r.id) ? 'selected' : ''}>${r.name} · ${r.km} km · ${(r.countries || [r.country]).join('/')}</option>`).join('')}</optgroup><optgroup label="${t('setup.journeys')}">${D.index.filter(r => r.journey).map(r => `<option value="${r.id}" ${r.id === D.routeId ? 'selected' : ''}>⇢ ${r.name} · ${r.km} km · ${(r.countries || [r.country]).join('→')}</option>`).join('')}</optgroup></select></label>
      <div class="muted small" id="sRouteInfo">${RI.km ? `${RI.from} → ${RI.to} · ${RI.stations} ${t('setup.stations')} · ${RI.tunnels} ${t('setup.tunnels')} · ${RI.bridges} ${t('setup.bridges')} · ${RI.minElev}–${RI.maxElev} m · ${RI.protection || ''}${RI.narrow ? ' · 1000 mm' : ''}` : ''}</div>
      <div class="world"><span class="muted small">${t('world.title')}</span><div class="seg" id="sWorld">${['live', 'sim', 'offline'].map(m => `<button data-v="${m}" class="${m === (cfg.world || settings.worldMode || 'sim') ? 'on' : ''}">${m === 'live' ? '🌍 ' : m === 'offline' ? '📴 ' : '🎛 '}${t('world.' + m)}</button>`).join('')}</div><div class="muted small" id="sWorldD"></div></div>
      <div class="seg" id="sMode">${['driver', 'passenger', 'conductor', 'dispatcher'].map(m => `<button data-v="${m}" class="${m === cfg.mode ? 'on' : ''}">${t('mode.' + m)}</button>`).join('')}</div>
      <div class="grid2"><div id="trainPick" class="trainlist"></div><div>
      <label>${t('setup.from')}<select id="sFrom">${opts(stations, cfg.from)}</select></label>
      <label>${t('setup.to')}<select id="sTo"><option value="">${t('setup.auto')}</option>${opts(stations, cfg.to)}</select></label>
      <label>${t('setup.dir')}<select id="sDir">${opts([['1', (term[0]?.name || '') + ' → ' + (term.at(-1)?.name || '')], ['-1', (term.at(-1)?.name || '') + ' → ' + (term[0]?.name || '')]], '1')}</select></label>
      <label>${t('setup.time')}<input id="sTime" type="time" value="${cfg.time}"></label>
      <label>${t('setup.season')}<select id="sSeason">${opts(['spring', 'summer', 'autumn', 'winter'].map(x => [x, t('season.' + x)]), cfg.season)}</select></label>
      <label>${t('setup.day')}<select id="sDay">${opts(['weekday', 'saturday', 'sunday'].map(x => [x, t('day.' + x)]), cfg.dayType || 'weekday')}</select></label>
      <label>${t('setup.weather')}<select id="sWeather">${opts(['live', 'clear', 'cloudy', 'lightRain', 'heavyRain', 'thunder', 'fog', 'snow', 'freezingRain', 'storm', 'drizzle', 'hail', 'frost'].map(x => [x, t('weather.' + x)]), cfg.weather)}</select></label>
      <label class="chk"><input id="sDyn" type="checkbox" checked> ${t('setup.dynamic')}</label>
      <label>${t('setup.difficulty')}<select id="sDiff">${opts(['beginner', 'advanced', 'realistic', 'expert'].map(x => [x, t('diff.' + x)]), cfg.difficulty)}</select></label>
      <label class="chk"><input id="sTraffic" type="checkbox" checked> ${t('setup.traffic')}</label><label class="chk"><input id="sEvents" type="checkbox" checked> ${t('setup.events')}</label>
      </div></div>`;
    $('#sFav').onclick = () => { favs.toggle(D.routeId); this.newRide(cfg.mode); };
    $('#sRoute').onchange = async e => { const id = e.target.value; $('#sRoute').disabled = true; try { await this.app.selectRoute(id); this.newRide(cfg.mode); } catch (err) { this.toast(t('err.route') + ': ' + err.message, 'bad'); $('#sRoute').disabled = false; } };
    const tp = $('#trainPick'); const sandbox = !!settings.sandbox; const cmp = tr => { const c = compat(tr, RI, { sandbox }); return LIC.can('train:' + tr.id) ? c : { ...c, ok: false, hard: (c.hard || 0) + 10, problems: [...(c.problems || []), { key: 'license' }] }; }; /* 9.4: trein buiten de licentie */ const why = c => c.problems.map(p => t('compat.' + p.key, { m: (p.missing || p.needs || p.countries || []).join('/'), c: p.country || '', tr: p.train || '', pl: p.platform || '' })).join(' · ');
    const sorted = [...D.trains.trains].map(tr => [tr, cmp(tr)]).sort((a, b) => (a[1].hard - b[1].hard) || a[0].name.localeCompare(b[0].name));
    if (!cmp(D.trains.trains.find(x => x.id === cfg.trainId) || {}).ok) { const f = sorted.find(([, c]) => c.ok); if (f) cfg.trainId = f[0].id; }
    for (const [tr, c] of sorted) { const lock = !c.ok; const b = h('button', { class: 'trainbtn' + (tr.id === cfg.trainId ? ' on' : '') + (lock ? ' locked' : ''), 'data-id': tr.id, title: c.problems.length ? why(c) : '' }, `<b>${tr.name}</b><small>${tr.model} · ${tr.phys.vmax} km/h</small>${c.problems.length ? '<em>' + (lock ? '🔒 ' : '⚠ ') + why(c) + '</em>' : ''}`); b.onclick = () => { if (lock) { this.toast(t('compat.blocked') + ': ' + why(c), 'bad'); return; } if (c.problems.length) this.toast(why(c), 'info'); cfg.trainId = tr.id; tp.querySelectorAll('.trainbtn').forEach(x => x.classList.toggle('on', x === b)); }; tp.appendChild(b); }
    // 9.1 wereldmodus: Live = echte klok en live weer (velden vergrendeld); Offline = geen live weer
    const setWorld = (m) => { cfg.world = m; $('#sWorld').querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.v === m)); $('#sWorldD').textContent = t('world.' + m + '.d');
      const live = m === 'live'; $('#sTime').disabled = live; $('#sWeather').disabled = live; $('#sDyn').disabled = live; if (live) { $('#sWeather').value = 'live'; const d = new Date(); $('#sTime').value = String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); $('#sTime').title = t('world.now'); }
      const lo = $('#sWeather').querySelector('option[value="live"]'); if (lo) { lo.disabled = m === 'offline'; if (m === 'offline' && $('#sWeather').value === 'live') $('#sWeather').value = 'clear'; } };
    $('#sWorld').querySelectorAll('button').forEach(b => b.onclick = () => setWorld(b.dataset.v)); setWorld(cfg.world || settings.worldMode || 'sim');
    $('#sMode').querySelectorAll('button').forEach(b => b.onclick = () => { cfg.mode = b.dataset.v; $('#sMode').querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); $('#trainPick').style.display = cfg.mode === 'passenger' || cfg.mode === 'dispatcher' ? 'none' : ''; });
    $('#btnGo').onclick = () => { Object.assign(cfg, { from: $('#sFrom').value, to: $('#sTo').value || null, dir: +$('#sDir').value, time: parseTime($('#sTime').value + ':00'), season: $('#sSeason').value, dayType: $('#sDay')?.value || 'weekday', weather: $('#sWeather').value, dynamicWeather: $('#sDyn').checked, difficulty: $('#sDiff').value, traffic: $('#sTraffic').checked, events: $('#sEvents').checked, world: cfg.world || 'sim' }); settings.worldMode = cfg.world || 'sim'; saveSettings();
      const sfrom = D.route.stations.find(s => s.id === cfg.from), sto = cfg.to && D.route.stations.find(s => s.id === cfg.to); if (sto) { const order = D.route.stations.map(s => s.id); cfg.dir = D.route.waypoints.findIndex(w => w.station === sto.id) > D.route.waypoints.findIndex(w => w.station === sfrom.id) ? 1 : -1; }
      if (cfg.mode === 'passenger') cfg.dest = cfg.to; this.app.start(cfg); };
  }
  // ---------------- collectie ----------------
  collection() {
    this.show('collection'); const L = $('#collList'); L.innerHTML = ''; const cats = ['hst', 'ic', 'regional', 'sbahn', 'freight', 'historic'];
    for (const c of cats) { L.appendChild(h('h4', {}, t('cat.' + c))); for (const tr of this.app.data.trains.trains.filter(x => x.cat === c)) { const b = h('button', { class: 'trainbtn' }, `<b>${tr.name}</b><small>${tr.model}</small>`); b.onclick = () => { this.showTrain(tr.id); this.specs(tr); }; L.appendChild(b); } }
    this.startShowroom(); this.specs(this.app.data.trains.trains.find(x => x.id === this.showroom?.id) || this.app.data.trains.trains[2]); mountMuseumBar(this, $('#collection')).redraw();
  }
  specs(tr) { const p = tr.phys; $('#collSpecs').innerHTML = `<h3>${tr.name}</h3><div class="muted">${tr.model}</div><p>${tr.desc}</p><table>${[[t('spec.vmax'), p.vmax + ' km/h'], [t('spec.power'), (p.powerKW / 1000).toFixed(1) + ' MW'], [t('spec.tractive'), p.tractiveKN + ' kN'], [t('spec.mass'), Math.round(p.massT) + ' t'], [t('spec.length'), tr.lengthM + ' m'], [t('spec.seats'), tr.seats || '—'], [t('spec.built'), tr.built], [t('spec.cars'), tr.formation.length], [t('spec.brake'), p.brakeSystem + (p.edKN ? ' + ED' : '') + (p.mgBrake ? ' + Mg' : '')], [t('spec.protect'), protectList(tr).join(', ')]].map(([a, b]) => `<tr><td>${a}</td><td>${b}</td></tr>`).join('')}</table>${trainManual(tr, t, controlsOverviewHtml)}`; }
  // ---------------- wereldkaart ----------------
  async worldMap() {
    this.show('map'); const cv = $('#mapCanvas'), c = cv.getContext('2d'); const leg = $('#mapLegend');
    if (!this.mapData) { leg.textContent = t('load.data'); try { const j = async p => { const r = await fetch(new URL('../../' + p, import.meta.url)); if (!r.ok) throw new Error(p + ' ' + r.status); return r.json(); };
      const [m, b, o] = await Promise.all([j('data/world/map.json'), j('data/world/borders.json'), j('data/world/overview.json').catch(() => null)]);
      const lines = []; if (o) for (const [cc, cls, flags, d] of o.lines) { const pts = []; let x = 0, y = 0; for (let i = 0; i < d.length; i += 2) { x += d[i]; y += d[i + 1]; pts.push(x * o.q, y * o.q); } lines.push({ cc, cls, pts }); }
      this.mapData = { m, borders: b, lines }; } catch (e) { leg.textContent = t('err.route') + ': ' + e.message; return; } }
    const { m, borders, lines } = this.mapData; const D = this.app.data;
    const play = new Set(m.routes.flatMap(r => r.countries)); const km = cc => Object.entries(m.stats.km || {}).filter(([k]) => k.startsWith(cc + ':')).reduce((a, [, v]) => a + v, 0);
    leg.innerHTML = `<div>${t("map.legend")}</div><div>${_t('© OpenStreetMap-bijdragers (ODbL), via Overture Maps · DEM: AWS Terrain Tiles')}</div><div class="cclist">${Object.keys(borders).map(cc => `<span class="cc ${play.has(cc) ? 'ok' : 'imp'}"><b>${cc}</b> ${play.has(cc) ? t('map.playable') : t('map.imported')} · ${Math.round(km(cc)).toLocaleString()} km OSM</span>`).join('')}</div>`;
    const V = this.mapView || (this.mapView = { lon: 8.2, lat: 50.2, z: 1 }); const K = Math.cos(50 * Math.PI / 180);
    const draw = () => {
      const W = cv.width = cv.clientWidth * 2, H = cv.height = cv.clientHeight * 2; c.setTransform(2, 0, 0, 2, 0, 0); const w = W / 2, hh = H / 2;
      const sc = Math.min(w / (14 * K), hh / 12) * V.z; const X = lon => (lon - V.lon) * K * sc + w / 2, Y = lat => (V.lat - lat) * sc + hh / 2;
      c.fillStyle = '#0b1622'; c.fillRect(0, 0, w, hh);
      for (const [cc, rings] of Object.entries(borders)) { c.beginPath(); for (const r of rings) r.forEach(([lo, la], i) => i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la))); c.fillStyle = play.has(cc) ? '#17283a' : '#141d28'; c.fill('evenodd'); c.strokeStyle = '#3c5670'; c.lineWidth = 1; c.stroke(); }
      c.lineWidth = V.z > 3 ? 1 : 0.6; c.strokeStyle = 'rgba(150,165,185,0.45)'; c.beginPath();
      const x0 = V.lon - w / (2 * K * sc), x1 = V.lon + w / (2 * K * sc), y0 = V.lat - hh / (2 * sc), y1 = V.lat + hh / (2 * sc);
      for (const L of lines) { const p = L.pts; if (p[0] < x0 - 1 || p[0] > x1 + 1 || p[1] < y0 - 1 || p[1] > y1 + 1) continue; c.moveTo(X(p[0]), Y(p[1])); for (let i = 2; i < p.length; i += 2) c.lineTo(X(p[i]), Y(p[i + 1])); } c.stroke();
      this.mapHits = [];
      if (V.z > 2.5) { c.fillStyle = '#8da2b8'; c.font = '10px system-ui'; for (const [n, lo, la] of m.stations) { if (lo < x0 || lo > x1 || la < y0 || la > y1) continue; const x = X(lo), y = Y(la); c.fillRect(x - 1, y - 1, 2, 2); if (V.z > 7) c.fillText(n, x + 3, y + 3); } }
      for (const r of m.routes) { const on = r.id === D.routeId; c.strokeStyle = on ? '#ff3344' : '#e0102a'; c.lineWidth = on ? 4 : 3; c.beginPath(); r.line.forEach(([lo, la], i) => i ? c.lineTo(X(lo), Y(la)) : c.moveTo(X(lo), Y(la))); c.stroke();
        for (const s of r.stations) { const x = X(s.lon), y = Y(s.lat); const big = s.cat >= 3; if (!big && V.z < 2.5) continue; c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, big ? 4 : 2.5, 0, 7); c.fill(); if (big || V.z > 5) { c.fillStyle = '#e8f0f8'; c.font = (big ? 'bold 12px' : '10px') + ' system-ui'; c.fillText(s.n, x + 6, y + 4); } if (x > 0 && y > 0 && x < w && y < hh) this.mapHits.push({ r, s, x, y }); } }
    };
    // 9.1 live-kaart: echte en gesimuleerde posities met verschillende symbolen (zie legende)
    const drawLive = () => { const L = this.mapLive; if (!L?.on) return; const w = cv.clientWidth, hh = cv.clientHeight; const sc = Math.min(w / (14 * K), hh / 12) * V.z; const X = lon => (lon - V.lon) * K * sc + w / 2, Y = lat => (V.lat - lat) * sc + hh / 2;
      const r = V.z > 6 ? 4 : V.z > 2.5 ? 3 : 2; L.hits = [];
      for (const v of L.items) { const x = X(v.lon), y = Y(v.lat); if (x < -5 || y < -5 || x > w + 5 || y > hh + 5) continue; c.beginPath();
        if (v.kind === 'gps') { c.fillStyle = v.mode === 'rail' ? '#30d158' : 'rgba(48,209,88,0.55)'; c.arc(x, y, v.mode === 'rail' ? r + 1 : r * 0.7, 0, 7); c.fill(); }
        else if (v.kind === 'estimated') { c.fillStyle = (v.delay ?? 0) >= 300 ? '#ff9f0a' : '#ffd54a'; c.arc(x, y, r + 1, 0, 7); c.fill(); c.strokeStyle = '#000'; c.lineWidth = 0.6; c.stroke(); }
        else if (v.kind === 'scheduled') { c.strokeStyle = '#64a0ff'; c.lineWidth = 1.6; c.arc(x, y, r + 1, 0, 7); c.stroke(); }
        else { c.fillStyle = '#ff4060'; c.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2); }
        L.hits.push({ x, y, v }); } };
    const fullDraw = () => { draw(); drawLive(); };
    fullDraw(); this.mapRedraw = fullDraw;
    this.mapLive = this.mapLive || { on: false, items: [], t: 0 };
    const simItems = () => { const g = this.g; if (!g?.running || !g.route?.unproject) return []; const out = []; for (const tr of g.traffic?.byId?.values?.() || []) { try { const p = g.route.pos(tr.sFront, 0, 0, {}); const [lat, lon] = g.route.unproject(p.x, p.z); if (Number.isFinite(lat)) out.push({ id: 'sim:' + tr.id, kind: 'sim', mode: 'rail', lat, lon, line: tr.run?.line || tr.id, dest: tr.run?.dest, delay: tr.delay || 0 }); } catch { } } return out; };
    const refreshLive = async () => { const L = this.mapLive; if (!L.on) return; const w = cv.clientWidth, hh = cv.clientHeight; const sc = Math.min(w / (14 * K), hh / 12) * V.z;
      const bbox = [V.lon - w / (2 * K * sc), V.lat - hh / (2 * sc), V.lon + w / (2 * K * sc), V.lat + hh / (2 * sc)].map((x, i) => i % 2 ? Math.max(34, Math.min(72, x)) : Math.max(-25, Math.min(45, x)));
      let real = []; let msg = '';
      if (settings.worldMode === 'offline') msg = t('world.offline.d');
      else if (!(await live.probe())) msg = t('map.noHub') + (live.state.error ? ` (${live.state.error})` : '');
      else { try { const area = (bbox[2] - bbox[0]) * (bbox[3] - bbox[1]); const b = area > 1100 ? [V.lon - 15, V.lat - 9, V.lon + 15, V.lat + 9] : bbox; const r = await live.vehicles(b); real = r.items; if (r.sources.some(s => s.pending)) { clearTimeout(this.mapLivePend); this.mapLivePend = setTimeout(refreshLive, 8000); } msg = r.sources.map(s => s.pending ? `⏳ ${s.id}: ${_t('wordt geladen')}` : s.error ? `⚠ ${s.id}: ${s.error}` : `${s.attribution}${s.stale ? ' (' + _t('verouderd') + ')' : ''} · ${s.count}`).join(' · '); } catch (e) { msg = '⚠ ' + e.message; } }
      L.items = [...real, ...simItems()]; const n = (k) => L.items.filter(v => v.kind === k).length; $('#nGps').textContent = n('gps'); $('#nEst').textContent = n('estimated'); $('#nSched').textContent = n('scheduled'); $('#nSim').textContent = n('sim');
      $('#mapInfo').textContent = msg; if (this.mapRedraw === fullDraw) fullDraw(); };
    $('#mapLive').checked = this.mapLive.on; $('#mapLive').onchange = (e) => { this.mapLive.on = e.target.checked; if (!this.mapLive.on) { this.mapLive.items = []; $('#mapInfo').textContent = ''; fullDraw(); } else refreshLive(); };
    clearInterval(this.mapLiveTimer); this.mapLiveTimer = setInterval(() => { if (!$('#map') || $('#map').hidden) return clearInterval(this.mapLiveTimer); refreshLive(); }, 30000); if (this.mapLive.on) refreshLive();
    let liveDeb = null; const liveSoon = () => { clearTimeout(liveDeb); liveDeb = setTimeout(refreshLive, 700); };
    let drag = null; cv.onpointerdown = e => { drag = { x: e.clientX, y: e.clientY, lon: V.lon, lat: V.lat, moved: false }; cv.setPointerCapture(e.pointerId); };
    cv.onpointermove = e => { if (!drag) return; const w = cv.clientWidth, hh = cv.clientHeight; const sc = Math.min(w / (14 * K), hh / 12) * V.z; const dx = e.clientX - drag.x, dy = e.clientY - drag.y; if (Math.abs(dx) + Math.abs(dy) > 4) drag.moved = true; V.lon = drag.lon - dx / (K * sc); V.lat = drag.lat + dy / sc; fullDraw(); liveSoon(); };
    cv.onpointerup = async e => { const d = drag; drag = null; if (!d || d.moved) return; const r = cv.getBoundingClientRect(); const x = e.clientX - r.left, y = e.clientY - r.top; const hit = this.mapHits.reduce((b, m2) => { const dd = Math.hypot(m2.x - x, m2.y - y); return dd < 12 && (!b || dd < b.d) ? { ...m2, d: dd } : b; }, null);
      const lv = (this.mapLive?.hits || []).reduce((b, m2) => { const dd = Math.hypot(m2.x - x, m2.y - y); return dd < 9 && (!b || dd < b.d) ? { ...m2, d: dd } : b; }, null);
      if (lv) { const v = lv.v; $('#mapInfo').textContent = `${({ gps: '● ' + t('map.gps'), estimated: '◐ ' + t('map.est'), scheduled: '○ ' + t('map.sched'), sim: '■ ' + t('map.sim') })[v.kind]} · ${v.mode !== 'rail' ? v.mode + ' ' : ''}${v.line || ''}${v.dest ? ' → ' + v.dest : ''}${v.delay != null ? ' · ' + (v.delay >= 60 ? '+' + Math.round(v.delay / 60) + ' min' : v.delay <= -60 ? Math.round(v.delay / 60) + ' min' : _t('op tijd')) : ''}${v.next ? _t(' · volgende: ') + v.next : ''}${v.source ? ' · ' + v.source : ''}`; return; }
      if (hit) { try { await this.app.selectRoute(hit.r.id); this.setup = { ...(this.setup || {}), trainId: null }; this.newRide(this.setup?.mode || 'passenger'); $('#sFrom').value = hit.s.id; } catch (err) { this.toast(t('err.route') + ': ' + err.message, 'bad'); } } };
    cv.onwheel = e => { e.preventDefault(); V.z = Math.max(0.8, Math.min(60, V.z * (e.deltaY < 0 ? 1.25 : 0.8))); fullDraw(); liveSoon(); };
  }
  // ---------------- carrière ----------------
  // 9.6: opdracht aannemen (carrièrescherm én RailPhone-app Jobs)
  async acceptContract(c) { if (!c) return; const cfg = { ...c.cfg, mode: 'driver', contract: c };
    try { await this.app.selectRoute(cfg.route); } catch (e) { return this.toast(t('err.route') + ': ' + e.message, 'bad'); } const term = this.app.data.route.stations.filter(s => s.layout); cfg.from = (cfg.dir > 0 ? term[0] : term.at(-1))?.id; document.getElementById('phone')?.setAttribute('hidden', ''); this.app.start(cfg); }
  career() {
    this.show('careerScreen'); const C = this.app.saves.career(), D = this.app.data.career; const L = settings.lang; const rk = D.ranks[C.rank], nx = D.ranks[C.rank + 1];
    $('#careerBody').innerHTML = `<div class="rank"><b>${rk.name[L] || rk.name.nl}</b> · ${C.xp} XP · € ${C.money}</div>
      ${nx ? `<p>${t('career.next')}: <b>${nx.name[L] || nx.name.nl}</b> (${nx.needXp} XP + ${t('career.exam')})</p>` : `<p>${t('career.max')}</p>`}
      <div class="row"><button id="cTheory">${t('career.theory')}${C.passed.includes('theory') ? ' ✓' : ''}</button>${nx ? `<button id="cExam" ${C.xp < nx.needXp || !C.passed.includes('theory') ? 'disabled' : ''}>${t('career.practical')}: ${nx.name[L] || nx.name.nl}</button>` : ''}<button id="cShift">${t('career.shift')}</button></div>
      <h4>${t('career.stats')}</h4><div class="stats">${Object.entries(C.stats).map(([k, v]) => `<div><b>${typeof v === 'number' ? (Math.round(v * 10) / 10) : v}</b><span>${t('stat.' + k)}</span></div>`).join('')}</div>
      <h4>${t('career.certs')}</h4><p>${C.certs.length ? C.certs.map(x => (D.ranks.find(r => r.id === x)?.name[L] || x)).join(' · ') : '—'}</p>
      <h4>${t('career.reports')}</h4><div class="reports">${C.reports.slice(-8).reverse().map(r => `<div>${r.date} · ${r.train} · ${r.km.toFixed(1)} km · <b>${r.total}</b>/100 ${'★'.repeat(r.stars)}</div>`).join('') || '—'}</div>
      <h4>${_t('📋 Opdrachten van vandaag')}</h4><div class="reports" id="cContracts">${dailyContracts(this.app.data.index || [], this.app.data.trains.trains, today(), C.rank).map((c, i) => { const done = (C.contracts?.done || []).includes(c.id); const R = (this.app.data.index || []).find(r => r.id === c.cfg.route); const T = this.app.data.trains.trains.find(x => x.id === c.cfg.trainId);
        return `<div>${done ? '✅' : '▫️'} <b>${({ dienst: _t('Dienst'), stipt: _t('Stipte dienst'), nacht: _t('Nachtdienst'), winter: _t('Winterdienst') })[c.kind]}</b> · ${R?.name || c.cfg.route} · ${T?.name || ''} · ${fmtTime(c.cfg.time).slice(0, 5)} · ${_t('min.')} ${'★'.repeat(c.minStars)}${c.punctual ? ' · ≥' + Math.round(c.punctual * 100) + _t('% stipt') : ''} · <b>+€ ${c.bonus}</b> / +${c.xp} XP ${done ? '' : `<button data-ct="${i}">${_t('Aannemen')}</button>`}</div>`; }).join('') || '—'}</div>
      ${Object.keys(C.legacy || {}).length ? `<p class="muted">${t('career.legacy')}: ${Object.entries(C.legacy).map(([k, v]) => k + ' ' + v).join(', ')}</p>` : ''}`;
    { const box = document.createElement('div'); box.id = 'career4'; box.innerHTML = career4Html(this.app); $('#careerBody').appendChild(box); wireCareer4(this, box); } // 9.7 Career 4.0
    $('#cTheory').onclick = () => this.theory(); if ($('#cExam')) $('#cExam').onclick = () => { const ex = D.exams[nx.exam]; this.app.start({ mode: 'driver', trainId: ex.train, dir: ex.dir, from: ex.from, to: ex.to, time: 9 * 3600 + 1800, season: 'summer', weather: ex.weather || 'clear', dynamicWeather: false, difficulty: ex.difficulty || 'advanced', traffic: true, events: false, exam: nx.exam, examMin: ex.minScore }); };
    { const cts = dailyContracts(this.app.data.index || [], this.app.data.trains.trains, today(), C.rank); $('#cContracts').querySelectorAll('[data-ct]').forEach(b => b.onclick = () => this.acceptContract(cts[+b.dataset.ct])); }
    $('#cShift').onclick = () => { const tr = D.ranks.slice(0, C.rank + 1).flatMap(r => r.trains); this.setup = { mode: 'driver', trainId: tr[Math.floor(Math.random() * tr.length)] }; this.newRide('driver'); };
  }
  theory() {
    const Q = this.app.data.career.questions.slice().sort(() => Math.random() - 0.5), L = settings.lang; let i = 0, ok = 0;
    const ask = () => { if (i >= Q.length) { const C = this.app.saves.career(); const pass = ok >= this.app.data.career.exams.theory.pass; if (pass && !C.passed.includes('theory')) { C.passed.push('theory'); C.xp += 100; } this.app.saves.saveCareer(C); this.modal(`<h3>${pass ? t('career.passed') : t('career.failed')}</h3><p>${ok}/${Q.length}</p><button class="primary" id="mOk">OK</button>`); $('#mOk').onclick = () => { this.closeModal(); this.career(); }; return; }
      const q = Q[i]; const order = q.a.map((a, k) => [a, k]).sort(() => Math.random() - 0.5);
      this.modal(`<div class="muted">${i + 1}/${Q.length}</div><h3>${q.q[L] || q.q.nl}</h3>${order.map(([a, k]) => `<button class="answer" data-k="${k}">${a[L] || a.nl}</button>`).join('')}`);
      document.querySelectorAll('.answer').forEach(b => b.onclick = () => { if (+b.dataset.k === q.ok) ok++; i++; ask(); }); };
    ask();
  }
  // ---------------- instellingen ----------------
  settingsScreen() {
    this.show('settingsScreen'); const S = settings; const opts = (arr, sel) => arr.map(([v, l]) => `<option value="${v}" ${v === sel ? 'selected' : ''}>${l}</option>`).join('');
    const c = S.custom || PROFILES.high;
    $('#settingsBody').innerHTML = `<label>${t('set.lang')}<select id="xLang">${opts(LANGS, S.lang)}</select></label>
      <label>${t('set.profile')}<select id="xProf"><optgroup label="${_t('Profielen')}">${opts(MAIN_PROFILES.map(p => [p, t('prof.' + p)]), S.profile)}</optgroup><optgroup label="${_t('Meer profielen')}">${opts([...Object.keys(PROFILES).filter(p => !MAIN_PROFILES.includes(p)), 'custom'].map(p => [p, t('prof.' + p)]), S.profile)}</optgroup></select></label>
      <fieldset id="xCustom" ${S.profile === 'custom' ? '' : 'hidden'}><legend>${t('prof.custom')}</legend>
        <label>${t('set.view')}<input id="cView" type="range" min="2500" max="9500" step="500" value="${c.view}"></label><label>${t('set.shadows')}<select id="cSh">${opts([[0, 'uit'], [1024, '1024'], [2048, '2048'], [4096, '4096']], c.shadows)}</select></label>
        <label>${t('set.trees')}<input id="cTrees" type="range" min="0.1" max="1" step="0.05" value="${c.trees}"></label><label>${t('set.grass')}<input id="cGrass" type="range" min="0" max="1" step="0.1" value="${c.grass}"></label>
        <label>${t('set.pixel')}<input id="cPx" type="range" min="0.5" max="2" step="0.25" value="${c.pixelRatio}"></label><label class="chk"><input id="cBloom" type="checkbox" ${c.bloom ? 'checked' : ''}> ${_t('Bloom')}</label><label class="chk"><input id="cAo" type="checkbox" ${c.gtao ? 'checked' : ''}> ${_t('Ambient occlusion (GTAO)')}</label></fieldset>
      <label>${t('set.hud')}<select id="xHud">${opts([['extended', _t('Uitgebreid (snelheid, rit, haltes, routeprofiel)')], ['compact', _t('Compact (snelheidsmeter + kernwaarden)')], ['cab', _t('Realistische cabine (DMI-stijl)')], ['off', t('hud.off')]], hudModeOf(S.hud))}</select></label>
      <label>${t('set.hudLevel') === 'set.hudLevel' ? 'HUD-niveau' : t('set.hudLevel')}<select id="xHudLevel">${opts(HUD_LEVELS.map(l => [l, ({ beginner: _t('Beginner (uitleg)'), standard: _t('Realistisch (standaard)'), expert: _t('Expert (alle details)'), immersive: _t('Minimalistisch (alleen cabine + meldingen)') })[l]]), hudLevelOf(S))}</select> <button type="button" id="xHudReset">${t('hud.reset') === 'hud.reset' ? _t('Panelen herstellen') : t('hud.reset')}</button></label>
      <label class="chk"><input type="checkbox" id="xBrakeAdv" ${S.brakeAdvisor !== false ? 'checked' : ''}> ${t('set.brakeAdvisor')}</label>
      <label class="chk"><input type="checkbox" id="xSandbox" ${S.sandbox ? 'checked' : ''}> ${t('set.sandbox')}</label>
      <label>${t('set.cabFov')} <output>${S.cabFov}</output><input id="xFov" type="range" min="45" max="85" step="1" value="${S.cabFov}" oninput="this.previousElementSibling.value=this.value"></label>
      <label>${t('set.cabPitch')} <output>${S.cabPitch}</output><input id="xPitch" type="range" min="-15" max="5" step="1" value="${S.cabPitch}" oninput="this.previousElementSibling.value=this.value"></label>
      <h4>${_t('Camera')}</h4><label>${_t('Camerapreset')}<select id="xCamP">${opts([['stable', _t('Stable (standaard, geen trillingen)')], ['realistic', _t('Realistic (subtiele vering)')], ['cinematic', _t('Cinematic (meer beweging)')], ['custom', _t('Eigen instelling')]], S.camPreset || 'stable')}</select></label>
      ${[['camShake', _t('Cabinetrillingen')], ['camSway', _t('Zijwaartse beweging')], ['camVert', _t('Verticale beweging')], ['camTilt', _t('Kanteling in bochten')], ['camSmooth', _t('Cameravloeiendheid')], ['walkBob', _t('Loopbeweging (reiziger)')]].map(([k, l]) => `<label>${l} <output>${Math.round((S[k] ?? 0) * 100)}%</output><input class="xCam" data-k="${k}" type="range" min="0" max="1" step="0.05" value="${S[k] ?? 0}" oninput="this.previousElementSibling.value=Math.round(this.value*100)+'%'"></label>`).join('')}
      <label>${_t('Camerahoogte (cabine)')} <output>${(S.camHeight || 0).toFixed(2)} m</output><input id="xCamH" type="range" min="-0.3" max="0.3" step="0.02" value="${S.camHeight || 0}" oninput="this.previousElementSibling.value=(+this.value).toFixed(2)+' m'"></label>
      <label>${_t('Camera-afstand (buiten)')} <output>${(S.camDist || 1).toFixed(2)}×</output><input id="xCamD" type="range" min="0.5" max="2" step="0.05" value="${S.camDist || 1}" oninput="this.previousElementSibling.value=(+this.value).toFixed(2)+'×'"></label>
      <h4>${_t('Lopen (reiziger)')}</h4><label>${_t('Wandelsnelheid')} <output>${(S.walkSpeed ?? 1.45).toFixed(2)} m/s</output><input id="xWalk" type="range" min="0.8" max="2.2" step="0.05" value="${S.walkSpeed ?? 1.45}" oninput="this.previousElementSibling.value=(+this.value).toFixed(2)+' m/s'"></label>
      <label>${_t('Sprintfactor (Shift)')} <output>${(S.runMul ?? 2.3).toFixed(1)}×</output><input id="xRun" type="range" min="1.3" max="3" step="0.1" value="${S.runMul ?? 2.3}" oninput="this.previousElementSibling.value=(+this.value).toFixed(1)+'×'"></label>
      <label>${_t('Treinvervuiling')}<select id="xGrime">${opts([[0, _t('Schoon (net uit de wasstraat)')], [0.35, _t('Normaal gebruik')], [0.7, _t('Vuil (winter, lang niet gewassen)')]], +(S.trainGrime ?? 0.35))}</select></label>
      <label class="chk"><input id="xAutoExp" type="checkbox" ${S.autoExposure !== false ? 'checked' : ''}> ${_t('Automatische oogaanpassing (belichting)')}</label>
      <label class="chk"><input id="xDevCol" type="checkbox" ${S.devCollision ? 'checked' : ''}> ${_t('Ontwikkelaarsmodus: botsingen en vloeren tonen')}</label>
      <label>${_t('Temporele anti-aliasing (TAA)')}<select id="xTaa">${opts([['auto', _t('Volgens profiel')], ['off', _t('Uit')]], S.taa === 'off' ? 'off' : 'auto')}</select></label>
      <label>${_t('Cascaded shadow maps (WebGPU, Ultra en hoger)')}<select id="xCsm">${opts([['auto', _t('Volgens profiel')], ['off', _t('Uit')]], S.csm === 'off' ? 'off' : 'auto')}</select></label>
      <label>${_t('Bewegingsonscherpte (camera)')}<select id="xMBlur">${opts([['off', _t('Uit')], ['subtle', _t('Subtiel (standaard)')], ['normal', _t('Normaal')]], S.motionBlur || 'subtle')}</select></label>
      <label class="chk"><input id="xWetRefl" type="checkbox" ${S.wetReflections !== false ? 'checked' : ''}> ${_t('Reflecties op natte oppervlakken (profiel Hoog en hoger)')}</label>
      <label class="chk"><input id="xLightVol" type="checkbox" ${S.lightVolumes !== false ? 'checked' : ''}> ${_t('Lichtkegels van lantaarns in mist, regen en sneeuw (\'s nachts)')}</label>
      <label>${t('set.hudScale')} <output>${Math.round((S.hudScale || 1) * 100)}%</output><input id="xHudScale" type="range" min="0.75" max="1.5" step="0.05" value="${S.hudScale || 1}" oninput="this.previousElementSibling.value=Math.round(this.value*100)+'%'"></label>
      <label>${_t('Knopgrootte (balk/touch)')} <output>${Math.round((S.btnScale || 1) * 100)}%</output><input id="xBtn" type="range" min="0.8" max="1.6" step="0.1" value="${S.btnScale || 1}" oninput="this.previousElementSibling.value=Math.round(this.value*100)+'%'"></label>
      <h4>${_t('Renderer')}</h4><label>${_t('Grafische engine')}<select id="xRenderer">${opts([['auto', _t('Automatisch (WebGPU als de browser het aanbiedt, anders WebGL2)')], ['webgpu', 'WebGPU'], ['webgl2', _t('WebGL2 (klassiek, alle effecten)')]], S.renderer || 'auto')}</select></label>
      <p class="mut small">${_t('Geldt vanaf de volgende rit. Actief nu:')} <b>${this.g?.r ? (this.g.r.backend === 'webgpu' ? 'WebGPU' : 'WebGL2') : '–'}</b>${window.__backend?.fallback ? _t(' – terugval: ') + window.__backend.fallback : ''}. ${_t('Lukt WebGPU niet, dan schakelt het spel automatisch naar WebGL2.')}</p>
      <h4>${_t('Prestaties')}</h4><label>${_t('FPS-limiet')}<select id="xFps">${opts([[0, _t('Volgens profiel')], [30, '30'], [45, '45'], [60, '60'], [90, '90'], [120, '120']], +(S.fpsLimit || 0))}</select></label>
      <label class="chk"><input id="xDyn" type="checkbox" ${S.dynRes !== false ? 'checked' : ''}> ${_t('Dynamische resolutie (houdt de framerate stabiel)')}</label>
      <label>${_t('Energiebesparing (max. 30 FPS, resolutie ≤ 85 %)')}<select id="xEco">${opts([['off', _t('Uit')], ['auto', _t('Automatisch op batterij (< 50 %)')], ['on', _t('Altijd aan')]], S.energySaver === true ? 'on' : (S.energySaver || 'off'))}</select></label>
      <p class="mut small">${_t('‘Automatisch’ werkt alleen in browsers die de batterijstatus doorgeven (Chrome/Edge); in Safari kies je ‘Altijd aan’.')}</p>
      <button id="btnBenchQuick" type="button" title="${_t('Huidig profiel en huidige renderer, 45 s camerarit en 12 camerawissels')}">${_t('Snelle benchmark (±1 min)')}</button> <button id="btnBenchStd" type="button" title="${_t('Vaste test voor echte toestellen: zelfde rit als 10.1, beide renderers, camerawissels')}">${_t('⏱ Standaardbenchmark 10.2 (±12 min)')}</button> <button id="btnBench" type="button">${_t('⏱ Prestatietest starten (±3 min)')}</button> <button id="btnBenchCmp" type="button" title="${_t('Zelfde route, camerarit en profielen; eerst WebGPU, dan WebGL2')}">${_t('⚖ WebGPU vs WebGL2 vergelijken (±6 min)')}</button> <button id="btnBenchSt" type="button" title="Zware stationsscène (Gent-Sint-Pieters, ochtendspits) per profiel">${_t('🚉 Stationstest (±2 min)')}</button>
      <h4>${t('mem.title')}</h4><label>${t('mem.profile')}<select id="xMem">${opts(MEM_IDS.map(id => [id, id === 'auto' ? t('mem.auto', { p: autoProfileId() }) : t('mem.gb', { n: id })]), S.memProfile || 'auto')}</select></label>
      <p class="mut small">${t('mem.help')}</p><button id="btnMemDiag" type="button">${t('mem.diag')}</button><pre id="memDiag" class="small" hidden></pre>
      <label>${t('set.eventRate')}<select id="xEvRate">${opts([[0, t('ev.rate0')], [0.5, t('ev.rate05')], [1, t('ev.rate1')], [2, t('ev.rate2')], [3, t('ev.rate3')]], S.eventRate ?? 1)}</select></label>
      <details class="small"><summary>${t('set.eventKinds')}</summary>${['defect', 'signalFailure', 'works', 'tsr', 'cancel', 'lowAdhesion', 'catenary', 'doorFault', 'playerDefect', 'platformChange', 'delay', 'evacuation', 'shortTurn', 'crowding'].map(k => `<label class="chk"><input class="xEvKind" data-k="${k}" type="checkbox" ${(S.eventsOff || []).includes(k) ? '' : 'checked'}> ${t('ev.' + k)}</label>`).join('')}</details>
      <label>${t('set.eventSeverity')}<select id="xEvSev">${opts(['light', 'normal', 'hard'].map(x => [x, t('ev.sev.' + x)]), S.eventSeverity || 'normal')}</select></label>
      <label>${_t('Snelheidsprofiel (Speed Engine 5.0)')}<select id="xSpeedMode">${opts([['realistic', _t('Realistic – alle afgeleide beperkingen, strikte beveiliging')], ['balanced', _t('Balanced (aanbevolen) – langere zones, kleine boogbeperkingen vervallen')], ['free', _t('Free Drive – limieten getoond, niet afgedwongen')]], S.speedMode || 'balanced')}</select></label>
      <label class="chk"><input id="xFreeAtp" type="checkbox" ${S.freeAtp !== false ? 'checked' : ''}> ${_t('Free Drive: treinbeveiliging bewaakt seinen')}</label><label class="chk"><input id="xFreeDerail" type="checkbox" ${S.freeDerail ? 'checked' : ''}> ${_t('Free Drive: ontsporingsrisico bij ernstige overschrijding in bogen')}</label>
      <label>${t('set.difficulty')}<select id="xDiff">${opts(['beginner', 'advanced', 'realistic', 'expert'].map(x => [x, t('diff.' + x)]), S.difficulty)}</select></label>
      ${['master', 'train', 'env', 'voice'].map(k => `<label>${t('vol.' + k)}<input type="range" min="0" max="1" step="0.05" value="${S.volume[k]}" data-vol="${k}"></label>`).join('')}
      <div id="soundCat"></div>
      <label class="chk"><input id="xVoice" type="checkbox" ${S.voice ? 'checked' : ''}> ${t('set.voice')}</label><label class="chk"><input id="xSubs" type="checkbox" ${S.subtitles ? 'checked' : ''}> ${t('set.subs')}</label>
      <label class="chk"><input id="xAuto" type="checkbox" ${S.autoSave ? 'checked' : ''}> ${t('set.autosave')}</label><label class="chk"><input id="xDiag" type="checkbox" ${S.showDiag ? 'checked' : ''}> ${t('set.diag')}</label>
      <label>${t('set.sens')}<input id="xSens" type="range" min="0.3" max="2.5" step="0.1" value="${S.sensitivity}"></label><label class="chk"><input id="xInv" type="checkbox" ${S.invertY ? 'checked' : ''}> ${t('set.invert')}</label>
      ${keySettingsHtml()}
      <h4>${t('set.saves')}</h4><div id="slots"></div>`;
    wireKeySettings($('#settingsBody'));
    fetch('assets/audio/manifest.json').then(r => r.ok ? r.json() : null).catch(() => null).then(m => { const el = $('#soundCat'); if (el) el.innerHTML = catalogHtml(soundCatalog(m)); }); // 9.7 Sound 6.0
    $('#xCamP').onchange = e => { const p = CAM_PRESETS[e.target.value]; if (p) document.querySelectorAll('.xCam').forEach(i => { if (i.dataset.k in p) { i.value = p[i.dataset.k]; i.previousElementSibling.value = Math.round(p[i.dataset.k] * 100) + '%'; } }); };
    $('#xProf').onchange = e => { $('#xCustom').hidden = e.target.value !== 'custom'; };
    $('#xHudReset').onclick = () => { try { localStorage.removeItem(LAYOUT_KEY); } catch (e) { /* geen opslag */ } this.dhud?.panelsCtl?.reset(); this.toast('↺ HUD', 'info'); }; // 9.7.1 alle apparaatklassen
    $('#btnMemDiag').onclick = async () => { const el = $('#memDiag'); el.hidden = false; await refreshProcMem(); el.textContent = memDiagText(memDiag(this.app.game)); };
    $('#btnBench').onclick = () => this.benchmark(); const bc = $('#btnBenchCmp'); if (bc) bc.onclick = () => this.benchmark({ renderers: ['webgpu', 'webgl2'] }); const bs = $('#btnBenchSt'); if (bs) bs.onclick = () => this.benchmark({ scene: 'station' }); const bq = $('#btnBenchQuick'); if (bq) bq.onclick = async () => { const B = await import('../core/benchmark.js'); this.benchmark(B.quickOpts()); }; const bstd = $('#btnBenchStd'); if (bstd) bstd.onclick = async () => { const B = await import('../core/benchmark.js'); this.benchmark(B.standardOpts()); };
    const slots = $('#slots'); for (const s of this.app.saves.list()) { const row = h('div', { class: 'slot' }, `<span>${s.id === 'auto' ? t('save.auto') : s.id === 'quick' ? (t('save.quick') === 'save.quick' ? _t('Snelle opslag') : t('save.quick')) : t('save.slot') + ' ' + s.id}: ${s.meta ? new Date(s.meta.time).toLocaleString() + ' · ' + (s.meta.train || s.meta.mode) : '—'}</span>`); if (s.meta) { const b = h('button', {}, t('save.load')); b.onclick = () => this.app.loadSave(s.id); const d = h('button', {}, '🗑'); d.onclick = () => { this.app.saves.remove(s.id); this.settingsScreen(); }; row.append(b, d); } slots.appendChild(row); }
    $('#xLang').onchange = async (e) => { await setLang(e.target.value); }; /* RC2: taal meteen toepassen (setLang bewaart de taal en herbouwt de zichtbare schermen via rw:lang) */
    $('#btnSettingsSave').onclick = async () => { S.lang = $('#xLang').value; S.memProfile = $('#xMem')?.value || 'auto'; S.profile = $('#xProf').value; if (S.profile === 'custom') S.custom = { ...PROFILES.high, view: +$('#cView').value, ahead: +$('#cView').value, shadows: +$('#cSh').value, trees: +$('#cTrees').value, grass: +$('#cGrass').value, pixelRatio: +$('#cPx').value, bloom: $('#cBloom').checked, gtao: $('#cAo').checked };
      S.motionBlur = $('#xMBlur').value; S.taa = $('#xTaa').value === 'off' ? 'off' : undefined; S.csm = $('#xCsm').value === 'off' ? 'off' : undefined; S.wetReflections = $('#xWetRefl').checked; S.lightVolumes = $('#xLightVol').checked; S.speedMode = $('#xSpeedMode').value; S.freeAtp = $('#xFreeAtp').checked; S.freeDerail = $('#xFreeDerail').checked; S.hud = $('#xHud').value; S.hudLevel = $('#xHudLevel').value; S.brakeAdvisor = $('#xBrakeAdv').checked; S.sandbox = $('#xSandbox').checked; S.cabFov = +$('#xFov').value; S.cabPitch = +$('#xPitch').value; document.querySelectorAll('.xCam').forEach(i => S[i.dataset.k] = +i.value); S.camHeight = +$('#xCamH').value; S.camDist = +$('#xCamD').value; S.walkSpeed = +$('#xWalk').value; S.runMul = +$('#xRun').value; S.devCollision = $('#xDevCol').checked; S.autoExposure = $('#xAutoExp').checked; S.trainGrime = +$('#xGrime').value; if (!S.devCollision) this.g?.collisionDebug?.(false); S.fpsLimit = +$('#xFps').value; S.energySaver = $('#xEco').value; S.renderer = $('#xRenderer').value; S.dynRes = $('#xDyn').checked; S.btnScale = +$('#xBtn').value; S.hudScale = +$('#xHudScale').value; document.documentElement.style.setProperty('--hudScale', S.hudScale); document.documentElement.style.setProperty('--btnScale', S.btnScale); S.dynRes = $('#xDyn').checked; { const pr = $('#xCamP').value, P = CAM_PRESETS[pr]; S.camPreset = P && CAM_KEYS.every(k => Math.abs(S[k] - P[k]) < 1e-6) ? pr : 'custom'; } S.difficulty = $('#xDiff').value; S.eventRate = +$('#xEvRate').value; S.eventSeverity = $('#xEvSev').value; S.events = S.eventRate > 0; S.eventsOff = [...document.querySelectorAll('.xEvKind')].filter(i => !i.checked).map(i => i.dataset.k); document.querySelectorAll('[data-vol]').forEach(i => S.volume[i.dataset.vol] = +i.value); S.voice = $('#xVoice').checked; S.subtitles = $('#xSubs').checked; S.autoSave = $('#xAuto').checked; S.showDiag = $('#xDiag').checked; S.sensitivity = +$('#xSens').value; S.invertY = $('#xInv').checked;
      saveSettings(); audio.setVolumes(); await setLang(S.lang); this.toast(t('set.saved'), 'good'); this.menu(); };
  }
  // ---------------- laadscherm ----------------
  loading(p, txt) { this.show('loading'); this.loadRide(); $('#loadBar').style.width = Math.round(p * 100) + '%'; $('#loadTxt').textContent = txt || ''; if (!this.tipT || Date.now() - this.tipT > 5000) { this.tipT = Date.now(); const n = Math.floor(Math.random() * 10) + 1; $('#loadTip').textContent = t('tip.' + n); } }
  // 9.6.2: laadscherm met echte ritgegevens (trein, van/naar, afstand, stations, weer)
  loadRide() { const R = this.rideInfo, el = $('#loadRide'); if (!el) return; if (!R) { el.innerHTML = ''; return; } if (el.dataset.k === R.key) return; el.dataset.k = R.key;
    const parts = [R.km != null ? t('load.dist', { km: R.km }) : null, R.stops ? t('load.stops', { n: R.stops }) : null, R.weather && R.weather !== 'live' ? t('load.weather', { w: t('weather.' + R.weather) }) : null].filter(Boolean);
    el.innerHTML = `<div class="lrTrain">${R.train ? `<b>${R.train}</b>${R.model ? ` <small class="muted">${R.model}</small>` : ''}` : ''}</div><div class="lrRoute">${t('load.ride', { from: R.from || '?', to: R.to || '?' })}</div><div class="lrRoute muted small">${R.route}${parts.length ? ' · ' + parts.join(' · ') : ''}</div>`; }
  // 9.6.2: recente ritten in het hoofdmenu (direct opnieuw starten)
  renderRecent() { const box = $('#menuRecent'); if (!box) return; const L = recent.list(), D = this.app.data; if (!L.length) { box.innerHTML = ''; box.hidden = true; return; } box.hidden = false;
    const rn = id => (D?.index || []).find(r => r.id === id)?.name || id, tn = id => (D?.trains?.trains || []).find(x => x.id === id)?.name || '';
    box.innerHTML = `<h3 class="sec">${t('menu.recent')}</h3><div class="recent">${L.slice(0, 5).map((e, i) => `<button class="recentRide" data-i="${i}">${favs.has(e.route) ? '★ ' : ''}<b>${rn(e.route)}</b><small>${[t('mode.' + e.mode), tn(e.trainId), e.dir < 0 ? '←' : '→'].filter(Boolean).join(' · ')}</small></button>`).join('')}</div>`;
    box.querySelectorAll('.recentRide').forEach(b => b.onclick = async () => { const e = L[+b.dataset.i]; try { await this.app.selectRoute(e.route); const { at, ...cfg } = e; this.app.start({ season: 'summer', weather: 'clear', dynamicWeather: true, difficulty: settings.difficulty, traffic: true, events: true, world: 'sim', ...cfg, time: cfg.time ?? 8 * 3600 + 600 }); } catch (err) { this.toast(t('err.route') + ': ' + err.message, 'bad'); } }); }
  // ---------------- HUD ----------------
  hudStart(game) {
    this.show('hud'); this.g = game; const drv = game.mode === 'driver'; if (drv) { const kb = mountKeyBar($('#hud') || document.body, game.input); mountFuncRow(kb, game.input, (f) => { if (f === 'map') { this.phone('map'); return true; } if (f === 'help') { if (this.g) this.g.paused = true; this.help(); return true; } return false; }); game.input.block = allBoundKeys(); } else if (game.input) game.input.block = null; $('#hudDriver').hidden = true; this.dhud?.destroy(); this.dhud = null; if (drv) { this.dhud = new DrivingHud($('#hud')); this.dhud.onMode = () => { const cur = hudModeOf(settings.hud); settings.hud = HUD_MODES[(HUD_MODES.indexOf(cur) + 1) % HUD_MODES.length]; saveSettings(); this.toast('HUD: ' + ({ extended: _t('Uitgebreid'), compact: _t('Compact'), cab: _t('Realistische cabine') })[settings.hud], 'info'); }; } $('#hudWalk').hidden = drv || game.mode === 'dispatcher'; $('#dispatch').hidden = game.mode !== 'dispatcher';
    $('#touch').hidden = !('ontouchstart' in window);
    $('#btnRecover').onclick = () => this.g?.recoverPlayer?.(); $('#navSel').onchange = (e) => { const v = e.target.value; e.target.value = ''; if (v) this.g?.navTo?.(v); e.target.blur(); }; // 9.0 $('#btnNav').onclick = () => { const g = this.g; if (!g?.navToPlatform) return; if (g.nav) { g.nav = null; g.navUpdate(); } else g.navToPlatform(); }; // 8.1
    this.buildTouch(game); this.hudT = 0; $('#btnTransfer').hidden = true; $('#btnTransfer').onclick = () => this.transferMenu();
    clearInterval(this.xferIv); this.xferIv = setInterval(() => { if (this.g !== game || !game.running) return; this.transferOptions().then(o => { const b = $('#btnTransfer'); b.hidden = !o.length; b.innerHTML = iconText('🔁 ' + t('xfer.title') + (o.length ? ' (' + o.length + ')' : ''), 18); }).catch(() => { }); }, 1000); // overstapknop bij stilstand op een overstapstation
  }
  buildTouch(game) {
    if (isTouchDevice()) { $('#touch').hidden = true; $('#touch').innerHTML = ''; mountMobileControls(this, game); return; } // 9.4 Mobile Edition
    unmountMobileControls(); const T = $('#touch'); T.innerHTML = ''; const I = game.input; const drv = game.mode === 'driver';
    const btn = (lbl, code, hold) => { const b = h('button', {}, lbl); if (hold) { b.addEventListener('pointerdown', e => { e.preventDefault(); I.setVirtual(code, true); }); for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(ev, () => I.setVirtual(code, false)); } else b.addEventListener('pointerdown', e => { e.preventDefault(); I.setVirtual(code, true); setTimeout(() => I.setVirtual(code, false), 60); }); T.appendChild(b); };
    if (drv) { btn('▲', 'VK_tracUp', 1); btn('▼', 'VK_tracDn', 1); btn('Rem+', 'VK_brakeUp', 1); btn('Rem−', 'VK_brakeDn', 1); btn('⛔', 'VK_emergency'); btn('🚪', 'KeyT'); btn('📯', 'KeyH'); btn('PZB', 'KeyQ'); btn('Frei', 'KeyR'); btn('SIFA', 'KeyF'); btn('AFB', 'KeyK'); btn('🎥', 'KeyC'); btn('⏩', 'KeyZ'); btn('☰', 'Escape'); }
    else { const stick = h('div', { class: 'stick' }, '<i></i>'); T.appendChild(stick); let o = null; stick.addEventListener('pointerdown', e => { o = { x: e.clientX, y: e.clientY }; stick.setPointerCapture(e.pointerId); }); stick.addEventListener('pointermove', e => { if (!o) return; game.touchMove = { x: clamp((e.clientX - o.x) / 50, -1, 1), y: clamp(-(e.clientY - o.y) / 50, -1, 1) }; }); const stickEnd = () => { o = null; game.touchMove = null; }; for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) stick.addEventListener(ev, stickEnd); /* 8.0: geen vastzittende joystick */ btn('E', 'KeyE'); btn('📱', 'KeyN'); btn('🎥', 'KeyC'); btn('☰', 'Escape'); if (game.mode === 'conductor') { btn('🚪', 'KeyT'); btn('✅', 'KeyG'); btn('🔊', 'KeyJ'); } }
  }
  hudFrame(dt) {
    const g = this.g; if (!g) return; this.hudT -= dt; if (this.hudT > 0) return; this.hudT = 0.1;
    setIconText($('#clock'), fmtTime(g.time) + (g.timeScale > 1 ? '  ⏩x' + g.timeScale : '') + (g.paused ? '  ⏸' : ''));
    const hmode = hudModeOf(settings.hud), show = hmode !== 'off'; $('#hudTop').hidden = !show && g.mode === 'driver';
    if (g.mode === 'driver' && g.hud) {
      const H = g.hud; if (this.dhud) { this.dhud.root.hidden = !show || g.camMode === 'photo'; if (show) { this.dhud.setMode(hmode); this.dhud.setLevel(hudLevelOf(settings)); } } if (g.mode === 'driver') { if (g.input) g.input.block = allBoundKeys(); updateKeyBar({ visible: g.camMode !== 'photo', held: g.keyHeld || {}, trac: g.ctlPct?.trac || 0, brake: g.ctlPct?.brake || 0 }); { let wb = document.getElementById('whyBox'); if (!wb) { wb = document.createElement('div'); wb.id = 'whyBox'; document.body.appendChild(wb); } const w = g.departWhy || []; wb.hidden = !w.length; if (w.length) wb.innerHTML = '<b>' + _t('Trein kan niet vertrekken:') + '</b>' + w.map(x => '<div>• ' + x + '</div>').join(''); } const D = g.D || {}, ps = g.playerTrain; updateFuncRow(g.input, { doors: ps && (ps.doors > 0 || ps.doorTarget > 0), lights: D.lights > 0, wipers: D.wipers > 0, panto: !!D.panto, main: !!D.mainSwitch }); }
      if (this.dhud && !this.dhud.root.hidden) this.dhud.update(g); // 9.0 professionele Driving HUD (alle camerastandpunten behalve fotomodus)
    } else if (g.hud) {
      const H = g.hud; const tr = H.train; let txt = '';
      if (H.station) txt = `📍 ${H.station.name}`; if (tr) { const nx = tr.nextStop; txt += ` 🚆 ${tr.run.idBase || tr.id} → ${tr.run.dest} · ${Math.round(Math.abs(tr.phys.v) * 3.6)} km/h` + (nx ? ` · ${t('hud.next')}: ${nx.name} ${nx.arr ? fmtTime(nx.arr, false) : ''}` : '') + (tr.delay > 60 ? ` (+${Math.round(tr.delay / 60)})` : ''); }
      if (H.conductor) txt += ` · ⭐ ${H.conductor.conductor} · ${t('cond.checks')} ${H.conductor.checks}` + (H.conductor.state.obstruction ? ' · ⚠ ' + t('cond.obstructedShort') : '') + (H.conductor.state.incident && !H.conductor.state.incident.reported ? ' · 🚑 ' + t('cond.incidentShort') : '');
      setIconText($('#walkInfo'), txt + (g.tickets.length ? ` · 🎫 ${g.tickets.length}` : '')); { const el = $('#walkDesc'); if (el) { const d = H.station ? landmarkFor(H.station)?.real : null; const v = d ? _t(d) : ''; if (el.textContent !== v) el.textContent = v; el.hidden = !v; } } /* RC2: stationsbeschrijving (vertaald) */ $('#navInfo').textContent = g.navText || ''; $('#btnNav').hidden = H.space !== 'station'; { const sel = $('#navSel'); sel.hidden = H.space !== 'station'; const sv = g.player?.space?.sv; if (sel && !sel.hidden && sel._sv !== sv && g.navTargets) { sel._sv = sv; sel.innerHTML = '<option value="">' + _t('🧭 Doel…') + '</option>' + g.navTargets().map(t => `<option value="${t.id}">${t.label}</option>`).join(''); } }
    }
    if (g.mode === 'dispatcher' && this.disp) this.disp.draw();
    if (settings.showDiag) this.diag(); else $('#diag').hidden = true;
  }
  hudDrag() { // HUD versleepbaar; positie onthouden
    if (this._drag) return; this._drag = true; const el = $('#hudDriver'), grip = el.querySelector('.grip'); if (!grip) return;
    try { const p = JSON.parse(localStorage.getItem('rw.hudPos') || 'null'); if (p) { el.style.left = p[0] + 'px'; el.style.bottom = p[1] + 'px'; } } catch { }
    grip.addEventListener('pointerdown', (e) => { e.preventDefault(); const r = el.getBoundingClientRect(), ox = e.clientX - r.left, oy = innerHeight - e.clientY - (innerHeight - r.bottom);
      const mv = (ev) => { const x = Math.max(0, Math.min(innerWidth - 120, ev.clientX - ox)), y = Math.max(0, Math.min(innerHeight - 60, innerHeight - ev.clientY - oy)); el.style.left = x + 'px'; el.style.bottom = y + 'px'; };
      const up = () => { removeEventListener('pointermove', mv); removeEventListener('pointerup', up); try { localStorage.setItem('rw.hudPos', JSON.stringify([parseInt(el.style.left), parseInt(el.style.bottom)])); } catch { } };
      addEventListener('pointermove', mv); addEventListener('pointerup', up); });
  }
  // 7.0: compact diagnostisch rapport (F4 = downloaden als JSON); alleen meetbare waarden, geen temperaturen
  diagReport() {
    const g = this.g, st = g.r.stats(), m = performance.memory, R = this.ftRing, arr = R ? [...R.a.slice(0, R.n)].sort((a, b) => a - b) : [];
    const pct = (q) => arr.length ? +arr[Math.min(arr.length - 1, Math.floor(arr.length * q))].toFixed(1) : null;
    return { version: VERSION, time: new Date().toISOString(), ua: navigator.userAgent, gpu: this.gpuInfo || null, memory: (() => { try { return memDiag(this.g || this.app.game); } catch (e) { return null; } })(), profile: settings.profile, fpsLimit: settings.fpsLimit || gfx().fpsCap || null,
      resScale: +(g.r.resScale || 1).toFixed(2), pixelRatio: +g.r.renderer.getPixelRatio().toFixed(2), viewDist: gfx().view, fps: +(this.fps?.v || 0).toFixed(1),
      frameMs: { avg: +(this.fps?.ft || 0).toFixed(1), p50: pct(0.5), p95: pct(0.95), max: arr.length ? +arr[arr.length - 1].toFixed(1) : null }, cpuMs: +(g.cpuMs || 0).toFixed(2),
      renderer: g.r.backend, gpu: g.r.gpuName(), rendererInfo: { requested: window.__backend?.requested, reason: window.__backend?.reason, fallback: window.__backend?.fallback, lost: window.__backend?.lost }, drawCalls: st.calls, triangles: st.triangles, geometries: st.geometries, textures: st.textures, heapMB: m ? Math.round(m.usedJSHeapSize / 1048576) : null,
      chunks: g.world?.chunks?.size ?? null, trainsSim: g.traffic?.trains?.length ?? null, trainsRendered: g.views?.size ?? null, stations: g.stationViews?.size ?? null,
      passengers: g.crowd?.people?.length ?? null, route: g.route?.data?.id, mode: g.mode, camMode: g.camMode, camPreset: settings.camPreset };
  }
  // 9.0 Wereldpakketten: downloadbeheer (voortgang, benodigde ruimte, pauzeren/hervatten, integriteit, updates, verwijderen)
  async packsScreen() { this.show('packsScreen'); const body = $('#packsBody'); const PM = this.packs || (this.packs = new (await import('../world/packs.js')).PackManager());
    let M; try { M = await PM.load(); } catch (e) { body.innerHTML = '<p class="bad">' + _t('Pakketlijst niet geladen: ') + e.message + '</p>'; return; }
    const LOC = new Map(); { let d = 0; const n = M.packs.reduce((a, p) => a + p.files.length, 0); // 9.0: lokale volledige installatie herkennen (ook zonder Cache Storage)
      if (PM.online) for (const pk of M.packs) LOC.set(pk.id, { complete: false, missing: [], online: true }); // 9.4 online: geen bestandscontrole per HEAD (elk bestand = licentiecontrole)
      else for (const pk of M.packs) LOC.set(pk.id, await PM.local(pk, (k) => { body.innerHTML = `<p>${_t('Installatie controleren…')} ${Math.round(100 * (d + k) / n)} %</p>`; })), d += pk.files.length; }
    if (!PM.supported) { const all = [...LOC.values()].every(x => x.complete), miss = [...LOC.values()].reduce((a, x) => a + x.missing.length, 0);
      body.innerHTML = (all ? '<p class="good">' + _t('✅ Alle wereldgegevens staan in deze installatie en worden automatisch gebruikt. Downloaden is niet nodig.') + '</p>' : `<p class="bad">⚠ ${_t('{n} bestanden ontbreken in deze installatie. Pak de volledige ZIP opnieuw uit of open 🩺 Diagnose.', { n: miss })}</p>`)
        + M.packs.map(pk => `<div class="packRow"><div><b>${_t(pk.name)}</b> <span class="small">${LOC.get(pk.id).complete ? _t('✅ aanwezig in deze installatie') : '⚠ ' + _t('{n} ontbreken', { n: LOC.get(pk.id).missing.length })}</span></div></div>`).join('')
        + '<p class="small muted">' + _t('Een offline kopie maken kan alleen via http://localhost of https.') + '</p>'; return; }
    const mb = (b) => (b / 1e6).toFixed(1) + ' MB'; const est = await PM.space();
    const draw = async () => { const rows = [];
      for (const pk of M.packs) { if (pk.locked) { rows.push(`<div class="packRow" data-id="${pk.id}"><div><b>${_t(pk.name)}</b> <span class="muted small">v${pk.version} · ${_t('{n} bestanden', { n: pk.count })} · ${mb(pk.bytes)}</span><div class="small">${_t('🔒 Niet in je licentie')}</div></div></div>`); continue; }
        const st = await PM.status(pk); const pct = Math.round(100 * st.have / Math.max(1, st.total));
        rows.push(`<div class="packRow" data-id="${pk.id}"><div><b>${_t(pk.name)}</b> <span class="muted small">v${pk.version} · ${_t('{n} bestanden', { n: pk.files.length })} · ${mb(pk.bytes)}${pk.routes ? ' · ' + pk.routes.length + ' ' + _t('routes') : ''}</span>
          <div class="bar"><i style="width:${pct}%"></i></div><span class="small">${LOC.get(pk.id)?.complete ? _t('✅ aanwezig in deze installatie – geen download nodig') + (st.installed ? _t(' · offline kopie ✅') : '') + ' · ' : (LOC.get(pk.id)?.missing.length ? '⚠ ' + LOC.get(pk.id).missing.length + _t(' bestanden ontbreken in de installatie · ') : '')}${st.installed ? _t('✅ geïnstalleerd') : st.running ? _t('⏬ bezig…') : st.have ? `⏸ ${pct}% (${_t('nog')} ${mb(st.need)})` : `${_t('nodig:')} ${mb(st.need)}`}${st.stale ? ` · ⚠ ${_t('{n} verouderd → bijwerken', { n: st.stale })}` : ''}</span></div>
          <div class="row">${st.running ? '<button data-a="pause">' + _t('Pauzeren') + '</button>' : `<button data-a="install">${LOC.get(pk.id)?.complete && !st.have ? _t('Offline kopie maken (optioneel)') : st.have ? (st.installed ? (st.stale ? _t('Bijwerken') : _t('Opnieuw')) : _t('Hervatten')) : _t('Downloaden')}</button>`}${st.have ? '<button data-a="verify">' + _t('Controleren') + '</button><button data-a="repair">' + _t('Repareren') + '</button><button data-a="remove">' + _t('Verwijderen') + '</button>' : ''}</div></div>`); }
      const allLocal = [...LOC.values()].every(x => x.complete);
      body.innerHTML = (allLocal ? '<p class="good">' + _t('✅ Alle wereldgegevens staan in deze installatie en worden automatisch gebruikt. Downloaden is niet nodig; een offline kopie is alleen handig als je het spel via internet host.') + '</p>' : '<p class="bad">' + _t('⚠ Niet alle bestanden zijn aanwezig in deze installatie. Pak de volledige ZIP opnieuw uit of gebruik Diagnose.') + '</p>') + (est ? `<p class="small muted">${_t('Opslag:')} ${_t('{u} gebruikt van {q} beschikbaar.', { u: mb(est.usage || 0), q: mb(est.quota || 0) })}</p>` : '') + rows.join(''); };
    body.onclick = async (e) => { const a = e.target.dataset?.a; if (!a) return; const pk = M.packs.find(p => p.id === e.target.closest('.packRow').dataset.id); const info = (t) => this.toast(t, "info");
      if (a === 'install') { const need = (await PM.status(pk)).need, sp = await PM.space(); if (sp && sp.quota && sp.quota - sp.usage < need) { info(_t('Onvoldoende opslagruimte: ') + mb(need) + _t(' nodig')); return; }
        const pr = PM.install(pk, (p) => { const row = body.querySelector(`[data-id="${pk.id}"]`); if (row) { const got = p.bytes + (p.partial || 0); row.querySelector('.bar i').style.width = Math.round(100 * (pk.bytes ? Math.min(1, got / pk.bytes) : p.done / p.total)) + '%'; setIconText(row.querySelector('.small:last-of-type'), `⏬ ${p.done}/${p.total} · ${mb(got)}`); /* 9.4: voortgang per blok, ook tijdens één groot bestand */ } });
        await draw(); const r = await pr; info(r === 'ok' ? _t(pk.name) + _t(': geïnstalleerd en gecontroleerd') : r === 'paused' ? pk.name + _t(': gepauzeerd') : pk.name + ': ' + (r.errors?.length || 0) + _t(' fouten')); }
      else if (a === 'pause') PM.pause(pk.id);
      else if (a === 'verify') { const v = await PM.verify(pk); info(`${_t(pk.name)}: ${_t('{n} bestanden in orde', { n: v.ok })}${v.bad.length ? ', ' + v.bad.length + _t(' beschadigd (opnieuw downloaden)') : ''}`); }
      else if (a === 'repair') { const r = await PM.repair(pk); info(`${_t(pk.name)}: ${_t('{n} bestanden hersteld', { n: r.repaired })}${r.result === 'ok' ? _t(', alles in orde') : r.result?.errors ? ', ' + r.result.errors.length + ' ' + _t('fouten') : ''}`); }
      else if (a === 'remove') { const n = await PM.remove(pk); info(`${_t(pk.name)}: ${_t('{n} bestanden verwijderd', { n })}`); }
      await draw(); };
    await draw(); }
  // 9.0 ingebouwde prestatietest: vaste camerarit, drie M4-profielen, rapport + advies, JSON downloaden
  // 10.2: benchmark rechtstreeks uit het hoofdmenu (zonder F8, ook op smartphones en tablets): snel of uitgebreid
  async benchChoice() {
    const B = await import('../core/benchmark.js');
    this.modal(`<h2>${_t('Hardwarebenchmark')}</h2><p>${_t('Meet FPS, frametijden, laadtijd, camerawissels, renderresolutie, geheugen (waar de browser het doorgeeft) en de grafische instellingen op dit toestel. Het rapport kun je achteraf als JSON downloaden.')}</p>
      <div class="row"><button id="bQuick" class="primary">${_t('Snelle benchmark (±1 min)')}</button><button id="bFull">${_t('Uitgebreide benchmark (±12 min)')}</button></div>
      <p class="mut small">${_t('Snel: huidig profiel en huidige renderer, 45 s camerarit en 12 camerawissels. Uitgebreid: de vaste standaardbenchmark 10.2 (drie profielen, WebGPU en WebGL2 als het toestel beide heeft, 30 camerawissels per meting), vergelijkbaar tussen toestellen. Laat het toestel tijdens de test met rust en, bij een smartphone, liefst aan de lader.')}</p>
      ${this.lastBench || localStorage.getItem('rw.bench.last') ? `<p class="small"><button id="bLast" type="button">${_t('Vorig rapport tonen')}</button></p>` : ''}`);
    $('#bQuick').onclick = () => { this.closeModal(); this.benchmark(B.quickOpts()); };
    $('#bFull').onclick = () => { this.closeModal(); this.benchmark(B.standardOpts()); };
    const bl = $('#bLast'); if (bl) bl.onclick = () => { let rep = this.lastBench; try { rep = rep || JSON.parse(localStorage.getItem('rw.bench.last')); } catch (e) { rep = null; } this.closeModal(); if (rep) this.showBench(B, rep); };
  }
  async benchmark(extra = {}) {
    const B = await import('../core/benchmark.js'); let rep;
    try { rep = await B.runBenchmark(this.app, { ...extra, onProgress: (p, txt) => this.loading(p, '⏱ ' + _t('Prestatietest') + ' – ' + txt) }); }
    catch (e) { this.toast(_t('Prestatietest mislukt: ') + e.message, 'bad'); this.menu(); return null; }
    try { this.app.game?.dispose(); } catch (e) { /* al gestopt */ } this.app.game = null; this.lastBench = rep; window.__bench = rep;
    try { localStorage.setItem('rw.bench.last', JSON.stringify(rep)); } catch (e) { /* geen opslag */ }
    this.menu(); this.showBench(B, rep); return rep; }
  showBench(B, rep) { const rec = rep.recommend60?.fps ? rep.recommend60 : rep.recommend30;
    this.modal(`<h2>${_t('⏱ Prestatietest')}</h2>${B.benchTable(rep)}<div class="row">${rec?.profile ? `<button id="bApply">${_t('Profiel')} ${rec.profile} gebruiken</button>` : ''}<button id="bJson">${_t('Rapport downloaden (JSON)')}</button><button id="bCsv">${_t('Frametijden (CSV)')}</button></div>`);
    const ap = document.getElementById('bApply'); if (ap) ap.onclick = () => { settings.profile = rec.profile; if (rep.compare && rec.renderer) settings.renderer = rec.renderer; saveSettings(); this.toast(_t('Profiel {p} ingesteld', { p: rec.profile }), 'good'); this.closeModal(); };
    document.getElementById('bCsv').onclick = () => { const a = document.createElement('a'); a.download = 'railworld-frametijden-' + (rep.scene || 'route') + '-' + Date.now() + '.csv'; a.href = URL.createObjectURL(new Blob([B.benchCsv(rep)], { type: 'text/csv' })); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
    document.getElementById('bJson').onclick = () => { const a = document.createElement('a'); a.download = 'railworld-' + (rep.standard ? 'standaardbenchmark-' + (rep.appVersion || '') + '-' : 'prestatietest-') + (rep.compare ? 'renderers-' : '') + Date.now() + '.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify(rep, null, 1)], { type: 'application/json' })); a.click(); };
  }
  exportDiag() { const r = this.diagReport(); const a = document.createElement('a'); a.download = 'railworld-diagnose-' + Date.now() + '.json'; a.href = URL.createObjectURL(new Blob([JSON.stringify(r, null, 1)], { type: 'application/json' })); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); this.toast(_t('Diagnoserapport opgeslagen'), 'good'); return r; }
  diag() {
    const g = this.g, st = g.r.stats(), m = performance.memory; const el = $('#diag'); el.hidden = false; this.fps = this.fps || { n: 0, t: performance.now(), v: 0, ft: 0 };
    if (!this.gpuInfo) { this.gpuInfo = (g.r.backend === 'webgpu' ? 'WebGPU' : 'WebGL2') + ' · ' + g.r.gpuName(); }
    const X = this.diagReport(); el.textContent = `${this.gpuInfo}\n${_t('frametijd')} p50 ${X.frameMs.p50} · p95 ${X.frameMs.p95} · max ${X.frameMs.max} ms · CPU ${X.cpuMs} ms · ${_t('resolutie')} ×${X.resScale} · ${_t('zicht')} ${X.viewDist} m\nchunks ${X.chunks} · ${_t('treinen')} ${X.trainsSim} (${_t('getekend')} ${X.trainsRendered}) · stations ${X.stations} · ${_t('reizigers')} ${X.passengers ?? '–'} · camera ${X.camPreset} · ${_t('F4 = rapport exporteren')}\n${_t('profiel')} ${settings.profile} · pixelratio ${g.r.renderer.getPixelRatio().toFixed(2)} · ${g.world.lcInfo ? _t('OSM-landgebruik: {n} tegels', { n: g.world.lcInfo.tiles }) : _t('procedureel terrein')}\nFPS ${this.fps.v.toFixed(0)} · frame ${this.fps.ft.toFixed(1)} ms\ndraw calls ${st.calls} · tris ${(st.triangles / 1e6).toFixed(2)} M\ngeo ${st.geometries} · tex ${st.textures}${m ? ` · heap ${(m.usedJSHeapSize / 1048576).toFixed(0)} MB` : ''}\nchunks ${g.world.loadedRange().n} (+${g.world.loadedRange().queue}) · stations ${g.stationViews.size}\n${_t('AI-treinen')} ${g.traffic.trains.length} (${_t('getekend')} ${g.views.size}) · ${_t('mensen')} ${g.crowd.people.length} (${_t('zichtbaar')} ${g.crowd.visible})\n${_t('verstoringen')} ${g.disruptions.active.length} · ${_t('weer')} ${g.weather.type}`;
  }
  // 9.0: live prestaties naar het Control Center (zelfde origin, BroadcastChannel 'rw-metrics'), elke 2 s; kost niets als niemand luistert
  metricsOut() { const now = performance.now(); if (now - (this._mT || 0) < 2000 || !this.g?.r || !this.fps?.v) return; this._mT = now; try { this._bc = this._bc || new BroadcastChannel('rw-metrics'); const X = this.diagReport(); this._bc.postMessage({ ...X, route: this.g.routeId || this.g.cfg?.route, mode: this.g.mode, gpu: this.gpuInfo || null }); } catch { } }
  frameStats(dt) { this.metricsOut(); const f = this.fps = this.fps || { n: 0, t: performance.now(), v: 0, ft: 0 }; const R = this.ftRing || (this.ftRing = { a: new Float32Array(300), i: 0, n: 0 }); R.a[R.i] = dt * 1000; R.i = (R.i + 1) % 300; R.n = Math.min(300, R.n + 1); f.n++; f.ft = f.ft * 0.95 + dt * 1000 * 0.05; if (performance.now() - f.t > 1000) { f.v = f.n * 1000 / (performance.now() - f.t); f.n = 0; f.t = performance.now(); } }
  // ---------------- smartphone ----------------
  phone(tab = 'plan') {
    const g = this.g; const el = $('#phone'); el.hidden = false; const st = g.player?.space?.kind === 'station' ? g.player.space.sv.st : null; const tr = g.passengerTrain || g.playerTrain;
    const stations = g.infra.stations.filter(s => s.passenger); const opts = stations.map(s => `<option value="${s.id}">${s.name}</option>`).join('');
    let body = '';
    if (tab === 'plan') body = `<label>${t('ph.from')}<select id="pFrom">${opts}</select></label><label>${t('ph.to')}<select id="pTo">${opts}</select></label><button id="pSearch">${t('ph.search')}</button><div id="pRes"></div>${europeSection(this)}`;
    if (tab === 'tickets') body = g.tickets.length ? g.tickets.map(k => `<div class="ticket"><b>${k.fromName} → ${k.toName}</b><br>${_t('klasse {c}', { c: k.cls })} · € ${k.price.toFixed(2)}<br><small>${fmtTime(k.time, false)} · ${k.id}</small><div class="qr"></div></div>`).join('') : `<p>${t('ph.noTickets')}</p>`;
    if (tab === 'live') body = tr ? `<b>${tr.run.idBase || tr.id}</b> → ${tr.run.dest}<br>${Math.round(Math.abs(tr.phys.v) * 3.6)} km/h · km ${(tr.sFront / 1000).toFixed(1)}${tr.delay > 60 ? ` · +${Math.round(tr.delay / 60)} min` : ''}<ul>${tr.run.stops.map((s, i) => `<li class="${i < tr.stopIdx ? 'done' : i === tr.stopIdx ? 'cur' : ''}">${s.name} <span>${fmtTime(s.arr || s.dep, false)} · Gl. ${tr.assign[s.station]?.no || s.track}</span></li>`).join('')}</ul>${this.connections(tr)}` : `<p>${t('ph.noTrain')}</p>`;
    if (tab === 'deps') { const sid = st?.id || tr?.nextStop?.station || g.infra.stations.find(x => x.passenger)?.id; const deps = g.departures(sid, 5400, 14); body = `<b>${g.infra.stationById[sid].name}</b><table>${deps.map(d => `<tr><td>${fmtTime(d.time, false)}${d.delay > 60 ? `<i class="bad"> +${Math.round(d.delay / 60)}</i>` : ''}</td><td>${d.train}</td><td>${d.dest}</td><td>${d.track}${d.note ? ' ⚠' : ''}</td></tr>`).join('')}</table>`; }
    if (tab === 'map') { body = `<canvas id="pMap" width="300" height="300"></canvas>`; }
    el.innerHTML = `<div class="phtop">${fmtTime(g.time, false)} <span>📶 🔋</span></div><div class="phtabs">${['plan', 'tickets', 'live', 'deps', 'map'].map(x => `<button data-t="${x}" class="${x === tab ? 'on' : ''}">${t('ph.' + x)}</button>`).join('')}</div><div class="phbody">${body}</div><button class="phclose">✕</button>`;
    el.querySelectorAll('.phtabs button').forEach(b => b.onclick = () => this.phone(b.dataset.t)); el.querySelector('.phclose').onclick = () => el.hidden = true;
    if (tab === 'plan') { if (st) $('#pFrom').value = st.id; $('#pSearch').onclick = () => { const res = this.plan($('#pFrom').value, $('#pTo').value); $('#pRes').innerHTML = res.length ? res.map(r => `<div class="conn"><b>${fmtTime(r.dep, false)} → ${fmtTime(r.arr, false)}</b> (${Math.round((r.arr - r.dep) / 60)} min)<br>${r.legs.map(l => `${l.train} Gl. ${l.track} → ${l.to}`).join('<br>')}<button data-f="${r.from}" data-t="${r.to}" data-tr="${r.legs[0].train}">🎫 € ${ticketPrice(g, r.from, r.to, 2).toFixed(2)}</button></div>`).join('') : t('ph.none'); $('#pRes').querySelectorAll('button').forEach(b => b.onclick = () => this.buyTicket(b.dataset.f, b.dataset.t, 2, b.dataset.tr)); }; }
    if (tab === 'plan') wireEurope(this);
    if (tab === 'map') this.phoneMap();
  }
  phoneMap() { const g = this.g, c = $('#pMap').getContext('2d'); c.fillStyle = '#0d1520'; c.fillRect(0, 0, 300, 300); const L = g.route.L; const P = s => { const p = g.route.pos(s, 0, 0, {}); return [(p.x - g.route.mapB.x0) / g.route.mapB.k + 150 - g.route.mapB.cx, (p.z - g.route.mapB.z0) / g.route.mapB.k + 150 - g.route.mapB.cz]; }; c.strokeStyle = '#ec0016'; c.lineWidth = 3; c.beginPath(); for (let s = 0; s < L; s += 2000) { const [x, y] = P(s); s ? c.lineTo(x, y) : c.moveTo(x, y); } c.stroke(); for (const st of g.infra.stations) if (st.passenger && st.cat >= 2) { const [x, y] = P(st.s); c.fillStyle = '#fff'; c.fillRect(x - 2, y - 2, 4, 4); c.font = '10px system-ui'; c.fillText(st.short || st.name, x + 5, y + 3); } for (const tr of g.traffic.trains) { const [x, y] = P(tr.sFront); c.fillStyle = tr === (g.passengerTrain || g.playerTrain) ? '#4aa3ff' : tr.run.freight ? '#b98a5a' : '#9fb0c4'; c.beginPath(); c.arc(x, y, tr === (g.passengerTrain || g.playerTrain) ? 5 : 2.5, 0, 7); c.fill(); } const cw = g.cameraWorld(); const n = g.route.nearest(cw.x, cw.z, 20); if (n) { const [x, y] = P(n.s); c.strokeStyle = '#ffd400'; c.beginPath(); c.arc(x, y, 8, 0, 7); c.stroke(); } }
  connections(tr) { const nx = tr.run.stops[tr.run.stops.length - 1]; const at = tr.nextStop; if (!at) return ''; const deps = this.g.departures(at.station, 3600, 6).filter(d => d.train !== tr.id && d.time > (at.arr || 0) + 120); return deps.length ? `<b>${t('ph.connections')} ${at.name}</b>${deps.map(d => `<div>${fmtTime(d.time, false)} ${d.train} → ${d.dest} Gl. ${d.track}</div>`).join('')}` : ''; }
  // reisplanner: direct of met één overstap
  plan(from, to) {
    const g = this.g, T = g.time, res = []; if (from === to) return res;
    const legsFrom = g.runs.filter(r => !r.cancelled); const idx = (r, st) => r.stops.findIndex(s => s.station === st);
    for (const r of legsFrom) { const a = idx(r, from), b = idx(r, to); if (a >= 0 && b > a && r.stops[a].dep >= T) res.push({ from, to, dep: r.stops[a].dep, arr: r.stops[b].arr, legs: [{ train: r.id, track: r.stops[a].track, to: r.stops[b].name }] }); }
    if (res.length < 3) for (const r of legsFrom) { const a = idx(r, from); if (a < 0 || r.stops[a].dep == null || r.stops[a].dep < T || r.stops[a].dep > T + 7200) continue; for (let k = a + 1; k < r.stops.length; k++) { const via = r.stops[k]; if (!via.arr) continue; for (const r2 of legsFrom) { if (r2 === r) continue; const c = idx(r2, via.station), d = idx(r2, to); if (c >= 0 && d > c && r2.stops[c].dep >= via.arr + 240 && r2.stops[c].dep < via.arr + 3600) res.push({ from, to, dep: r.stops[a].dep, arr: r2.stops[d].arr, legs: [{ train: r.id, track: r.stops[a].track, to: via.name }, { train: r2.id, track: r2.stops[c].track, to: r2.stops[d].name }] }); } } }
    return res.sort((x, y) => x.arr - y.arr).filter((x, i, a) => i === a.findIndex(z => z.dep === x.dep && z.arr === x.arr)).slice(0, 5);
  }
  buyTicket(from, to, cls, trainId) { const g = this.g; const price = ticketPrice(g, from, to, cls); const pr = pay(price, `Ticket ${g.infra.stationById[from].name} → ${g.infra.stationById[to].name}`, 'ticket', g.time); if (!pr.ok) { audio.st100?.beep(false); this.toast(_t('Onvoldoende spelgeld voor dit ticket'), 'bad'); return false; } audio.st100?.beep(true); g.tickets.push({ id: 'TK' + Math.floor(Math.random() * 1e6), from, to, fromName: g.infra.stationById[from].name, toName: g.infra.stationById[to].name, cls, price, time: g.time, valid: true, train: trainId || null }); this.toast(t('ph.bought', { p: price.toFixed(2) }), 'good'); if (trainId) this.seatChooser(g.tickets[g.tickets.length - 1]); return true; }
  // 10.0 Passenger Experience 3.0: rijtuig/zitplaats kiezen (reservering waar het product dat kent, anders vrije keuze met bezetting)
  seatChooser(tk) { const g = this.g; const run = g.runs.find(r => r.id === tk.train); const sim = g.traffic.trains.find(x => x.id === tk.train || x.run === run); const spec = g.catalog.byId[(sim?.run || run)?.typeId]; if (!spec) return;
    const plan = seatPlan(sim || { id: tk.train, load: run?.load ?? 0.5, run }, spec, (sim?.run || run)?.product); const best = bestCoach(plan, tk.cls);
    const rows = plan.coaches.map(c => `<button class="coach${c.no === best?.no ? ' primary' : ''}" data-c="${c.no}" ${(tk.cls === 1 && c.cls === 2) || (tk.cls === 2 && c.cls === 1) ? 'disabled' : ''}>${c.no} <small>${c.cls === 1 ? '1e' : c.cls === 12 ? '1e/2e' : '2e'}</small><i style="display:block;height:4px;background:linear-gradient(90deg,${c.occ > 0.8 ? '#d33' : c.occ > 0.5 ? '#e9a23b' : '#3a3'} ${Math.round(c.occ * 100)}%,#444 0)"></i></button>`).join('');
    const m = this.modal(`<h3>💺 ${tk.train} · ${tk.fromName} → ${tk.toName}</h3><p>${plan.reservation ? _t('Kies een rijtuig: u krijgt een gereserveerd plaatsnummer.') : _t('Vrije plaatskeuze: kies het rijtuig waar u wilt instappen (balk = verwachte bezetting).')}</p><div class="row" style="flex-wrap:wrap;gap:4px">${rows}</div><p class="muted">${_t('Bezetting en indeling per rijtuig zijn gesimuleerd (geschat).')}</p><div class="row"><button id="seX">${t('ui.close')}</button></div>`, 'machine');
    m.querySelectorAll('button.coach').forEach(b => b.onclick = () => { const r = pickSeat(plan, +b.dataset.c, tk.cls, g.tickets.filter(x => x.seat).map(x => x.seat)); if (!r || r.error) { this.toast(r?.error || '—', 'bad'); return; } tk.seat = r; this.toast(r.reserved ? _t('Rijtuig {c}, plaats {s} gereserveerd', { c: r.coach, s: r.seat }) : _t('Gekozen: rijtuig {c}', { c: r.coach }), 'good'); this.closeModal(); });
    $('#seX').onclick = () => this.closeModal(); }
  // ---------------- dialogen ----------------
  ticketMachine(stId) { const g = this.g; const opts = g.infra.stations.filter(s => s.passenger && s.id !== stId).map(s => `<option value="${s.id}">${s.name}</option>`).join(''); const m = this.modal(`<h3>🎫 ${t('tm.title')}</h3><label>${t('ph.to')}<select id="tmTo">${opts}</select></label><label>${t('tm.class')}<select id="tmCls"><option value="2">2.</option><option value="1">1.</option></select></label><div id="tmPrice"></div><div class="row"><button class="primary" id="tmBuy">${t('tm.buy')}</button><button id="tmX">${t('ui.close')}</button></div>`, 'machine'); const upd = () => $('#tmPrice').textContent = '€ ' + ticketPrice(g, stId, $('#tmTo').value, +$('#tmCls').value).toFixed(2); $('#tmTo').onchange = upd; $('#tmCls').onchange = upd; upd(); $('#tmBuy').onclick = () => { this.buyTicket(stId, $('#tmTo').value, +$('#tmCls').value); this.closeModal(); }; $('#tmX').onclick = () => this.closeModal(); }
  // 8.0: assortiment per winkeltype, openingsuren, spelgeld-portemonnee (gameplay/shops.js)
  shop(name, o = {}) { const g = this.g; const cc = o.cc || g?.route?.countryAt?.(g?.world?.camS || 0) || 'DE'; const type = o.type || shopType(name, o.where || ''); const hour = ((g?.time || 12 * 3600) / 3600) % 24;
    const open = o.onboard ? true : isOpen(type, hour), items = catalog(type, cc), w = wallet();
    this.modal(`<h3>🛍 ${name}</h3><p class="muted">${t('shop.hours') !== 'shop.hours' ? t('shop.hours') : _t('Openingsuren')}: ${o.onboard ? _t('tijdens de rit') : hoursText(type)} · ${open ? '<b style="color:var(--ok)">' + _t('open') + '</b>' : '<b style="color:var(--red)">' + _t('gesloten') + '</b>'} · ${_t('saldo')} € ${w.eur.toFixed(2)}</p>${items.map((it, i) => `<button class="answer" data-i="${i}" ${open ? '' : 'disabled'}>${_t(it.name)} · ${it.sym} ${it.price.toFixed(2)}</button>`).join('')}<button id="shX">${t('ui.close')}</button>`);
    document.querySelectorAll('.answer').forEach(b => b.onclick = () => { const r = buy(type, cc, +b.dataset.i, o.onboard ? 12 : hour, name); if (r.ok) { lifeBought(type, r.item.name, this); this.toast(t('shop.bought', { n: r.item.name }) + ` (${_t('saldo')} € ${r.balance.toFixed(2)})`, 'good'); this.closeModal(); } else this.toast(r.why === 'funds' ? _t('Onvoldoende saldo') : _t('Gesloten'), 'bad'); }); $('#shX').onclick = () => this.closeModal(); }
  question(q) { this.modal(`<h3>${q.q}</h3>${q.opts.map((o, i) => `<button class="answer" data-i="${i}">${o.text}</button>`).join('')}`); document.querySelectorAll('.answer').forEach(b => b.onclick = () => { this.closeModal(); q.done(q.opts[+b.dataset.i].ok); }); }
  ticketCheck(d) { const tk = d.ticket; this.modal(`<h3>🎫 ${t('cond.ticket')}</h3>${tk.none ? `<p>${t('cond.noTicket')}</p>` : `<div class="ticket"><b>${tk.from} → ${tk.to}</b><br>${_t('klasse {c}', { c: tk.cls })} · ${tk.date}</div>`}<p class="muted">${t('cond.sits', { c: tk.inFirst ? '1.' : '2.' })}</p>${['ok', 'upgrade', 'fine'].map(c => `<button class="answer" data-c="${c}">${t('cond.' + c)}</button>`).join('')}`); document.querySelectorAll('.answer').forEach(b => b.onclick = () => { this.closeModal(); d.done(b.dataset.c); }); }
  controlPlayer(d) { const g = this.g; const tr = d.train; const valid = d.tickets.find(k => k.valid && tr.run.stops.some(s => s.station === k.to)); const cst = g.infra?.stationById[tr.nextStop?.station] || g.infra?.stationById[tr.run.stops[0]?.station]; const say = (k) => '„' + joinText(stationText(k, cst)) + '“'; /* 9.4: conducteur spreekt de taal van de streek */ this.modal(`<h3>🎫 ${t('ctrl.title')}</h3><p>${say('ctrlAsk')}</p><button class="primary" id="cShow">${t('ctrl.show')}</button>`); $('#cShow').onclick = () => { this.closeModal(); if (valid) this.toast(say('ctrlOk'), 'good'); else { this.toast(t('ctrl.fine'), 'bad'); g.fines = (g.fines || 0) + 60; } }; }
  announceMenu(list) { this.modal(`<h3>🔊 ${t('cond.annTitle')}</h3>${list.map((a, i) => `<button class="answer" data-i="${i}">${a.de}</button>`).join('')}<button id="aX">${t('ui.close')}</button>`); document.querySelectorAll('.answer').forEach(b => b.onclick = () => { this.closeModal(); this.g.doAnnouncement(list[+b.dataset.i]); }); $('#aX').onclick = () => this.closeModal(); }
  board(stId) { const deps = this.g.boardDepartures(stId, 7200, 14), L = deps.live; this.modal(`<h3>${this.g.infra.stationById[stId].name} · ${_t('Vertrek')}${L ? ` <span class="pill live ${L.kind}">${L.kind === 'realtime' ? '● LIVE' : '○ ' + _t('GEPLAND')}</span>` : ''}</h3>${L ? `<p class="muted small">${L.kind === 'realtime' ? _t('Echte vertrektijden, vertragingen en perrons') : _t('Officiële geplande tijden (geen realtime)')} · ${L.attribution || L.source}${L.stale ? ' · ⚠ ' + _t('verouderd') : ''} · ${_t('de treinen in de 3D-wereld zijn gesimuleerd')}</p>` : ''}${deps.length ? '' : `<p class="muted" id="boardEmpty">${_t('Geen vertrekken in de komende twee uur (bijvoorbeeld \'s nachts).')}</p>`}<table class="board">${deps.map(d => `<tr><td>${fmtTime(d.time, false)}</td><td>${d.train}</td><td>${d.dest}</td><td>${d.track}</td><td class="bad">${d.delay > 60 ? '+' + Math.round(d.delay / 60) : ''} ${d.note}</td><td title="bezetting (iRail)">${d.occupancy ? ({ low: '👤', medium: '👤👤', high: '👤👤👤' })[d.occupancy] || '' : ''}</td></tr>`).join('')}</table><button id="bX">${t('ui.close')}</button>`, 'wide'); $('#bX').onclick = () => this.closeModal(); }
  // overstapmogelijkheden op het station waar de speler nu stilstaat (data/routes/connections.json)
  async transferOptions() {
    const g = this.g; if (!g || g.mode === 'dispatcher') return []; if (!this.conn) { try { this.conn = await (await fetch('data/routes/connections.json')).json(); } catch (e) { this.conn = { stations: {} }; } }
    const tr = g.playerTrain || g.passengerTrain; if (!tr || Math.abs(tr.phys?.v || 0) > 0.3) return []; const rid = g.route?.data?.id;
    const st = g.infra.stations.find(x => Math.abs(x.s - tr.sFront) < x.platLen / 2 + 120) ; if (!st) return [];
    // 9.0: ook vanuit en naar doorlopende reizen (reis:…): stations worden herkend op routestation-id of naam
    if (!this.jrn) { try { this.jrn = (await (await fetch('data/routes/journeys.json')).json()).journeys || []; } catch (e) { this.jrn = []; } }
    const nm = (x) => String(x || '').toLowerCase().replace(/hauptbahnhof/g, 'hbf').replace(/[^a-z0-9]/g, ''), here = nm(st.name);
    const out = []; for (const list of Object.values(this.conn.stations)) { if (!list.some(e => (e.route === rid && e.station === st.id) || (rid?.startsWith('reis:') && nm(e.name) === here))) continue;
      for (const e of list) { if (e.route === rid) continue; for (const d of e.dirs) out.push({ route: e.route, routeName: _t(e.routeName), station: e.station, name: e.name, dir: d, dest: d > 0 ? e.last : e.first }); } }
    for (const j of this.jrn) { if (j.id === rid || nm(j.start?.[0]?.name) !== here) continue; out.push({ route: j.id, routeName: j.name, station: j.start[0].id, name: j.start[0].name, dir: 1, dest: j.to, journey: true }); }
    return out;
  }
  async transferMenu() {
    const opts = await this.transferOptions(); if (!opts.length) return this.toast(t('xfer.none'), 'warn'); const g = this.g; g.paused = true;
    const m = this.modal(`<h3>🔁 ${t('xfer.title')}</h3><p>${t('xfer.info')}</p>${opts.map((o, i) => `<button class="answer" data-i="${i}">→ <b>${o.dest}</b> <small>${o.routeName}</small></button>`).join('')}<button id="xfX">${t('ui.close')}</button>`);
    document.querySelectorAll('.answer[data-i]').forEach(b => b.onclick = () => this.app.transfer(opts[+b.dataset.i])); $('#xfX').onclick = () => { this.closeModal(); g.paused = false; };
  }
  // 9.7.1 pauzemenu: snel opslaan + echte opslagstatus (teruggelezen en gecontroleerd), handmatige slots, hulp, menu
  cloudStatusHtml() { const c = this.app.cloud, tx = (k, nl) => { const v = t(k); return v === k ? nl : v; }; // 9.7.1: cloudstatus in het pauzemenu (alleen echte CloudSave-toestand)
    if (!c) return `<p class="saveStat" id="pCloud">💾 ${tx('pause.localOnly', 'Alleen lokaal opgeslagen (geen Cloud Save actief)')}</p>`;
    const i = c.info(), off = globalThis.__RW_ONLINE?.mode === 'offline' || i.state === 'offline';
    const [cls, msg] = i.state === 'conflict' ? ['bad', '⚠ ' + tx('pause.cloudConflict', 'Cloud: conflict – open ☁ om te kiezen')] : i.state === 'syncing' ? ['', '☁ ' + tx('pause.cloudSyncing', 'Cloud: synchroniseren…')] : i.state === 'error' ? ['bad', '✖ ' + tx('pause.cloudFailed', 'Cloud: synchronisatie mislukt') + (i.error ? ' (' + String(i.error).replace(/[<>&]/g, '') + ')' : '')] : off ? ['warn', '☁ ' + tx('pause.cloudOffline', 'Cloud: offline – wordt later geüpload')] : i.dirty ? ['warn', '☁ ' + tx('pause.cloudDirty', 'Cloud: lokale wijzigingen nog niet geüpload')] : i.syncedAt ? ['ok', '☁ ✔ ' + tx('pause.cloudOk', 'Cloud: gesynchroniseerd')] : ['', '☁ ' + tx('pause.cloudNever', 'Cloud: nog niet gesynchroniseerd')];
    return `<p class="saveStat ${cls}" id="pCloud">${msg}</p>`; }
  saveStatusHtml() { return this.localStatusHtml() + this.cloudStatusHtml(); }
  localStatusHtml() { const A = this.app, L = A.lastSave, ago = (ms) => { const s = Math.round(ms / 1000); return s < 60 ? s + ' s' : Math.round(s / 60) + ' min'; }, tx = (k, nl) => { const v = t(k); return v === k ? nl : v; };
    if (!L) { const u = A.unsaved?.(); return `<p class="saveStat ${u ? 'warn' : ''}" id="pStat">${u ? '⚠ ' + tx('pause.notSaved', 'Deze rit is nog niet opgeslagen.') : tx('pause.noSaveNeeded', 'Geen niet-opgeslagen voortgang.')}</p>`; }
    const slot = L.slot === 'auto' ? t('save.auto') : L.slot === 'quick' ? tx('save.quick', 'Snelle opslag') : t('save.slot') + ' ' + L.slot;
    if (!L.ok) return `<p class="saveStat bad" id="pStat">✖ ${tx('pause.saveFailed', 'Opslaan mislukt')} (${slot}${L.err ? ': ' + L.err : !L.verified ? ': ' + tx('pause.verifyFailed', 'controle na teruglezen mislukt') : ''}) – ${ago(Date.now() - L.at)} ${tx('pause.ago', 'geleden')}</p>`;
    return `<p class="saveStat ok" id="pStat">✔ ${tx('pause.savedOk', 'Opgeslagen en gecontroleerd')}: ${slot} · ${ago(Date.now() - L.at)} ${tx('pause.ago', 'geleden')} · ${tx('pause.gameTime', 'speltijd')} ${fmtTime(L.gameTime || 0, false)} · ${Math.max(1, Math.round(L.bytes / 1024))} KB${A.unsaved?.() ? ' · ⚠ ' + tx('pause.changedSince', 'sindsdien gewijzigd') : ''}</p>`; }
  pauseMenu() { const g = this.g; g.paused = true; const tx = (k, nl) => { const v = t(k); return v === k ? nl : v; }, canSave = g.mode !== 'dispatcher' && !g.cfg?.exam;
    this.modal(`<h3>⏸ ${t('pause.title')}</h3>${canSave ? this.saveStatusHtml() : ''}<div class="col"><button class="primary" id="pRes">${t('pause.resume')}</button>${canSave ? `<button id="pQuick">⚡ ${tx('pause.quickSave', 'Snel opslaan')} <small>F5</small></button><button id="pSave">${t('pause.save')}</button>` : ''}<button id="pHelp">${t('pause.help')}</button><button id="pMenu">${t('pause.menu')}</button></div>`);
    $('#pRes').onclick = () => { this.closeModal(); g.paused = false; }; if ($('#pSave')) $('#pSave').onclick = () => { this.saveMenu(); };
    if ($('#pQuick')) $('#pQuick').onclick = () => { const b = $('#pQuick'); b.disabled = true; this.app.saveTo('quick', true); $('#pStat').outerHTML = this.localStatusHtml(); if ($('#pCloud')) $('#pCloud').outerHTML = this.cloudStatusHtml(); b.disabled = false; };
    $('#pHelp').onclick = () => this.help(); $('#pMenu').onclick = () => this.confirmLeave(); }
  // 9.6.2: niet zomaar een niet-opgeslagen rit verlaten
  confirmLeave() { const unsaved = this.app.unsaved?.(); if (!unsaved) return this.app.leave(); this.modal(`<h3>⚠ ${t('leave.confirm')}</h3><div class="col"><button class="primary" id="lvSave">${t('leave.save')}</button><button id="lvGo">${t('leave.go')}</button><button id="lvBack">${t('leave.cancel')}</button></div>`);
    $('#lvSave').onclick = () => { this.app.saveTo('auto', true); this.app.leave(); }; $('#lvGo').onclick = () => this.app.leave(); $('#lvBack').onclick = () => this.pauseMenu(); }
  saveMenu() { this.modal(`<h3>💾 ${t('pause.save')}</h3>${['1', '2', '3'].map(s => `<button class="answer" data-s="${s}">${t('save.slot')} ${s}</button>`).join('')}`); document.querySelectorAll('.answer').forEach(b => b.onclick = () => { this.app.saveTo(b.dataset.s); this.closeModal(); this.g.paused = false; }); }
  help() { this.modal(`${(this.g?.mode || 'driver') === 'driver' ? controlsOverviewHtml() : ''}<h3>${t('help.title')}</h3><div class="help">${t('help.' + (this.g?.mode || 'driver'))}</div><button id="hX">${t('ui.close')}</button>`, 'wide'); $('#hX').onclick = () => { this.closeModal(); if (this.g) this.g.paused = false; }; }
  report(r, exam, passed) { const m = this.modal(`<h2>🏁 ${t('rep.title')}</h2><div class="stars">${'★'.repeat(r.stars)}${'☆'.repeat(3 - r.stars)}</div><div class="bars">${['punct', 'accuracy', 'safety', 'energy', 'comfort'].map(k => `<div><span>${t('rep.' + k)}</span><i style="width:${r[k]}%"></i><b>${r[k]}</b></div>`).join('')}</div><p><b>${t('rep.total')}: ${r.total}/100</b> · ${r.km.toFixed(1)} km · ${r.kwh.toFixed(0)} kWh · +${r.xp} XP · € ${r.pay}</p>${exam ? `<h3>${passed ? '✅ ' + t('career.examPassed') : '❌ ' + t('career.examFailed')}</h3>` : ''}<ul>${r.stops.map(s => `<li>${s.name}: ${s.delay > 0 ? '+' + fmtDur(s.delay) : t('rep.onTime')} · ${s.err.toFixed(1)} m</li>`).join('')}${r.events.map(e => `<li class="bad">${e.txt}</li>`).join('')}</ul><div class="row"><button class="primary" onclick="location.reload()">${t('pause.menu')}</button><button id="rKeep">${t('rep.keep')}</button></div>`, 'wide'); $('#rKeep').onclick = () => this.closeModal(); }
}

// seinbeeldnamen per land (intern rekent de simulatie met Ks-begrippen)
