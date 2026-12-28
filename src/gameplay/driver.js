// Machinistenmodus.
import { KEY_ACTIONS, keysFor, virtualCode, DRIVER_KEYS } from '../ui/keyControls.js';
import { curvature, damp } from '../core/motion.js';
import * as THREE from 'three';
import { DepartureWatch } from './departure.js';
import { Cab, cabLang, gsmrReply, GSMR_TXT } from '../trains/cab.js';
import { buildInterior, floorAt as interiorFloorAt } from '../trains/interior.js';
import { PZB, LZB, SIFA, NationalATP, atpFor, zugartFor, PZB_RESTR } from '../signalling/protection.js';
import { speedAuthority, aiAuthority, protectionAuthority } from '../signalling/authority.js';
import { adviseBrake } from './brakeAdvisor.js';
import { atpForPosition, ATP92, NEW_SYSTEMS } from '../signalling/systems.js';
import { targetsAhead, currentLimit, aiControl, limitAt } from '../traffic/driverAI.js';
import { estimateStops } from './eta.js';
import { DriveReport } from './scoring.js';
import { Startup, levelOf } from './coldStart.js';
import { CabClimate } from './hvac100.js';
import { windComponents as windComponentsH } from '../physics/wind100.js';
import { buildConsist, CouplerChain, trackIrregularity, switchShock } from '../physics/consist.js';
import { audio } from '../audio/audio.js';
import { clamp, fmtTime, bus } from '../core/util.js';
import { t, _t } from '../core/i18n.js';
import { settings } from '../core/settings.js';

