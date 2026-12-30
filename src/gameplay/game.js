import { leafFactor } from '../weather/weather5.js';
import { TrafficControl } from '../traffic/control100.js';
import { loadInteriorKit } from '../trains/interiorKit.js';
import { loadCabKit } from '../trains/cab100.js';
import { roomFor } from '../audio/acoustics.js';
import { room98, trackContext, trackEvents, axleOffsets } from '../audio/soundEngine2.js';
import { coastFactor, birdFactor } from '../audio/ambience.js';
import * as LIC from '../platform/license.js';
import { CityLife } from '../city/cityLife.js';
import { setStationNight } from '../stations/oostende40.js';
import { WIND, windFromWeather } from '../world/vegetation.js';
import { windComponents } from '../physics/wind100.js';
// Spelsessie: verbindt simulatie (verkeer, beveiliging, weer) met weergave (wereld, treinen, stations, mensen),
// camera's, geluid en de speelmodi. Simulatie draait op vaste stap (30 Hz) los van de renderfrequentie.
import { tunnelBlend, TUNNEL_FOG, TUNNEL_AMB, eyeAdapt } from '../world/tunnelLight.js';
import { photo, pathStep } from '../ui/photo.js';
import { loadTrainModels } from '../trains/glbTrains.js';
import { applySurfaceFx, updateSurfaceFx } from '../weather/surfaceFx.js';
import { setGrime } from '../rendering/grime.js';
import * as THREE from 'three';
import { Route } from '../world/routeCore.js';
import { composeJourney, composeTimetable } from '../world/continental.js';
import { planThrough, splitForLoaded, journeyEntry, normName } from './through.js';
import { carPlan } from '../passengers/ledger.js';
import { Infra } from '../railway/infra.js';
import { Interlocking } from '../signalling/interlocking.js';
import { buildDrops, targetsAhead, currentLimit } from '../traffic/driverAI.js';
import { generateTimetable, makeCatalog, simulateRun, freeRunId } from '../traffic/timetable.js';
import { TrafficSim } from '../traffic/traffic.js';
import { Disruptions } from '../traffic/events.js';
import { createRenderer } from '../rendering/backend.js';
import { World } from '../world/world.js';
import { ORIGIN, setOrigin, unanchorTree } from '../world/origin.js';
import { TrainView } from '../trains/view.js';
import { TRAIN_GLASS, SEE_GLASS } from '../trains/builder.js';
import { setSeePaint } from '../trains/seePaint.js';
import { StationView } from '../stations/stations.js';
import { AssetManager } from '../assets/AssetManager.js';
import { Crowd } from '../passengers/people.js';
import { StationCrowds } from '../passengers/crowd.js';
import { makeBeamTexture } from '../rendering/headlightBeam.js';
import { Player } from '../passengers/player.js';
import { damp, renderS, camVal } from '../core/motion.js';
import { nightSky } from '../rendering/nightSky.js';
import { FOGH } from '../rendering/atmosphere.js';
import { Weather, Precip, sunDirection, SEASON_DAY, liveWeather } from '../weather/weather.js';
import { LiveWorld } from '../live/liveWorld.js'; import { worldMode, localSecondsNow } from '../live/liveClient.js';
import { adhesionState } from '../physics/consist.js';
import { ttWithServices, installStudio } from './studio.js';
import { audio } from '../audio/audio.js';
import { PRIO } from '../audio/announcer.js';
import { gfx, settings, scanRes } from '../core/settings.js';
import { setNightWindows } from '../world/buildings.js';
import { setOsmNight } from '../world/osmFeatures.js';
import { setStationLight100 } from '../stations/light100.js';
import { stationMix } from '../audio/station100.js';
const inHall100 = (sv, p) => { const r = sv?.hallRect100; return !!r && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1 && p.y > r.y - 1; };
import { setLightVolumes, lightVolumeIntensity } from '../rendering/lightVolume.js';
import { setCityNight } from '../city/cityAssets.js';
import { setLod1Night } from '../city/architecture.js';
import { setTextureSize, prefetchTextures } from '../rendering/textures.js';
import { loadScanned, scanPending } from '../rendering/scanned.js';
import { memProfile } from '../core/memory.js';
import { mat } from '../rendering/materials.js';
import { clamp, lerp, fmtTime, bus, Rng } from '../core/util.js';
import { t, _t, localizeFields } from '../core/i18n.js';
import { applyLiveries } from '../trains/liveries.js';
import { SidingNet } from '../railway/network.js';
import { stationText, joinText, noteText } from './announce.js';
import { expectedDeparture, passingTrains, planStationAnnouncements } from '../stations/experience98.js';
import { tickClocks } from '../stations/oostende40.js';
const _ov = new THREE.Vector3(), _od = new THREE.Vector3(), _ol = new THREE.Vector3(), _ol2 = new THREE.Vector3(), _on = new THREE.Vector3(), _op = new THREE.Vector3();

let DATA = null;
const jget = async (p, tries = 3) => { // fetch met time-out en retry
  let err; for (let i = 0; i < tries; i++) { const ac = new AbortController(); const to = setTimeout(() => ac.abort(), 20000);
    try { const r = await fetch(new URL('../../' + p, import.meta.url), { signal: ac.signal }); if (!r.ok) throw new Error(p + ': HTTP ' + r.status); return await r.json(); } catch (e) { err = e; await new Promise(r => setTimeout(r, 400 * (i + 1) ** 2)); } finally { clearTimeout(to); } }
  throw err; };
