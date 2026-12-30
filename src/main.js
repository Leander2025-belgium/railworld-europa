import { warmKey, canWarm, releaseForWarm, finishWarm } from './rendering/warmStart.js'; // 10.2 Instant Loading 2.0: warme start
import { effectiveCap, newCapState, resFloorFor } from './core/fpsCap.js'; // 10.2 Ultra Mobile + scherpe cabine
import { sceneGpuMB, memProfile, memProfileId, raisePressure, relaxPressure } from './core/memory.js';
import { autoQuality, newAQState } from './core/autoQuality.js';
import { recent, rideSummary } from './ui/recent.js';
import { TrafficControl } from './traffic/control100.js';
import { earn as earnWage } from './gameplay/economy.js';
import * as LIC from './platform/license.js';
import { installRailPhone } from './ui/railphone.js';
import { contractResult, applyContract } from './gameplay/contracts.js';
import { challengesScreen, randomRide, journeyPlanner, scenarioEditor, liveryEditor, scenarioResult } from './ui/p3.js';
import { ADAPT } from './core/settings.js';
import { MemoryGuard, memoryBudget, deviceInfo } from './core/perf98.js';
import { samples } from './audio/samples.js';
import { photo, photoKeys, mountPhotoBar, applyLive, composePhoto, pathAdd, dofParams } from './ui/photo.js';
import { compat } from './core/compat.js';
// Ingangspunt: laadt gegevens/vertalingen, toont het menu, start sessies en verbindt UI ↔ spel.
import { seamlessDue } from './gameplay/seamless.js';
import { freeSceneDiff } from './rendering/sceneFree.js';
import { Game, loadData, loadRoute, DEFAULT_ROUTE, registerThrough, preloadRoute, preloadedRoutes } from './gameplay/game.js';
import { serviceInfo } from './gameplay/serviceInfo.js';
import { installDriver } from './gameplay/driver.js';
import { installPassenger } from './gameplay/passenger.js';
import { installTrainPax } from './passengers/trainPax.js';
import { UI } from './ui/ui.js';
import { DispatcherUI } from './ui/dispatcher.js';
import { Input } from './core/input.js';
import { loadLang, applyI18n, t, _t, setI18nStats } from './core/i18n.js';
import { settings, gfx, saveSettings } from './core/settings.js';
import { hudLevelOf, nextLevel } from './ui/hudLayout.js';
import { VERSION } from './core/version.js';
import { migratePackCache } from './world/packs.js';
const tx = (k, nl) => { const v = t(k); return v === k ? nl : v; };
import { SaveStore } from './save/save.js';
import { audio } from './audio/audio.js';
import { bus } from './core/util.js';
import { afterDrive, mountDispatchEnd } from './ui/career4ui.js';
import { companyScreen } from './ui/companyui.js';
import { mpScreen } from './ui/mpui.js';
import { lifeTick, lifeTrip } from './ui/lifeui.js';
import { ecoActive, watchBattery } from './core/energy.js';
import { PERF } from './core/perfStats.js';
import { createWatchdog } from './core/watchdog.js';