export function installDriver(game) {
  const sim = game.playerTrain; let spec = sim.spec; const diff = game.cfg.difficulty || settings.difficulty;
  const loco = ['loco', 'tgv'].includes(game.views.get(sim.id)?.cars[0].T.cab) || spec.cab === 'loco' || spec.cab === 'tgv';
  // 9.2: moeilijkheidsgraad Beginner / Normaal / Realistisch / Expert; Realistisch en Expert starten vanuit standby / koud
  const level = levelOf(diff), startup = new Startup(level, spec.traction); game.startup = startup;
  // 10.0: cabineklimaat (verwarming/ventilatie/airco + voorruitaanslag); koude trein (expert) start op buitentemperatuur en 'uit'
  const climate = game.climate = new CabClimate({ outside: game.weather.temperature?.(((game.time / 3600) % 24 + 24) % 24) ?? 12, mode: level === 'expert' ? 'off' : 'auto', cars: (spec.formation || []).length || 1 });
  if (level !== 'expert') climate.T = 20;
  const cold = startup.manual;
  const D = game.D = { master: 0, traction: 0, brake: cold ? 0.6 : 0.3, ed: 0, reverser: cold ? 0 : 1, mainSwitch: !cold, panto: !cold, lights: 1, dim: 1, wipers: 0, doorRelease: 0, afb: false, afbSet: 80, cabLight: false, cutoff: 0.6, emergencyLever: false, sanding: false };
  if (spec.traction !== 'electric') { D.panto = false; D.mainSwitch = spec.traction === 'diesel' ? !cold : true; }
  sim.pantoUp = D.panto;
  const pzb = new PZB(zugartFor(spec)), lzb = new LZB(), sifa = new SIFA(); sifa.enabled = diff !== 'beginner';
  // 9.6.1 rijmodi: Beginner (uitleg + remadvies, beveiliging actief), Realistic (beperkte assistentie), Expert (alleen cabine-informatie)
  const driveMode = game.driveMode = diff === 'beginner' ? 'beginner' : diff === 'expert' ? 'expert' : 'realistic';
  // 9.6.1: gedeeld logboek van beveiligingsmeldingen (PZB schrijft er rechtstreeks in) + noodremdiagnose
  const protLog = game.protLog = pzb.log; const logP = (sys, code, vars = {}) => { protLog.push({ t: game.time, sys, code, ...vars }); if (protLog.length > 40) protLog.shift(); };
  let cause = null, prevAuth = null; game.tripDiag = null;
  const setCause = (c) => { if (!cause) cause = c; };
  const report = new DriveReport(sim, 'driver'); game.report = report; game.protection = { pzb, lzb, sifa }; let nat = null, atpSys = null; // nationaal systeem volgt het land waarin de kop van de trein zich bevindt
  const depWatch = new DepartureWatch(); let cab = null, emergencyLatch = false, msgT = 0, boardingDone = 0, finished = false;
  // 9.2 Physics 3.0: koppelkrachten in de eigen trein (multi-massamodel) en wisselposities voor schokken in de cabine
  let consist = buildConsist(spec, sim.load ?? 0.5), chain = new CouplerChain(consist, spec.phys.brakeSystem || 'P'); game.consist = consist; game.chain = chain;
  const switchPts = { 1: [], [-1]: [] };
  for (const st of game.infra.stations) for (const tr of st.tracks) if (!tr.main) for (const s of [tr.sA, tr.sD]) switchPts[tr.dir].push({ s, st, tr });
  for (const sd of game.route.sidings || []) for (const [k, s] of [[0, sd.s0], [1, sd.s1]]) if (sd.sw?.[k]) for (const d of [1, -1]) if (Math.sign(sd.side) === d) switchPts[d].push({ s, siding: sd });
  for (const d of [1, -1]) switchPts[d].sort((a, b) => d * (a.s - b.s));
  let lastSwS = sim.sFront, shock = { lat: 0, vert: 0 };
  const say = (k, vars, kind = 'info') => bus.emit('toast', { text: t(k, vars), kind });
  // ---- cabine ----
  game.cabEye = () => { if (!cab) return null; const e = cab.eye.clone(); e.y += cab.seatH; return e; };
  function ensureCab() {
    const v = game.views.get(sim.id); if (!v) return; const lead = v.cars[cabIndex(v)] || v.cars[0];
    if (!cab || cab.group.parent !== lead.body) { if (cab && cab.group.parent) cab.group.parent.remove(cab.group); cab = cab && cab.T === lead.T ? cab : new Cab(lead.T, spec); cab.group.name = 'cab'; lead.body.add(cab.group); game.cab = cab; }
    cab.group.rotation.y = game.cabFlip ? Math.PI : 0;
    cab.group.visible = game.camMode === 'cab';
    for (const ch of lead.body.children) if (ch !== cab.group && !ch.userData.lamp) ch.visible = game.camMode !== 'cab'; /* 9.6.2: lampen niet mee schakelen (anders brandden wit + rood tegelijk aan de kop) */
  }
  // ---- 9.2 Network 3.0: wissels, koppelen, ontkoppelen, kopmaken ----
  // sim.extraFront/extraRear = aangekoppelde wagens aan kop/staart; de cabine blijft in het eigen (oorspronkelijke) stuurrijtuig.
  const net = game.net, origCars = spec.formation.length; sim.extraFront = 0; sim.extraRear = 0; sim.cabEnd = 'front'; game.cabFlip = false;
  function cabIndex(v) { const n = v ? v.cars.length : spec.formation.length; return sim.cabEnd === 'rear' ? Math.min(n - 1, sim.extraFront + origCars - 1) : Math.min(n - 1, sim.extraFront); }
  game.cabIndex = cabIndex;
  const carL = c => game.catalog.carLengths?.[c] || 20;
  function rebuild(formation, dMassT, dLen, frontShift) {
    sim.len += dLen; sim.sFront += sim.dir * frontShift;
    spec = { ...spec, formation, lengthM: sim.len, phys: { ...spec.phys, massT: spec.phys.massT + dMassT } };
    sim.spec = spec; sim.phys.spec = spec; sim.phys.mass += dMassT * 1000;
    consist = buildConsist(spec, sim.load ?? 0.5); chain = new CouplerChain(consist, spec.phys.brakeSystem || 'P'); game.consist = consist; game.chain = chain;
    const v = game.views.get(sim.id); if (v) { if (cab && cab.group.parent) cab.group.parent.remove(cab.group); v.dispose(); game.views.delete(sim.id); }
    if (game.scene) game.updateViews(true);
  }
  const netAct = {
    // volgende wissel vóór de trein (of de wissel van het zijspoor waarin hij staat) omleggen
    switchNext: () => { if (!net) return; const mv = (Math.sign(sim.phys.v) || D.reverser || 1) * (sim.cabEnd === 'rear' ? -1 : 1); const sw = net.nextSwitch(sim, 800, mv); if (!sw) return say('msg.noSwitch', null, 'bad');
      const why = net.throwSwitch(sw, game.traffic.trains, sim.id, mv); if (why) return say('msg.switchLocked', { id: sw.id, r: why }, 'bad'); audio.click(0.3, 0.6); say('msg.switchThrown', { id: sw.id, to: t(sw.target ? 'net.diverging' : 'net.straight'), sp: sw.siding ? sw.siding.name : sw.name }); if (sw.kind === 'xo' && sw.target && net.res && net.res.by === sim.id && net.res.xin === sw) say('msg.resSet', { a: (net.res.lo / 1000).toFixed(1), b: (net.res.hi / 1000).toFixed(1), back: net.res.xout.id }); report.ev('switch', `${sw.id} → ${sw.target ? 'afbuigend' : 'rechtdoor'}`); },
    couple: () => { if (!net) return; const hit = net.couplable(sim, sim.phys.v); if (!hit) return say('msg.noCouple', null, 'bad');
      const r = net.couple(sim, spec.formation, hit); if (hit.end === 'front') sim.extraFront += r.n; else sim.extraRear += r.n;
      rebuild(r.formation, r.massT, r.addLen, r.frontShift); audio.click(0.5, 0.4); say('msg.coupled', { n: r.n, t: Math.round(sim.phys.mass / 1000) }); report.ev('couple', _t('{n} wagens gekoppeld', { n: r.n })); },
    uncouple: () => { if (!net) return; if (Math.abs(sim.phys.v) > 0.05) return say('msg.doorsMoving', null, 'bad'); if (!sim.siding) return say('msg.uncoupleSiding', null, 'bad');
      const end = sim.extraRear > 0 ? 'rear' : sim.extraFront > 0 ? 'front' : null; if (!end) return say('msg.noUncouple', null, 'bad');
      const n = end === 'rear' ? sim.extraRear : sim.extraFront; const r = net.uncouple(sim, spec.formation, n, carL, end); if (!r) return;
      if (end === 'rear') sim.extraRear = 0; else sim.extraFront = 0;
      rebuild(r.formation, -r.cut.massT, -r.removeLen, -r.frontShift); say('msg.uncoupled', { n }); report.ev('uncouple', _t('{n} wagens afgekoppeld', { n })); },
    // kopmaken: de machinist wisselt van cabine (stilstand, rijrichtingschakelaar op 0). De trein blijft op hetzelfde spoor;
    // vanuit de andere cabine rijdt hij terug als rangeerbeweging (max. 40 km/h).
    cabChange: () => { if (Math.abs(sim.phys.v) > 0.05) return say('msg.reverserMoving', null, 'bad'); if (D.reverser !== 0) return say('msg.reverserZero', null, 'bad');
      const v = game.views.get(sim.id); const idx = sim.cabEnd === 'front' ? Math.min((v?.cars.length || 1) - 1, sim.extraFront + origCars - 1) : sim.extraFront; const car = v?.cars[idx];
      if (!car || !(car.T.cab || origCars === 1)) return say('msg.noCab', null, 'bad');
      sim.cabEnd = sim.cabEnd === 'front' ? 'rear' : 'front'; sim.shunting = sim.cabEnd === 'rear' || !!sim.siding; game.cabFlip = sim.cabEnd === 'rear' && !car.flip; // achterste stuurrijtuig dat (nog) vooruit kijkt → cabine 180° draaien
      if (cab && cab.group.parent) cab.group.parent.remove(cab.group); ensureCab(); say('msg.cabChanged', { e: t(sim.cabEnd === 'rear' ? 'net.rearCab' : 'net.frontCab') }); report.ev('cab', _t('Kopmaken')); },
    // 9.2: kopmaken te voet — de machinist neemt de sleutel mee (rijrichting 0, rem aan) en loopt door de trein naar de
    // andere stuurpost; daar 'E' = cabine innemen (zelfde cabinewissel als toets 6). Alleen met een doorgaande binnenruimte.
    walk: () => { if (game.walking) return endWalk(false); const why = walkBlocked(); if (why) return say(why, null, 'bad'); startWalk(); }
  };
  // ---- lopen door de trein ----
  game.buildInteriorFor = game.buildInteriorFor || ((c, view, i) => buildInterior(c.T, view.sim.spec, i)); game.populateCar = game.populateCar || (() => {});
  const otherCabIdx = (v) => { const n = v.cars.length; return sim.cabEnd === 'front' ? Math.min(n - 1, sim.extraFront + origCars - 1) : sim.extraFront; };
  // binnenruimte-pad tussen de huidige en de andere stuurpost (locomotieven zonder interieur aan de uiteinden worden overgeslagen)
  function walkPath(v) { const a = cabIndex(v), b = otherCabIdx(v); if (a === b) return null; const st = Math.sign(b - a); let i0 = a, i1 = b;
    while (i0 !== i1 && !v.cars[i0].T.interior) i0 += st; while (i1 !== i0 && !v.cars[i1].T.interior) i1 -= st;
    for (let i = i0; i !== i1 + st; i += st) if (!v.cars[i].T.interior) return null; return v.cars[i0].T.interior ? { from: i0, to: i1, cab: b } : null; }
  function walkBlocked() { if (Math.abs(sim.phys.v) > 0.05) return 'msg.reverserMoving'; if (D.reverser !== 0) return 'msg.reverserZero'; if (D.brake < 0.3 && !sim.phys.ctl.emergency) return 'msg.walkBrake';
    const v = game.views.get(sim.id); if (!v || !walkPath(v)) return 'msg.walkNoPath'; return null; }
  // uiteinde (lokale x) van rijtuig ci dat van de buur nb af ligt
  function outerX(v, ci, nb) { const c = v.cars[ci], I = c.I, n = v.cars[nb]; if (!n) return I.x1; n.body.updateWorldMatrix(true, false); c.body.updateWorldMatrix(true, false); const loc = c.body.worldToLocal(n.body.getWorldPosition(new THREE.Vector3())); return loc.x > 0 ? I.x0 : I.x1; }
  function startWalk() { const v = game.views.get(sim.id), path = walkPath(v); game.ensureInteriors(v); const st = Math.sign(path.to - path.from) || 1;
    const c = v.cars[path.from], I = c.I; if (!I) return say('msg.walkNoPath', null, 'bad'); const ox = outerX(v, path.from, path.from + st), inward = ox === I.x1 ? -1 : 1;
    const sx = (ox === I.x1 && I.cabX != null ? I.cabX : ox) + inward * 1.2; // 10.1: in een stuurstandrijtuig vóór de cabinewand beginnen (VIRM: start lag ín de cabine, achter de wand)
    game.player.enterCar(v, path.from, I, sx, interiorFloorAt(I, sx, 0, I.decks[0].y + 0.3) ?? I.decks[0].y, 0, inward > 0 ? 0 : Math.PI);
    game.walking = { path, t0: game.time, promptShown: false }; game.setCam('fp'); game.cam.yaw = game.player.yaw; game.cam.pitch = 0; /* na setCam: die zet de kijkrichting op 0 */ game.updateInsideVisibility(); say('msg.walkStart', { n: Math.abs(path.to - path.from) + 1 }); }
  function endWalk(change) { const w = game.walking; if (!w) return; game.walking = null; game.walkAtCab = false; game.player.space = null; game.player.sitting = null; game.setCam('cab'); game.updateInsideVisibility();
    if (change) { act.cabChange(); report.ev('walk', `${_t('Te voet gekopmaakt (')}${Math.round(game.time - w.t0)} s)`); } else say('msg.walkCancel'); }
  // lopen: alleen tussen rijtuigen (doorgangen), niet naar buiten (de deuren blijven dicht)
  game.portals = (pl, input) => { const sp = pl.space; if (!sp || sp.kind !== 'car' || !(input.fw > 0.1)) return; const I = sp.I, c = sp.car, v = sp.view, ci = sp.ci; const fwdOut = pl.p.x > I.x1 - 0.1 ? 1 : pl.p.x < I.x0 + 0.1 ? -1 : 0;
    if (!fwdOut || Math.abs(pl.p.z) > 0.6) return; c.body.updateWorldMatrix(true, false); const w = new THREE.Vector3(pl.p.x + fwdOut * 1.8, pl.p.y + 0.5, pl.p.z).applyMatrix4(c.body.matrixWorld);
    for (const nj of [ci - 1, ci + 1]) { const n = v.cars[nj]; if (!n || !n.I) continue; n.body.updateWorldMatrix(true, false); const loc = n.body.worldToLocal(w.clone()); if (loc.x > n.I.x0 - 0.3 && loc.x < n.I.x1 + 0.3 && Math.abs(loc.z) < 1) {
      const ex = clamp(loc.x, n.I.x0 + 0.5, n.I.x1 - 0.5); pl.enterCar(v, nj, n.I, ex, interiorFloorAt(n.I, ex, 0, pl.p.y + 0.3) ?? n.I.decks[0].y, 0, /* 9.2: zelfde niveau als de doorgang (M7: tussenverdieping) */ pl.yaw + (n.flip !== c.flip ? Math.PI : 0)); game.cam.yaw = pl.yaw; game.updateInsideVisibility(); return; } } };
  // staat de speler aan het buiteneinde van het laatste rijtuig van het pad (bij de andere stuurpost)?
  game.walkAtEnd = () => { const w = game.walking, P = game.player; if (!w || !P.space || P.space.kind !== 'car') return false; const v = P.space.view; const st = Math.sign(w.path.to - w.path.from) || 1;
    const I = P.space.I, ox = outerX(v, w.path.to, w.path.to - st); const endX = ox === I.x1 && I.cabX != null ? I.cabX : ox; // 10.1: stuurstandrijtuig met cabinewand (M6, VIRM): einde = cabinewand, niet het rijtuigeinde (cabine innemen was onmogelijk)
    return P.space.ci === w.path.to && Math.abs(P.p.x - endX) < 2.6; };
  game.walkTakeCab = () => { if (game.walkAtEnd()) { endWalk(true); return true; } say('msg.walkNotYet', null, 'bad'); return false; };
  function walkFrame(dt) { const I = game.input, P = game.player, w = game.walking; if (!P.space) return endWalk(false);
    const fw = (I.down('KeyW') || I.down('ArrowUp') ? 1 : 0) - (I.down('KeyS') || I.down('ArrowDown') ? 1 : 0) + (I.axes ? -I.axes.ly : 0) + (game.touchMove?.y || 0);
    const stf = (I.down('KeyD') || I.down('ArrowRight') ? 1 : 0) - (I.down('KeyA') || I.down('ArrowLeft') ? 1 : 0) + (I.axes ? I.axes.lx : 0) + (game.touchMove?.x || 0);
    P.update(dt, { fw: clamp(fw, -1, 1), st: clamp(stf, -1, 1), run: I.down('ShiftLeft') }, { portals: game.portals });
    const at = game.walkAtEnd(); game.walkAtCab = at; if (at && !w.promptShown) { w.promptShown = true; say('msg.walkAtCab'); }
    if (I.hit('KeyE') || I.hit('PadA')) game.walkTakeCab();
    if (I.hit('KeyY')) endWalk(false); }
  // ---- acties ----
  const act = {
    master: (dv) => { D.master = clamp(D.master + dv, -1, 1); }, traction: (dv) => { D.traction = clamp(D.traction + dv, 0, 1); }, brake: (dv) => { D.brake = clamp(D.brake + dv, 0, 1); }, edbrake: (dv) => { D.ed = clamp(D.ed + dv, 0, 1); },
    reverser: () => { if (Math.abs(sim.phys.v) > 0.2) return say('msg.reverserMoving', null, 'bad'); D.reverser = D.reverser === 1 ? 0 : D.reverser === 0 ? -1 : 1; say('msg.reverser', { v: D.reverser > 0 ? 'V' : D.reverser < 0 ? 'R' : '0' }); },
    mainSwitch: () => { if (!D.mainSwitch) { const w = startup.canMain(D); if (w) return say(w, null, 'bad'); } if (spec.traction === 'electric' && !D.panto && !D.mainSwitch) return say('msg.pantoFirst', null, 'bad'); D.mainSwitch = !D.mainSwitch; audio.click(0.2, 1); if (D.mainSwitch && spec.traction === 'electric') audio.mainSwitchOn(); say(D.mainSwitch ? 'msg.mainOn' : 'msg.mainOff'); },
    panto: () => { if (spec.traction !== 'electric') return; if (!D.panto) { const w = startup.canPanto(); if (w) return say(w, null, 'bad'); } D.panto = !D.panto; if (!D.panto) D.mainSwitch = false; sim.pantoUp = D.panto; audio.pantoUp(); say(D.panto ? 'msg.pantoUp' : 'msg.pantoDown'); },
    lights: () => { D.lights = (D.lights + 1) % 3; }, dimmer: () => { D.dim = D.dim === 1 ? 0.65 : D.dim === 0.65 ? 0.35 : 1; }, /* 9.6.2: instrumentdimmer 100/65/35 % */ wipers: () => { D.wipers = (D.wipers + 1) % 3; },
    horn: () => audio.horn({ ...spec, hornHz: spec.horn || audio.profFor(spec)?.horn || [370, 466] }), // 10.0: hoorn per land/type
    sifa: () => { sifa.ack(); }, pzbWachsam: () => { if (nat) { if (nat.ack()) audio.click(0.1); return; } if (pzb.wachsam()) audio.click(0.1); }, pzbFrei: () => { if (nat) { if (nat.release(sim.phys.v)) { say('msg.pzbFrei'); emergencyLatch = false; sim.phys.ctl.emergency = false; } return; } const chk = pzb.canFrei(sim.phys.v); const r = pzb.frei(sim.phys.v); if (r) say('msg.pzbFrei'); else say(chk.code || 'pzb.why.none', { m: chk.rest || 0 }, 'bad'); if (r === 'reset') { emergencyLatch = false; sim.phys.ctl.emergency = false; } }, pzbBefehl: () => { pzb.befehlHeld = true; setTimeout(() => pzb.befehlHeld = false, 3000); },
    emergency: () => { emergencyLatch = !emergencyLatch || Math.abs(sim.phys.v) > 0.1; if (emergencyLatch) { report.ev('emergency', t('rep.emergency')); say('msg.emergency', null, 'bad'); } },
    afb: () => { if (diff === 'expert' && false) return; D.afb = !D.afb; D.afbSet = Math.max(10, Math.round(Math.abs(sim.phys.v) * 3.6 / 10) * 10 || 80); say(D.afb ? 'msg.afbOn' : 'msg.afbOff', { v: D.afbSet }); },
    afbUp: () => { D.afbSet = Math.min(spec.phys.vmax, D.afbSet + 10); }, afbDown: () => { D.afbSet = Math.max(10, D.afbSet - 10); },
    doorL: () => { D.doorRelease = -1; doorsOpen(-1); }, doorR: () => { D.doorRelease = 1; doorsOpen(1); }, doorClose: () => doorsClose(),
    cabLight: () => { D.cabLight = !D.cabLight; }, seatUp: () => { if (cab) cab.seatH = Math.min(0.15, cab.seatH + 0.03); }, seatDown: () => { if (cab) cab.seatH = Math.max(-0.15, cab.seatH - 0.03); },
    visor: () => { if (cab && cab.visor) cab.visor.userData.down = !cab.visor.userData.down; },
    autopilot: () => { if (diff !== 'beginner') return say('msg.autopilotBeginner', null, 'bad'); sim.autopilot = !sim.autopilot; sim.autoDoors = sim.autopilot; say(sim.autopilot ? 'msg.autopilotOn' : 'msg.autopilotOff'); },
    injector: () => { if (sim.boiler) { sim.boiler.injector = !sim.boiler.injector; say(sim.boiler.injector ? 'msg.injOn' : 'msg.injOff'); } }, blower: () => { if (sim.boiler) sim.boiler.blower = !sim.boiler.blower; },
    firing: () => { if (sim.boiler) { sim.boiler.autoFireman = false; sim.boiler.firing = clamp(sim.boiler.firing + 0.15, 0, 1); say('msg.firing', { v: Math.round(sim.boiler.firing * 100) }); } },
    autoFireman: () => { if (sim.boiler) { sim.boiler.autoFireman = !sim.boiler.autoFireman; say(sim.boiler.autoFireman ? 'msg.fireAuto' : 'msg.fireManual'); } },
    regulator: (dv) => { D.traction = clamp(D.traction + dv, 0, 1); }, cutoff: (dv) => { D.cutoff = clamp(D.cutoff + dv, -1, 1); },
    sanding: () => { D.sanding = !D.sanding; },
    hvac: () => { const m = climate.cycle(); audio.click(0.12, 0.8); say('msg.hvac.' + m); }, hvacUp: () => { climate.setSetpoint(climate.setpoint + 1); say('msg.hvacSet', { v: climate.setpoint }); }, hvacDown: () => { climate.setSetpoint(climate.setpoint - 1); say('msg.hvacSet', { v: climate.setpoint }); } // 10.0
  };
  // sandbox/tests: beveiliging en noodrem terugzetten na een verplaatsing (teleport) van de trein
  // 9.6 GSM-R: cabineradio met de seinpost (oproep via knop/actie 'gsmrCall', automatische meldingen uit de echte toestand)
  const radio = game.radio = { no: sim.id, bars: 4, log: [], pending: 0, redSince: 0, warned: null, emg: false }, RT = GSMR_TXT[cabLang(spec.country)];
  const radioMsg = (from, text) => { radio.log.push({ from, text, time: fmtTime(game.time).slice(0, 5) }); if (radio.log.length > 20) radio.log.shift(); bus.emit('gsmr', { from, text }); };
  const radioFrame = () => {
    const v = Math.abs(sim.phys.v), sg = game.infra.mainSignalsAhead(sim.sFront, sim.dir, sim.assign, 400)[0];
    const atRed = sg && sg.sg.aspect === 'Hp0' && sg.dist < 250 && v < 0.5 ? sg.sg.id : null;
    if (radio.pending && game.t >= radio.pending) { radio.pending = 0; radioMsg('post', gsmrReply(cabLang(spec.country), { atRed, delay: sim.delay })); audio.click(0.15, 0.6); }
    if (atRed) { radio.redSince ||= game.t; if (game.t - radio.redSince > 120 && radio.warned !== atRed) { radio.warned = atRed; radioMsg('post', RT.wait.replace('{sig}', atRed)); } } else radio.redSince = 0;
    if (emergencyLatch && !radio.emg) { radio.emg = true; if (v > 1) radioMsg('me', RT.emg); } else if (!emergencyLatch) radio.emg = false;
    radio.bars = (game.tunnelF || 0) > 0.5 ? 3 : 4;
  };
  act.gsmrCall = () => { if (radio.pending) return; radioMsg('me', RT.call); radio.pending = game.t + 3; audio.click(0.2, 1.1); };
  game.clearTrip = () => { emergencyLatch = false; pzb.reset(); nat?.reset?.(); sim.phys.ctl.emergency = false; cause = null; };
  // 9.6.1 opslaan/hervatten tijdens actieve bewaking
  game.protectionSnapshot = () => ({ pzb: pzb.snapshot(), latch: emergencyLatch, cause });
  const restoreProt = (o) => { if (!o) return; pzb.restore(o.pzb); pzb.log = game.protLog = protLog; for (const e of o.pzb?.log || []) if (!protLog.includes(e)) protLog.push(e); emergencyLatch = !!o.latch; cause = o.cause || null; };
  Object.assign(act, netAct, {
    battery: () => { const k = startup.toggleBattery(D); say(k, null, /Off|First/.test(k) ? 'info' : 'info'); audio.click(0.3, 0.8); },
    cabActivate: () => { say(startup.toggleControl()); audio.click(0.3, 1.2); },
    auxCompressor: () => say(startup.toggleAux()),
    brakeTest: () => { const k = startup.startBrakeTest(sim.phys.v); say(k, null, k === 'msg.csBtStart' ? 'info' : 'bad'); },
    compressor: () => say(startup.toggleCompressor()),
  });
  game.driverAction = (id, dv) => { sifa.activity(); if (act[id]) act[id](dv); };
  // ---- deuren en haltes ----
  function curStop() { return sim.nextStop; }
  function stopWindow() { const stop = curStop(); if (!stop) return null; const tr = sim.stopTrack(game.infra, stop); return { stop, tr, err: sim.dir * (sim.sFront - tr.stopS) }; }
  function doorsOpen(side) {
    if (Math.abs(sim.phys.v) > 0.05) return say('msg.doorsMoving', null, 'bad');
    if (sim.doors > 0 || sim.doorTarget > 0) return;
    const w = stopWindow(); if (!w || w.err < -40 || w.err > 25 || !w.tr.platform) return say('msg.notAtPlatform', null, 'bad');
    const need = w.tr.doorSide || 1; const s = side ?? (diff === 'expert' ? D.doorRelease : need);
    if (s !== need) { report.ev('wrongSide', t('rep.wrongSide')); return say('msg.wrongSide', null, 'bad'); }
    if (sim.state !== 'dwell') { game.traffic.arrive(sim, w.stop); const delay = w.stop.arr != null ? game.time - w.stop.arr : 0; report.stop(w.stop.name, delay, w.err); say(delay <= 60 ? 'msg.onTime' : 'msg.late', { name: w.stop.name, d: Math.round(delay / 60), err: w.err.toFixed(1) }, delay <= 60 ? 'good' : 'info'); }
    sim.doorTarget = 1; audio.doorBeep(1, spec); boardingDone = game.time + 18 + Math.random() * 18;
    if (sim.evacuateAt && sim.evacuateAt === w.stop.station) { sim.evacuateAt = null; boardingDone = game.time + 90; game.traffic.emit('doorsOpen', { ...sim, id: sim.id, state: 'dwell', passengers: 400 }); report.ev('evacuation', t('msg.evacDone', { name: w.stop.name })); say('msg.evacDone', { name: w.stop.name }); }
  }
  function doorsClose() {
    if (sim.doorTarget === 0) return; if (game.time < boardingDone) return say('msg.boarding', null, 'bad');
    if (sim.doorFaultUntil) { if (sim.doorFaultUntil === Infinity) { sim.doorFaultUntil = game.time + (sim.doorFaultT || 60); report.ev('doorFault', t('msg.doorFault', { s: Math.ceil(sim.doorFaultT || 60) })); }
      if (game.time < sim.doorFaultUntil) return say('msg.doorFault', { s: Math.ceil(sim.doorFaultUntil - game.time) }, 'bad'); sim.doorFaultUntil = 0; say('msg.doorFixed'); }
    sim.doorTarget = 0; /* 9.6.2: zoemer komt van de sluitwaarschuwing (doorsWarn) */
  }
  game.on && 0;
  const offTraffic = (type, d) => {
    if (type === 'magnet' && d.train === sim && nat) { const sgR = d.m.signal || (d.m.exitGroup ? (sim.assign[d.m.station.id] || game.infra.mainTrack(d.m.station, sim.dir)).exitSignal : null); nat.magnet(d.m.hz, d.active, sim.phys, pzb.befehlHeld, sgR); if (nat.emergency && !emergencyLatch) { setCause({ sys: nat.sys, reason: nat.reason, code: 'diag.natTrip', zone: d.m.hz + ' Hz' }); logP(nat.sys, 'diag.natTrip', { r: nat.reason }); emergencyLatch = true; report.ev('pzb', nat.reason); say('msg.atpTrip', { r: nat.reason }, 'bad'); } return; }
    if (type === 'magnet' && d.train === sim) { pzb.clock = game.time; pzb.magnet(d.m.hz, d.active, sim.phys); if (d.active && d.m.hz === 1000 && diff !== 'beginner' && !pzb.suppressed) audio.pzbBuzz(); if (pzb.emergency && !emergencyLatch) { setCause({ sys: 'PZB', reason: pzb.reason, ...pzb.trip0 }); emergencyLatch = true; report.ev('pzb', pzb.reason); say('msg.pzbTrip', { r: pzb.reason }, 'bad'); } }
    if (type === 'net' && d.train === sim) {
      if (d.type === 'enter') { sim.shunting = true; say('msg.enterSiding', { sp: d.sp.name }); report.ev('siding', d.sp.name); }
      else if (d.type === 'exit') { sim.shunting = sim.cabEnd === 'rear'; say('msg.exitSiding'); }
      else if (d.type === 'xoEnter') { say(d.wrong ? 'msg.xoWrong' : 'msg.xoBack', { id: d.x.id }, d.wrong ? 'info' : 'good'); report.ev('xo', `${d.x.id} → ${d.wrong ? _t('tegenspoor') : _t('eigen spoor')}`); }
      else if (d.type === 'resReleased') say('msg.resFree', null, 'good');
      else if (d.type === 'trailedThrough') { if (!emergencyLatch) { setCause({ sys: 'infra', code: 'diag.trailed', reason: t('msg.trailed', { id: d.sw.id }) }); emergencyLatch = true; report.ev('trailed', t('msg.trailed', { id: d.sw.id })); say('msg.trailed', { id: d.sw.id }, 'bad'); } }
      else if ((d.type === 'buffer' || d.type === 'cut') && d.v > 0.3 && game.time - (game._bumpT || -99) > 3) { game._bumpT = game.time; const kmh = d.v * 3.6; audio.click(Math.min(1, 0.4 + kmh / 15), 0.25); if (kmh > 7) { report.ev('bump', t('msg.hardBump', { v: kmh.toFixed(0) })); say('msg.hardBump', { v: kmh.toFixed(0) }, 'bad'); } else say(d.type === 'cut' ? 'msg.touchCut' : 'msg.buffer'); }
      return; }
    if (type === 'spad' && d.train === sim) { report.ev('spad', t('rep.spad', { n: d.sg.id })); say('msg.spad', null, 'bad'); }
  };
  game.traffic.on(offTraffic);
  // ---- simulatiestap ----
  game.modeStep = (h) => {
    if (finished) return; const ph = sim.phys;
    { const W = game.weather, hr = ((game.time / 3600) % 24 + 24) % 24; climate.step(h, { outside: W.temperature?.(hr) ?? 12, humid: Math.max(W.s.rain || 0, W.s.snow || 0, (W.wet || 0) * 0.5, W.s.fog || 0), energy: !!startup.powered && !!D.mainSwitch, battery: !!startup.battery, v: ph.v }); ph.hvacKW = climate.kw; } // 10.0
    // invoer → regelaars
    if (!sim.autopilot) {
      let power = 0, brake = D.brake;
      if (loco || spec.traction === 'steam') { power = D.traction; brake = Math.max(D.brake, D.ed * 0.7); ph.ctl.edEnabled = D.ed > 0.02 || D.brake > 0.02; }
      else { power = Math.max(0, D.master); brake = Math.max(D.brake, -Math.min(0, D.master)); ph.ctl.edEnabled = true; }
      if (D.afb && !emergencyLatch) { const c = aiControl(game.ctx, sim, { vCap: D.afbSet, range: 3000 }); const hold = D.master < -0.01 || D.brake > 0.05; if (!hold) { const cap = loco ? (D.traction > 0.01 ? D.traction : 1) : (D.master > 0.01 ? D.master : 1); power = Math.min(c.power, cap); brake = Math.max(brake, c.brake); } }
      { const k = startup.step(h, D); ph.auxOn = !!startup.powered && D.mainSwitch !== false; if (k) say(k, null, 'good'); if (!startup.tractionAllowed(D)) power = 0; brake = Math.max(brake, startup.airBrake()); if (!startup.powered) { D.mainSwitch = false; if (spec.traction === 'electric' && D.panto && startup.pantoRes < 3) { D.panto = false; sim.pantoUp = false; } } }
      { const want = loco || spec.traction === 'steam' ? D.traction : Math.max(0, D.master); // 9.7: uitleg waarom de trein niet vertrekt
        const b = depWatch.step(h, game.time, want, ph.v, { emergency: !!ph.ctl.emergency || emergencyLatch, powered: !!startup.powered, electric: spec.traction === 'electric', panto: !!D.panto, mainSwitch: D.mainSwitch, bp: startup.bp, brakeTestPending: !!startup.manual && startup.brakeTest !== 'done', doorsOpen: sim.doors > 0.01 || sim.doorTarget > 0, reverser: D.reverser, brake: Math.max(D.brake, startup.airBrake()) });
        if (b) { game.depBlock = b; bus.emit('toast', { text: t('depBlock.title') + ' ' + t('depBlock.' + b[0].k, b[0]), kind: 'bad' }); } }
      if (sim.doors > 0.01 || sim.doorTarget > 0) power = 0; // 7.0: tractievergrendeling zolang deuren open zijn (zoals in echte treinen)
      ph.ctl.power = power; ph.ctl.brake = brake; ph.ctl.reverser = sim.cabEnd === 'rear' ? -D.reverser : D.reverser; ph.ctl.mainSwitch = D.mainSwitch; ph.ctl.panto = D.panto; ph.ctl.sanding = D.sanding;
      if (sim.boiler) { sim.boiler.regulator = D.traction; sim.boiler.cutoff = D.cutoff * (D.reverser || 1); ph.ctl.mainSwitch = true; }
    }
    // beveiliging
    const cc = game.route.countryAt ? game.route.countryAt(sim.sFront) : 'DE', sys = atpForPosition(cc, { narrow: game.route.gauge < 1.2, protection: game.route.data?.protection, lineKmh: game.route.lineLimit ? game.route.lineLimit(sim.sFront) : 0, trainEtcs: !!spec.etcs || (spec.protect || []).some(x => /ETCS/.test(x)) }); // 9.2: per positie (HSL: TVM/ETCS)
    if (cc !== sifa.cc) { sifa.configure(cc); game.vigName = sifa.name; }
    game.country = cc; if (sys !== atpSys) { const old = atpSys; atpSys = sys; nat = sys === 'PZB' ? null : NEW_SYSTEMS.has(sys) ? new ATP92(sys) : new NationalATP(sys); pzb.reset(); game.atpSys = sys; game.country = cc; if (old) { bus.emit('atpChange', { from: old, to: sys, cc }); logP(sys, 'diag.sysChange', { from: old, to: sys }); } else if (sys !== 'PZB') bus.emit('toast', { text: t('spec.protect') + ': ' + sys, kind: 'info' }); }
    // 9.5 Free Drive: limieten worden getoond maar niet bewaakt; optioneel bewaakt de beveiliging alleen nog seinen (instelling)
    const free = game.speedMode === 'free', freeAtp = settings.freeAtp !== false, atpOn = !free || freeAtp;
    const sigOnly = (tg) => free ? tg.filter(x => x.kind === 'signal' || x.kind === 'end' || x.kind === 'cut') : tg;
    if (nat && atpOn) {
      const lim0 = free ? spec.phys.vmax : currentLimit(game.ctx, sim); const tg = sigOnly(targetsAhead(game.ctx, sim, 6000).filter(x => x.kind !== 'stop'));
      nat.bTrain = prevAuth?.bTrain; nat.step(h, ph, lim0, tg, diff === 'beginner' || sim.autopilot); game.atpTarget = tg.filter(x => x.v < lim0).sort((a, b) => a.dist - b.dist)[0] || null;
      if (nat.takeSounds && diff !== 'beginner') for (const k of nat.takeSounds()) audio.atpSound(k); else nat.takeSounds?.();
      if (nat.service) ph.ctl.brake = Math.max(ph.ctl.brake, 0.65);
      if (nat.emergency && !emergencyLatch) { setCause({ sys: nat.sys, reason: nat.reason, code: 'diag.natTrip', v: Math.round(Math.abs(ph.v) * 3.6), lim: Number.isFinite(nat.vPerm) ? Math.round(nat.vPerm) : null }); logP(nat.sys, 'diag.natTrip', { r: nat.reason }); emergencyLatch = true; report.ev('pzb', nat.reason); say('msg.pzbTrip', { r: nat.reason }, 'bad'); }
    } else if (!nat && atpOn) { pzb.clock = game.time; pzb.suppressed = !!lzb.active; pzb.step(h, ph, diff === 'beginner'); if (pzb.emergency && !emergencyLatch) { setCause({ sys: 'PZB', reason: pzb.reason, ...pzb.trip0 }); emergencyLatch = true; report.ev('pzb', pzb.reason); say('msg.pzbTrip', { r: pzb.reason }, 'bad'); }
      // autopiloot: Frei zoals een machinist – alleen waar het geldig is en het volgende hoofdsein niet op stop staat
      if (sim.autopilot && !pzb.emergency && pzb.canFrei(ph.v).ok) { const sg = game.infra.mainSignalsAhead(sim.sFront, sim.dir, sim.assign, 3000)[0]; if (!sg || sg.sg.aspect !== 'Hp0') pzb.frei(ph.v); } }
    const inLzb = !nat && game.route.lzbLimit(sim.sFront) > 0; sim.lzbActive = !!spec.lzb && lzb.on && inLzb;
    if (free) sim.lzbActive = false;
    if (sim.lzbActive || lzb.active) { const tg = targetsAhead(game.ctx, sim, 9000).filter(x => x.kind !== 'stop'); lzb.update(ph, tg.map(x => ({ dist: x.dist, v: x.v })), inLzb, !!spec.lzb, prevAuth?.bTrain ?? Infinity); if (lzb.active) { if (lzb.service) ph.ctl.brake = Math.max(ph.ctl.brake, 0.65); if (lzb.emergency && !emergencyLatch) { setCause({ sys: 'LZB', code: 'diag.lzbTrip', reason: 'LZB Zwangsbremsung', v: Math.round(Math.abs(ph.v) * 3.6), lim: Math.round(lzb.vPerm) }); logP('LZB', 'diag.lzbTrip', { v: Math.round(Math.abs(ph.v) * 3.6), lim: Math.round(lzb.vPerm) }); emergencyLatch = true; report.ev('pzb', 'LZB Zwangsbremsung'); say('msg.lzbTrip', null, 'bad'); } } } else lzb.update(ph, [], false, !!spec.lzb);
    if (sim.autopilot && sifa.state !== 'brake') sifa.activity(); // 9.6.1: de autopiloot bedient de dodemansinrichting (zoals hij PZB/nationale systemen al bevestigt); handmatig en AFB ongewijzigd
    sifa.step(h, ph.v); if (sifa.state === 'buzzer' && Math.floor(game.t * 4) % 2 === 0) audio.warn(); if (sifa.state === 'brake' && !emergencyLatch) { setCause({ sys: sifa.name, code: 'diag.sifaTrip', reason: sifa.name }); logP(sifa.name, 'diag.sifaTrip'); emergencyLatch = true; report.ev('sifa', sifa.name); say('msg.sifaTrip', { n: sifa.name }, 'bad'); }
    ph.ctl.emergency = emergencyLatch || pzb.emergency || !!nat?.emergency || D.emergencyLever;
    if (emergencyLatch && Math.abs(ph.v) < 0.05 && !pzb.emergency) { if (lzb.emergency) lzb.reset(); if (sifa.state === 'brake') sifa.release(ph.v); }
    if (emergencyLatch && Math.abs(ph.v) < 0.05 && !pzb.emergency && !nat?.emergency && sifa.state !== 'brake' && !lzb.emergency && game.input.hit('PadStart')) emergencyLatch = false;
    // 9.2 koppelkrachten; een gebroken koppeling (trein gescheiden) geeft automatisch een noodremming
    chain.step(h, ph.F, ph.v, ph.ctl.emergency ? 1 : clamp(ph.ctl.brake, 0, 1));
    if (chain.broken && !emergencyLatch) { setCause({ sys: 'consist', code: 'diag.coupler', reason: _t('Koppeling overbelast') }); emergencyLatch = true; chain.broken = false; report.ev('coupler', _t('Koppeling overbelast (trein gescheiden)')); say('msg.couplerBreak', null, 'bad'); }
    // wisselschokken: kop van de trein passeert een wissel (afbuigend als de rijweg naar dat spoor ligt)
    { const d = sim.dir, a = lastSwS, b = sim.sFront; if (d * (b - a) > 0 && d * (b - a) < 60) for (const P of switchPts[d]) { const u = d * (P.s - a), w = d * (P.s - b); if (u > 0 && w <= 0) { const div = P.tr ? sim.assign[P.st.id] === P.tr : !!(sim.siding && sim.siding.sd === P.siding); const k = switchShock(ph.v, div); shock.lat += k.lat * (Math.random() < 0.5 ? -1 : 1); shock.vert += k.vert; } else if (u > 80) break; } lastSwS = b; }
    // overschrijding
    // 9.6.1 Speed Authority: één bron voor HUD, cabine, AI/autopiloot/AFB en remassistent
    const auth = speedAuthority(game.ctx, sim, { pzb: atpOn && !nat ? pzb : null, lzb, nat: atpOn ? nat : null, sys: atpSys }, { free }); game.auth = auth; prevAuth = auth;
    sim.atpAuth = sim.autopilot || D.afb ? aiAuthority(auth) : null;
    const lim = auth.v; const vk = Math.abs(ph.v) * 3.6; game.limitNow = lim; if (vk > lim + 3 && !free) report.overspeed += h;
    // noodremdiagnose: stijgende flank van de noodrem → momentopname met oorzaak, systeem, snelheden en zone
    if (ph.ctl.emergency && !game.tripDiag?.open) { const c = cause || (D.emergencyLever || emergencyLatch ? { sys: 'driver', code: 'diag.manual', reason: t('rep.emergency') } : { sys: '?', code: 'diag.unknown' });
      const pa = c.lim != null ? c.lim : prevAuth ? Math.round(Math.min(prevAuth.v, prevAuth.protCap)) : null;
      game.tripDiag = { open: true, at: game.time, sys: c.sys, code: c.code || 'diag.unknown', reason: c.reason || '', v: c.v ?? Math.round(vk), allowed: pa, zone: c.zone || null, restrictive: !!c.restrictive, zugart: c.zugart || null };
      if (c.sys === 'driver') logP('driver', 'diag.manual'); }
    if (!ph.ctl.emergency && game.tripDiag?.open) { game.tripDiag.open = false; game.tripDiag.closedAt = game.time; logP(game.tripDiag.sys, 'diag.cleared'); cause = null; }
    // Free Drive met ontsporingsrisico: ver boven de toegelaten boogsnelheid (×1,45) → noodremming en melding (geen grafische ontsporing)
    if (free && settings.freeDerail && !emergencyLatch) { const R = game.route.radiusAt(sim.sFront); if (R < 3000 && vk > Math.sqrt(R * 250 / 11.8) * 1.45) { setCause({ sys: 'physics', code: 'diag.derail', reason: _t('Ontsporingsgevaar') }); emergencyLatch = true; report.ev('derail', _t('Ontsporingsgevaar in boog')); say('msg.derailRisk', null, 'bad'); } }
    if (Math.abs(ph.a) > 1.3 && ph.ctl.emergency === false) report.hardBrake += h * 0.2;
    // deuren dicht -> vertrekgereed
    if (sim.state === 'dwell' && sim.doors === 0 && sim.doorTarget === 0 && game.time > (sim.arrivedAt || 0) + 3) {
      const stop = sim.nextStop; const final = !stop || (stop.dep == null && !sim.run.endEdge);
      if (final) finish(); else game.traffic.departReady(sim);
    }
    // goederentrein: stoppen in de halteplaats zonder deuren
    if (sim.run.freight && sim.state === 'run' && Math.abs(ph.v) < 0.05) { const w = stopWindow(); if (w && w.err > -60 && w.err < 30) { game.traffic.arrive(sim, w.stop); report.stop(w.stop.name, w.stop.arr != null ? game.time - w.stop.arr : 0, w.err); sim.doorTarget = 0; sim.doors = 0; const stop = sim.nextStop; if (!stop || stop.dep == null) finish(); } }
    // eindhalte met open deuren
    if (sim.state === 'dwell' && sim.doors >= 1 && (!sim.nextStop || sim.nextStop.dep == null) && game.time > boardingDone) finish();
    // halte gemist
    const w = stopWindow(); if (w && sim.state === 'run' && w.err > 60) { report.ev('missed', t('rep.missed', { name: w.stop.name })); say('msg.missed', { name: w.stop.name }, 'bad'); sim.served.add(sim.stopIdx); sim.stopIdx++; }
    // ritkilometers voor carrière
  };
  function finish() { if (finished) return; finished = true;
    // 9.7.1 Continuous Journey 2.0: einde van dit deel van een doorgaande dienst → zelfde trein rijdt verder (geen eindrapport, geen hoofdmenu)
    const T = game.through; if (T && sim.run.throughNext && T.legIdx < (T.plan?.legs?.length || 1) - 1) { bus.emit('through:handover', { game }); return; }
    const r = report.compute(); bus.emit('drive:finished', { report: r, sim, exam: game.cfg.exam }); }
  // ---- per frame invoer ----
  game.modeFrame = (dt) => {
    if (game.walking) return walkFrame(dt); // 9.2: lopen door de trein (rijbediening uit, trein blijft geremd)
    ensureCab(); const I = game.input, ph = sim.phys; radioFrame();
    const nowMs = performance.now(), rdt = Math.min(0.25, Math.max(0, (nowMs - (game._ctlT || nowMs)) / 1000)); game._ctlT = nowMs; /* echte tijd: geleidelijk, ook bij lage fps */
    const rate = rdt * (I.down('ShiftLeft') ? 1.2 : 0.55); let any = false;
    const hold = (codes) => codes.some(c => I.down(c));
    // 6.0: aanpasbare bindingen (standaard ↑ tractie+, ↓ rem+, → tractie−, ← rem−, spatie noodrem; WASD als tweede binding) + klikbare toetsenbalk.
    // Niet in vrije/fotocamera: daar sturen de pijltjes de camera.
    const camFree = game.camMode === 'free' || game.camMode === 'photo'; const held = {};
    for (const a of KEY_ACTIONS) held[a] = I.down(virtualCode(a)) || (!camFree && hold(keysFor(a)));
    const hitA = (a) => I.hit(virtualCode(a)) || (!camFree && keysFor(a).some(c => I.hit(c)));
    if (loco || spec.traction === 'steam') { if (held.tracUp) { act.traction(rate); any = true; } if (held.tracDn) { act.traction(-rate); any = true; } }
    else { if (held.tracUp) { const before = D.master; act.master(rate); if (before < 0 && D.master >= 0 && !hitA('tracUp')) D.master = 0; any = true; } if (held.tracDn && D.master > 0) { D.master = Math.max(0, D.master - rate); any = true; } }
    if (held.brakeUp) { act.brake(rate); any = true; }
    if (held.brakeDn) { act.brake(-rate); if (!loco && D.master < 0) D.master = Math.min(0, D.master + rate); any = true; }
    // 9.4 Mobile Edition: aanraakhendel (-1 = volle rem … 0 … +1 = volle tractie). Stuurt geleidelijk naar de gekozen stand
    // (zelfde snelheid als de toetsen), zodat de hendel nooit sprongen in de fysica veroorzaakt. Toetsen/gamepad blijven werken.
    if (game.touchLever != null) { const v = clamp(game.touchLever, -1, 1), st = rate * 1.6, to = (c, x) => c + clamp(x - c, -st, st);
      if (loco || spec.traction === 'steam') D.traction = to(D.traction, Math.max(0, v)); else D.master = to(D.master, Math.max(0, v));
      D.brake = to(D.brake, Math.max(0, -v)); any = true;
      const cur = loco || spec.traction === 'steam' ? D.traction : D.master; if (!game.touchLeverHeld && Math.abs(cur - Math.max(0, v)) < 0.01 && Math.abs(D.brake - Math.max(0, -v)) < 0.01) game.touchLever = null; }
    if (hitA('emergency')) { game.driverAction('emergency'); any = true; }
    // 7.0: waarom vertrekt de trein niet? (getoond bij stilstand als de machinist tractie vraagt)
    { const ph = sim.phys, why = []; const wants = held.tracUp || (loco ? D.traction : D.master) > 0.02;
      if (Math.abs(ph.v) < 0.3 && wants) {
        if (sim.doors > 0.01 || sim.doorTarget > 0) why.push(_t('Deuren niet gesloten (T)'));
        if (ph.ctl.emergency) why.push(_t('Noodrem actief – bij stilstand opnieuw spatie om te lossen'));
        else if (D.brake > 0.02 || (!loco && D.master < 0)) why.push(_t('Remmen actief (← lossen)'));
        if (spec.traction === 'electric' && !D.panto) why.push(_t('Pantograaf neer (P)'));
        if ((spec.traction === 'electric' || spec.traction === 'diesel') && !D.mainSwitch) why.push(_t('Hoofdschakelaar uit (O)'));
        if (!D.reverser) why.push(_t('Rijrichtingschakelaar op 0 (V)'));
        if (pzb.emergency || nat?.emergency || sifa.state === 'brake') why.push(_t('Treinbeveiliging grijpt in (R vrijgeven)'));
        const sg = game.hud?.sig; if (sg && /red|rood|hp0|stop/i.test(String(sg.aspect)) && sg.dist < 400) why.push(_t('Sein op rood: geen toestemming om te vertrekken'));
      } game.departWhy = why; }
    game.keyHeld = held; game.ctlPct = loco || spec.traction === 'steam' ? { trac: D.traction, brake: Math.max(D.brake, (D.ed || 0) * 0.7, D.emergencyLever || sim.phys.ctl.emergency || emergencyLatch ? 1 : 0) } : { trac: Math.max(0, D.master), brake: Math.max(D.brake, -Math.min(0, D.master), D.emergencyLever || sim.phys.ctl.emergency || emergencyLatch ? 1 : 0) };
    if (spec.traction === 'steam') { if (hold(['BracketRight'])) { act.cutoff(rate); any = true; } if (hold(['BracketLeft'])) { act.cutoff(-rate); any = true; } }
    if (I.axes) { const ly = -I.axes.ly; if (Math.abs(ly) > 0) { if (loco) act.traction(ly * rate * 1.5); else act.master(ly * rate * 1.5); any = true; } if (I.axes.lt > 0.1) { act.brake(I.axes.lt * rate); any = true; } if (I.axes.rt > 0.1) { act.brake(-I.axes.rt * rate); any = true; } }
    const map = DRIVER_KEYS; // 7.0: één tabel, ook gebruikt door de bedieningsbalk en het bedieningsoverzicht
    for (const [k, a] of Object.entries(map)) if (I.hit(k) && a) { if (KEY_ACTIONS.some(x => keysFor(x).includes(k))) continue; /* toets is aan een rijfunctie gebonden */ game.driverAction(a); any = true; }
    if (I.hit('KeyX')) { D.master = 0; D.traction = 0; any = true; }
    if (I.hit('KeyT') || I.hit('PadX')) { if (sim.doorTarget > 0) doorsClose(); else doorsOpen(); any = true; }
    if (I.hit('BracketLeft') && spec.traction !== 'steam') game.driverAction('doorL'); if (I.hit('BracketRight') && spec.traction !== 'steam') game.driverAction('doorR');
    if (I.hit('KeyN') && I.down('ShiftLeft')) act.autopilot();
    if (any) sifa.activity();
    // cabine-interactie (klikken/slepen)
    if (cab && game.camMode === 'cab') {
      const rc = new THREE.Raycaster(); const nd = new THREE.Vector2(I.mouse.x / innerWidth * 2 - 1, -(I.mouse.y / innerHeight) * 2 + 1); rc.setFromCamera(nd, game.camera);
      const ctl = cab.pick(rc); game.cabHover = ctl; bus.emit('cabHover', ctl ? t('ctl.' + ctl.id) : null);
      if (I.mouse.down && !game.cabDrag && ctl && !I.mouse.dragging) { if (ctl.type === 'lever') { game.cabDrag = ctl; I.dragCapture = (dx, dy) => { const dv = -dy * 0.006; const id = ctl.id === 'regulator' ? 'traction' : ctl.id; game.driverAction(id, dv); }; } }
      if (I.mouse.clicked && ctl && ctl.type === 'button') game.driverAction(ctl.id);
      if (!I.mouse.down) game.cabDrag = null;
      const info = { electric: spec.traction === 'electric', phys: ph, pzb: { lamps: pzb.lamps(), waitAck: pzb.waitAck, befehlHeld: pzb.befehlHeld }, nat: nat ? nat.lamps() : null, atp: atpSys, lzb, sifa, limit: game.limitNow || 0, doors: sim.doors, t: game.t, trainId: sim.id, clock: fmtTime(game.time), ebula: ebula(), radio, boiler: sim.boiler, target: nat ? game.atpTarget : null, climate: climate.snapshot() };
      cab.speedFac = Math.abs(ph.v) / 40; cab.update(dt, D, info, { rain: game.weather.s.rain, snow: game.weather.s.snow, shelter: game.tunnelF || 0, light: 1 - (game.r.nightF || 0) * 0.6, dark: Math.min(1, Math.max(game.r.nightF || 0, (game.tunnelF || 0) * 0.85)) });
    }
    // cabinebeweging (dwarsversnelling, schokken)
    // 7.0: bewegingssignalen voor de camera (gedempt, framerate-onafhankelijk); de camera schaalt ze met de instellingen (Stable = 0)
    { const k = curvature(game.route, sim.sFront); const lat = clamp(ph.v * ph.v * k * sim.dir, -2, 2); const M = game.motion || (game.motion = { roll: 0, lat: 0, vert: 0 });
      M.roll = damp(M.roll, clamp(-lat * 0.012, -0.04, 0.04), 3, dt); M.lb = damp(M.lb || 0, clamp(-lat * 0.012, -0.03, 0.03), 2.5, dt); M.vb = damp(M.vb || 0, clamp(-ph.a * 0.004, -0.01, 0.01), 4, dt); game.roll = M.roll;
      // 9.2: plaatsvaste spoorligging (sterker op zijsporen), wisselschokken en oploop/uitloop van de koppelingen
      const vf = clamp(Math.abs(ph.v) / 30, 0, 1), ir = trackIrregularity(sim.sFront, sim.siding ? 'yard' : spec.phys.vmax >= 250 ? 'hsl' : 'main');
      shock.lat *= Math.exp(-dt * 9); shock.vert *= Math.exp(-dt * 12);
      M.vert = M.vb + ir.vert * 4 * vf + shock.vert * Math.sin(game.t * 40); M.lat = M.lb + ir.lat * 3 * vf + shock.lat * Math.sin(game.t * 23);
      M.surge = damp(M.surge || 0, clamp(chain.leadRelA * 0.01, -0.02, 0.02), 6, dt); }
    // HUD-gegevens
    game.hud = hudData();
  };
  function ebula() {
    const rows = []; const inf = game.infra; const s0 = sim.sFront, d = sim.dir; const stops = new Map(sim.run.stops.map(s => [s.station, s]));
    for (const st of inf.stations.filter(x => d * (x.s - s0) > -50).sort((a, b) => d * (a.s - b.s)).slice(0, 8)) { const sp = stops.get(st.id); rows.push({ km: (st.s / 1000).toFixed(1), v: null, name: st.name, stop: !!sp, arr: sp?.arr ? fmtTime(sp.arr, false) : '', dep: sp?.dep ? fmtTime(sp.dep, false) : (sp ? '' : '|'), s: st.s }); }
    for (const p of game.ctx.drops[d + ':' + (sim.lzbActive ? 1 : 0)]) { const dist = d * (p.s - s0); if (dist > 0 && dist < 15000) rows.push({ km: (p.s / 1000).toFixed(1), v: Math.min(p.v, spec.phys.vmax), name: '', s: p.s }); }
    return rows.sort((a, b) => d * (a.s - b.s)).slice(0, 9);
  }
  // 9.0 Driving HUD: ritgegevens uit de simulatie (haltes, seinen, snelheidsprofiel). Profiel/lijsten 2× per seconde (spel-tijd).
  let tripCache = null, tripT = -1, etaCache = null, etaT = -1e9;
  function tripData(tg) {
    if (tripCache && Math.abs(game.t - tripT) < 0.5) return tripCache; tripT = game.t;
    const s0 = sim.sFront, d = sim.dir, R = game.route, L = R.length || R.L || 1e9, range = 20000, dly = sim.delay || 0; // 9.5: 20 km vooruit
    // 9.7.1 Timetable 6.0: dynamische ETA (rijtijd vanaf hier), elke 3 s herberekend
    if (!etaCache || Math.abs(game.time - etaT) > 3 || etaCache.idx !== sim.stopIdx) { etaT = game.time; let list = []; try { list = estimateStops(game, sim, (s) => limitAt(game.ctx, sim, s)); } catch (e) { console.warn('eta', e.message); } etaCache = { idx: sim.stopIdx, list }; }
    const etaBy = new Map(etaCache.list.map(e => [e.i, e]));
    const stops = []; for (let i = sim.stopIdx; i < sim.run.stops.length; i++) { if (sim.served.has(i)) continue; const x = sim.run.stops[i]; const dist = d * (x.s - s0); if (dist < -400) continue;
      const e = etaBy.get(i); stops.push({ name: x.name, id: x.station, dist, arr: x.arr ?? null, dep: x.dep ?? null, track: (sim.assign[x.station] || {}).no || x.track || '', eta: e ? (e.arr ?? e.dep) : (x.arr != null ? x.arr + dly : (x.dep != null ? x.dep + dly : null)), etaDep: e?.dep ?? null, etaLow: !!e?.low, early: !!e?.early }); }
    const passing = game.infra.stations.filter(st => { const dd = d * (st.s - s0); return dd > 0 && dd < range && !sim.run.stops.some(x => x.station === st.id); }).map(st => ({ name: st.name, dist: d * (st.s - s0) }));
    const sigs = game.infra.mainSignalsAhead(s0, d, sim.assign, range).slice(0, 6).map(x => ({ aspect: x.sg.aspect, dist: x.dist, speed: x.sg.speed ?? null, kind: x.sg.kind, name: x.sg.name || x.sg.label || '' }));
    const limits = tg.filter(g => g.kind === 'limit' || g.kind === 'tsr' || g.kind === 'switch').sort((a, b) => a.dist - b.dist).slice(0, 6).map(g => ({ v: Math.round(g.v), dist: g.dist, kind: g.kind }));
    const prof = []; for (let x = 0; x <= range; x += 100) { const sx = s0 + d * x; if (sx < 0 || sx > L) break; prof.push(Math.round(limitAt(game.ctx, sim, sx))); } // werkelijke beperkende snelheid per 100 m
    const gr = []; for (let x = 0; x <= range; x += 200) { const sx = s0 + d * x; if (sx < 0 || sx > L) break; gr.push(+(R.grade(sx) * d * 1000).toFixed(1)); } // helling in ‰ per 200 m
    tripCache = { id: sim.id, dest: sim.run.dest || stops[stops.length - 1]?.name || '', type: spec.name || spec.id || '', vmax: spec.phys.vmax, stops, passing, sigs, limits, prof, profStep: 100, gr, grStep: 200, range };
    return tripCache;
  }
  // 9.7.1: restrictieve PZB-bewaking met de LIVE waarden (welke frequentie, Zugart, toegestane snelheid en resterende afstand)
  // i.p.v. een vaste tekst '45 km/h' (die ook verscheen terwijl de 500 Hz-bewaking 25 km/h oplegde)
  function restrInfo() {
    const R = PZB_RESTR, in500 = !!pzb.m500, hz = in500 ? 500 : 1000, v = in500 ? R.v500 : R.v1000;
    const rest = Math.round(in500 ? Math.max(0, R.d500 - pzb.m500.dist) : Math.max(0, R.d1000 - (pzb.m1000?.dist || 0)));
    const then = in500 && pzb.m1000 ? { v2: R.v1000, rest2: Math.round(Math.max(0, R.d1000 - pzb.m1000.dist)) } : null;
    return { hz, v, rest, za: pzb.zugart, then: !!then, ...(then || {}) };
  }
  game.pzbRestrInfo = () => pzb.restrictive ? restrInfo() : null;
  // 9.6.1: Speed Authority, remadvies, noodremdiagnose (dynamische herstelprocedure), logboek en Beginner-uitleg voor de HUD
  function hud961(sig) {
    const ph = sim.phys, v = Math.abs(ph.v), A = game.auth, vk = v * 3.6;
    const advOn = driveMode !== 'expert' && settings.brakeAdvisor !== false;
    let adv = advOn && A ? adviseBrake(A, sim, { decelNow: -(ph.a || 0) * Math.sign(ph.v || 1) }) : null;
    if (adv && driveMode === 'realistic' && !['brake', 'low', 'over'].includes(adv.state)) adv = { ...adv, state: 'ok', quiet: true }; // beperkte assistentie
    let diag = null; const G = game.tripDiag;
    if (G && (G.open || game.time - (G.closedAt || 0) < 8)) {
      const steps = [], tracOn = (loco || spec.traction === 'steam' ? D.traction : D.master) > 0.02;
      if (v > 0.1) steps.push({ code: 'diag.stepStop' });
      if (tracOn) steps.push({ code: 'diag.stepTrac' });
      if (pzb.emergency) steps.push({ code: v < 0.1 ? 'diag.stepFrei' : 'diag.stepFreiWait' });
      if (nat?.emergency) steps.push({ code: v < 0.1 ? 'diag.stepRelease' : 'diag.stepFreiWait', sys: nat.sys });
      if (sifa.state === 'brake') steps.push({ code: 'diag.stepSifa', n: sifa.name });
      if (lzb.emergency) steps.push({ code: 'diag.stepLzb' });
      if (emergencyLatch && !pzb.emergency && !nat?.emergency && sifa.state !== 'brake' && !lzb.emergency) steps.push({ code: v < 0.1 ? 'diag.stepLatch' : 'diag.stepStop' });
      if (ph.hl < 4.8) steps.push({ code: 'diag.stepRefill', hl: ph.hl.toFixed(1) });
      if (!nat && pzb.restrictive) { const r = restrInfo(); steps.push({ code: r.then ? 'diag.stepRestr500' : 'diag.stepRestr', ...r }); }
      if (!steps.length) steps.push({ code: 'diag.stepReady' });
      diag = { ...G, steps, hl: ph.hl, c: ph.c, tracBlocked: !!ph.ctl.emergency || !startup.tractionAllowed(D), emergency: !!ph.ctl.emergency };
    }
    // Beginner: uitleg wat het beveiligingssysteem nu doet en wat de machinist moet doen
    let hint = null;
    if (driveMode === 'beginner' || settings.hudLevel === 'beginner') { // 9.7.1: ook bij HUD-niveau Beginner
      if (!nat && !pzb.suppressed) { const L = pzb.limitInfo(), fr = pzb.canFrei(ph.v);
        if (pzb.emergency) hint = { code: 'hint.pzbTrip' };
        else if (pzb.restrictive) { const r = restrInfo(); hint = { code: r.then ? 'hint.restr500' : 'hint.restr', ...r }; }
        else if (L.zone === '500') hint = { code: 'hint.pzb500', v: Math.round(L.v), end: L.end?.v };
        else if (L.zone === '1000') hint = fr.ok && (!sig || sig.sg.aspect !== 'Hp0') ? { code: 'hint.freiOk' } : { code: 'hint.pzb1000', v: Math.round(L.v), end: L.end?.v, sec: Math.ceil(L.end?.sec || 0) }; }
      else if (lzb.active) hint = { code: 'hint.lzb' };
      else if (nat) hint = nat.waitAck ? { code: 'hint.natAck', sys: nat.sys } : Number.isFinite(nat.vPerm) && nat.vPerm < (A?.line ?? 999) ? { code: 'hint.natCurve', sys: nat.sys, v: Math.round(nat.vPerm) } : null;
      if (!hint && A?.clear) hint = { code: 'hint.clear', m: A.clear.dist, v: A.clear.v }; }
    const sigVisible = driveMode !== 'expert' || (sig && sig.dist < 900); // Expert: alleen het sein dat de machinist kan zien
    return { auth: A, adv, diag, hint, driveMode, protLog: protLog.slice(-10), dir: sim.dir, cabRear: sim.cabEnd === 'rear', sigHidden: !sigVisible, pzbInfo: !nat ? { ...pzb.limitInfo(), zugart: pzb.zugart, restrictive: pzb.restrictive, suppressed: pzb.suppressed } : null, accel: ph.a };
  }
  // 9.6.1: de HUD wordt per beeldframe opgebouwd, de Authority per fysicastap. Een magneet/baken in de laatste stap vóór het
  // frame (traffic.step komt ná de Authority) wordt hier live toegepast: de getoonde toegestane snelheid is nooit hoger dan de bewaking nu.
  function liveLimit() {
    const A = game.auth; if (!A) return game.limitNow || 0; if (A.free) return A.v;
    const cap = protectionAuthority({ pzb: nat ? null : pzb, lzb, nat, sys: atpSys }, sim).cap; return Math.min(A.v, cap);
  }
  function hudData() {
    const ph = sim.phys, vk = Math.abs(ph.v) * 3.6; game.limitNow = liveLimit(); const tg = targetsAhead(game.ctx, sim, 6000);
    const wrong = !!(net && net.wrongLine(sim)), sig = wrong ? null : game.infra.mainSignalsAhead(sim.sFront, sim.dir, sim.assign, 4000)[0]; // 9.2: op tegenspoor geen seinen van het eigen spoor
    let nextLim = null; for (const g of tg) if (g.kind === 'limit' || g.kind === 'tsr' || g.kind === 'switch') { if (g.v < (game.limitNow || 999) - 1 && (!nextLim || g.dist < nextLim.dist)) nextLim = g; }
    const stop = sim.nextStop; const w = stopWindow();
    const W = game.wind, fw = W && game.route ? windComponentsH(W.ms * 3.6, W.dir, game.route.heading(sim.sFront), sim.dir) : null; // 10.0 wind en klimaat in de HUD
    return { ...hud961(sig), climate: climate.snapshot(), wind: fw ? { head: Math.round(fw.head), cross: Math.round(fw.cross), live: !!W.live } : null, v: vk, limit: game.limitNow || 0, lineKmh: game.route.lineLimit(sim.sFront), zone: game.route.zoneAt ? game.route.zoneAt(sim.sFront) : null, freeDrive: game.speedMode === 'free', nextLim, sig: sig ? { aspect: sig.sg.aspect, dist: sig.dist, speed: sig.sg.speed, kind: sig.sg.kind } : null, stop: stop ? { name: stop.name, arr: stop.arr, dep: stop.dep, dist: w ? -w.err : 0, track: (sim.assign[stop.station] || {}).no || stop.track } : null, delay: sim.delay, D, pzb: pzb.lamps(), nat: nat ? nat.lamps() : null, atp: atpSys, pzbWait: nat ? nat.waitAck : pzb.waitAck, lzb: { active: lzb.active, vPerm: lzb.vPerm, target: lzb.target }, sifa: sifa.state, phys: { hl: ph.hl, c: ph.c, trac: ph.F.trac, ed: ph.F.ed, pn: ph.F.pn, slip: ph.slip, asr: ph.asr, wsp: ph.wsp, kwh: ph.energyIn - ph.energyRegen, grade: game.route.grade(sim.sFront) * sim.dir, adh: game.ctx.adhState || 'dry', adhF: ph.adhFactor, sand: ph.sander.pct, sanding: ph.sander.active, cplT: chain.maxT / 1000, cplC: chain.maxC / 1000, kw: ph.meter.kw, draw: ph.meter.drawKWh, regen: ph.meter.regenKWh, fuel: ph.meter.fuelL, stopDist: ph.stopDistance(0, game.route.grade(sim.sFront) * sim.dir), emDist: ph.stopDistance(0, game.route.grade(sim.sFront) * sim.dir, true) }, consist: { massT: consist.mass / 1000, payloadT: consist.payloadT, lengthM: spec.lengthM, cars: consist.cars.length, powered: consist.poweredIdx.length, couplers: chain.forcesKN() }, doors: sim.doors, state: sim.state, emergency: ph.ctl.emergency, boiler: sim.boiler, adhesion: game.ctx.adhesion, autopilot: sim.autopilot, report, trip: tripData(tg), systems: { atp: atpSys, nat: nat ? nat.sys : null, lzb: !!lzb.active, vig: game.vigName || 'SIFA' }, time: game.time, electric: spec.traction === 'electric', ctlPct: game.ctlPct || null, level, startup: { steps: startup.steps(D), mr: startup.mr, bp: startup.bp, pantoRes: startup.pantoRes, comp: startup.comp, aux: startup.aux, brakeTest: startup.brakeTest, powered: startup.powered, ready: startup.ready(D), manual: startup.manual }, shunting: !!sim.shunting, siding: sim.siding ? sim.siding.name : null, wrongLine: wrong, xoRes: net && net.res && net.res.by === sim.id ? { lo: net.res.lo, hi: net.res.hi, back: net.res.xout.id } : null, cabEnd: sim.cabEnd, dmi: nat?.lamps?.().dmi || null };
  }
  // 9.7.1: rapport en bedieningstoestand lopen door over de delen van een doorgaande dienst (en over een save)
  if (game.cfg.carry?.report) report.restore(game.cfg.carry.report); else if (game.cfg.restore?.drive) report.restore(game.cfg.restore.drive);
  if (game.cfg.carry) { startup.warm(!!game.cfg.carry.cabChange); D.reverser = 1; D.panto = true; D.mainSwitch = true; }
  // opgeslagen toestand herstellen
  if (game.cfg.restore?.playerTrain) { const p = game.cfg.restore.playerTrain; sim.sFront = p.s; sim.phys.restore(p.phys); if (p.odometer != null) sim.odometer = p.odometer; if (p.boiler) sim.boiler?.restore(p.boiler); sim.stopIdx = p.stopIdx; sim.served = new Set(p.served); sim.state = p.state; sim.doors = p.doors; sim.doorTarget = p.doors > 0 ? 1 : 0; for (const [k, id] of Object.entries(p.assign || {})) { const st = game.infra.stationById[k]; const tr = st && st.tracks.find(x => x.id === id); if (tr) sim.assign[k] = tr; } D.reverser = 1; D.panto = true; D.mainSwitch = true;  restoreProt(p.prot); }
  return { D, pzb, lzb, sifa, report };
}