export const DEFAULT_ROUTE = 'hamburg-hannover';
export async function loadData() {
  if (DATA) return DATA;
  const [trains, career, index, jn, career4] = await Promise.all([jget('data/trains.json'), jget('data/career.json'), jget('data/routes/index.json').catch(() => ({ routes: [{ id: DEFAULT_ROUTE, name: _t('Hamburg – Hannover') }] })), jget('data/routes/journeys.json').catch(() => ({ journeys: [] })), jget('data/career4.json').catch(() => null)]);
  for (const tr of trains.trains) localizeFields(tr, ['name', 'model', 'desc']); /* RC2: naam/model/beschrijving in de taal van de speler */
  applyLiveries(trains.trains); // 7.2: eigen livreien uit de livrei-editor
  for (const r of index.routes.concat(jn.journeys || [])) localizeFields(r, ['name']); /* RC2: Nederlandse exoniemen (Luik, Keulen …) in de taal van de speler */
  DATA = { trains, career, career4, index: index.routes.concat(jn.journeys || []), journeys: jn.journeys || [], route: null, tt: null, routeId: null }; // 6.0: doorlopende reizen staan als 'reis:...' in de index
  // 9.4 online: alleen routes/reizen uit de licentie aanbieden (de server weigert de rest toch); volledige lijst blijft in allIndex
  if (LIC.LICENSING_ENABLED) { DATA.allIndex = DATA.index; DATA.index = DATA.index.filter((r) => LIC.canRoute(r, DATA.allIndex)); DATA.journeys = DATA.journeys.filter((j) => LIC.canRoute(j, DATA.allIndex)); }
  let id = DEFAULT_ROUTE; try { id = localStorage.getItem('rw.route') || id; } catch { }
  if (!DATA.index.some(r => r.id === id)) id = DATA.index.some(r => r.id === DEFAULT_ROUTE) ? DEFAULT_ROUTE : (DATA.index.find(r => !r.journey) || DATA.index[0])?.id;
  if (!id) throw new Error(_t('Geen enkele route in je licentie'));
  await loadRoute(id); return DATA;
}
export async function loadRoute(id) {
  if (!DATA) await loadData(); if (DATA.routeId === id) return DATA;
  const pre = PRELOAD.get(id); PRELOAD.delete(id); // 9.7.1: vooraf geladen volgend deel van een doorgaande dienst
  const [route, tt] = (pre && await pre) || await fetchRoute(id);
  Object.assign(DATA, { route, tt, routeId: id }); try { localStorage.setItem('rw.route', id); } catch { }
  return DATA;
}
async function fetchRoute(id) {
  if (id.startsWith('reis:')) { // 6.0: doorlopende reis = één tracé over meerdere routebestanden (geen laadscherm of nieuwe wereld bij de grens)
    const J = DATA.journeys.find(j => j.id === id); if (!J) throw new Error(_t('onbekende reis') + ' ' + id);
    const segs = await Promise.all(J.segments.map(g => Promise.all([jget('data/routes/' + g.route + '.json'), jget('data/timetables/' + g.route + '.json').catch(() => null)])));
    const route = composeJourney(J.segments.map((g, k) => ({ data: segs[k][0], from: g.from, to: g.to })), { id, name: J.name }); return [route, composeTimetable(route, segs.map(x => x[1]), { trains: [J.defaultTrain].filter(Boolean), train: DATA.trains?.trains?.find(t => t.id === J.defaultTrain), countries: J.countries || [] })];
  }
  return Promise.all([jget('data/routes/' + id + '.json'), jget('data/timetables/' + id + '.json')]);
}
// 9.7.1 Continuous Journey 2.0: het volgende deel van een doorgaande dienst wordt tijdens de rit al opgehaald en samengesteld
const PRELOAD = new Map();
export function preloadRoute(id) { if (!DATA || DATA.routeId === id || PRELOAD.has(id)) return; PRELOAD.set(id, fetchRoute(id).catch((e) => { console.warn('preload', id, e.message); return null; })); }
export const preloadedRoutes = () => [...PRELOAD.keys()];
// delen van een doorgaande dienst die uit meerdere routes bestaan, als reis registreren (zoals de reisplanner)
export function registerThrough(D, through) {
  if (!D || !through?.plan) return; const base = (D.index || []).filter(r => !r.journey);
  for (const L of through.plan.legs || []) if (L.kind === 'journey' && !D.journeys.some(j => j.id === L.id)) { const E = journeyEntry(L, base, through.service?.trainId); D.journeys.push(E); D.index.push(E); }
}
let CONN = null; const routeDataCache = new Map();
async function throughCtx() {
  if (!CONN) CONN = await jget('data/routes/connections.json').catch(() => ({ stations: {} }));
  const termini = (await jget('data/termini.json').catch(() => ({ stations: {} }))).stations;
  return { conn: CONN, index: DATA.index, trains: DATA.trains.trains, termini, load: async (id) => { if (!routeDataCache.has(id)) { routeDataCache.set(id, jget('data/routes/' + id + '.json')); if (routeDataCache.size > 12) routeDataCache.delete(routeDataCache.keys().next().value); } return routeDataCache.get(id); } };
}
const SIM_DT = 1 / 30;
const _ce = new THREE.Vector3(), _cq = new THREE.Quaternion(), _cr = new THREE.Vector3(), _cd = new THREE.Vector3(), _cu = new THREE.Vector3(), _cl = new THREE.Vector3(); // 7.0: geen allocaties per frame in de cabinecamera
const _flipQ = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.PI); // 9.2: kopmaken
const _orbF = new THREE.Vector3(), _orbUp = new THREE.Vector3(0, 1, 0); const angDiff = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
export class Game {
  constructor(canvas, input) { this.canvas = canvas; this.input = input; this.views = new Map(); this.stationViews = new Map(); this.timeScale = 1; this.paused = false; this.camMode = 'cab'; this.cam = { yaw: 0, pitch: 0, dist: 1, free: null }; this.accum = 0; this.t = 0; this.tickets = []; this.platformChanges = new Map(); this.toastLog = []; }
  async start(cfg, progress = () => { }) {
    // 10.2 laadtijddiagnose: elke stap van de ritstart met tijdstempel (ms sinds start), zichtbaar in diagnose en Performance Control Center
    const T0 = performance.now(), LT = this.loadTimeline = []; const mark = (k) => LT.push({ k, ms: Math.round(performance.now() - T0) });
    this.cfg = cfg; this.mode = cfg.mode; await loadData(); mark('data'); const D = await loadRoute(cfg.route || DATA.routeId); mark('route'); progress(0.05, t('load.data'));
    setTextureSize(gfx().texSize); prefetchTextures(); // 10.2: procedurele texturen in een Web Worker voorberekenen (byte-identiek, zie texgen.js)
    Route.defaultSpeedMode = settings.speedMode === 'free' ? 'balanced' : (settings.speedMode || 'balanced'); // Free Drive toont het Balanced-profiel
    Route.overridesFor = (id) => { try { return JSON.parse(localStorage.getItem('rw.speedOverrides.' + id) || 'null'); } catch { return null; } }; // Route Speed Editor (lokaal)
    this.route = new Route(D.route); this.speedMode = settings.speedMode || 'balanced'; this.infra = new Infra(this.route); this.ilk = new Interlocking(this.infra);
    this.ctx = { route: this.route, infra: this.infra, ilk: this.ilk, drops: buildDrops(this.route), tsr: [], adhesion: 1 };
    this.r = await createRenderer(this.canvas, this.input, this.sharedR || null); this.sharedR = null; this.canvas = this.r.canvas; this.scene = this.r.scene; this.camera = this.r.camera; mark('renderer'); // 9.0: WebGPU of WebGL2 (automatische terugval)
    // 9.0: gescande CC0-materialen (terugval: procedureel); na de renderer, zodat KTX2 het juiste GPU-formaat kiest (BC7/ASTC/ETC2).
    // 10.2 Instant Loading: renderer vroeger aanmaken en de texturen op de achtergrond laden (downloaden/decoderen buiten de hoofdthread)
    // terwijl dienstregeling, treinmodellen en verkeer opgebouwd worden; pas vóór de wereldopbouw wordt erop gewacht (gemeten: ~1,2 s wachten).
    const scanP = Promise.race([loadScanned(scanRes(), null, undefined, this.r.renderer), new Promise(r => setTimeout(r, 20000))]).catch(() => { });
    await Promise.race([Promise.all([loadInteriorKit(), loadCabKit()]), new Promise(r => setTimeout(r, 6000))]); mark('kits'); // 10.0: interieurkit (Blender) vóór de eerste interieurs
    this.catalog = makeCatalog(D.trains); progress(0.15, t('load.timetable'));
    // 9.2 Network 3.0: berijdbare zijsporen (alleen met echte wisselaansluiting), wissels, opgestelde wagens
    this.net = new SidingNet(this.route); this.net.placeCuts(undefined, (c) => this.catalog.carLengths?.[c]); this.ctx.net = this.net; this.infra.net = this.net; this.cutViews = new Map();
    await new Promise(r => setTimeout(r, 20));
    this.dayType = ['weekday', 'saturday', 'sunday'].includes(cfg.dayType) ? cfg.dayType : 'weekday'; this.ctx.dayType = this.dayType; // 9.8: reizigersvraag volgt het dagtype
    this.runs = generateTimetable(this.ctx, ttWithServices(D.tt, cfg.services, this.infra.stationById), this.catalog, { seed: cfg.seed || 7, dayType: this.dayType }); mark('timetable'); // 9.7: dagtype
    // 6.0: GLB-treinmodellen laden voor de treinen in deze rit (speler + dienstregeling); procedureel als ze ontbreken
    if ((gfx().trainGlb ?? 1) > 0) { const ids = new Set([cfg.trainId, ...this.runs.map(r => r.baseTypeId || r.typeId)].filter(Boolean)); try { this.glbTrains = await loadTrainModels(ids); } catch (e) { console.warn('GLB-treinen', e.message); } } mark('trainModels');
    // 9.1 wereldmodi: Live = echte klok en echt weer; Offline = geen enkel netwerkverzoek (live weer → helder)
    this.worldMode = worldMode(cfg); if (this.worldMode === 'live') { cfg.time = localSecondsNow(); cfg.weather = 'live'; } else if (this.worldMode === 'offline' && cfg.weather === 'live') cfg.weather = 'clear';
    this.time = cfg.time ?? 8 * 3600;
    // weer
    let wtype = cfg.weather || 'clear'; this.liveWx = null;
    if (wtype === 'live') { const mid = D.route.stations[Math.floor(D.route.stations.length / 2)] || D.route.stations[0]; this.liveWx = mid ? await liveWeather(mid.lat, mid.lon) : null; wtype = this.liveWx?.type || 'clear'; if (!this.liveWx) bus.emit('toast', { text: t('weather.liveFail'), kind: 'info' }); else bus.emit('toast', { text: `${t('weather.live')}: ${t('weather.' + wtype)} · ${Math.round(this.liveWx.temp)} °C (${this.liveWx.source || 'Open-Meteo'})`, kind: 'info' }); }
    this.liveRoute = cfg.weather === 'live' ? D.route.stations : null; this.liveT = 0;
    this.liveWorld = this.worldMode === 'live' ? new LiveWorld(this, D.route, undefined, (text, kind) => bus.emit('toast', { text, kind })) : null; if (this.liveWorld) this.liveWorld.start();
    this.weather = new Weather({ season: cfg.season || 'summer', type: wtype, dynamic: cfg.weather === 'live' ? false : (cfg.dynamicWeather ?? true) }); if (this.liveWx) this.weather.applyLive(this.liveWx); // 9.8 Weather 3.0: Wheaterflow-/Open-Meteo-waarnemingen
    this.weather.onIncoming = (ty, sec) => bus.emit('toast', { text: t('weather.incoming', { type: t('weather.' + ty), min: Math.max(1, Math.round(sec / 60)) }), kind: 'warn' }); // 9.7 Weather 5.0
    this.day = cfg.dayOfYear ?? SEASON_DAY[this.weather.season];
    // spelertrein voorbereiden (machinist/conducteur/carrière)
    this.through = cfg.through && this.mode === 'driver' ? { ...cfg.through } : null; if (this.through) registerThrough(DATA, this.through);
    if (this.mode === 'driver' || this.mode === 'conductor' || (cfg.mp && cfg.trainId)) this.preparePlayerRun(cfg); // 9.7 multiplayer: iedereen kent de sessietrein
    if (this.playerRun && this.mode === 'driver') { progress(0.2, t('load.timetable')); try { await this.setupThrough(cfg); } catch (e) { console.warn('doorgaande dienst', e); this.through = null; } }
    this.traffic = new TrafficSim(this.ctx, this.runs, this.catalog, { maxTrains: cfg.traffic === false ? 1 : 70, seed: cfg.seed || 11 });
    if (cfg.traffic === false) for (const r of this.runs) if (r !== this.playerRun) r.cancelled = true;
    progress(0.25, t('load.traffic'));
    this.traffic.warmStart(this.time); mark('trafficWarm');
    this.disruptions = new Disruptions(this.traffic, { enabled: (cfg.events ?? settings.events) && (settings.eventRate ?? 1) > 0, rate: settings.eventRate || 1, severity: cfg.eventSeverity || settings.eventSeverity, off: settings.eventsOff || [], seed: (cfg.seed || 1) * 3 }); // 9.8: soorten afzonderlijk uit te schakelen
    this.disruptions.on((e, what) => this.onDisruption(e, what));
    this.control = new TrafficControl(this.traffic, { enabled: settings.trafficControl !== false }); this.control.onEvent((d) => bus.emit('control', d)); // 10.0 verkeersleiding
    this.traffic.on((type, d) => this.onTraffic(type, d));
    if (this.playerRun) this.spawnPlayerTrain(cfg);
    if (cfg.carry && this.playerTrain) this.applyCarry(cfg.carry);
    if (cfg.mp && this.playerTrain) { const sim = this.playerTrain; this.mpTrain = sim; this.playerRun.player = true; // 9.7: sessietrein; alleen bij de machinist met eigen fysica
      if (cfg.mp.role !== 'driver') { sim.remote = { s: null, v: 0, doors: 1, at: this.time }; sim.autopilot = false; if (cfg.mp.role !== 'conductor') { sim.player = false; this.playerTrain = null; } } }
    if (cfg.restore) this.restore(cfg.restore);
    // weergave
    await scanP; mark('materials');
    // 10.2 Instant Loading: startpunt doorgeven, zodat steden ver daarvan niet bij de start geladen worden (CityLayer.load)
    const s0 = this.playerTrain ? this.playerTrain.sFront : this.infra.stationById[cfg.from]?.s; const startXZ = Number.isFinite(s0) ? this.route.pos(s0, 0, 0, {}) : null;
    this.world = new World({ ...this.ctx, season: this.weather.season, startXZ }, this.r); this.world.snow = this.weather.snowCover > 0.4 ? this.weather.snowCover : 0;
    await this.world.ready; mark('worldInit'); if (this.world.initT) LT.push({ k: 'worldInitParts', ms: LT[LT.length - 1].ms, parts: { ...this.world.initT } }); progress(0.35, t('load.world'));
    // 5.0: assetpipeline (GLB, gecontroleerde licenties). Uit bij profiel 'Zeer laag'; mislukt laden -> procedurele objecten blijven.
    this.assets = null; if ((gfx().assets ?? 1) > 0) { try { this.assets = await new AssetManager().init(); } catch (e) { console.warn('assets niet geladen:', e.message); this.assets = null; } }
    this.world.W.assets = this.assets; this.world.assetDensity = gfx().assets ?? 1; mark('assets');
    this.crowd = new Crowd(this.scene, 900); this.crowds = new StationCrowds(this.crowd, this);
    this.player = new Player(); this.precip = new Precip(this.scene, gfx().rainDrops, this.r.precipMaterial ? (U) => this.r.precipMaterial(U) : null);
    this.headSpot = new THREE.SpotLight(0xfff1d0, 0, 400, 0.33, 0.6, 1.6); this.scene.add(this.headSpot); this.scene.add(this.headSpot.target);
    this.flashLight = new THREE.AmbientLight(0xccddff, 0); this.scene.add(this.flashLight);
    // startpositie / camera
    this.initCameraFor(cfg);
    const camW = this.cameraWorld(); setOrigin(camW.x, camW.z);
    this.world.initialLoad = true;
    const t0 = performance.now();
    const WA = { it: 0, buildMs: 0, starved: 0 }; // 10.2 laadtijddiagnose: rekentijd in de hoofdthread en wachtrondes zonder werk (terreinworker)
    while (true) { // wachten tot de omgeving rond de start geladen is
      const tb = performance.now(); if (!this.world.queue.length && this.world.pending.size) WA.starved++; this.updateWorld(0.016); WA.buildMs += performance.now() - tb; WA.it++; const s = this.world.camS; const ok = this.world.readyAround(s, 900);
      progress(0.35 + 0.6 * Math.min(1, this.world.loadedRange().n / Math.max(4, this.world.loadedRange().total + this.world.queue.length)), t('load.world'));
      if (ok || performance.now() - t0 > 60000) break; await new Promise(r => setTimeout(r, this.world.queue.length ? 4 : 16)); // 10.2: korter wachten als er nog opbouwwerk klaarligt (was steeds 30 ms: gemeten ~10 % van deze fase stilstand)
    }
    { const tw = performance.now(); await Promise.race([scanPending(), new Promise(r => setTimeout(r, 15000))]).catch(() => { }); LT.push({ k: 'scanLazyWaitMs', ms: Math.round(performance.now() - tw) }); } // 10.2: fotoscansets die de startwereld vroeg
    mark('worldAround'); LT.push({ k: 'worldAroundParts', ms: LT[LT.length - 1].ms, parts: { it: WA.it, buildMs: Math.round(WA.buildMs), starved: WA.starved, chunks: this.world.stats.built, stageMs: (this.world.stats.stageMs || []).map(Math.round), city: this.world.city?.stats ? { ...this.world.city.stats } : null } }); this.world.initialLoad = false; this.ensureStations(true); mark('stations'); this.updateViews(true); mark('views');
    if (this.installMode) this.installMode(this);
    if (this.pendingSpace) { this.pendingSpace(); this.pendingSpace = null; }
    this.r.updateEnv(true); if (this.r.eye) this.r.eye.lum0 = null; /* 10.1: nieuwe rit (gedeelde renderer): eerste lichtmeting geldt meteen */ progress(1, t('load.ready'));
    try { installStudio(this); } catch (e) { console.warn('studio', e); }
    this.running = true; this.lastSave = performance.now(); mark('running');
    bus.emit('game:start', this);
    await this.awaitFirstExposure(); mark('firstExposure');
    // 10.2 Freeze Prevention: alle shaders (ook van verborgen objecten: cabine, interieurs, exterieur) voorbereiden – pas NA het eerste
    // beeld. Gemeten (SwiftShader, WebGPU, Oostende–Brussel High): gelijktijdig met het eerste beeld kostte het voorverwarmen +11 à 15 s
    // tot het eerste speelbare beeld (51,8 s tegen 36,8 s zonder; 10.1: 40,8 s). Nu ziet de speler de rit eerst; wat in die eerste
    // seconden nog niet voorbereid is, compileert zoals in 10.1 bij de eerste camerawissel.
    if (this.running && this.mode !== 'driver' && this.mode !== 'dispatcher') { try { this.ensureAvatar(); await Promise.race([this._avP, new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* terugval: capsule */ } }
    if (this.running) {
      try { /* 10.2: niet wachten – alleen het synchrone deel (opdrachten geven) blokkeert; compileren en texturen gaan door terwijl de rit loopt */ const pwOff = typeof location !== 'undefined' && /[?&]noPrewarm\b/.test(location.search); /* diagnose: voorverwarmen uit */ this.prewarmJob = pwOff ? null : this.r.prewarmAll?.(this.r.backend === 'webgpu' ? 12000 : 8000); this.prewarmJob?.then?.((pw) => { this.prewarmInfo = pw || null; }); } catch (e) { console.warn('prewarm', e?.message || e); } mark('prewarm');
    }
    if (typeof window !== 'undefined') window.__loadTimeline = LT;
  }
  /* 10.1: het laadscherm pas weghalen als de automatische oogaanpassing het eerste beeld gemeten heeft en daarna een beeld met
     die belichting gerenderd is. Vroeger kreeg het eerste zichtbare beeld de startfactor 1,0: in WebGPU wordt asynchroon gemeten,
     zodat bij nacht in een tunnel het eerste beeld ~43 % te donker was (gemeten 10,4 tegen 18,2 gemiddelde helderheid) en bij
     lage beeldsnelheid seconden bleef staan. De hoofdlus draait pas na start(); daarom worden hier zelf beelden gerenderd met
     frame(0): dezelfde volgorde als in het spel (camera, tunnel/atmosfeer, renderen), zonder simulatietijd. Op een echte GPU
     duurt dit enkele beelden; bij softwarerendering (SwiftShader) kost het eerste WebGPU-beeld door het compileren van de shaders
     20–30 s. Begrensd op 60 s; daarna start het spel zoals vroeger. */
  async awaitFirstExposure(maxMs = 60000) {
    const r = this.r; if (!r.exposureLive?.() || typeof document === 'undefined' || document.hidden) return;
    const t0 = performance.now(), live = () => this.running && performance.now() - t0 < maxMs;
    const step = async () => { this.frame(0); await new Promise(f => setTimeout(f, 16)); };
    while (live() && r.eye?.lum0 == null) await step();
    const n0 = r.drawN || 0; while (live() && (r.drawN || 0) <= n0) await step();
    while (live() && r._busy) await new Promise(f => setTimeout(f, 16)); // WebGPU offscreen: beeld is pas klaar als de GPU het afgewerkt heeft
  }
  // ---------------- spelertrein ----------------
  preparePlayerRun(cfg) {
    const spec = this.catalog.byId[cfg.trainId]; const inf = this.infra; const dir = cfg.dir || 1;
    const ps = inf.stations.filter(s => s.passenger).sort((a, b) => dir * (a.s - b.s)); // 9.7.1: zonder vertrekstation (bv. scripts) → eerste station in rijrichting i.p.v. een rit zonder haltes die meteen eindigt
    const from = inf.stationById[cfg.from] ? cfg.from : (ps[0] || inf.stations[0])?.id, to = cfg.to && !inf.stationById[cfg.to] ? (inf.stations.find(s => s.id.endsWith(':' + cfg.to))?.id || cfg.to) : cfg.to; // reis-id's: dubbele stations krijgen 'route:station'
    // bestaande rit van dit materieel die vanaf 'from' vertrekt
    let best = null;
    for (const r of this.runs) { if ((r.baseTypeId || r.typeId) !== cfg.trainId || r.dir !== dir || r.cancelled) continue; const k = r.stops.findIndex(s => s.station === from); if (k < 0 || r.stops[k].dep == null) continue; const dep = r.stops[k].dep; if (dep >= this.time + 60 && (!best || dep < best.dep)) best = { r, k, dep }; }
    let run;
    if (cfg.stopPlan?.stops || this.through?.legIdx > 0) best = null; // 9.7.1: volgend deel van een doorgaande dienst = dezelfde trein, eigen rit // 9.7 Studio: eigen dienstregeling → altijd een eigen rit met de gekozen haltes
    if (best && (!to || best.r.stops.some(s => s.station === to))) {
      const r = best.r; r.cancelled = true; const end = to ? r.stops.findIndex(s => s.station === to) : r.stops.length - 1;
      run = { ...r, id: r.id, stops: r.stops.slice(best.k, end + 1).map(s => ({ ...s })), startEdge: false, endEdge: to ? false : r.endEdge, cancelled: false, spawned: false, player: true };
      run.stops[0].arr = null; if (to) run.stops[run.stops.length - 1].dep = null;
      this.time = best.dep - (cfg.prepTime ?? 150);
    } else {
      // eigen rit (Sonderfahrt) tussen 'from' en 'to' met haltes passend bij het materieel
      const minCat = { hst: 3, ic: 2, regional: 1, sbahn: 1, historic: 1, freight: 9 }[spec.cat] ?? 1;
      const sts = inf.stations.filter(s => s.passenger || s.id === from || s.id === to).sort((a, b) => dir * (a.s - b.s));
      const i0 = sts.findIndex(s => s.id === from), i1 = to ? sts.findIndex(s => s.id === to) : sts.length - 1;
      const plan = cfg.stopPlan?.stops ? new Set(cfg.stopPlan.stops) : null, dw = cfg.stopPlan?.dwell || 60;
      const list = sts.slice(i0, i1 + 1).filter((s, i, arr) => i === 0 || i === arr.length - 1 || (plan ? plan.has(s.id) : (s.cat >= minCat && spec.cat !== 'freight')));
      const stopsS = list.map(st => { const tr = inf.tracksOf(st, dir).find(x => x.main) || inf.tracksOf(st, dir)[0]; return { st, tr }; });
      const prof = simulateRun(this.ctx, spec, dir, stopsS.map(x => x.tr.stopS), { dwell: dw });
      const dep0 = this.time + (cfg.prepTime ?? 150);
      const stops = stopsS.map((x, k) => { const arr = k ? Math.ceil((dep0 + prof.arr[k] * 1.05 + 20) / 30) * 30 : null; return { station: x.st.id, name: x.st.name, arr, dep: k === stopsS.length - 1 ? null : (k ? arr + dw : dep0), track: x.tr.no, trackId: x.tr.id, s: x.tr.stopS }; });
      for (let k = 1; k < stops.length - 1; k++) stops[k].dep = stops[k].arr + dw;
      run = { id: (spec.cat === 'freight' ? 'GC ' : spec.cat === 'historic' ? 'DPE ' : 'DPF ') + (3100 + Math.floor(Math.random() * 800)), num: 0, product: 'D', line: spec.cat === 'freight' ? 'GC' : 'Sonderzug', lineId: 'PLAYER', typeId: spec.id, dir, origin: stops[0].name, dest: stops[stops.length - 1].name, stops, startEdge: false, endEdge: false, freight: spec.cat === 'freight', spawnTime: dep0 - 200, edgeStart: 0, edgeEnd: 0, profile: prof.prof.map(([tt, s]) => [dep0 + tt, s]), cancelled: false, player: true };
      // 9.8: een eigen rit mag geen treinnummer van een bestaande rit krijgen (rijwegen, reizigers en multiplayer zoeken op id)
      run.id = freeRunId(this.runs, run.id);
      this.runs.push(run);
    }
    run.spawnTime = 1e12; // niet automatisch spawnen
    // 9.7.1: vertraging van het vorige deel blijft behouden (dienstregeling van dit deel ligt evenveel vroeger)
    const dly = this.through?.legIdx > 0 ? Math.max(0, Math.round(cfg.carry?.delay || 0)) : 0; if (dly) for (const x of run.stops) { if (x.arr != null) x.arr -= dly; if (x.dep != null && x !== run.stops[0]) x.dep -= dly; }
    this.playerRun = run;
  }
  // 9.7.1 Continuous Journey 2.0: doorgaande dienst plannen (eindbestemming buiten deze route) en de spelerrit daarop afstemmen
  async setupThrough(cfg) {
    const run = this.playerRun;
    if (!this.through) {
      if (cfg.continuous === false || cfg.exam || cfg.tutorial || cfg.mp || cfg.stopPlan || cfg.sandboxTest || run.freight || String(DATA.routeId).startsWith('reis:')) return;
      const last = run.stops[run.stops.length - 1]; if (!run.dest || !last || normName(run.dest) === normName(last.name)) return;
      const plan = splitForLoaded(await planThrough(await throughCtx(), { route: DATA.routeId, from: run.stops[0].station, dir: run.dir, lastStop: last.station, dest: run.dest.split(' / ')[0] /* 9.8: treindelen → eerste deel */, trainId: cfg.trainId }), DATA.routeId);
      this.through = { legIdx: 0, plan: { finalDest: plan.finalDest, reachable: plan.reachable, playableEnd: plan.playableEnd, reason: plan.reason, reversals: plan.reversals || [], legs: plan.legs.map(L => ({ kind: L.kind, id: L.id, segments: L.segments.map(g => ({ route: g.route, from: g.from, to: g.to, dir: g.dir })), from: L.from, to: L.to, dir: L.dir, reverseAtStart: !!L.reverseAtStart, startName: L.startName || null, endName: L.endName || null })) },
        service: { id: run.id, num: run.num, product: run.product, line: run.line, lineId: run.lineId, origin: run.origin, dest: run.dest, destPlanned: run.destPlanned || run.dest, trainId: cfg.trainId } };
      registerThrough(DATA, this.through);
    }
    this.cfg.through = this.through; this.applyThroughRun();
  }
  applyThroughRun() {
    const T = this.through, run = this.playerRun; if (!T || !run) return; const S = T.service || {};
    Object.assign(run, { id: S.id ?? run.id, num: S.num ?? run.num, product: S.product ?? run.product, line: S.line ?? run.line, lineId: S.lineId ?? run.lineId, origin: S.origin ?? run.origin, dest: S.dest ?? run.dest, destPlanned: S.destPlanned ?? run.destPlanned });
    const more = T.legIdx < (T.plan?.legs?.length || 1) - 1; run.throughNext = more; // eindhalte van dit deel = overgang, geen eindpunt
    if (more) { run.endEdge = false; const last = run.stops[run.stops.length - 1]; if (last) last.dep = null; }
  }
  // toestand van het vorige deel overnemen: dezelfde trein (fysica, energie, kilometerteller, comfort, reizigers)
  applyCarry(c) {
    const p = this.playerTrain; if (!p || !c) return;
    p.phys.restore({ ...c.phys, v: 0 }); if (c.comfortPenalty != null) p.phys.comfortPenalty = c.comfortPenalty; p.odometer = c.odometer || 0; if (c.boiler) p.boiler?.restore(c.boiler);
    const L = this.traffic.ledger; if (!L || !c.pax) return;
    p.pax = []; p._occ = new Map(); p._plan = carPlan(p.spec); p.paxPending = 0; if (p._payKg == null) p._payKg = (p.spec?.phys?.payloadT || 0) * (p.load ?? 0.5) * 1000; // huidige bijdrage aan de massa (seed of aanmaak)
    const byName = new Map(this.infra.stations.map(s => [normName(s.name), s.id])), later = new Set(p.run.stops.slice(1).map(s => s.station)), r = L.rndFor(p);
    const at = (nm) => { const id = nm ? byName.get(normName(nm)) : null; return id && later.has(id) ? id : null; };
    for (const q of c.pax) {
      const x = { ...q, d: at(q.dName), x: at(q.xName) };
      if (!x.d && !q.dName) { const di = L.pickDest(p, 0, r); x.d = di == null || di < 0 ? null : p.run.stops[di].station; if (x.d) x.dName = this.infra.stationById[x.d]?.name; } // reist 'verder dan de route': nu een echte halte op dit deel
      const o = L.occOf(p, x.car), plan = p._plan.find(k => k.ci === x.car);
      if (plan && x.seat >= 0 && x.seat < plan.seats && !o.used.has(x.seat)) o.used.add(x.seat); else if (plan && x.seat < 0) o.stand++; else L.seat(p, x);
      p.pax.push(x); L.seq = Math.max(L.seq, x.id || 0);
    }
    L.sync(p); p.paxVer = (p.paxVer || 0) + 1;
  }
  spawnPlayerTrain(cfg) {
    const tr = this.traffic, run = this.playerRun, inf = this.infra;
    const st = inf.stationById[run.stops[0].station];
    // perron vrijmaken indien nodig
    for (const o of tr.trains.slice()) { if (o.dir !== run.dir) continue; if (Math.abs(o.sFront - st.s) < st.platLen / 2 + st.maxTrans + 600) tr.remove(o, 'clear'); }
    tr.ilk.updateOccupancy(tr.trains);
    run.spawned = false; run.cancelled = false; run.spawnTime = this.time;
    const sim = tr.createTrain(run); sim.player = true; sim.autoDoors = this.mode === 'conductor'; sim.conductorMode = this.mode === 'conductor';
    if (!tr.placeAtStation(sim, run.stops[0], true)) { sim.sFront = st.tracks.find(x => x.dir === run.dir && x.main).stopS; sim.assign[st.id] = inf.mainTrack(st, run.dir); sim.state = 'dwell'; sim.doors = 1; sim.doorTarget = 1; sim.dwellUntil = run.stops[0].dep; }
    sim.dwellUntil = run.stops[0].dep; run.spawned = true; tr.add(sim); this.playerTrain = sim; this.startStation = st; sim.doorSide = sim.assign[st.id]?.doorSide || 1;
    if (this.mode === 'conductor') { sim.autopilot = true; }
    bus.emit('player:train', sim);
  }
  // ---------------- dienstregeling-info ----------------
  departures(stationId, window = 3600, n = 12) {
    const T = this.time, out = [];
    for (const r of this.runs) {
      if (r.lineId === 'PLAYER' && this.mode !== 'driver' && this.mode !== 'conductor' && !r.player) continue;
      if (r.freight) continue; /* 9.6.2: goederentreinen staan niet op reizigersborden */ const k = r.stops.findIndex(s => s.station === stationId); if (k < 0) continue; const sp = r.stops[k]; if (sp.dep == null) continue;
      const sim = this.traffic.byId.get(r.id); const delay = sim ? Math.max(0, sim.delay || 0) : 0;
      if (sim && sim.stopIdx > k) continue; if (sp.dep + delay < T - 30 || sp.dep > T + window) continue;
      const pc = this.platformChanges.get(stationId + '|' + r.id); const trackId = pc || sp.trackId; const tr = this.infra.stationById[stationId].tracks.find(x => x.id === trackId);
      const vias = r.stops.slice(k + 1, -1).map(s => s.name.replace(' Hbf', '')); const via = vias.slice(0, 2).join(' – ');
      // 9.6.2: binnenrijdend (AI-trein < 1,5 km vóór het station en rijdend) / instappen (staat aan het perron)
      const stS = r.stops[k].s; const atSt = sim && sim.stopIdx === k; const arriving = !!(atSt && sim.state !== 'dwell' && stS != null && Math.abs(stS - sim.sFront) < 1500); const boarding = !!(atSt && sim.state === 'dwell');
      // 9.8 Station Experience 2.0: verwachte tijd gesynchroniseerd met het verkeer (nooit in het verleden, niet vóór het einde van de halte)
      const exp = expectedDeparture({ time: sp.dep, delay, boarding, cancelled: r.cancelled }, T, sim); const delay98 = exp == null ? delay : Math.max(0, Math.round(exp - sp.dep));
      out.push({ time: sp.dep, arr: sp.arr ?? null, delay: delay98, delayRun: delay, train: r.id, trainId: r.id, dest: r.dest, track: tr ? tr.no : sp.track, trackId, via, vias, arriving, boarding, changedFrom: pc && pc !== sp.trackId ? sp.track : null, note: r.cancelled ? noteText(this.infra.stationById[stationId], 'cancelled') : pc ? noteText(this.infra.stationById[stationId], 'change') : '', run: r, cancelled: r.cancelled });
    }
    return out.sort((a, b) => a.time - b.time).slice(0, n);
  }
  // 9.6.2: aankomsten (aankomstbord in de hal): uit het gesimuleerde verkeer, met herkomst, vertraging en 'binnenrijdend'/'aangekomen'
  arrivals(stationId, window = 3600, n = 12) {
    const T = this.time, out = []; const st = this.infra.stationById[stationId]; if (!st) return out;
    for (const r of this.runs) {
      if (r.freight || r.lineId === 'PLAYER' && !r.player) continue;
      const k = r.stops.findIndex(s => s.station === stationId); if (k <= 0) continue; const sp = r.stops[k]; if (sp.arr == null) continue;
      const sim = this.traffic.byId.get(r.id); const delay = sim ? Math.max(0, sim.delay || 0) : 0;
      if (sim && sim.stopIdx > k) continue; const atSt = sim && sim.stopIdx === k; const boarding = !!(atSt && sim.state === 'dwell');
      if (!boarding && sp.arr + delay < T - 30) continue; if (boarding && T > (sp.dep ?? sp.arr) + delay + 60) continue; if (sp.arr > T + window) continue;
      const pc = this.platformChanges.get(stationId + '|' + r.id); const trackId = pc || sp.trackId; const tr = st.tracks.find(x => x.id === trackId);
      const prev = r.stops.slice(Math.max(1, k - 2), k).map(s => s.name.replace(' Hbf', '')).join(' – ');
      const arriving = !!(atSt && sim.state !== 'dwell' && sp.s != null && Math.abs(sp.s - sim.sFront) < 1500);
      out.push({ time: sp.arr, delay, train: r.id, trainId: r.id, dest: r.origin || r.stops[0].name, via: prev, track: tr ? tr.no : sp.track, trackId, arriving, boarding, changedFrom: pc && pc !== sp.trackId ? sp.track : null, run: r, cancelled: r.cancelled });
    }
    return out.sort((a, b) => a.time - b.time).slice(0, n);
  }
  // 9.1: wat de borden tonen – in Live World de echte vertrekken (indien beschikbaar), anders de gesimuleerde dienstregeling
  boardDepartures(stationId, window = 3600, n = 12) { const L = this.liveWorld?.boardFor(stationId); if (L && L.length) { const r = L.filter(d => d.time <= this.time + window).slice(0, n); r.live = L.live; return r; } return this.departures(stationId, window, n); }
  trainById(id) { return this.traffic.byId.get(id) || null; }
  platformChanged(stId, trainId, trackId) { const p = this.platformChanges.get(stId + '|' + trainId); return p && p !== trackId ? p : null; }
  // ---------------- gebeurtenissen ----------------
  onTraffic(type, d) {
    if (type === 'platformChange') { this.platformChanges.set(d.st.id + '|' + d.train.id, d.to.id); if (this.nearStation(d.st)) { const parts = stationText('platformChange', d.st, { from: d.from.no, to: d.to.no, train: d.train.run.line || d.train.run.id, dest: d.train.run.dest }); audio.announceParts(parts, () => bus.emit('announce', { de: joinText(parts), txt: t('ann.platformChange', { train: d.train.id, track: d.to.no }) }), { channel: 'station', station: d.st.id, prio: PRIO.safety, key: 'pc|' + d.st.id + '|' + d.train.id + '|' + d.to.id }); } }
    if (type === 'doorsOpen') { const v = this.views.get(d.id); const sv = this.stationAt(d); if (v && sv && d.state === 'dwell') { const n = d.lastAlight ? Math.min(30, d.lastAlight.length) /* 9.7: echte uitstappers */ : Math.round(Math.min(30, (d.passengers || 20) * 0.25 * Math.random() + 2)); this.crowds.spawnAlighting(sv, v, d, n); } if (d === this.playerTrain || (this.passengerTrain && d === this.passengerTrain)) audio.doorHiss(); }
    if (type === 'doorsClosed' && (d === this.playerTrain || d === this.passengerTrain)) { audio.doorBeep(1, d.spec); audio.doorClose(); }
    if (type === 'doorsWarn') { const mine = d === this.playerTrain || d === this.passengerTrain; const near = !mine && this.views.has(d.id) && Math.abs(d.sFront - (this.world?.camS ?? 1e9)) < 120; if (mine || near) audio.doorBeep(Math.max(2, Math.round((d.doorProf?.warn || 2.5) / 0.32)), d.spec); /* 9.6.2: sluitwaarschuwing */
      if (near) this.platformWhistle(d); }
    if (type === 'arrive' && d.train === this.passengerTrain) this.onPassengerArrive && this.onPassengerArrive(d);
    if (type === 'spawn' || type === 'despawn') bus.emit('traffic:' + type, d);
    bus.emit('traffic', { type, d });
  }
  onDisruption(e, what) { bus.emit('disruption', { e, what }); }
  stationAt(sim) { const stop = sim.nextStop; if (!stop) return null; return this.stationViews.get(stop.station) || null; }
  nearStation(st) { return this.stationViews.has(st.id); }
  announceStation(st, de, txt, lang) { audio.announce(de, () => bus.emit('announce', { de, txt }), lang, { channel: 'station', station: st?.id }); }
  // 9.6.2: vertrekprocedure op het perron: de treinbegeleider fluit (BE/FR/LU/NL); in DE/AT/CH 'Zurückbleiben' via de omroep van de trein
  platformWhistle(sim) { const st = this.infra.stationById[sim.run?.stops?.[sim.stopIdx]?.station]; const cc = st?.cc || 'DE'; if (/BE|FR|LU|NL|IT/.test(cc)) audio.whistle?.(); }
  // 9.6.2: welke omroepen hoort de speler? stationsluidsprekers alleen in/bij het station (niet vanuit een rijtuig), treinomroep alleen in die trein, cabine alleen in de cabine
  annAudible(it) {
    const P = this.player, inCar = P?.space?.kind === 'car', mySim = inCar ? P.space.view?.sim : (this.mode === 'driver' ? this.playerTrain : this.passengerTrain || null);
    if (it.channel === 'cab') return this.mode === 'driver' && (!it.train || it.train === this.playerTrain);
    if (it.channel === 'train') return !it.train || it.train === mySim || (this.mode === 'conductor' && it.train === this.playerTrain);
    if (it.channel === 'station') { if (!it.station) return !inCar; if (inCar || (this.mode === 'driver' && !P?.space)) return false; const st = this.infra.stationById[it.station]; if (!st) return false; return Math.abs(st.s - (this.world?.camS ?? st.s)) < 450; }
    return true;
  }
  // 9.6.2: automatische stationsomroepen uit de borden (binnenrijdend, vertraging, afgeschaft) – enkel voor stations waar de speler is
  stationAnnouncements(sv, deps) {
    if (!deps || deps.live || !settings.voice && !settings.subtitles) return; const st = sv.st; if (Math.abs(st.s - (this.world?.camS ?? 1e9)) > 450) return;
    const hhmm = (x) => fmtTime(x, false);
    // 9.8 Station Experience 2.0: planning als zuivere functie (experience98.js) + doorrijdende treinen
    const passing = passingTrains(this.traffic.trains, st); const plan = planStationAnnouncements({ deps, now: this.time, passing, stId: st.id }); this.annPlan98 = plan;
    const valid = { stDepart: d => () => this.trainById(d.trainId)?.state === 'dwell', stArriving: d => () => !this.trainById(d.trainId) || this.trainById(d.trainId).state !== 'dwell', stPassing: d => () => { const t = this.trainById(d.trainId); return !!t && !t.inactive && (st.s - t.sFront) * t.dir > -50; } };
    valid.stPassingTrack = valid.stPassing;
    for (const a of plan) { const d = a.d; const vars = a.kind.startsWith('stPassing') ? { track: d.track } : { train: d.train, dest: d.dest, track: d.track, time: hhmm(d.time), min: Math.round(d.delay / 60) };
      const parts = stationText(a.kind, st, vars); audio.announceParts(parts, () => bus.emit('announce', { de: joinText(parts), txt: joinText(parts) }), { channel: 'station', station: st.id, prio: a.prio, key: a.key, maxAge: a.maxAge, cooldown: a.kind.startsWith('stPassing') ? 300 : 1800, valid: valid[a.kind]?.(d) }); }
  }
  // ---------------- camera ----------------
  initCameraFor(cfg) {
    if (this.mode === 'driver') this.setCam(settings.hud === 'off' ? 'cab' : 'cab');
    else if (this.mode === 'conductor') { this.setCam('fp'); this.pendingSpace = () => this.enterTrainAt(this.playerTrain, 1); }
    else if (this.mode === 'passenger' || this.mode === 'free') { this.setCam('fp'); const st = (this.infra.stationById[cfg.from] || this.infra.stations.find(x => x.passenger && x.layout) || this.infra.stations[0]); this.startStation = st; this.camWorldOverride = this.route.pos(st.s, (st.buildingSide || 1) * 70, 2, {}); this.pendingSpace = () => this.enterStationPlaza(st); }
    else if (this.mode === 'dispatcher') { this.setCam('drone'); const st = this.infra.stationById[cfg.from] || this.infra.stations[Math.floor(this.infra.stations.length / 2)]; this.camWorldOverride = this.route.pos(st.s, 0, 0, {}); this.dispFocus = st.s; }
  }
  setCam(m) { if (this.camera && m !== this.camMode && !(settings.camBlend === false)) { this._blend = { t: 0.35, T: 0.35, p: this.camera.position.clone(), q: this.camera.quaternion.clone(), ox: ORIGIN.x, oz: ORIGIN.z }; } const prevW = (m === 'free' || m === 'photo') && this.camMode !== 'free' && this.camMode !== 'photo' ? { ...this.cameraWorld() } : null; const keepLook = (m === 'fp' || m === 'seat' || m === 'tp') && this.player?.space; /* 9.3: lopen/zitten: kijkrichting van de speler behouden */ this.camMode = m; this.cam.yaw = keepLook ? this.player.yaw : m === 'side' ? Math.PI / 2 : 0; this.cam.pitch = keepLook ? (this.player.pitch || 0) : m === 'chase' ? 0.22 : m === 'drone' ? 0.95 : m === 'side' ? 0.08 : m === 'cab' ? (settings.cabPitch ?? -5) * Math.PI / 180 : 0; if (m === 'cab' && this.camera) { this.camera.fov = settings.cabFov || 62; this.camera.updateProjectionMatrix(); } this.cam.dist = 1; this.tsPos = null; this.cinT = 0; if (m === 'free' || m === 'photo') { const p = prevW || this.cam.free || this.cameraWorld(); /* v4-fout: cameraWorld() gaf in vrije modus nog null terug */ this.cam.free = { x: p.x, y: p.y, z: p.z, yaw: 0, pitch: 0 }; } bus.emit('cam', m); }
  cameraWorld() {
    if (this.camWorldOverride && !this.player?.space && this.camMode !== 'free') return this.camWorldOverride;
    if (this.camMode === 'free' || this.camMode === 'photo') return this.cam.free;
    if (this.player?.space && (this.camMode === 'fp' || this.camMode === 'tp' || this.camMode === 'seat')) { const e = this.player.eyeWorld(); return { x: e.x + ORIGIN.x, y: e.y, z: e.z + ORIGIN.z }; }
    const tr = this.focusTrain(); if (tr) { const p = this.route.pos(tr.sFront, this.infra.latAt(tr.sFront, tr.dir, tr.assign), 3); return p; }
    return this.camWorldOverride || this.route.pos(this.world?.camS || 3000, 0, 3, {});
  }
  focusTrain() { return this.playerTrain || this.passengerTrain || this.followTrain || null; }
  // ---------------- per frame ----------------
  frame(dt) {
    if (!this.running) return;
    const realDt = Math.min(0.1, dt); this.t += realDt; audio.ann.audible = this._annAud || (this._annAud = (it) => this.annAudible(it)); audio.annTick(this.t); /* 9.6.2: omroepwachtrij */
    if (!this.paused) {
      this.accum += realDt * this.timeScale; let n = 0;
      while (this.accum >= SIM_DT && n < 40) { const T = this.traffic.trains; for (let i = 0; i < T.length; i++) { T[i]._sPrev = T[i].sFront; T[i]._dPrev = T[i].dir; } this.simStep(SIM_DT); this.accum -= SIM_DT; n++; }
      if (n >= 40) this.accum = 0;
    }
    // 7.0 Smooth Motion: vaste fysicastap (SIM_DT) + interpolatie van de weergave (alpha), zodat de trein bij 30/60/120 FPS even vloeiend beweegt.
    // Volgorde: invoer/modus -> wereld (kan de floating origin verschuiven) -> treinen plaatsen (geïnterpoleerd) -> camera vanuit die
    // actuele treintransformatie -> rest -> renderen. Vroeger kwam de camera vóór het plaatsen: één frame achter op de cabine (trillen).
    this.simAlpha = this.paused || this.noInterp ? 1 : Math.min(1, Math.max(0, this.accum / SIM_DT)); // noInterp: alleen voor de vergelijkingstest (gedrag van 6.0)
    this.modeFrame && this.modeFrame(realDt);
    this.updateWorld(realDt);
    this.ensureStations(); this.updateViews();
    this.updateCamera(realDt);
    this.updateSeeThrough(realDt);
    this.liveWorld?.update(realDt);
    this.updateStationsAndPeople(realDt);
    this.updateAtmosphere(realDt);
    this.updateAudio(realDt);
    { const ft = this.focusTrain(); if (ft && this.route) { const T = this.r.trainPts || (this.r.trainPts = new Float32Array(15)), L = ft.len || 100, o = {}; // 10.0: eigen trein voor de bewegingsonscherpte (rendercoördinaten)
      for (let i = 0; i < 5; i++) { const s = ft.sFront - ft.dir * L * i / 4; this.route.pos(s, this.infra.latAt(s, ft.dir, ft.assign), 2, o); T[3 * i] = o.x - ORIGIN.x; T[3 * i + 1] = o.y; T[3 * i + 2] = o.z - ORIGIN.z; } } else this.r.trainPts = null; }
    this.r.frameDt = realDt; this.r.simAcc = (this.r.simAcc || 0) + realDt; /* opgeteld tot het volgende gerenderde frame (WebGPU kan frames overslaan) */ this.r.paused = !!this.paused; // 10.0: bewegingsonscherpte volgt de echte frametijd, niet in pauze
    this.r.render();
    if (settings.autoSave && performance.now() - this.lastSave > 300000 && /* 9.6.2: elke 5 min */ this.mode !== 'dispatcher' && !this.cfg.exam) { this.lastSave = performance.now(); bus.emit('autosave'); }
  }
  simStep(h) {
    this.time = this.traffic.time + h;
    const wxS = this.focusTrain?.()?.sFront ?? this.world?.camS ?? 0; this.ctx.leafLocal = leafFactor(this.weather.season, this.weather.wet, wxS, 1); // 9.7: bladfilm plaatselijk
    { const A = adhesionState(this.weather, this.ctx.leafLocal); this.ctx.adhState = A.state; this.ctx.adhesion = Math.min(A.factor, this.weather.adhesion() + 0.1); } // 9.2: adhesietoestand (droog/nat/sneeuw/blad/ijs)
    this.modeStep && this.modeStep(h);
    this.traffic.step(h);
    this.disruptions.update(h, this.weather); this.control?.update(h); this.studioTick?.();
    this.weather.update(h, { s: wxS, hour: ((this.time / 3600) % 24 + 24) % 24 }); windFromWeather(WIND, this.weather.s); { const ws = this.wind = this.weather.windState(), R = this.route; this.ctx.windAt = R ? (s, dir) => { const c = windComponents(ws.ms * 3.6, ws.dir, R.heading(s), dir); return c; } : null; } // 10.0 wind in de fysica // 9.0: bomen/gras bewegen met de windsterkte van het weer (windstil bij mist, hevig bij storm)
    // 9.0: live weer verandert geografisch tijdens de reis: elke 10 spelminuten opnieuw op de positie van de trein (offline → huidig weer blijft)
    if (this.liveRoute && (this.liveT = (this.liveT || 0) + h) > 600 && !this.liveBusy) { this.liveT = 0; const tr = this.focusTrain && this.focusTrain(); const near = tr && this.liveRoute.reduce((b, st) => { const v = this.infra.stationById[st.id]; const d = v ? Math.abs(v.s - tr.sFront) : 1e12; return d < b.d ? { d, st } : b; }, { d: 1e12, st: null }).st;
      if (near) { this.liveBusy = true; liveWeather(near.lat, near.lon).then(v => { this.liveBusy = false; if (!v || !v.type) return; this.liveWx = v; if (v.type !== this.weather.type) { this.weather.set(v.type); this.weather.applyLive(v); bus.emit('toast', { text: `${t('weather.live')} ${near.name}: ${t('weather.' + v.type)} · ${Math.round(v.temp)} °C`, kind: 'info' }); } else this.weather.applyLive(v); }); } }
  }
  updateWorld(dt) {
    const cw = this.cameraWorld(); const dir = new THREE.Vector3(); this.camera.getWorldDirection(dir);
    this.world.update(dt, { x: cw.x, z: cw.z }, dir, this.t); for (const k of this.world.city?.trams || []) k.update(this.time, this.tramExtra ? this.tramExtra(k) : []);
    // 9.3: levende stad – wegverkeer over het echte wegennet en voetgangers met dagroutines rond de speler
    if (this.world.city && !this.cityLife && this.cfg.cityLife !== false) { const g = gfx(); this.cityLife = new CityLife(this.world.city, this.scene, { crowd: this.crowd, cars: Math.round(40 + 110 * (g.buildings ?? 0.6)), peds: Math.round(60 + 180 * (g.buildings ?? 0.6)) }); }
    if (this.cityLife && this.player?.space) { const P = this.player, pw = P.space.kind === 'city' ? P.p : P.space.kind === 'station' ? P.space.sv.toWorld(P.p.x, P.p.y, P.p.z) : cw; this.cityLife.update(this.paused ? 0 : dt * Math.min(this.timeScale, 4), P, (this.time % 86400) / 3600, 1, pw); } // 9.3: Kusttram
    if (this.assets) this.assets.update(dt, new THREE.Vector3(cw.x - ORIGIN.x, cw.y, cw.z - ORIGIN.z));
    if (this.traffic) this.world.updateCrossings(this.traffic.trains, dt, this.t);
    if (this.traffic) this.world.updatePoints(this.traffic.trains, this.traffic.ilk, dt);
  }
  // stations rond de camera laden/opruimen
  ensureStations(force) {
    if (!this.stTimer || force) this.stTimer = 0; this.stTimer -= 1; if (this.stTimer > 0 && !force) return; this.stTimer = 20;
    const s = this.world.camS; const MP = memProfile(); /* 10.2: afstanden volgen geheugenprofiel en -druk */
    for (const st of this.infra.stations) {
      if (!st.passenger) continue; const d = Math.abs(st.s - s); const has = this.stationViews.has(st.id);
      if (!has && d < MP.stWake) { const sv = new StationView({ route: this.route, infra: this.infra, assets: this.assets, terrain: this.world.W.terrain, feat: this.world.W.feat }, st, this.scene); this.stationViews.set(st.id, sv); sv.dispT = 0; }
      else if (has && d > MP.stSleep && !(this.player.space?.sv?.st === st)) { const sv = this.stationViews.get(st.id); this.crowds.clearStation(sv); sv.dispose(); this.stationViews.delete(st.id); }
    }
  }
  // treinen rond de camera weergeven
  updateViews(force) {
    const cw = this.cameraWorld(); const nr = this.route.nearest(cw.x, cw.z, 20); const s = nr ? nr.s : this.world.camS;
    const max = gfx().aiRender, want = [];
    for (const tr of this.traffic.trains) { const d = Math.min(Math.abs(tr.sFront - s), Math.abs(tr.sFront - tr.dir * tr.len - s)); if (tr === this.playerTrain || tr === this.passengerTrain || d < 3500) want.push([tr, tr === this.playerTrain || tr === this.passengerTrain ? -1 : d]); }
    want.sort((a, b) => a[1] - b[1]); const keep = new Set(want.slice(0, max + 1).map(w => w[0].id));
    for (const [id, v] of this.views) if (!keep.has(id) || !this.traffic.byId.has(id)) { v.dispose(); this.views.delete(id); audio.dropAI(id); }
    for (const [tr] of want.slice(0, max + 1)) { if (!this.views.has(tr.id)) { const v = new TrainView(tr, this.catalog, this.scene); this.views.set(tr.id, v); } }
    const night = this.r.nightF || 0;
    const al = this.simAlpha ?? 1;
    this.updateCutViews(s);
    for (const [id, v] of this.views) { const sim = v.sim; const sNow = sim.sFront, sR = renderS(sim, al); const prev = v.prevS ?? sR; sim.sFront = sR; try { v.place(this.route, this.infra); } finally { sim.sFront = sNow; } v.animate(this.lastDt || 0.016, Math.abs(sR - prev), this.t); v.setLights(night, sim === this.playerTrain && this.mode === 'driver' && this.D ? this.D.lights : 1, Math.abs(sR - s) < 600 ? (this.tunnelF || 0) : 0); if (v.updateDisplays) v.updateDisplays(this.lastDt || 0.016, this.time, Math.max(night, this.tunnelF || 0), Math.abs(sR - s), this.infra, this.t); v.prevS = sR; v.sRender = sR; sim.doorSide = this.doorSideFor(sim); }
  }
  // 9.2: opgestelde wagens in zijsporen (stilstaande pseudo-treinen; alleen binnen 2,5 km van de camera)
  cutSim(c) { const base = this.catalog.byId.br187 || this.catalog.trains.find(x => (x.formation || []).some(f => f.startsWith('wag_'))); return { id: c.id, dir: c.into, sFront: c.sFar, len: c.len, siding: c.siding, assign: {}, spec: { ...base, formation: c.formation, lengthM: c.len }, run: { dest: '', line: '' }, phys: { v: 0 }, doors: 0, pantoUp: false }; }
  updateCutViews(s) {
    if (!this.net || !this.cutViews) return; const live = new Set(this.net.cuts);
    for (const [c, v] of this.cutViews) if (!live.has(c) || Math.abs(c.sFar - s) > 2800) { v.dispose(); this.cutViews.delete(c); }
    for (const c of this.net.cuts) if (!this.cutViews.has(c) && Math.abs(c.sFar - s) < 2500) { try { const v = new TrainView(this.cutSim(c), this.catalog, this.scene); v.place(this.route, this.infra); this.cutViews.set(c, v); } catch (e) { console.warn('cut', e.message); } }
  }
  doorSideFor(sim) { const stop = sim.nextStop; const st = stop && this.infra.stationById[stop.station]; const tr = st && (sim.assign[st.id] || st.tracks.find(x => x.id === stop.trackId)); if (sim.state === 'dwell') { const prevStop = sim.run.stops[sim.stopIdx]; const st2 = prevStop && this.infra.stationById[prevStop.station]; const tr2 = st2 && sim.assign[st2.id]; if (tr2) return tr2.doorSide || 1; } return tr?.doorSide || 1; }
  updateStationsAndPeople(dt) {
    const svs = [...this.stationViews.values()]; const camW = this.cameraWorld();
    for (const sv of svs) if (sv.vert) sv.vert.update(this.paused ? 0 : dt, this.player); // 8.0: liften en roltrappen
    for (const sv of svs) if (sv.updaters) for (const u of sv.updaters) { try { u(this.paused ? 0 : dt, this); } catch (e) { /* 10.0: stationsanimaties (deuren) mogen het spel niet stoppen */ } }
    { const cs = this.world?.camS ?? 0; const inSt = this.player?.space?.sv; for (const sv of svs) { const d = Math.abs(sv.st.s - cs); if (sv !== inSt && d > 900) sv.sleepDisplays?.(true); else if (d < 700 || sv === inSt) { if (sv.sleepDisplays?.(false)) sv.dispT = 0; } } } // 10.2: borden op afstand slapen
    for (const sv of svs) { sv.dispT -= dt; if (sv.dispT <= 0) { sv.dispT = 1; /* 9.6.2: borden elke s hertekenen (knipperen), gegevens elke 4 s */ sv.depT = (sv.depT ?? 0) - 1; if (sv.depT <= 0 || !sv._deps) { sv.depT = 4; sv._deps = this.boardDepartures(sv.st.id, 7200, 24); sv._arrs = sv.displays?.some(d => d.kind === 'arrivals') ? this.arrivals(sv.st.id, 7200, 12) : null; } sv.updateDisplays(sv._deps, this.time, null, this.t, sv._arrs); this.stationAnnouncements(sv, sv._deps); } }
    { const near = svs.reduce((b, sv) => !b || Math.abs(sv.st.s - (this.world?.camS ?? 0)) < Math.abs(b.st.s - (this.world?.camS ?? 0)) ? sv : b, null); tickClocks(this.time, near?.st?.cc || this.infra?.stations?.[0]?.cc); } // 9.8: werkende stationsklokken
    // 9.6.2: machinist hoort de automatische reizigersomroep van de eigen trein zacht via de cabineluidspreker
    this.cabPaT = (this.cabPaT || 0) - dt; if (this.mode === 'driver' && this.playerTrain && this.cabPaT <= 0) { this.cabPaT = 1; const sim = this.playerTrain, nx = sim.nextStop; if (nx && sim.state === 'run' && !sim.run.freight) { const d = sim.dir * ((sim.stopTarget ?? nx.s) - sim.sFront); const st = this.infra.stationById[nx.station]; if (st && d > 0 && d < 1500) { const side = (sim.assign[nx.station]?.doorSide || 1) > 0 ? 'right' : 'left'; const parts = stationText(nx.dep == null ? 'terminus' : 'arriving', st, { st: nx.name, side }); audio.announceParts(parts, () => bus.emit('announce', { de: joinText(parts), txt: joinText(parts) }), { channel: 'cab', train: sim, prio: PRIO.info, key: 'cabpa|' + sim.id + '|' + nx.station }); } } }
    this.crowds.update(this.paused ? 0 : dt * Math.min(this.timeScale, 4), svs.filter(sv => Math.abs(sv.st.s - this.world.camS) < 1500), this.views);
    this.paxSyncT = (this.paxSyncT ?? 0) - dt; if (this.paxSyncT <= 0 && this.syncTrainPax) { this.paxSyncT = 0.5; for (const v of this.views.values()) if (v.interiorsBuilt) this.syncTrainPax(v); } // 9.7: reizigers in de trein volgen het register
    this.crowd.update(dt * Math.min(this.timeScale, 4), { x: camW.x - ORIGIN.x, z: camW.z - ORIGIN.z }, 260);
  }
  updateAtmosphere(dt) {
    const sun = sunDirection(this.day, this.time); const atm = this.weather.atmosphere();
    if (this.r.setNightSky && (!this._nsT || Math.abs(this.time - this._nsT) > 20)) { this._nsT = this.time; this.r.setNightSky(nightSky(this.day, this.time, 53, this.cfg?.year || 2026)); } // 10.0: maan + sterren (zelfde breedte als sunDirection)
    this.r.setAtmosphere(sun, atm, this.time);
    if (this.route?.pos) { try { FOGH.g.y = this.route.pos(this.world.camS, 0, 0, {}).y; } catch (e) { /* buiten de route */ } } // 10.0: grondmist op spoorhoogte
    // tunnel: daglicht en omgevingslicht dimmen naar diepte in de tunnel (route.tunnelDepth 0..1)
    // 8.1: vloeiende overgang (geen sprong bij in-/uitrijden) en donkere tunnelmist. Vroeger bleef de mistkleur de heldere
    // horizonkleur terwijl de mistafstand naar 250 m zakte: in lange tunnels werd het beeld vanuit de cabine bijna volledig wit.
    /* RC2+: alleen verduisteren als de camera echt in de tunnelbuis zit. Een vrije camera boven of naast een tunnel (luchtbeeld van Brussel-Centraal,
       Lille-Europe) gaf vroeger een zwart beeld omdat alleen de routepositie telde. */
    let inTube = true; if (this.world.camLat != null && this.route.pos) { if (!(this.world.camLat < 14)) inTube = false; else { try { inTube = (this.world.camY ?? 0) - this.route.pos(this.world.camS, 0, 0, {}).y < 12; } catch (e) { /* buiten de route */ } } }
    const tdRaw = inTube && this.route.tunnelDepth ? this.route.tunnelDepth(this.world.camS) : 0; const td = this.tunnelF = tunnelBlend(this.tunnelF || 0, tdRaw, dt);
    if (td > 0.001) { const k = 1 - td * 0.96; this.r.sun.intensity *= k; this.r.hemi.intensity = this.r.hemi.intensity * k + td * 0.22; this.r.hemi.color.lerp(TUNNEL_AMB, td); this.r.hemi.groundColor.lerp(TUNNEL_AMB, td);
      this.r.scene.fog.color.lerp(TUNNEL_FOG, Math.min(1, td * 1.15)); this.r.scene.fog.far = Math.max(600, this.r.scene.fog.far * (1 - td * 0.8)); this.r.scene.fog.near = Math.min(this.r.scene.fog.near, this.r.scene.fog.far * 0.3); this.r.renderer.toneMappingExposure = lerp(this.r.renderer.toneMappingExposure, 1.15, eyeAdapt(this, td, dt)); } // v4-fout: near > far maakte alles mistig in/bij tunnels
    const camW = this.cameraWorld(); this.r.followSun(new THREE.Vector3(camW.x - ORIGIN.x, camW.y, camW.z - ORIGIN.z));
    this.r.updateEnv(); if (this.r.scene.environment) this.r.scene.environmentIntensity = 1 - (this.tunnelF || 0) * 0.9; const night = Math.max(this.r.nightF, this.tunnelF || 0);
    setNightWindows(Math.max(0, night * 1.3 - 0.1) + (atm.darkness > 0.4 ? 0.3 : 0)); setStationNight(Math.min(1, Math.max(0, night * 1.3 - 0.1) + (atm.darkness > 0.4 ? 0.3 : 0))); setOsmNight(Math.min(0.7, Math.max(0, this.r.nightF * 0.9 - 0.05) + (atm.darkness > 0.4 ? 0.2 : 0))); { const cf = Math.min(1, Math.max(0, this.r.nightF * 1.1 - 0.05) + (atm.darkness > 0.4 ? 0.25 : 0)); setCityNight(cf); setLod1Night(cf); } /* 9.3 stadslaag */ /* 9.0: ook de echte OSM-gebouwen (werd nooit aangeroepen) */ TRAIN_GLASS.emissiveIntensity = Math.max(night * 0.5 + atm.darkness * 0.2, (this.tunnelF || 0) * 0.45); /* 9.6.2: binnenverlichting ook in tunnels zichtbaar */
    mat('lampWarm').emissiveIntensity = night * 2.5;
    { const W = this.weather.s || {}; setStationLight100({ night: this.r.nightF || 0, dark: atm.darkness || 0, cloud: W.cloud || 0, rain: W.rain || 0, snow: W.snow || 0, hour: (this.time / 3600) % 24, day: this.dayType }); } // 10.0 dynamische stationsverlichting
    // natheid: wegen/perrons glanzender
    { const W = this.weather.s || {}; setLightVolumes(settings.lightVolumes === false || this.r?.g?.lightVolumes === false ? 0 : lightVolumeIntensity(this.r?.nightF || 0, W.fog || 0, W.rain || 0, W.snow || 0)); } // 10.0 lichtkegels in mist/regen
    const wet = this.weather.wet; if (this.r) this.r.wetF = Math.max(wet, this.weather.s?.rain ? 0.3 : 0); for (const k of ['paving', 'asphalt', 'concrete']) { const m = mat(k); m.roughness = 1 - wet * 0.55; } { const rm = mat('rail'); rm.roughness = 0.38 - wet * 0.22; } /* 9.6.2: natte spoorstaven spiegelen de koplampen */
    for (const k of ['paving', 'asphalt', 'concrete']) applySurfaceFx(mat(k), { puddle: true }); applySurfaceFx(this.world.terrainMat, { puddle: true }); for (const k of ['ballast', 'sleepers', 'concreteDark', 'tactile', 'brick', 'plaster', 'roofTiles', 'wood', 'noiseWall']) applySurfaceFx(mat(k)); /* 9.7: natte materialen + sneeuw */ updateSurfaceFx(this.weather, this.time, this.r.nightF || 0); setGrime(this.cfg.grime ?? settings.trainGrime ?? 0.35); // 7.x: plassen + sneeuwophoping
    this.flashLight.intensity = this.weather.flash * 3;
    // koplamp van de focus-trein
    const ft = this.focusTrain(); const v = ft && this.views.get(ft.id);
    // 9.6.2: koplamp aan de kop in rijrichting (vroeger: bij dir < 0 het laatste rijtuig, dus naar achteren), dim-/grootlicht, lichtbundel in mist
    const beam = ft === this.playerTrain && this.mode === 'driver' && this.D ? this.D.lights : 1; const fogAmt = Math.min(1, (this.weather?.s?.fog || 0) + (this.weather?.s?.rain || 0) * 0.3);
    if (v && beam > 0 && (night > 0.2 || (this.tunnelF || 0) > 0.3)) { const L = v.leadInfo(), c = L.lead.g; const fwd = new THREE.Vector3(L.sign, 0, 0).applyQuaternion(c.quaternion); /* 8.1: aan de neus, niet midden in het rijtuig */
      this.headSpot.position.copy(c.position).addScaledVector(fwd, (L.lead.L || 20) / 2 + 0.6).add(new THREE.Vector3(0, 1.6, 0)); const reach = beam >= 2 ? 160 : 70; this.headSpot.distance = beam >= 2 ? 600 : 300; this.headSpot.angle = beam >= 2 ? 0.26 : 0.36; /* 9.7: lichtverdeling als bij een echte koplamp (weinig licht steil naar de grond vlak voor de neus) */ const bk = beam >= 2 ? 'high' : 'dim'; this.beamMaps = this.beamMaps || {}; if (!(bk in this.beamMaps)) this.beamMaps[bk] = makeBeamTexture(THREE, { halfAngle: this.headSpot.angle, reach, decay: this.headSpot.decay }); if (this.beamMaps[bk] && this.headSpot.map !== this.beamMaps[bk]) this.headSpot.map = this.beamMaps[bk];
      this.headSpot.target.position.copy(this.headSpot.position).addScaledVector(fwd, reach).add(new THREE.Vector3(0, -1.6, 0)); this.headSpot.intensity = (beam >= 2 ? 21000 : 12000) /* 9.7: was 70000/40000 – overbelichting */ * (this.headIntScale ?? 1) * Math.max(night, (this.tunnelF || 0) * 0.5) * (1 - 0.97 * (this.tunnelF || 0));
      const cone = this.beamCone || (this.beamCone = (() => { const g = new THREE.ConeGeometry(5, 34, 20, 1, true); g.translate(0, -17, 0); g.rotateZ(Math.PI / 2); const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xfff3dc, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.FrontSide, fog: false })); m.frustumCulled = false; m.renderOrder = 5; this.scene.add(m); return m; })());
      const op = 0.016 * fogAmt * Math.max(night, (this.tunnelF || 0) * 0.6) * (beam >= 2 ? 1.4 : 1); cone.visible = op > 0.004 && this.camMode !== 'photo'; if (cone.visible) { cone.material.opacity = op; cone.position.copy(this.headSpot.position).add(new THREE.Vector3(0, -0.4, 0)); cone.quaternion.setFromUnitVectors(new THREE.Vector3(1, 0, 0), fwd); /* bundel in mist/regen (eenvoudige lichtkegel, geen volumetrische berekening) */ }
    } else { this.headSpot.intensity = 0; if (this.beamCone) this.beamCone.visible = false; }
    // neerslag
    this.precip.update(dt, this.camera, this.weather, ft ? { x: 0, z: 0 } : null, 1 - (this.r.nightF || 0) * 0.85, { shelter: this.tunnelF || 0, clear: this.camMode === 'cab' ? 2.2 : 0, ground: (x, z) => this.world.groundAt(x + ORIGIN.x, z + ORIGIN.z), spray: this.r.trainPts && settings.spray !== false ? { pts: this.r.trainPts, v: this.focusTrain()?.phys?.v || 0, wet: this.weather.wet } : null });
    // seizoen/sneeuw veranderd -> wereld herbouwen (zelden)
    const snowNow = this.weather.snowCover > 0.45 ? 1 : 0; if (snowNow !== (this.snowState ?? snowNow)) { this.world.setSeason(this.weather.season, snowNow ? this.weather.snowCover : 0); }
    this.snowState = snowNow;
  }
  // 9.8 Sound Engine 2.0: wielslag op ECHTE posities (wissels uit OSM, geïsoleerde lassen bij seinen); luisterauto = cabine of rijtuig van de speler
  trackEv98(ft, inside) {
    const R = this.route; if (!R || !this.infra) return null;
    if (this._tc98?.R !== R) { const c = trackContext(R, this.infra, { vmax: Math.max(0, ...(R.data?.speedProfile || []).map(x => x.kmh || 0)) || 160 }); const neg = (a) => a.map(x => -x).sort((p, q) => p - q); this._tc98 = { R, pos: c, neg: { ...c, points: neg(c.points), irj: neg(c.irj) }, prev: null }; }
    const T = this._tc98, sgn = (ft.dir || 1) < 0 ? -1 : 1, sNow = sgn * ft.sFront, id = ft.id + ':' + sgn;
    const prev = T.prevId === id ? T.prev : null; T.prev = sNow; T.prevId = id; if (prev == null || !(sNow > prev) || sNow - prev > 80) return null;
    const car = inside === 'interior' ? Math.max(0, this.player?.space?.ci ?? 0) : 0;
    const off = axleOffsets().map(o => o + car * 26.4); this.trackStats98 = this.trackStats98 || { frog: 0, irj: 0, joint: 0 };
    const ev = trackEvents(sgn > 0 ? T.pos : T.neg, prev, sNow, off); for (const e of ev) this.trackStats98[e.kind]++; return ev;
  }
  // 9.8: binnenrijdende trein aan het perron van de speler → echte aankomstopname (één keer per aankomst)
  arrival98(v, rel) {
    const P = this.player; if (P?.space?.kind !== 'station' || !audio.S) return; const sim = v.sim, ph = sim.phys; if (!ph) return;
    const kmh = Math.abs(ph.v) * 3.6, d = Math.hypot(rel.x, rel.z); this._arr98 = this._arr98 || new Map(); const last = this._arr98.get(sim.id) || 0, now = performance.now();
    if (kmh > 15 && kmh < 70 && d < 260 && ph.ctl?.brake > 0.1 && now - last > 120000) { if (audio.arrival(rel)) this._arr98.set(sim.id, now); }
  }
  // 10.0 Station Sound Engine: geroezemoes naar het aantal reizigers in de buurt, roltrapbron, regen op dak/luifel
  stationSound100(dt) {
    const P = this.player, sv = P?.space?.kind === 'station' ? P.space.sv : null; if (!audio.ctx) return; if (!sv) { if (this._st100on) { audio.st100.silence(); this._st100on = false; } return; }
    this._st100t = (this._st100t || 0) - dt; if (this._st100t > 0) return; this._st100t = 0.25; this._st100on = true;
    let people = 0; for (const a of this.crowds?.stationAgents?.(sv) || []) if (a.pos && Math.hypot(a.pos.x - P.p.x, a.pos.z - P.p.z) < 30) people++;
    let escDist = Infinity, escW = null; for (const E of sv.vert?.escalators || []) { const cx = (E.c[0] + E.c[1]) / 2, az = (E.aa + E.ab) / 2; const d = E.axis === 'z' ? Math.hypot(cx - P.p.x, az - P.p.z) : Math.hypot(az - P.p.x, cx - P.p.z); if (d < escDist) { escDist = d; escW = E.axis === 'z' ? [cx, (E.ya + E.yb) / 2, az] : [az, (E.ya + E.yb) / 2, cx]; } }
    const under = P.p.y < -1.5, hall = !!this._hall98 && !under;
    const mix = stationMix({ people, hall, under, platform: !hall && !under, escDist, rain: this.weather.s.rain || 0, night: this.r.nightF || 0 });
    let rel = null; if (escW) { sv.group.updateMatrixWorld(); const w = sv.group.localToWorld(new THREE.Vector3(...escW)); rel = w.sub(this.camera.position); }
    audio.st100.update(dt, mix, rel);
  }
  stationDoorSound(sv, D, kind, gy) {
    if (!audio.ctx || this.player?.space?.sv !== sv) return; const w = sv.group.localToWorld(new THREE.Vector3(D.x, gy + 1.5, D.z)); const rel = w.sub(this.camera.position); if (rel.length() > 40) return; audio.st100.door(kind, rel);
  }
  updateAudio(dt) {
    const ft = this.focusTrain(); const inside = this.camMode === 'cab' ? 'cab' : (this.player?.space?.kind === 'car' ? 'interior' : this.player?.space?.kind === 'station' ? 'station' : 'outside');
    audio.setSpace(inside);
    { const P = this.player, sv = P?.space?.kind === 'station' ? P.space.sv : null; audio.setRoom?.(room98({ deck: this.player?.space?.kind === 'car' ? (this.player.deck ?? (this.player.p?.y > 1.9 ? 1 : this.player.p?.y < 0.4 && this.player.space?.car?.decks ? -1 : 0)) : 0, space: inside, tunnel: this.tunnelF || 0, under: !!sv && P.p.y < -1.5, hall: (this._hall98 = !!sv && (sv.style?.canopy === 'hall' || (!!sv.landmark && Math.abs(P.p.x) > sv.st.platLen / 2) || inHall100(sv, P.p))) })); } // 9.7 Sound 6.0
    // 9.6.2: kust (Oostende e.a.: branding + meeuwen), vogels overdag, voetstappen. Kust/vogels elke 2 s herberekend.
    if (!(this._ambT > 0)) { const cs = this.world?.camS ?? 0; this._amb = { coast: coastFactor(this.infra.stations, cs), birds: birdFactor(this.r.nightF || 0, this.weather.s.rain || 0, this.weather.s.wind || 0, this.tunnelF || 0) }; this._ambT = 2; } this._ambT -= dt; const amb = this._amb;
    { const P = this.player; if (P?.space && !P.sitting && (P.space.kind === 'station' || P.space.kind === 'car' || P.space.kind === 'city')) audio.footsteps?.(dt, P.speed || 0, P.space.kind); }
    this.stationSound100(dt); // 10.0 Station Sound Engine
    if (ft) { const ph = ft.phys; const near = inside === 'outside' ? clamp(80 / Math.max(10, this.camera.position.distanceTo(this.views.get(ft.id)?.cars[0].g.position || this.camera.position)), 0.05, 1) : 1; const stn = this.infra.stations.find(s => Math.abs(s.s - ft.sFront) < s.platLen / 2 + s.maxTrans); audio.update(dt, { v: ph.v, trac: ph.trac, brake: ph.ctl.brake, ed: ph.F.ed, sound: ft.spec.sound, radius: this.route.radiusAt(ft.sFront), inSwitch: !!(stn && Object.values(ft.assign).some(tr => !tr.main && Math.abs(ft.sFront - tr.sA) < 60)), releasing: ph.c > 0.3 && ph.ctl.brake < 0.05, near, rain: this.weather.s.rain, windWeather: this.weather.s.wind, stationNear: this.player?.space?.kind === 'station' ? 1 : 0, safety: ft.boiler?.safety, compressor: ft === this.playerTrain && !!this.startup?.comp, tunnel: this.route.tunnelDepth ? this.route.tunnelDepth(ft.sFront) : 0, ...amb, spec: ft.spec, trackEv: this.trackEv98(ft, inside), bridge: !!this.route.bridgeAt?.(ft.sFront), wet: this.weather.s.wet ?? Math.min(1, (this.weather.s.rain || 0) * 1.5), storm: !!this.weather.s.storm || (this.weather.s.rain || 0) > 0.75, hall: this._hall98, weather98: { windKmh: this.weather.s.windKmh, wind: this.weather.s.wind, gustKmh: this.weather.s.gustKmh, rain: this.weather.s.rain, storm: !!this.weather.s.storm || (this.weather.s.rain || 0) > 0.75, snowCover: this.weather.s.snowCover } }); }
    else audio.update(dt, { ...amb, v: 0, trac: 0, brake: 0, sound: 'emu', near: 0, rain: this.weather.s.rain, windWeather: this.weather.s.wind, stationNear: this.player?.space?.kind === 'station' ? 1 : 0 });
    // ruimtelijke AI-treinen
    const camW = this.cameraWorld(); let n = 0; const fwd = new THREE.Vector3(); this.camera.getWorldDirection(fwd); audio.listener(null, fwd, this.camera.up);
    // 9.6.2 geluidsculling: de 6 dichtstbijzijnde AI-treinen binnen 900 m; verder weg wordt de bron vrijgegeven (vroeger: de eerste 6 in lijstvolgorde, en bronnen bleven op hun laatste volume hangen)
    const cand = []; for (const [id, v] of this.views) { if (v.sim === ft) continue; const c = v.cars[Math.floor(v.cars.length / 2)].g.position; const d2 = c.distanceToSquared(this.camera.position); if (d2 < 900 * 900) cand.push([d2, id, v]); } cand.sort((a, b) => a[0] - b[0]); const keepAI = new Set(cand.slice(0, 6).map(e => e[1])); audio.cullAI?.(keepAI);
    for (const [, id, v] of cand.slice(0, 6)) { const c = v.cars[Math.floor(v.cars.length / 2)].g.position; const rel = c.clone().sub(this.camera.position); const vel = new THREE.Vector3(1, 0, 0).applyQuaternion(v.cars[0].g.quaternion).multiplyScalar(v.sim.phys.v * v.sim.dir * (v.cars[0].g.quaternion ? 1 : 1)); void vel; audio.updateAI(id, rel, v.sim.phys.v, null, v.sim.run.freight ? 'freight' : 'pax'); this.arrival98?.(v, rel); } // 9.8: Doppler uit de afstandsverandering (vroeger: richtingsteken dubbel toegepast)
    // 9.0: overwegsignalen in de buurt (echte opnames, ruimtelijk)
    if (audio.S) { const cp = this.camera.position, wp = new THREE.Vector3(); for (const ch of this.world.chunks.values()) if (ch.ready && ch.dyn) for (const c of ch.dyn.crossings) { c.g.getWorldPosition(wp); const rel = wp.sub(cp); if (rel.lengthSq() < 700 * 700) audio.crossing(c, rel); } audio.pruneCrossings(); }
    this.lastDt = dt;
  }
  // ---------------- camera ----------------
  updateCamera(dt) {
    const cam = this.camera, look = this.input.consumeLook(), sens = 0.0028 * settings.sensitivity * (settings.invertY ? -1 : 1);
    const inside = this.camMode === 'cab' || this.camMode === 'fp' || this.camMode === 'tp' || this.camMode === 'seat';
    const C = this.cam; if (C._ay !== C.yaw || C.ty == null) C.ty = C.yaw; if (C._ap !== C.pitch || C.tp == null) C.tp = C.pitch; // extern gezet -> doel volgt
    if (!this.cabDrag) { C.ty += look.dx * 0.0028 * settings.sensitivity; C.tp = clamp(C.tp + look.dy * sens * (inside ? -1 : 1), inside ? -1.3 : -0.2, inside ? 1.3 : 1.5); }
    const sm = camVal('camSmooth'); if (sm <= 0.01) { C.yaw = C.ty; C.pitch = C.tp; } else { const k = 4 + (1 - sm) * 60; C.yaw = damp(C.yaw, C.ty, k, dt); C.pitch = damp(C.pitch, C.tp, k, dt); } C._ay = C.yaw; C._ap = C.pitch; // 7.0: instelbare cameravloeiendheid
    if (this.input.wheel) { if (inside) { cam.fov = clamp(cam.fov + this.input.wheel * 3, 30, 85); cam.updateProjectionMatrix(); } else this.cam.dist = clamp(this.cam.dist * (1 + this.input.wheel * 0.1), 0.25, 4); }
    const ft = this.focusTrain(); const v = ft && this.views.get(ft.id);
    const lead = v && (ft === this.playerTrain && this.cabIndex ? v.cars[this.cabIndex(v)] || v.cars[0] : v.cars[0]); const flipCab = ft === this.playerTrain && this.cabFlip;
    const orbit = (target, dist, yaw, pitch, q) => { const o = new THREE.Vector3(-Math.cos(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 1, Math.sin(yaw) * Math.cos(pitch) * dist);
      // 8.0: externe camera's volgen alleen de koers van de trein (geen verkanting/helling: die gaf meters zwaai op afstand), framerate-onafhankelijk gedempt
      if (q) { const f = _orbF.set(1, 0, 0).applyQuaternion(q); const hd = Math.atan2(-f.z, f.x); if (this._orbHd == null || Math.abs(angDiff(hd, this._orbHd)) > 1.2) this._orbHd = hd; else this._orbHd += angDiff(hd, this._orbHd) * (1 - Math.exp(-6 * dt)); o.applyAxisAngle(_orbUp, this._orbHd); } const p = target.clone().add(o); const g = this.groundY(p.x + ORIGIN.x, p.z + ORIGIN.z) + 1.0; if (p.y < g) p.y = g; this.occludeCam(target, p, v); this.smoothCam(p, target, dt); };
    if (this.avatar && this.camMode !== 'tp') this.avatar.visible = false; if (this.avatarAnim && this.camMode !== 'tp') this.avatarAnim.object.visible = false; switch (this.camMode) {
      case 'cab': { if (!lead) break; const cabEye = this.cabEye ? this.cabEye() : null; if (cabEye) {
        // 7.0: camera vast aan de (geïnterpoleerde) cabine. Alle kunstmatige effecten zijn instelbaar (0 = echt uit).
        lead.body.updateWorldMatrix(true, false); const e = _ce.copy(cabEye); e.y += settings.camHeight || 0; if (flipCab) { e.x = -e.x; e.z = -e.z; } e.applyMatrix4(lead.body.matrixWorld);
        const q = _cq; lead.body.getWorldQuaternion(q); if (flipCab) q.multiply(_flipQ); const M = this.motion || {};
        const shk = camVal('camShake'), vert = camVal('camVert'), sway = camVal('camSway'), tilt = camVal('camTilt');
        const vf = Math.min(1, Math.abs(ft.phys.v) / 40);
        const vib = shk > 0 && ft.phys.v > 1 ? (Math.sin(this.t * 31) * 0.6 + Math.sin(this.t * 13.7) * 0.4) * 0.0025 * shk * vf : 0;
        const vy = vib + (M.vert || 0) * vert, vx = (M.lat || 0) * sway;
        _cr.set(0, 0, 1).applyQuaternion(q); cam.position.set(e.x + _cr.x * vx, e.y + vy, e.z + _cr.z * vx); if (M.surge && vert) { _cr.set(1, 0, 0).applyQuaternion(q); cam.position.addScaledVector(_cr, -M.surge * vert); } // 9.2: oploop/uitloop koppelingen
        const d = _cd.set(Math.cos(this.cam.yaw) * Math.cos(this.cam.pitch), Math.sin(this.cam.pitch), Math.sin(this.cam.yaw) * Math.cos(this.cam.pitch)).applyQuaternion(q);
        const roll = (M.roll || 0) * tilt; cam.up.set(0, 1, 0); if (roll) cam.up.applyAxisAngle(_cu.copy(d).normalize(), roll);
        cam.lookAt(_cl.copy(cam.position).add(d)); cam.up.set(0, 1, 0); } break; }
      case 'chase': if (lead) orbit(lead.g.position.clone().add(new THREE.Vector3(0, 2.5, 0)), 42 * this.cam.dist * (settings.camDist || 1), this.cam.yaw, this.cam.pitch, lead.g.quaternion); break;
      case 'side': if (lead) { const mid = v.cars[Math.min(2, v.cars.length - 1)].g.position.clone().add(new THREE.Vector3(0, 2.2, 0)); orbit(mid, 30 * this.cam.dist, this.cam.yaw, this.cam.pitch, lead.g.quaternion); } break;
      case 'drone': { const target = lead ? lead.g.position.clone() : this.camTargetPoint(); orbit(target, 160 * this.cam.dist, this.cam.yaw, this.cam.pitch, lead ? lead.g.quaternion : null); break; }
      case 'trackside': case 'platform': case 'cinematic': this.tracksideCam(dt, ft, v); break;
      case 'free': case 'photo': { const f = this.cam.free; const k = this.input; if (this.camMode === 'photo') { const pk = pathStep(dt); if (pk) { f.x = pk.x; f.y = pk.y; f.z = pk.z; this.cam.yaw = pk.yaw; this.cam.pitch = pk.pitch; } if (Math.abs(cam.fov - photo.fov) > 0.01) { cam.fov = photo.fov; cam.updateProjectionMatrix(); } } const sp = (k.down('ShiftLeft') ? 60 : 15) * dt; const fw = (k.down('KeyW') || k.down('ArrowUp') ? 1 : 0) - (k.down('KeyS') || k.down('ArrowDown') ? 1 : 0), st = (k.down('KeyD') ? 1 : 0) - (k.down('KeyA') ? 1 : 0), up = (k.down('KeyE') ? 1 : 0) - (k.down('KeyQ') ? 1 : 0); f.yaw = this.cam.yaw; f.pitch = this.cam.pitch; const d = new THREE.Vector3(Math.cos(f.yaw) * Math.cos(f.pitch), Math.sin(f.pitch), Math.sin(f.yaw) * Math.cos(f.pitch)); const r = new THREE.Vector3(-Math.sin(f.yaw), 0, Math.cos(f.yaw)); f.x += (d.x * fw + r.x * st) * sp; f.z += (d.z * fw + r.z * st) * sp; f.y += (d.y * fw + up) * sp; const g = this.camFloor(f.x, f.z, f.y) + 0.8; if (f.y < g) f.y = g; cam.position.set(f.x - ORIGIN.x, f.y, f.z - ORIGIN.z); cam.lookAt(cam.position.clone().add(d)); break; }
      case 'tp': { if (!this.player.space) break; const P = this.player; P.yaw = this.cam.yaw; P.pitch = this.cam.pitch; // 9.0 derdepersoonscamera met eenvoudige avatar
        const av = this.ensureAvatar();
        const AA = this.avatarAnim; av.visible = !AA; const f = P.lookDirWorld(); P.localToWorld(P.p.x, P.p.y + (P.sitting ? -0.45 : 0), P.p.z, av.position); av.rotation.set(0, Math.atan2(-f.z, f.x), 0); /* lokale +x = kijkrichting, rugzak achteraan */
        if (AA) { const o = AA.object; const lp = this._avLast || (this._avLast = new THREE.Vector3().copy(av.position)); const sp = dt > 0 ? Math.hypot(av.position.x - lp.x, av.position.z - lp.z) / dt : 0; lp.copy(av.position);
          o.visible = true; o.position.copy(av.position); o.rotation.set(0, Math.atan2(f.x, f.z), 0); AA.mixer.timeScale = P.sitting ? 0 : sp > 0.25 ? Math.min(2.2, sp / 1.3) : 0; }
        P.thirdPerson(2.8, cam.position); const tgt = P.localToWorld(P.p.x, P.p.y + 1.45, P.p.z); tgt.addScaledVector(f, 1.2); cam.lookAt(tgt); break; }
      case 'fp': case 'seat': { if (!this.player.space) break; this.player.yaw = this.cam.yaw; this.player.pitch = this.cam.pitch; const e = this.player.eyeWorld(); cam.position.copy(e); cam.lookAt(e.clone().add(this.player.lookDirWorld())); break; }
    }
    // 7.0: vloeiende overgang tussen cameramodi (0,35 s, ease-in-out); corrigeert voor een tussentijdse origin-verschuiving
    const B = this._blend; if (B && B.t > 0) { B.t -= dt; const a = 1 - Math.max(0, B.t) / B.T, e = a * a * (3 - 2 * a); B.p.x -= ORIGIN.x - B.ox; B.p.z -= ORIGIN.z - B.oz; B.ox = ORIGIN.x; B.oz = ORIGIN.z;
      cam.position.lerpVectors(B.p, _cl.copy(cam.position), e); cam.quaternion.slerpQuaternions(B.q, _cq.copy(cam.quaternion), e); if (B.t <= 0) this._blend = null; }
  }
  // 6.0: camerabotsing. Straal van het doel (trein) naar de gewenste camerapositie tegen stationsgeometrie (overkappingen,
  // hallen, gebouwen) en andere treinen; bij een treffer schuift de camera tot vóór het obstakel. Lost op dat zij- en
  // achtervolgcamera boven of in een perrondak hingen en alleen het dak toonden (5.0, paren 04/17/20).
  occludeCam(target, p, focusView) {
    const occ = this._occ || (this._occ = []); occ.length = 0;
    for (const sv of this.stationViews.values()) if (sv.group && sv.group.visible) { sv.group.getWorldPosition(_ov); if (_ov.distanceToSquared(target) < 600 * 600) occ.push(sv.group); }
    for (const [, v] of this.views) if (v !== focusView && v.root && v.root.visible && v.cars?.[0]) { if (v.cars[0].g.position.distanceToSquared(target) < 400 * 400) occ.push(v.root); }
    if (!occ.length) { this._occK = 1; return false; }
    const rc = this._ray || (this._ray = new THREE.Raycaster());
    const ok = (h) => { const o = h.object; return !(o.isSprite || o.isPoints || o.isLine || o.userData.noOcclude || (o.material && o.material.transparent && o.material.opacity < 0.35)); };
    const firstHit = (org, dir, far) => { rc.set(org, dir); rc.near = 1.0; rc.far = far; for (const h of rc.intersectObjects(occ, true)) if (ok(h)) return h; return null; };
    const clear = (q) => { _od.subVectors(q, target); const L = _od.length(); if (L < 2) return 1; _od.multiplyScalar(1 / L);
      let from = 0; for (let tries = 0; tries < 4; tries++) {
        const h = firstHit(_ol2.copy(target).addScaledVector(_od, from), _od, L - from); if (!h) return 1; const d = from + h.distance;
        const n = h.face ? _on.copy(h.face.normal).transformDirection(h.object.matrixWorld) : null;
        if (n && Math.abs(n.y) < 0.6) { // verticaal vlak: alleen een echt obstakel (muur) als ook stralen 0,6 m links en rechts het raken; dunne palen/kolommen negeren
          _op.set(-_od.z, 0, _od.x).normalize(); let wide = 0; for (const sgn of [-1, 1]) { const o2 = _ol2.copy(target).addScaledVector(_op, 0.6 * sgn); const h2 = firstHit(o2, _od, L); if (h2 && Math.abs(h2.distance - d) < 1.5) wide++; }
          if (wide < 2) { from = d + 0.3; continue; } }
        return Math.max(0.12, (d - 0.8) / L); }
      return 1; };
    let k = clear(p);
    if (k < 0.9 && p.y > target.y + 1) { const low = _ol.copy(p); low.y = target.y + 0.4; const kl = clear(low); if (kl > k + 0.15) { p.y = low.y; k = kl; } } // eerst onder de dakrand zakken, pas dan inkorten
 this._occK = k < (this._occK ?? 1) ? k : (this._occK ?? 1) + (k - (this._occK ?? 1)) * 0.25; // naar binnen direct, naar buiten vloeiend
    if (this._occK < 0.999) { p.sub(target).multiplyScalar(this._occK).add(target); return true; } return false;
  }
  smoothCam(p, target, dt) { this.camera.position.copy(p); this.camera.lookAt(target); }
  camTargetPoint() { const p = this.camWorldOverride || this.route.pos(this.dispFocus || 85000, 0, 0, {}); return new THREE.Vector3(p.x - ORIGIN.x, p.y, p.z - ORIGIN.z); }
  tracksideCam(dt, ft, v) {
    const cam = this.camera; if (!v) return; const lead = v.cars[0].g.position; const sP = ft.sFront;
    if (this.camMode === 'cinematic') { this.cinT -= dt; if (this.cinT <= 0) { this.cinT = 9 + Math.random() * 6; this.cinShot = ['track', 'chase', 'drone', 'side', 'track', 'low'][Math.floor(Math.random() * 6)]; this.tsPos = null; } if (this.cinShot === 'chase' || this.cinShot === 'drone' || this.cinShot === 'side') { const yaw = this.cinShot === 'side' ? Math.PI / 2 + Math.sin(this.t * 0.1) * 0.6 : Math.sin(this.t * 0.05) * 0.8; const dist = this.cinShot === 'drone' ? 120 : 45; const pitch = this.cinShot === 'drone' ? 0.7 : 0.15; const o = new THREE.Vector3(-Math.cos(yaw) * Math.cos(pitch) * dist, Math.sin(pitch) * dist + 2, Math.sin(yaw) * Math.cos(pitch) * dist).applyQuaternion(v.cars[0].g.quaternion); const cp = lead.clone().add(o); this.occludeCam(lead, cp, v); cam.position.copy(cp); cam.lookAt(lead); return; } }
    if (this.camMode === 'platform') { const stop = ft.nextStop; const st = stop && this.infra.stationById[stop.station]; if (st && (!this.tsPos || this.tsPos.st !== st.id)) { const tr = ft.assign[st.id] || st.tracks.find(x => x.id === stop.trackId) || this.infra.mainTrack(st, ft.dir); const pl = tr.platform; const lat = pl ? (pl.lat0 + pl.lat1) / 2 : tr.lat + ft.dir * 4; const p = this.route.pos(st.s - ft.dir * st.platLen * 0.35, lat, 0.76 + 1.7, {}); this.tsPos = { x: p.x, y: p.y, z: p.z, st: st.id }; } }
    else if (!this.tsPos || Math.hypot(this.tsPos.x - ORIGIN.x - lead.x, this.tsPos.z - ORIGIN.z - lead.z) > 1400 || (this.tsPos.s - sP) * ft.dir < -ft.len - 150) {
      const s = clamp(sP + ft.dir * (Math.abs(ft.phys.v) < 3 ? 150 : 500 + Math.abs(ft.phys.v) * 4), 50, this.route.L - 50); const sd = Math.random() < 0.5 ? 1 : -1; const low = this.cinShot === 'low'; const p = this.route.pos(s, sd * (low ? 6.5 : 14 + Math.random() * 14), 0, {}); p.y = this.groundY(p.x, p.z) + (low ? 0.5 : 1.7 + Math.random() * 3); this.tsPos = { ...p, s };
    }
    cam.position.set(this.tsPos.x - ORIGIN.x, this.tsPos.y, this.tsPos.z - ORIGIN.z); cam.lookAt(lead.x, lead.y + 2, lead.z);
  }
  groundY(wx, wz) { return this.world.groundAt(wx, wz); }
  // 9.7.1: vrije/fotocamera kan een tunnel in (bodem = spoorhoogte binnen de buis); daarbuiten blijft het maaiveld de ondergrens
  camFloor(wx, wz, y) { const R = this.route, r = R?.tunnels?.length ? R.nearest(wx, wz, 2) : null;
    if (r && r.dist < 6 && R.tunnelAt(r.s)) { const e = R.elev(r.s); if (y < e + 7.5) return e; } return this.groundY(wx, wz); }
  // ---------------- speler naar station / trein ----------------
  enterStationPlaza(st) { const sv = this.stationViews.get(st.id); if (!sv) return; const n = sv.nodes.plaza || sv.nodes.entrance; this.player.enterStation(sv, n.x, n.y, n.z, sv.side > 0 ? -Math.PI / 2 : Math.PI / 2); this.cam.yaw = this.player.yaw; this.camWorldOverride = null; }
  enterTrainAt(sim, ci) {
    const v = this.views.get(sim.id); if (!v) { this.updateViews(true); }
    const view = this.views.get(sim.id); if (!view) return false; this.ensureInteriors(view);
    let idx = ci; while (idx < view.cars.length && !view.cars[idx].I) idx++; if (idx >= view.cars.length) idx = view.cars.findIndex(c => c.I); if (idx < 0) return false;
    const c = view.cars[idx], I = c.I; this.player.enterCar(view, idx, I, (I.x0 + I.x1) / 2, I.fy, 0, 0); this.cam.yaw = 0; this.camWorldOverride = null; this.updateInsideVisibility(); return true;
  }
  ensureInteriors(view) { if (view.interiorsBuilt) return; view.interiorsBuilt = true; this.bus = this.bus || null; for (let i = 0; i < view.cars.length; i++) { const c = view.cars[i]; if (!c.T.interior) continue; const I = this.buildInteriorFor(c, view, i); if (I) { c.I = I; c.body.add(I.group); I.group.visible = false; this.populateCar(view, c, I, i); } } }
  // 9.6: doorkijk. Staat de camera buiten en binnen 40 m van een rijtuig van de eigen trein met interieur (M7), dan wordt het
  // interieur zichtbaar en krijgen de ruiten doorkijkglas. Verder weg of in profielen zonder fototexturen: donker spiegelglas (zoals 9.5).
  updateSeeThrough(dt) {
    this._stT = (this._stT || 0) - dt; if (this._stT > 0) return; this._stT = 0.3;
    const v = this.playerTrain && this.views.get(this.playerTrain.id); if (!v || !this.camera) return; const sp = this.player?.space, inTrain = sp?.kind === 'car' && sp.view === v;
    const allow = settings.seeThrough !== false && gfx().texSize > 256 && !inTrain && this.camMode !== 'cab' && v.cars.some(c => c.T.interior && c.glass?.length && /^m7/.test(c.T.code)); const cp = this.camera.position, wp = new THREE.Vector3();
    let any = false; if (allow) for (const c of v.cars) { if (!c.glass?.length || !c.T.interior) continue; c.body.getWorldPosition(wp); if (wp.distanceTo(cp) < c.L / 2 + 40) { any = true; break; } }
    if (any) this.ensureInteriors(v);
    for (const c of v.cars) { if (!c.glass?.length) continue; const on = any && !!c.I; c.body.getWorldPosition(wp); const near = on && wp.distanceTo(cp) < c.L / 2 + 40;
      if (c._see !== near) { c._see = near; for (const m of c.glass) m.material = near ? SEE_GLASS : TRAIN_GLASS; setSeePaint(c, near); if (this.r.conv) this.r.conv.dirty = true; } /* 9.7: lak met uitgesneden ruiten */
      if (c.I && !inTrain) c.I.group.visible = near; }
    this.seeThrough = any;
  }
  // 9.0/9.3 derdepersoonsavatar (capsule als terugval + geanimeerd personage). 10.2 Camera Engine: ook vóór het voorverwarmen aangemaakt
  // (verborgen) in rollen die kunnen lopen – gemeten onder WebGPU: de eerste wissel naar derde persoon maakte anders 20 nieuwe pijplijnen (346 ms).
  ensureAvatar() {
    if (!this.avatar) this.avatar = (() => { const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x2c5d8f, roughness: 0.7 }), sk = new THREE.MeshStandardMaterial({ color: 0xd9b08c, roughness: 0.6 });
          const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 0.95, 4, 10), m); body.position.y = 0.95; const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 12, 10), sk); head.position.y = 1.6; const pack = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, 0.16), new THREE.MeshStandardMaterial({ color: 0x333333 })); pack.position.set(-0.2, 1.15, 0); pack.rotation.y = Math.PI / 2;
          g.add(body, head, pack); g.traverse(o => { o.castShadow = true; }); g.visible = false; this.r.scene.add(g); return g; })();
        // 9.3: geanimeerd personage (passenger_walk.glb, skelet + loopcyclus) zodra geladen; de capsule blijft als terugval
    if (!this._avReq && this.assets?.has('passenger_walk')) { this._avReq = true; this._avP = this.assets.animated('passenger_walk').then(inst => { const o = inst.object; o.traverse(m => { if (m.isMesh) m.castShadow = true; }); this.r.scene.add(o); this.avatarAnim = inst; o.visible = false; }).catch(() => {}); }
    return this.avatar;
  }
  updateInsideVisibility() {
    for (const [, v] of this.views) for (const c of v.cars) { const inside = this.player.space?.kind === 'car' && this.player.space.car === c; const anyInTrain = this.player.space?.kind === 'car' && this.player.space.view === v; if (c.I) c.I.group.visible = anyInTrain; for (const ch of c.body.children) if (ch !== c.I?.group && ch.name !== 'cab') ch.visible = !inside && !(this.camMode === 'cab' && v.sim === this.playerTrain && c === v.cars[0]); }
  }
  restore(s) { this.restoreData = s; }
  // ---------------- opslaan ----------------
  serialize() {
    const p = this.playerTrain; return { v: 2, mode: this.mode, cfg: { ...this.cfg, restore: null, carry: null, handoverText: null, time: this.time }, time: this.time, weather: this.weather.snapshot(), day: this.day, player: this.player.snapshot(), playerTrain: p ? { id: p.id, run: this.playerRun ? { ...this.playerRun, profile: [] } : null, s: p.sFront, phys: p.phys.snapshot(), odometer: p.odometer || 0, boiler: p.boiler?.snapshot(), stopIdx: p.stopIdx, served: [...p.served], state: p.state, doors: p.doors, prot: this.protectionSnapshot?.() || null, assign: Object.fromEntries(Object.entries(p.assign).map(([k, v]) => [k, v.id])) } : null, drive: this.report?.snapshot?.() || null, through: this.through || null, tickets: this.tickets, openWorld: this.openWorldSnapshot ? this.openWorldSnapshot() : null, events: this.disruptions.snapshot(), traffic: { manual: [...this.traffic.manual] }, label: this.playerTrain?.id || this.mode, trainName: this.playerTrain?.spec.name, gameTime: this.time };
  }
  // RC2: bus-abonnementen die bij deze rit horen; bij dispose() opgezegd (anders houdt de globale bus de oude rit vast)
  listen(ev, fn) { const off = bus.on(ev, fn); (this._busOff || (this._busOff = [])).push(off); return off; }
  dispose(keepScene = null) { if (this._disposed) return; this._disposed = true; this.running = false; try { unanchorTree(this.scene, keepScene); } catch (e) { /* geen scène */ } for (const off of this._busOff || []) { try { off(); } catch (e) { /* al weg */ } } this._busOff = []; try { this.r?.unlisten?.(); } catch (e) { /* geen renderer */ } audio.stopAnnouncements?.(); for (const [, v] of this.views) v.dispose(); for (const [, v] of this.cutViews || []) v.dispose(); for (const [, s] of this.stationViews) s.dispose(); this.world?.worker?.terminate(); }
}