const CAMS = { driver: ['cab', 'chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'free', 'photo'], passenger: ['fp', 'tp', 'chase', 'side', 'drone', 'trackside', 'platform', 'cinematic', 'free', 'photo'], conductor: ['fp', 'tp', 'chase', 'side', 'drone', 'trackside', 'cinematic', 'free', 'photo'], dispatcher: ['drone', 'free', 'trackside'] };
// 9.0 diagnose: laatste 50 fouten bijhouden (zichtbaar in het diagnosescherm)
export const ERRORS = []; const pushErr = (m) => { ERRORS.push({ t: new Date().toISOString().slice(11, 19), m: String(m).slice(0, 300) }); if (ERRORS.length > 50) ERRORS.shift(); };
addEventListener('error', e => pushErr(e.message + (e.filename ? ' @ ' + e.filename.split('/').pop() + ':' + e.lineno : ''))); export const WGPU_NOISE = { n: 0 }; window.__wgpuNoise = WGPU_NOISE;
addEventListener('unhandledrejection', e => { const m = String(e.reason?.message || e.reason); if (/Instance dropped in popErrorScope/.test(m)) { e.preventDefault(); WGPU_NOISE.n++; return; } pushErr('Promise: ' + m); }); // 9.0: three.js (WebGPU) vangt een afgebroken foutbereik niet af; onschadelijk, wel geteld
{ const ce = console.error.bind(console); console.error = (...a) => { pushErr(a.map(x => x?.message || x).join(' ')); ce(...a); }; }
// 10.1: tijdelijke laadfouten (netwerk, 5xx) bij het opstarten tot 3 keer opnieuw proberen (na 1 s en 3 s)
async function withRetry(fn, onTry) {
  let last; for (let i = 0; i < 3; i++) { try { if (i) onTry?.(i); return await fn(); } catch (e) { last = e; console.warn('laden mislukt, poging ' + (i + 1) + '/3:', e?.message || e); if (i < 2) await new Promise((r) => setTimeout(r, i ? 3000 : 1000)); } }
  throw last;
}
class App {
  // 10.1 Startup Engine: init meldt elke stap aan het opstartscript in index.html (window.RWBoot: laadscherm, foutmelding,
  // automatisch opnieuw proberen, diagnose). Een fout in een stap wordt zichtbaar gemeld in plaats van een stil, dood menu.
  async init() {
    const BOOT = globalThis.RWBoot || null; this._stage = 'lang';
    try { await this._init(BOOT); } catch (e) { console.error('opstarten mislukt (' + this._stage + ')', e); if (BOOT?.fail) BOOT.fail(this._stage, e); return; }
    if (this._reloading) return; // cloudstand binnengehaald: de pagina herlaadt, laadscherm blijft staan
    BOOT?.menuReady?.();
    migratePackCache().then((n) => { if (n) console.info('wereldpakketten overgezet naar de nieuwe cache:', n); }).catch((e) => console.warn('cache-overzetting', e?.message || e));
  }
  actionError(id, e) { console.error('knop ' + id, e); try { this.ui?.toast?.(_t('Deze actie lukte niet:') + ' ' + (e?.message || e), 'bad'); } catch (x) { /* geen UI */ } }
  async _init(BOOT) {
    BOOT?.step?.('lang'); try { await loadLang(settings.lang); } catch (e) { console.warn('taal laden mislukt, Nederlandse teksten blijven staan', e); } applyI18n();
    this._stage = 'data'; BOOT?.step?.('data');
    this.saves = new SaveStore(); this.data = await withRetry(() => loadData(), (n) => BOOT?.step?.('data', n / 3)); { const R = (this.data.allIndex || this.data.index).filter(r => !r.journey); setI18nStats({ routes: R.length, km: Math.round(R.reduce((a, r) => a + (r.km || 0), 0) / 100) * 100, trains: this.data.trains.trains.length, countries: new Set(R.flatMap(r => r.countries || [r.country]).filter(Boolean)).size }); applyI18n(); } /* RC2: menu-aantallen uit de gegevens */ this.ui = new UI(this); installRailPhone(this.ui); this.input = new Input(document.getElementById('gl'));
    this.freeMode = false;
    this._stage = 'menu'; BOOT?.step?.('menu');
    // 10.1: elke knopactie vangt haar eigen fouten op (melding i.p.v. een knop die niets lijkt te doen); ontbrekende knop = waarschuwing
    const on = (id, f) => { const b = document.getElementById(id); if (!b) { console.warn('menuknop ontbreekt:', id); return; }
      b.onclick = (ev) => { try { const r = f(ev); if (r && typeof r.catch === 'function') r.catch((e) => this.actionError(id, e)); } catch (e) { this.actionError(id, e); } }; };
    on('btnContinue', () => this.loadSave(this.saves.latest().id)); on('btnNew', () => this.ui.newRide()); on('btnFree', () => { this.freeMode = true; this.ui.newRide('passenger'); });
    on('btnDriver', () => this.ui.newRide('driver')); on('btnPassenger', () => this.ui.newRide('passenger')); on('btnConductor', () => this.ui.newRide('conductor')); on('btnDispatcher', () => this.ui.newRide('dispatcher'));
    on('btnCareer', () => this.ui.career()); on('btnCompany', () => companyScreen(this.ui)); on('btnMp', () => mpScreen(this.ui)); on('btnCollection', () => this.ui.collection()); on('btnMap', () => this.ui.worldMap()); on('btnSettings', () => this.ui.settingsScreen()); on('btnPacks', () => this.ui.packsScreen()); on('btnDiag', () => import('./ui/diagnostics.js').then(m => m.diagnosticsScreen(this.ui))); on('btnBenchMenu', () => this.ui.benchChoice()); // 10.2: benchmark zonder F8 // 9.0 // 9.0
    on('btnChallenges', () => challengesScreen(this.ui)); on('btnRandom', () => randomRide(this)); on('btnPlanner', () => journeyPlanner(this.ui)); on('btnScenEd', () => scenarioEditor(this.ui)); on('btnLivEd', () => liveryEditor(this.ui)); // 7.2 (P3)
    on('btnTutorial', () => this.start({ route: DEFAULT_ROUTE, mode: 'driver', trainId: 'br430', dir: 1, from: 'celle', to: 'isernhagen', time: 10 * 3600 + 600, season: 'spring', weather: 'clear', dynamicWeather: false, difficulty: 'advanced', traffic: true, events: false, tutorial: true }));
    document.querySelectorAll('[data-back]').forEach(b => b.onclick = () => this.ui.menu());
    this.ui.menu();
    // 9.4 account + Cloud Save (alleen online). 10.1: vóór 'menu klaar' (max. 10 s), zodat het eenmalige herladen na het binnenhalen
    // van een nieuwere cloudstand gebeurt terwijl het laadscherm nog staat, en niet net nadat de speler het menu ziet en wil klikken
    if (globalThis.__RW_ONLINE?.user) { this._stage = 'cloud'; BOOT?.step?.('cloud');
      try { await Promise.race([import('./ui/cloudUI.js').then((m) => m.installCloud(this)), new Promise((r) => setTimeout(r, 10000))]); } catch (e) { console.warn('cloud', e); } }
    bus.on('ui:ticket', d => this.ui.ticketMachine(d.station)); bus.on('ui:board', d => this.ui.board(d.station)); bus.on('ui:shop', d => this.ui.shop(d.name, d)); bus.on('ui:question', q => this.ui.question(q)); bus.on('ui:ticketCheck', d => this.ui.ticketCheck(d)); bus.on('ui:controlPlayer', d => this.ui.controlPlayer(d)); bus.on('ui:announce', l => this.ui.announceMenu(l)); bus.on('ui:info', d => this.ui.board(d.station.id));
    bus.on('autosave', () => this.saveTo('auto', true)); bus.on('through:handover', () => this.handover()); bus.on('drive:finished', d => this.finishDrive(d)); bus.on('journey:done', d => { const g = this.game, f = g?.infra?.stationById?.[g?.cfg?.from]; lifeTrip(this, { role: 'passenger', title: (f?.name || '') + ' → ' + (d.st?.name || ''), km: f && d.st?.s != null ? Math.abs(d.st.s - f.s) / 1000 : 0, countries: (this.data.index || []).find(r => r.id === this.data.routeId)?.countries || [] }); }); bus.on('journey:done', d => this.ui.toast(t('msg.arrivedDest', { st: d.st.name }), 'good'));
    bus.on('disruption', ({ e, what }) => { if (what === 'start') this.ui.toast('⚠ ' + t('ev.' + (e.reason || e.kind)) + (e.train ? ' · ' + String(e.train).replace(/-\d+$/, '') : '') + (e.v ? ' · ' + e.v + ' km/h' : ''), 'info'); });
    bus.on('control', (d) => { if (d.feederPlayer || d.kind === 'shortTurnDelay' && this.game?.passengerTrain?.id === d.train) this.ui.toast('🚦 ' + TrafficControl.text(d), 'info'); }); // 10.0 verkeersleiding
    addEventListener('pointerdown', () => audio.resume(), { once: false });
    window.__app = this; window.__svc = serviceInfo; window.__preloaded = preloadedRoutes; window.__audio = audio; window.__errors = ERRORS; watchBattery();
  }
  async selectRoute(id) { this.data = await loadRoute(id); return this.data; }
  async start(cfg) {
    if (cfg.through) registerThrough(this.data, cfg.through); // 9.7.1: delen van een doorgaande dienst (ook na laden van een save)
    audio.init(); audio.resume(); try { const ri = rideSummary(cfg.route ? cfg : { ...cfg, route: this.data?.routeId }, this.data); this.ui.rideInfo = { ...ri, key: JSON.stringify(ri) }; } catch (e) { this.ui.rideInfo = null; } this.ui.loading(0, cfg.handoverText || t('load.start'));
    if (!cfg.trainId && cfg.mode !== 'dispatcher' && this.data) { const D = this.data, RI = (D.index || []).find(r => r.id === (cfg.route || D.routeId)) || {}; const all = D.trains?.trains || [], def = all.find(x => x.id === RI.defaultTrain); const okT = (x) => x && LIC.can('train:' + x.id) && compat(x, RI, { sandbox: !!settings.sandbox || !!cfg.sandbox }).ok; cfg = { ...cfg, trainId: okT(def) ? def.id : (all.find(okT)?.id || RI.defaultTrain || all[0]?.id) }; } // zonder keuze: standaardtrein van de route, anders de eerste toegelaten trein
    if (cfg.trainId && cfg.mode !== 'passenger' && cfg.mode !== 'dispatcher' && this.data) { const D = this.data, RI = (D.index || []).find(r => r.id === (cfg.route || D.routeId)), tr = D.trains?.trains?.find(x => x.id === cfg.trainId); if (RI && tr) { const c = compat(tr, RI, { sandbox: !!settings.sandbox || !!cfg.sandbox }); if (!c.ok) { this.ui.toast(t('compat.blocked') + ': ' + c.problems.filter(p => p.hard).map(p => t('compat.' + p.key, { m: (p.missing || p.needs || p.countries || []).join('/'), c: p.country || '' })).join(' · '), 'bad'); this.ui.menu(); return; } } }
    if (this.ui.showroom) this.ui.showroom.on = false;
    let warmR = null, warmLater = null; const wKey = warmKey(settings, gfx(), !!globalThis.RWBoot?.safe);
    { const prev = this.game; if (prev && !prev._disposed && prev !== this._bg?.game) { /* RC2: rit die nog liep (bv. job starten vanuit de RailPhone) eerst opruimen; anders bleef de hele oude wereld in het geheugen */
      // 10.2 Instant Loading 2.0: warme start – zelfde renderer (shaders blijven gecompileerd), oude geometrie/texturen meteen vrij
      if (canWarm(prev, wKey, settings) && prev.r.canvas === document.getElementById('gl')) { try { prev.dispose(); warmLater = releaseForWarm(prev.scene); prev.r.disposeOwn?.(); warmR = prev.r; } catch (e) { console.warn('warme start niet mogelijk', e?.message); warmR = null; } }
      if (!warmR) try { prev.dispose(); prev.r?.renderer?.dispose?.()?.catch?.(e => console.warn("renderer-dispose:", e?.message)); } catch (e) { /* al gestopt */ } } }
    const g = this.game = new Game(document.getElementById('gl'), this.input); window.__game = g; g._warmKey = wKey; if (warmR) { g.sharedR = warmR; g.warmStart = true; }
    g.installMode = (gg) => { installTrainPax(gg); /* 9.7 */ if (cfg.mode === 'driver') installDriver(gg); else if (cfg.mode !== 'dispatcher') installPassenger(gg); };
    // 9.4 Asset Streaming 2.0 (alleen online): eerst de bestanden voor deze route + trein, met voortgang; mislukt het, dan laadt de game ze gewoon zelf
    if (globalThis.__RW_ONLINE?.mode === 'online' && cfg.mode !== 'dispatcher') { try { const PM = this.ui.packs || (this.ui.packs = new (await import('./world/packs.js')).PackManager());
      const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 120000);
      const r = await PM.prefetch(cfg.route || this.data?.routeId, cfg.trainId, (p) => this.ui.loading(0.02 + 0.2 * p.done / Math.max(1, p.total), `Assets ${p.done}/${p.total} · ${(p.bytes / 1e6).toFixed(1)} / ${(p.totalBytes / 1e6).toFixed(1)} MB`), { signal: ac.signal });
      clearTimeout(to); if (r?.errors?.length) console.warn('prefetch', r.errors.slice(0, 3)); } catch (e) { console.warn('prefetch', e.message); } }
    try { await g.start(cfg, (p, txt) => this.ui.loading(p, txt)); if (warmLater) { const n = finishWarm(warmLater, g.scene); (window.__loadTimeline || []).push({ k: 'warmFreed', ms: 0, parts: { early: warmLater.freed, late: n } }); warmLater = null; } } catch (e) { if (warmLater) { finishWarm(warmLater, null); warmLater = null; } console.error(e); this.ui.rideInfo = null; this.ui.toast(_t('Fout bij starten: ') + e.message + (/WebGL|WebGPU|context/i.test(e.message || '') ? ' · ' + _t('Probeer de noodmodus (Diagnose → Noodmodus of ?safe).') : ''), 'bad'); this.ui.menu(); return; }
    this.ui.rideInfo = null; this.savedAt = performance.now(); if (!cfg.exam && !cfg.carry) recent.add({ ...cfg, through: undefined, route: cfg.route || this.data?.routeId }); // 9.6.2: recente ritten
    if (cfg.mode === 'dispatcher') { this.ui.disp = new DispatcherUI(g, document.getElementById('dispatch')); this.ui.disp.view = { s0: g.dispFocus - 20000, s1: g.dispFocus + 20000 }; for (const st of g.infra.stations) g.traffic.manual.delete(st.id); this.ui.disp.startStats(); mountDispatchEnd(this, g); }
    if (cfg.tutorial) this.tutorial(g);
    this.ui.hudStart(g); this.loop(); if (!cfg.carry) this.ui.toast(t('msg.start.' + cfg.mode, { train: g.playerTrain?.id || '', st: g.startStation?.name || '' }), 'info');
    this.throughStarted(g, cfg);
  }
  // 9.7.1 Continuous Journey 2.0: melding vóór vertrek (eindbestemming, speelbaar einde, kopmaken) en volgend deel vooraf laden
  throughStarted(g, cfg) {
    const T = g.through; if (!T?.plan) return; const P = T.plan, L = P.legs, nx = L[T.legIdx + 1], run = g.playerRun;
    if (cfg.carry) { const leg = L[T.legIdx]; if (leg.reverseAtStart) this.ui.toast('↩ ' + t('thr.cabChange', { st: g.startStation?.name || '' }), 'info'); }
    else if (!P.reachable) this.ui.toast('⚠ ' + t('thr.unreach', { dest: P.finalDest, why: P.reason || '', end: P.playableEnd || '' }), 'warn');
    else if (L.length > 1) this.ui.toast('🚆 ' + t('thr.plan', { train: run?.id || '', dest: P.finalDest, n: L.length, end: P.playableEnd || '', rev: (P.reversals || []).map(r => t('thr.rev', { st: L.find(x => x.from === r.station)?.startName || r.station })).join('') }), 'info');
    if (nx) { try { preloadRoute(nx.id); } catch (e) { console.warn('preload', e.message); } }
  }
  // overgang naar het volgende deel tijdens de halte: zelfde trein, treinnummer, bestemming, fysica, energie, reizigers en rapport
  // configuratie + overdrachtstoestand voor het volgende deel (actuele toestand van de rijdende trein)
  nextLegCfg(old, T, next) {
    const p = old.playerTrain, inf = old.infra; const nm = (id) => id ? inf.stationById[id]?.name || null : null;
    const carry = { phys: p.phys.snapshot(), boiler: p.boiler?.snapshot?.() || null, comfortPenalty: p.phys.comfortPenalty || 0, odometer: p.odometer || 0, delay: Math.max(0, p.delay || 0), report: old.report?.snapshot?.() || null,
      pax: (p.pax || []).map(q => ({ ...q, dName: q.dName ?? nm(q.d), xName: q.xName ?? nm(q.x) })), cabChange: !!next.reverseAtStart, at: p.run.stops[p.run.stops.length - 1]?.name || '', legFrom: T.legIdx };
    const through = { ...T, legIdx: T.legIdx + 1 }; const wx = old.weather.snapshot();
    const cfg = { ...old.cfg, route: next.id, from: next.from, to: next.to, dir: next.dir, time: Math.round(old.time), weather: old.cfg.weather === 'live' ? 'live' : wx.type, season: wx.season, dynamicWeather: wx.dynamic, dayOfYear: old.day,
      restore: undefined, tutorial: false, through, carry, prepTime: next.reverseAtStart ? 300 : 90, trainId: old.cfg.trainId, handoverText: t('thr.loading', { name: next.endName || next.id }) };
    return { cfg, carry, through, msg: t('thr.handover', { st: carry.at, train: p.run.id, dest: T.plan.finalDest, next: next.endName || '' }) };
  }
  // 10.0 Seamless World Engine: het volgende deel wordt tijdens de rit op een verborgen tweede canvas opgebouwd (zelfde trein,
  // dienst en instellingen). Bij de overgang wordt de actuele toestand (fysica, energie, reizigers, vertraging, rapport, tijd, weer)
  // overgedragen en het canvas gewisseld: geen laadscherm, geen terugkeer naar het menu. Lukt het voorbereiden niet, dan valt de
  // overgang terug op de gewone (laadscherm-)route. Instelling settings.seamless === false schakelt het uit.
  seamlessTick(g, dt) {
    this._seT = (this._seT || 0) + dt; if (this._seT < 1) return; this._seT = 0;
    const T = g?.through, next = T?.plan?.legs?.[T.legIdx + 1]; if (!next || this._bg || this._handing || settings.seamless === false || g.mode !== 'driver') return;
    const p = g.playerTrain, last = p?.run?.stops?.[p.run.stops.length - 1]; if (!last) return;
    if (seamlessDue(last.arr, g.time, p.delay)) this.prepareNext(g, T, next);
  }
  prepareNext(old, T, next) {
    if (this._bg && this._bg.legIdx === T.legIdx && this._bg.state !== 'failed') return this._bg; this.dropBg(); this._bg = null; // nooit twee achtergrondwerelden
    const bg = this._bg = { legIdx: T.legIdx, state: 'building', p: 0, t0: performance.now() };
    try {
      const { cfg, through } = this.nextLegCfg(old, T, next); bg.cfg = cfg; registerThrough(this.data, through);
      const c1 = document.getElementById('gl'); let c2 = c1; bg.shared = settings.seamlessShared !== false && !!old.r?.renderer; // 10.0 Seamless 2.0: zelfde renderer + canvas
      if (!bg.shared) { c2 = document.createElement('canvas'); c2.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;display:block;visibility:hidden;pointer-events:none'; c1.parentNode.insertBefore(c2, c1); bg.canvas = c2; }
      const ng = bg.game = new Game(c2, this.input); ng.background = true; if (bg.shared) ng.sharedR = old.r;
      ng.installMode = (gg) => { installTrainPax(gg); if (cfg.mode === 'driver') installDriver(gg); else if (cfg.mode !== 'dispatcher') installPassenger(gg); };
      bg.promise = ng.start(cfg, (q) => { bg.p = q; }).then(async () => { ng.running = false; ng.background = false;
        if (bg.shared && settings.seamlessPrewarm !== false) { const t = performance.now(); try { await ng.r.prewarm?.(); } catch (e) { console.warn('seamless prewarm', e); } bg.prewarmMs = Math.round(performance.now() - t); } // shaders/texturen al vóór de wissel naar de GPU
        bg.state = 'ready'; bg.ms = Math.round(performance.now() - bg.t0); })
        .catch((e) => { console.warn('seamless', e); bg.state = 'failed'; this.dropBg(); });
    } catch (e) { console.warn('seamless', e); bg.state = 'failed'; this.dropBg(); }
  }
  dropBg() { const bg = this._bg; if (!bg) return; try { bg.game?.dispose(this.game?.scene); if (bg.shared) { if (bg.game?.scene) freeSceneDiff(bg.game.scene, this.game?.scene); bg.game?.r?.disposeOwn?.(); } else bg.game?.r?.renderer?.dispose?.()?.catch?.(e => console.warn("renderer-dispose:", e?.message)); } catch (e) { /* al vrij */ } bg.canvas?.remove(); this._bg = bg.state === 'failed' ? { ...bg, game: null, canvas: null } : null; }
  async handover() {
    const old = this.game, T = old?.through; if (!old || !T || this._handing) return; const next = T.plan.legs[T.legIdx + 1]; if (!next) return;
    this._handing = true;
    try {
      const bg = this._bg;
      if (bg && bg.legIdx === T.legIdx && bg.game && bg.state !== 'failed') { // 10.0 naadloos
        if (bg.state === 'building') { this.ui.toast('⏳ ' + t('thr.loading', { name: next.endName || next.id }), 'info'); await bg.promise; }
        if (bg.state === 'ready') { this.swapToBg(old, T, next, bg); return; }
      }
      this.dropBg(); this._bg = null;
      const { cfg, msg } = this.nextLegCfg(old, T, next); registerThrough(this.data, cfg.through);
      old.dispose(); try { old.r?.renderer?.dispose?.()?.catch?.(e => console.warn("renderer-dispose:", e?.message)); } catch (e) { /* al vrijgegeven */ } this.ui.closeModal?.();
      await this.start(cfg); this.ui.toast('🚆 ' + msg, 'info');
    } finally { this._handing = false; }
  }
  swapToBg(old, T, next, bg) {
    const ng = bg.game, { carry, msg } = this.nextLegCfg(old, T, next), wx = old.weather.snapshot();
    ng.applyCarry(carry); { const dd = Math.round(carry.delay - (bg.cfg.carry?.delay || 0)), run = ng.playerTrain?.run; if (dd && run) for (const x of run.stops) { if (x.arr != null) x.arr -= dd; if (x.dep != null && x !== run.stops[0]) x.dep -= dd; } } // vertraging gewijzigd sinds het voorbereiden
    { let d = Math.min(1800, old.time - ng.traffic.time); while (d > 0) { const h = Math.min(1, d); ng.traffic.step(h); d -= h; } ng.time = ng.traffic.time; } /* speeltijd loopt niet terug (verkeer mee vooruit) */
    if (ng.playerTrain) ng.playerTrain.delay = carry.delay; if (ng.weather.type !== wx.type) ng.weather.set(wx.type, true); Object.assign(ng.weather, { wet: wx.wet, snowCover: wx.snowCover, rime: wx.rime, film: wx.film }); ng.cfg.carry = carry;
    const c1 = document.getElementById('gl'); old.dispose(ng.scene);
    if (bg.shared) { const t0 = performance.now(); let freed = 0; try { freed = freeSceneDiff(old.scene, ng.scene); old.r?.disposeOwn?.(); } catch (e) { console.warn('seamless free', e); } ng.r.shared = false; /* nu de enige gebruiker */ this.seamlessFree = { freed, ms: Math.round(performance.now() - t0) }; }
    else { try { old.r?.renderer?.dispose?.()?.catch?.(e => console.warn("renderer-dispose:", e?.message)); } catch (e) { /* al vrijgegeven */ } bg.canvas.id = 'gl'; bg.canvas.style.cssText = ''; c1.remove(); this.input.attach(bg.canvas); }
    ng.r.resize?.();
    this.game = ng; window.__game = ng; ng.running = true; this._bg = null; this.seamless = { swaps: (this.seamless?.swaps || 0) + 1, lastMs: bg.ms, at: carry.at, shared: !!bg.shared, prewarmMs: bg.prewarmMs ?? null };
    this.ui.closeModal?.(); this.savedAt = performance.now(); this.ui.hudStart(ng); this.throughStarted(ng, ng.cfg); this.ui.toast('🚆 ' + msg, 'info');
  }
  // 5.0 doorreizen: aansluitende route laden vanaf het huidige station, zonder hoofdmenu (wereld wordt opnieuw opgebouwd)
  async transfer(opt) {
    const old = this.game; if (!old) return; const cfg = { ...old.cfg, route: opt.route, from: opt.station, dir: opt.dir, time: Math.round(old.time + 240), restore: undefined, tutorial: false, trainId: opt.trainId };
    if (cfg.mode === 'driver' && !cfg.trainId) delete cfg.trainId; // standaardtrein van de nieuwe route (met compatibiliteitscontrole)
    old.dispose(); try { old.r?.renderer?.dispose?.()?.catch?.(e => console.warn("renderer-dispose:", e?.message)); } catch (e) { } this.ui.closeModal?.(); this.journey = [...(this.journey || [old.route?.data?.id]), opt.route];
    await this.start(cfg); this.ui.toast(t('xfer.done', { st: opt.name, route: opt.routeName }), 'info');
  }
  // 10.2 Freeze Prevention: waakhond (core/watchdog.js). Elke seconde: kwam er nog een beeld terwijl de rit zichtbaar loopt?
  // Bij een blokkade wordt de lus opnieuw gestart; blijft het hangen (3× binnen 60 s) of stapelen fouten zich op, dan wordt de rit
  // veilig opnieuw opgebouwd vanuit een momentopname (recoverRide). Haperingen worden met de laatste actie gelogd (diagnose).
  get wd() { return this._wd || (this._wd = createWatchdog()); }
  startWatchdog() {
    if (this._wdTimer) return; const W = this.wd; window.__rwWatchdog = W;
    // laatste speleracties (de waakhond koppelt een hapering aan wat er net gebeurde)
    const act = (l) => { const t = performance.now(); W.action(l, t); PERF.action(l, t); }; // 10.2: waakhond + wisseltijden (Performance Control Center)
    bus.on('cam', () => act('cam:' + (this.game?.camMode || '?')));
    addEventListener('resize', () => act('resize')); document.addEventListener('visibilitychange', () => act(document.hidden ? 'hidden' : 'visible'));
    addEventListener('online', () => act('online')); addEventListener('offline', () => act('offline'));
    { const ph = document.getElementById('phone'); if (ph && globalThis.MutationObserver) new MutationObserver(() => act(ph.hidden ? 'phone:close' : 'phone:open')).observe(ph, { attributes: true, attributeFilter: ['hidden'] }); }
    this._wdTimer = setInterval(() => { const g = this.game; const active = !!(g && g.running && !g.paused && !document.hidden && !this._recovering);
      const r = W.check(performance.now(), active); if (!r) return; console.warn('waakhond:', r, W.log.at(-1));
      if (r === 'stall') { this._looping = false; this._loopGen = (this._loopGen || 0) + 1; this.loop(); }
      else if (r === 'recover') this.recoverRide('watchdog-stall'); }, 1000);
  }
  onFrameError(e) { const r = this.wd.error(performance.now(), e); if (r === 'errorStorm' && this.game) { if (ADAPT.level < 3) { ADAPT.level++; this.game.adaptLevel = ADAPT.level; try { this.game.r.applyProfile(); } catch (x) { /* */ } } this.ui.toast(_t('Herhaalde fouten in de weergave – grafische kwaliteit tijdelijk verlaagd.'), 'warn'); } else if (r === 'recover') this.recoverRide('watchdog-errors'); }
  // 10.2: de lopende rit opnieuw opbouwen vanuit een momentopname in het geheugen (zelfde gegevens als opslaan: tijd, trein, fysica,
  // reizigers, dienst, weer), op een nieuwe canvas en zo nodig met WebGL2. Gebruikt bij GPU-verlies of een blijvende blokkade.
  recoverRide(why) {
    const g = this.game; if (!g || this._recovering) return false; let d = null; try { d = g.serialize(); } catch (e) { console.error('momentopname mislukt', e); }
    this.wd.event(performance.now(), 'recoverRide', { why, ok: !!d }); window.__rwRecover = { why, at: Math.round(performance.now()), ok: !!d, n: (window.__rwRecover?.n || 0) + 1 };
    if (!d) { this.ui.toast(_t('De weergave kon niet hersteld worden. Sla je rit op en start opnieuw.'), 'bad'); return false; }
    this._recovering = true; this.ui.toast(_t('Weergave wordt hersteld – je rit gaat verder.'), 'warn');
    const cfg = { ...d.cfg, time: d.time, season: d.weather?.season, weather: d.weather?.type, dynamicWeather: d.weather?.dynamic, restore: d, recovered: why }; if (d.playerTrain?.run && cfg.mode !== 'passenger') cfg.from = d.playerTrain.run.stops[0]?.station || cfg.from;
    try { g.running = false; } catch (e) { /* */ }
    Promise.resolve().then(() => this.start(cfg)).catch((e) => { console.error('herstel mislukt', e); this.ui.toast(_t('De weergave kon niet hersteld worden. Sla je rit op en start opnieuw.'), 'bad'); }).finally(() => { this._recovering = false; window.__rwRecover.done = Math.round(performance.now()); });
    return true;
  }
  // GPU-verlies: WebGPU → meteen herstellen (volgende renderer = WebGL2). WebGL → wachten tot de browser de context teruggeeft
  // (dan pas kan een nieuwe context gemaakt worden) en de rit herbouwen; komt hij niet binnen 6 s terug, toch herbouwen.
  // Een herstel 'ter plaatse' is onvolledig (zie renderer.js), dus altijd herbouwen vanuit de momentopname.
  installGpuLoss() {
    if (this._gpuLoss) return; this._gpuLoss = true;
    addEventListener('rw:gpu-lost', (e) => { const k = e.detail?.kind; this.wd.event(performance.now(), 'gpuLost', { k, reason: e.detail?.reason });
      if (k === 'webgpu') { this.recoverRide('webgpu-device-lost'); return; }
      this.ui.toast(_t('Grafische context verloren – herstellen…'), 'warn'); clearTimeout(this._ctxT); const g0 = this.game;
      this._ctxT = setTimeout(() => { if (this.game === g0) this.recoverRide('webgl-context-timeout'); }, 6000); });
    addEventListener('rw:gpu-restored', (e) => { clearTimeout(this._ctxT); this.wd.event(performance.now(), 'gpuRestored', { ms: e.detail?.ms }); this.recoverRide('webgl-context-restored'); });
  }
  loop() {
    this.startWatchdog(); this.installGpuLoss();
    if (this._looping) return; this._looping = true; let last = performance.now(); // één lus; leest altijd het actuele spel (nodig voor overstappen)
    const gen = this._loopGen || 0; const f = (now) => { if (gen !== (this._loopGen || 0)) return; /* 10.2: herstarte lus vervangt de oude (nooit twee lussen) */ requestAnimationFrame(f); const g = this.game; if (!g || !g.running || document.hidden) { last = now; return; } /* 9.0: verborgen tabblad: niets renderen of simuleren */ const cap = g.paused || document.hidden ? 10 : (settings.fpsLimit || effectiveCap(this._fc ||= newCapState(), this._lastIv || 0, gfx().fpsCap, gfx().fps30Fallback)); /* 10.2 Ultra Mobile: 60 of stabiele 30 */ /* 8.0: pauze/achtergrond: max. 10 FPS */ const eco = !g.paused && ecoActive(); const capE = eco ? Math.min(cap || 30, 30) : cap; /* 9.0 energiebesparing: max. 30 FPS */ if (capE && now - last < 1000 / capE - 1.5) return; const ivMs = now - last; const dt = Math.min(0.1, ivMs / 1000); last = now; this._lastIv = dt; /* FPS-limiet: handmatig of uit het profiel */ this.dynRes(g, dt, capE); this.memTick(g, dt); this.seamlessTick(g, dt); if (eco && (g.r.resScale || 1) > 0.85) g.r.setResScale?.(0.85); this.input.pollPad(); this.keys(g); const c0 = performance.now(); try { g.frame(dt); } catch (e) { console.error(e); this.onFrameError(e); } const fms = performance.now() - c0; g.cpuMs = (g.cpuMs || 0) * 0.9 + fms * 0.1; this.wd.beat(performance.now(), fms); /* 10.2: waakhond */ PERF.frame(ivMs, fms); /* 10.2 Performance Control Center */ this.ui.hudFrame(dt); this.ui.frameStats(dt); this.onFrame?.(dt); this.input.endFrame(); };
    requestAnimationFrame(f);
  }
  // 7.0: dynamische resolutie op basis van gemeten frametijden (geen temperatuur: die is in de browser niet betrouwbaar leesbaar)
  dynRes(g, dt, cap) { // 7.0 resolutie + 8.0 kwaliteitstrappen met hysterese; 10.1: logica in core/autoQuality.js (getest)
    const D = this._dr || (this._dr = newAQState()); const r = g.r;
    const L = autoQuality(D, dt, cap, { res: () => r?.resScale || 1, setRes: r?.setResScale ? (f) => r.setResScale(f) : null, level: ADAPT.level, dynRes: settings.dynRes, adaptive: settings.adaptive, minRes: resFloorFor(settings.profile, g.camMode, gfx().resFloor) }); /* 10.2: Mobile HD houdt minstens 80 % resolutie; cabine op mobiel 90 % */
    { const fl = resFloorFor(settings.profile, g.camMode, gfx().resFloor); if (settings.dynRes !== false && r?.setResScale && (r.resScale || 1) < fl - 1e-6) r.setResScale(fl); } /* 10.2: bij het instappen in de cabine meteen terug naar de ondergrens */
    if (L !== ADAPT.level) { ADAPT.level = L; g.adaptLevel = L; g.r.applyProfile(); }
  }
  // 9.8 Performance 4.0: geheugenbeheer – bij overschrijding van het budget eerst ongebruikte opnames vrijgeven, dan één kwaliteitstrap omlaag
  // RC2: de geheugenbewaking wordt eenmalig aangemaakt in een eigen methode zonder de rit (g) in scope. Eerder ontstond onPressure in
  // memTick(g); V8 deelt de closure-context met de stats-callback, waardoor de eerste rit nooit vrijkwam (+~300 MB per nieuwe rit zonder herladen).
  memInit() { const info = deviceInfo(); const B = memoryBudget(info, performance.memory?.jsHeapSizeLimit || null); B.heapMB = Math.min(B.heapMB, memProfile().heapMB); B.gpuMB = memProfile().gpuMB; /* RC2: budget volgt ook het geheugenprofiel; 10.2: GPU-schatting */
      this.mem = new MemoryGuard({ budget: B, onPressure: (step, over) => {
      if (over.includes('heap') || over.includes('gpu')) raisePressure(over.join(',')); /* RC2: steden vroeger laten slapen */
      if (step === 'evict') samples.ensure(new Set(audio.needed || []), Date.now() / 1000, 20);
      else if (ADAPT.level < 3 && this.game) { ADAPT.level++; this.game.adaptLevel = ADAPT.level; this.game.r.applyProfile(); }
      console.info('[geheugen]', step, over.join(','), this.mem.last); } }); window.__mem = this.mem; }
  memTick(g, dt) {
    if (!this.mem) this.memInit();
    relaxPressure(dt); if (this.mem.budget && this._memPid !== memProfileId()) { this._memPid = memProfileId(); this.mem.budget.heapMB = Math.min(memoryBudget(deviceInfo(), performance.memory?.jsHeapSizeLimit || null).heapMB, memProfile().heapMB); this.mem.budget.gpuMB = memProfile().gpuMB; }
    this.mem.update(dt, () => { const st = g.r?.stats?.() || {}; const est = sceneGpuMB(g.scene || g.r?.scene); return { heapMB: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null, textures: st.textures || 0, geometries: st.geometries || 0, gpuMB: est?.totalMB ?? null }; });
  }
  keys(g) {
    const I = this.input;
    if (I.hit('Escape') || I.hit('PadStart')) { const ph = document.getElementById('phone'); if (ph && !ph.hidden && document.getElementById('modal').hidden) ph.hidden = true; /* 9.3: Escape sluit eerst de RailPhone */ else if (!document.getElementById('modal').hidden) { this.ui.closeModal(); g.paused = false; } else this.ui.pauseMenu(); }
    if (!document.getElementById('modal').hidden) return;
    if (I.hit('KeyC') || I.hit('PadBack')) { const L = CAMS[g.mode].filter(c => (c !== 'fp' && c !== 'tp') || g.player.space); const i = L.indexOf(g.camMode); g.setCam(L[(i + 1) % L.length]); if (g.updateInsideVisibility) g.updateInsideVisibility(); this.ui.toast('🎥 ' + t('cam.' + g.camMode)); }
    for (let k = 1; k <= 9; k++) if (I.hit('Digit' + k) && g.mode !== 'driver' && g.camMode !== 'photo') { const L = CAMS[g.mode]; if (L[k - 1]) { g.setCam(L[k - 1]); g.updateInsideVisibility?.(); } }
    if (I.hit('KeyZ') || I.hit('PadRight')) { g.timeScale = g.timeScale >= 16 ? 1 : g.timeScale * 2; this.ui.toast('⏩ x' + g.timeScale); }
    if (I.hit('KeyP') && g.mode !== 'driver') { g.paused = !g.paused; }
    if (I.hit('KeyN')) { const el = document.getElementById('phone'); if (el.hidden) this.ui.phone(); else el.hidden = true; }
    if (I.hit('F3')) { settings.showDiag = !settings.showDiag; }
    if (I.hit('F4')) this.ui.exportDiag();
    if (I.hit('F6')) import('./ui/diagnostics.js').then(m => m.diagnosticsScreen(this.ui)); // 9.0 uitgebreide diagnose
    if (I.hit('F8')) import('./ui/perfCenter.js').then(m => m.perfCenterScreen(this.ui)); // 10.2 Performance Control Center
    if (I.hit('F1')) { g.paused = true; this.ui.help(); }
    if (I.hit('F5')) this.saveTo('quick'); // 9.7.1 snel opslaan (eigen slot, gecontroleerd)
    if (I.hit('F7') && this.ui.dhud) { if (I.keys.has('ShiftLeft') || I.keys.has('ShiftRight')) { this.ui.dhud.panelsCtl.reset(); this.ui.toast('↺ ' + tx('hud.resetDone', 'HUD-panelen hersteld'), 'info'); } else { settings.hudLevel = nextLevel(hudLevelOf(settings)); saveSettings(); this.ui.toast('🖥 ' + tx('hudlvl.' + settings.hudLevel, settings.hudLevel), 'info'); } } // 9.7.1 HUD 7.1
    if (I.hit('KeyM')) { audio.on = !audio.on; audio.setVolumes(); }
    const inPhoto = g.camMode === 'photo';
    if (inPhoto && photoKeys(I)) document.getElementById('photoBar')?.redraw?.();
    if (inPhoto && I.hit('Enter')) this.savePhoto();
    if (inPhoto && !document.getElementById('photoBar')) mountPhotoBar(document.body, () => this.savePhoto());
    { const bar = document.getElementById('photoBar'); if (bar) bar.onKey = () => { const n = pathAdd(g.cam.free); this.ui.toast('🎬 ' + n, 'info'); }; if (inPhoto && I.hit('KeyY')) { bar?.onKey?.(); bar?.redraw?.(); } }
    // 8.0: brandpuntsafstand en scherptediepte alleen in fotomodus; bij verlaten wordt de vorige FOV hersteld
    if (inPhoto && this._fov0 == null) { this._fov0 = g.camera.fov; if (!photo.fovSet) { photo.fov = g.camera.fov; photo.fovSet = true; } } else if (!inPhoto && this._fov0 != null) { g.camera.fov = this._fov0; g.camera.updateProjectionMatrix(); this._fov0 = null; photo.play = null; }
    g.r.setDof?.(inPhoto ? dofParams() : null);
    applyLive(g.r.renderer.domElement, inPhoto);
    document.body.classList.toggle('photo', inPhoto); document.body.classList.toggle('driving', !!g.running && g.mode === 'driver' && !document.querySelector('.screen:not([hidden])'));
    try { lifeTick(this); } catch (e) { /* life-simulatie mag de lus nooit stoppen */ }
    if (g.mode === 'dispatcher' && I.hit('Tab')) { const d = document.getElementById('dispatch'); d.hidden = !d.hidden; }
    // pointer lock voor rondkijken te voet
    if ((g.camMode === 'fp' || g.camMode === 'tp') && I.mouse.clicked && !document.pointerLockElement && !('ontouchstart' in window)) document.getElementById('gl').requestPointerLock?.();
  }
  // 9.6.2: niet-opgeslagen rit? (meer dan 60 s gespeeld sinds de laatste opslag; examens en de dienstleider tellen niet)
  unsaved() { const g = this.game; if (!g || g.mode === 'dispatcher' || g.cfg?.exam) return false; return performance.now() - (this.savedAt || 0) > 60000; }
  leave() { this._leaving = true; try { this.mpClient?.leave(); } catch (e) { /* al weg */ } location.reload(); }
  // 9.7.1: elke opslag wordt teruggelezen en gecontroleerd (speltijd, route, trein); de pauzemenu-status toont het echte resultaat
  saveTo(slot, quiet) { if (!this.game) return false; let data = null, ok = false, verified = false, bytes = 0, err = null;
    try { data = this.game.serialize(); ok = this.saves.save(slot, data); } catch (e) { err = String(e.message || e).slice(0, 120); }
    if (ok) { const back = this.saves.load(slot); verified = !!back && back.time === data.time && back.cfg?.route === data.cfg?.route && (back.playerTrain?.id ?? null) === (data.playerTrain?.id ?? null); try { bytes = JSON.stringify(back).length; } catch (e) { /* geen grootte */ } }
    if (!ok && !err) err = 'storage';
    this.lastSave = { slot, at: Date.now(), ok: ok && verified, verified, bytes, err, gameTime: data?.time ?? null, route: data?.cfg?.route || null };
    if (ok && verified) this.savedAt = performance.now();
    if (!quiet) this.ui.toast(ok && verified ? t('save.done') : t('save.fail'), ok && verified ? 'good' : 'bad');
    return ok && verified; }
  loadSave(slot) { const d = this.saves.load(slot); if (!d) return this.ui.toast(t('save.fail'), 'bad'); const cfg = { ...d.cfg, time: d.time, season: d.weather?.season, weather: d.weather?.type, dynamicWeather: d.weather?.dynamic, restore: d }; if (d.playerTrain?.run && cfg.mode !== 'passenger') { cfg.from = d.playerTrain.run.stops[0]?.station || cfg.from; } this.start(cfg); }
  finishDrive({ report, sim, exam }) {
    const C = this.saves.career(); C.xp += report.xp; C.money += report.pay; C.stats.km += report.km; C.stats.stops += report.stops.length; C.stats.onTime += report.stops.filter(s => s.delay <= 60).length; C.stats.spads += report.events.filter(e => e.kind === 'spad').length; C.stats.pzb += report.events.filter(e => e.kind === 'pzb').length; C.stats.energy += report.kwh; C.stats.shifts++; C.stats.hours += (Date.now() - (this.game.startedAt || Date.now())) / 3600000;
    C.reports.push({ date: new Date().toLocaleDateString(), train: sim.spec.name, km: report.km, total: report.total, stars: report.stars }); if (C.reports.length > 40) C.reports.shift();
    let passed = false; if (exam) { const ex = this.data.career.exams[exam]; passed = report.total >= ex.minScore && !report.events.some(e => e.kind === 'spad'); if (passed) { const ni = C.rank + 1; const rk = this.data.career.ranks[ni]; if (rk && rk.exam === exam) { C.rank = ni; C.certs.push(rk.id); } } }
    if (!C.achievements.includes('firstStop') && report.stops.length) C.achievements.push('firstStop');
    { const ct = this.game?.cfg?.contract; if (ct) { const res = contractResult(ct, report); if (applyContract(C, ct, res)) this.ui.toast(_t('📋 Opdracht voltooid: +€ ') + res.bonus + ' / +' + res.xp + ' XP', 'good'); else if (!res.ok) this.ui.toast(_t('📋 Opdracht niet gehaald (') + ({ spad: 'STS-passage', stars: _t('te weinig sterren'), late: _t('niet stipt genoeg') })[res.why] + ')', 'bad'); } } // 8.0
    { // 9.6 Career 2.0: ritloon (+ opdrachtbonus) ook als virtueel spelgeld op de RailPhone-rekening (geen echt geld)
      const ct = this.game?.cfg?.contract, bonus = ct && (C.contracts?.done || []).includes(ct.id) && !this._paidCt?.has(ct.id) ? ct.bonus : 0; if (bonus) (this._paidCt ||= new Set()).add(ct.id);
      const total = (report.pay || 0) + bonus; if (total > 0) earnWage(total, _t('Ritloon') + ' ' + (sim.spec.name || '') + (bonus ? ' + ' + _t('opdrachtbonus') : ''), 'job', this.game?.time); }
    this.saves.saveCareer(C); try { for (const m of afterDrive(this, { report, sim })) this.ui.toast(m, 'good'); lifeTrip(this, { role: this.game?.mode === 'conductor' ? 'conductor' : 'driver', title: (sim.spec.name || '') + ' · ' + (this.data.route?.name || ''), km: report.km, stars: report.stars, countries: (this.data.index || []).find(r => r.id === this.data.routeId)?.countries || [] }); } catch (e) { console.error('career4', e); } // 9.7 Career 4.0
    this.ui.report(report, exam, passed); if (this.game?.cfg?.scenario) scenarioResult(this.ui, this.game.cfg.scenario, report);
  }
  async savePhoto() { // 7.2: filter, vignet en bijschrift worden in de PNG meegenomen; 8.0: tot 3x resolutie (begrensd op de GPU-limiet)
    const g = this.game, R = g.r.renderer, pr0 = R.getPixelRatio(), maxT = Math.min(g.r.maxTextureSize(), 8192);
    const k = Math.max(1, Math.min(photo.hires || 1, maxT / Math.max(1, innerWidth * pr0), maxT / Math.max(1, innerHeight * pr0)));
    if (k > 1.01) { R.setPixelRatio(pr0 * k); g.r.resize(); } g.r.render(); const fmt = (x) => String(Math.floor(x)).padStart(2, '0'); const tt = ((g.time % 86400) + 86400) % 86400;
    const cap = [g.route?.data?.name, g.playerTrain?.spec?.name, fmt(tt / 3600) + ':' + fmt(tt / 60 % 60)].filter(Boolean).join(' · ');
    const src = g.r.capture ? await g.r.capture() : g.r.renderer.domElement; const c = composePhoto(src, cap); /* 9.0: WebGPU via capture() */ const a = document.createElement('a'); a.download = 'railworld-' + Date.now() + '.png'; a.href = c.toDataURL('image/png'); a.click(); this.lastPhoto = { w: c.width, h: c.height }; if (k > 1.01) { R.setPixelRatio(pr0); g.r.resize(); } this.ui.toast('📷 ' + t('msg.photo'), 'good'); }
  tutorial(g) {
    const steps = [['tut.1', () => g.D.panto], ['tut.2', () => g.D.mainSwitch], ['tut.3', () => g.D.reverser === 1], ['tut.4', () => g.playerTrain.doors === 0 && g.playerTrain.state === 'run'], ['tut.5', () => Math.abs(g.playerTrain.phys.v) > 5], ['tut.6', () => g.protection.sifa.t < 2 && Math.abs(g.playerTrain.phys.v) > 5 && g.t > 40], ['tut.7', () => g.playerTrain.state === 'dwell' || g.playerTrain.stopIdx > 1], ['tut.8', () => true]];
    g.D.panto = false; g.D.mainSwitch = false; g.D.reverser = 0; let i = 0; const show = () => this.ui.toast('🎓 ' + t(steps[i][0]), 'info');
    show(); const iv = setInterval(() => { if (!this.game.running) return clearInterval(iv); if (steps[i][1]()) { i++; if (i >= steps.length) { clearInterval(iv); return; } show(); } }, 500);
  }
}
document.documentElement.style.setProperty('--btnScale', settings.btnScale || 1); document.documentElement.style.setProperty('--hudScale', settings.hudScale || 1); // 9.6.2 HUD-grootte
addEventListener('beforeunload', (e) => { const A = window.__app; if (A && !A._leaving && A.unsaved?.()) { e.preventDefault(); e.returnValue = ''; } }); // 9.6.2: waarschuwing bij sluiten met niet-opgeslagen rit // 7.0: knopgrootte (balk en touch)
new App().init();

// 9.0: service worker voor offline spelen met wereldpakketten (alleen via http(s), nooit verplicht)
// 10.1: versiegebonden registratie (sw.js?v=<versie>, nooit uit de HTTP-cache), zodat elke nieuwe versie haar eigen service worker
// installeert; die zet de oude cache veilig over (zie sw.js). Noodmodus en ?nosw: geen service worker.
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol) && !/[?&]nosw\b/.test(location.search) && !globalThis.RWBoot?.safe) navigator.serviceWorker.register('./sw.js?v=' + encodeURIComponent(VERSION), { updateViaCache: 'none' }).catch((e) => console.warn('service worker', e?.message || e));
// 9.7.1 cachemenging voorkomen: de pagina (index.html) en de geladen code moeten dezelfde versie hebben. Zo niet, dan één keer
// herladen; blijft het verschil, dan een duidelijke melding in plaats van stil met gemengde bestanden te spelen.
(() => { const want = document.querySelector('meta[name="rw-version"]')?.content; window.__version = { page: want || null, code: VERSION };
  if (!want || want === VERSION) { try { sessionStorage.removeItem('rw.verfix'); } catch (e) { /* geen opslag */ } return; }
  let tried = false; try { tried = sessionStorage.getItem('rw.verfix') === want; sessionStorage.setItem('rw.verfix', want); } catch (e) { tried = true; }
  if (!tried) { location.reload(); return; }
  const b = document.createElement('div'); b.id = 'verMix'; b.setAttribute('role', 'alert'); b.style.cssText = 'position:fixed;left:50%;top:8px;transform:translateX(-50%);z-index:9999;background:#7a1010;color:#fff;padding:8px 14px;border-radius:8px;font:600 14px system-ui';
  b.textContent = `${_t('Gemengde versies: pagina')} ${want}, code ${VERSION}. Herlaad volledig (Ctrl/Cmd+Shift+R) of wis de sitegegevens.`; document.body.appendChild(b); })();
