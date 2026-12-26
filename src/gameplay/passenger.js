// Passagiers- en conducteurmodus: lopen, in/uitstappen, rijtuigen wisselen, zitten, interacties, tickets,
// en (conducteur) kaartcontrole, vertrekprocedure, omroepen, reizigershulp en incidenten.
import { installCityInteract } from './cityInteract.js';
import { installOpenWorld } from './openWorld.js';
import { installTramPlay } from './tramPlay.js';
import * as THREE from 'three';
import { buildInterior, drawInteriorScreen, floorAt as interiorFloor } from '../trains/interior.js';
import { ORIGIN } from '../world/origin.js';
import { audio } from '../audio/audio.js';
import { PRIO } from '../audio/announcer.js';
import { stationText, joinText } from './announce.js';
import { clamp, fmtTime, bus, mulberry, listenOn } from '../core/util.js';
import { t } from '../core/i18n.js';
import { installCityPortal } from './cityPortal.js';
import { installAssist } from './assist.js';
import { coachOfCar, guidance } from './seatPlan.js';

export function ticketPrice(game, from, to, cls) { const a = game.infra.stationById[from], b = game.infra.stationById[to]; const km = Math.abs(a.s - b.s) / 1000; return Math.round((4 + km * (cls === 1 ? 0.33 : 0.2)) * 10) / 10; }
export function installPassenger(game) {
  const wake = () => { const sl = game.sleep, P = game.player; if (!sl) return; game.sleep = null; game.timeScale = sl.prevScale; P.sitting = null; P.p.x = sl.from.x; P.p.y = sl.from.y; P.p.z = sl.from.z; game.cam.pitch = 0; say('msg.wake'); };
  const P = game.player, rnd = mulberry(321); const conductor = game.mode === 'conductor';
  const say = (k, vars, kind = 'info') => bus.emit('toast', { text: t(k, vars), kind });
  game.score = { conductor: 0, checks: 0, fines: 0, helped: 0, announcements: 0 };
  // interieurs + reizigers in de trein
  game.buildInteriorFor = (c, view, i) => buildInterior(c.T, view.sim.spec, i);
  const stName = id => game.infra?.stationById?.[id]?.name || id;
  game.populateCar = (view, c, I, ci) => {
    if (game.syncCarPax(view, c, I, ci)) return;
    const load = view.sim.load ?? 0.5; c.npcs = [];
    for (const s of I.seats) { if (rnd() > load * 0.85) continue; const p = game.crowd.spawn({ pose: 'sit', carRef: c.body, lx: s.x - s.face * 0.08, ly: s.y, lz: s.z, lyaw: s.face > 0 ? Math.PI / 2 : -Math.PI / 2 }); s.occupied = p; const tk = rnd(); p.ticket = { kind: tk < 0.82 ? 'valid' : tk < 0.9 ? 'wrongClass' : tk < 0.96 ? 'expired' : 'none', cls: I.zones.some(z => z.kind === 'first') ? 1 : 2, checked: false }; p.help = rnd() < 0.08; p.seat = s; c.npcs.push(p); }
  };
  game.releaseTrainNPCs = (view) => { for (const c of view.cars) { for (const p of c.npcs || []) game.crowd.remove(p); c.npcs = []; c.paxNpc?.clear(); c.paxVer = null; } };
  listenOn(game, 'traffic:despawn', ({ train }) => { const v = game.views.get(train.id); if (v) game.releaseTrainNPCs(v); });
  installAssist(game); // 8.1: noodknop, navigatie, botsingsweergave
  installCityPortal(game); installCityInteract(game); installOpenWorld(game); installTramPlay(game); // 9.3: station ↔ stad, winkels in de stad
  // ---- portalen: in/uitstappen, rijtuig wisselen ----
  const tmp = new THREE.Vector3();
  game.portals = (pl, input) => {
    const sp = pl.space; const fw = input.fw > 0.1;
    if (sp.kind === 'station') {
      for (const [, v] of game.views) {
        const sim = v.sim; if (sim.doors < 0.9 || sim.state !== 'dwell') continue; const tr = sim.assign[sp.sv.st.id]; if (!tr) continue;
        const pts = game.crowds.doorPoints(sp.sv, v, sim); for (const d of pts) { const dist = Math.hypot(d.x - pl.p.x, d.z - pl.p.z); if (dist < 1.25 && fw) { boardAt(v, d); return; } }
      }
    } else if (sp.kind === 'car') {
      const I = sp.I, c = sp.car, v = sp.view, sim = v.sim; const hw = I.hw;
      // deur naar perron
      if (sim.doors >= 0.9 && sim.state === 'dwell' && fw) { for (const dr of c.doors) { const s = dr.d.side * (c.flip ? -1 : 1); if (s !== (sim.doorSide || 1)) continue; if (Math.abs(pl.p.x - dr.d.x) < 0.75 && Math.sign(pl.p.z) === dr.d.side && Math.abs(pl.p.z) > hw - 0.75) { const dirOut = new THREE.Vector3(Math.cos(pl.yaw), 0, Math.sin(pl.yaw)); if (dirOut.z * dr.d.side > 0.3) { alight(v, c, dr); return; } } } }
      // naar volgend rijtuig
      const ci = sp.ci; const fwdOut = pl.p.x > I.x1 - 0.1 ? 1 : pl.p.x < I.x0 + 0.1 ? -1 : 0;
      if (fwdOut && fw && Math.abs(pl.p.z) < 0.5) { c.body.updateWorldMatrix(true, false); tmp.set(pl.p.x + fwdOut * 1.8, pl.p.y + 0.5, pl.p.z).applyMatrix4(c.body.matrixWorld);
        for (const nj of [ci - 1, ci + 1]) { const n = v.cars[nj]; if (!n || !n.I) continue; n.body.updateWorldMatrix(true, false); const loc = n.body.worldToLocal(tmp.clone()); if (loc.x > n.I.x0 - 0.3 && loc.x < n.I.x1 + 0.3 && Math.abs(loc.z) < 1) { const ex = clamp(loc.x, n.I.x0 + 0.5, n.I.x1 - 0.5), fy = interiorFloor(n.I, ex, 0, pl.p.y + 0.3) ?? (n.I.type === 'dosto' ? n.I.fy : n.I.decks[0].y); /* 9.2: niveau van de doorgang */ pl.enterCar(v, nj, n.I, ex, fy, 0, pl.yaw + (n.flip !== c.flip ? Math.PI : 0)); game.cam.yaw = pl.yaw; game.updateInsideVisibility(); return; } } }
    }
  };
  function boardAt(v, d) {
    const sim = v.sim; let best = null, bd = 1e9; game.ensureInteriors(v); // 8.1: interieurs bestonden nog niet bij instappen vanaf het perron → instappen faalde stil
    for (let ci = 0; ci < v.cars.length; ci++) { const c = v.cars[ci]; if (!c.I) continue; c.body.updateWorldMatrix(true, false); for (const dr of c.doors) { const w = new THREE.Vector3(dr.d.x, 0.8, dr.d.side * (c.T.W / 2 + 0.7)).applyMatrix4(c.body.matrixWorld); const l = P.space.sv.toLocal(w.x + ORIGIN.x, w.y, w.z + ORIGIN.z); const dd = Math.hypot(l.x - d.x, l.z - d.z); if (dd < bd) { bd = dd; best = { c, ci, dr }; } } }
    if (!best) return; const { c, ci, dr } = best; const I = c.I;
    P.enterCar(v, ci, I, dr.d.x, I.decks[0].y, dr.d.side * (I.hw - 0.4), dr.d.side > 0 ? -Math.PI / 2 : Math.PI / 2); game.cam.yaw = P.yaw;
    P.transition({ x: dr.d.x, y: I.decks[0].y, z: dr.d.side * (I.hw - 1.0) }, 0.5);
    game.passengerTrain = sim; game.updateInsideVisibility(); say('msg.boarded', { train: sim.id, dest: sim.run.dest });
    if (!game.tickets.some(tk => tk.valid !== false)) game.ticketCheckDue = game.time + 120 + rnd() * 400;
    bus.emit('passenger:boarded', sim);
  }
  function alight(v, c, dr) {
    const sim = v.sim; const stop = sim.run.stops[Math.max(0, sim.stopIdx)]; const st = game.infra.stationById[(sim.state === 'dwell' ? sim.nextStop : null)?.station || stop?.station]; const sv = st && game.stationViews.get(st.id); if (!sv) return;
    c.body.updateWorldMatrix(true, false); const w = new THREE.Vector3(dr.d.x, 0.8, dr.d.side * (c.T.W / 2 + 1.2)).applyMatrix4(c.body.matrixWorld); const l = sv.toLocal(w.x + ORIGIN.x, w.y, w.z + ORIGIN.z);
    const tr = sim.assign[st.id]; const inward = tr && tr.platform ? Math.sign((tr.platform.lat0 + tr.platform.lat1) / 2 - tr.lat) : 1;
    P.enterStation(sv, l.x, 0.76, l.z + inward * 0.4, inward > 0 ? Math.PI / 2 : -Math.PI / 2); game.cam.yaw = P.yaw; P.transition({ x: l.x, y: 0.76, z: l.z + inward * 1.4 }, 0.4);
    game.passengerTrain = null; game.updateInsideVisibility(); say('msg.alighted', { st: st.name }); bus.emit('passenger:alighted', st);
    if (game.cfg.dest && st.id === game.cfg.dest) bus.emit('journey:done', { st });
  }
  // ---- interacties ----
  function interactables() {
    const sp = P.space; if (!sp) return [];
    if (sp.kind === 'station') return sp.sv.inter;
    if (sp.kind === 'city') return [...(game.cityInteractables ? game.cityInteractables(P) : []), ...(game.openWorldInteractables ? game.openWorldInteractables(P) : []), ...(game.tramInteractables ? game.tramInteractables() : [])];
    const I = sp.I, list = [...I.inter];
    for (const s of I.seats) if (!s.occupied && Math.abs(s.y - P.p.y) < 1) list.push({ kind: 'seat', x: s.x, z: s.z, y: s.y, seat: s });
    for (const p of sp.car.npcs || []) list.push({ kind: 'npc', x: p.lx, z: p.lz, y: p.ly, npc: p });
    return list;
  }
  game.interact = () => {
    if (P.sitting && game.sleep) { wake(); return; }
    if (P.sitting) { P.stand(); game.setCam('fp'); return; }
    const ow = P.space?.kind === 'city' && game.openWorldInteractables ? P.nearest(game.openWorldInteractables(P), 1.8) : null; if (ow && game.openWorldInteract(ow)) return; // 9.3: hotel/woning gaan voor op naburige winkels
    const it = P.nearest(interactables(), 1.6) || (P.space?.kind === 'city' && game.tramInteractables ? P.nearest(game.tramInteractables(), 14) : null); if (!it) return;
    if (game.tramInteract && game.tramInteract(it)) return;
    switch (it.kind) {
      case 'seat': P.sit(it.seat); game.cam.yaw = P.yaw; game.cam.pitch = -0.05; say('msg.seat', { n: it.seat.no }); break;
      case 'toilet': it.open = !it.open; it.col.open = it.open; it.door.position.x += (it.open ? 0.75 : -0.75); break;
      case 'ticket': case 'travelcenter': bus.emit('ui:ticket', { station: P.space.sv.st.id }); break;
      case 'board': bus.emit('ui:board', { station: P.space.sv.st.id }); break;
      case 'shop': case 'bistro': case 'restaurant': bus.emit('ui:shop', { name: it.name || (it.kind === 'restaurant' ? 'Bordrestaurant' : 'Bordbistro'), type: it.type || (it.kind === 'shop' ? undefined : it.kind), onboard: it.kind !== 'shop' }); break;
      case 'wc': say('msg.wc'); break;
      case 'info': bus.emit('ui:info', { station: P.space.sv.st }); break;
      case 'liftcall': { const V = P.space?.sv?.vert; if (V) V.call(it.lift, it.level); say('msg.lift'); break; }
      case 'liftgo': { const V = P.space?.sv?.vert; if (V) V.go(it.lift); say('msg.lift'); break; }
      case 'lift': { const target = { x: it.tx, y: it.to, z: it.tz }; P.transition({ x: it.x, y: it.to, z: it.z + 1.4 }, 3.0, () => { P.p.x = target.x; P.p.z = target.z; }); say('msg.lift'); break; }
      case 'bed': { // 8.0: slaaprijtuig - liggen en de tijd versnellen tot de volgende halte (of opnieuw E)
        if (game.sleep) { wake(); break; }
        game.sleep = { prevScale: game.timeScale, from: { ...P.p }, stopIdx: P.space.view?.sim?.stopIdx ?? null }; P.sitting = { x: it.bx, z: it.bz, y: it.bedY - 1.0, face: 1, no: 0, bed: true }; P.p.x = it.bx; P.p.z = it.bz; P.p.y = it.bedY - 1.0; game.cam.pitch = 0.9; game.timeScale = Math.max(game.timeScale, 20); say('msg.sleep'); break; }
      case 'npc': if (conductor) conductorTalk(it.npc); else say(it.npc.help ? 'msg.npcHelp' : 'msg.npcHello'); break;
    }
  };
  // ---- conducteur ----
  function conductorTalk(p) {
    if (p.help && !p.helped) { const sim = game.playerTrain; const nx = sim.nextStop; const opts = nx ? [fmtTime(nx.arr || nx.dep || game.time, false), fmtTime((nx.arr || game.time) + 600, false), fmtTime((nx.arr || game.time) - 900, false)] : ['—']; bus.emit('ui:question', { q: t('cond.qArrival', { st: nx?.name || '' }), opts: opts.map((o, i) => ({ text: o, ok: i === 0 })).sort(() => rnd() - 0.5), done: (ok) => { p.helped = true; game.score.helped += ok ? 1 : 0; game.score.conductor += ok ? 40 : -10; say(ok ? 'cond.helpOk' : 'cond.helpBad', null, ok ? 'good' : 'bad'); } }); return; }
    if (p.ticket.checked) return say('cond.already');
    const tk = p.ticket; const sim = game.playerTrain; const dest = p.pax ? (p.pax.d ? stName(p.pax.d) : sim.run.dest) /* 9.7: echte bestemming */ : sim.run.stops[Math.min(sim.run.stops.length - 1, sim.stopIdx + 1 + Math.floor(rnd() * 2))]?.name || sim.run.dest;
    bus.emit('ui:ticketCheck', { ticket: { from: p.pax?.o ? stName(p.pax.o) : sim.run.origin, to: tk.kind === 'expired' ? dest : dest, cls: tk.kind === 'wrongClass' ? 2 : tk.cls, date: tk.kind === 'expired' ? 'gestern' : 'heute', none: tk.kind === 'none', inFirst: tk.cls === 1 }, done: (choice) => {
      tk.checked = true; game.score.checks++; const right = tk.kind === 'valid' ? 'ok' : tk.kind === 'wrongClass' ? 'upgrade' : 'fine';
      if (choice === right) { game.score.conductor += 25; say('cond.checkOk', null, 'good'); } else { game.score.conductor -= 15; say('cond.checkBad', { r: t('cond.' + right) }, 'bad'); }
      if (choice === 'fine') game.score.fines++;
    } });
  }
  if (conductor) {
    const sim = game.playerTrain; sim.autopilot = true; sim.autoDoors = true; sim.conductorMode = true;
    game.conductorState = { closeDue: false, obstruction: null, incident: null };
    const cs = game.conductorState;
    game.conductorAction = (a) => {
      if (a === 'close') { if (sim.state !== 'dwell' || sim.doors < 1) return say('cond.notNow', null, 'bad'); if (game.time < sim.dwellUntil - 15) return say('cond.tooEarly', { t: fmtTime(sim.dwellUntil) }, 'bad'); if (cs.obstruction) return say('cond.obstructed', { car: cs.obstruction.ci + 1 }, 'bad'); sim.doorTarget = 0; audio.doorBeep(4); say('cond.closing'); }
      if (a === 'depart') { if (sim.state !== 'dwell' || sim.doors > 0) return say('cond.doorsOpen', null, 'bad'); audio.whistle?.(); /* 9.6.2: vertrekfluit */ const ex = sim.nextStop; sim.departOrder = true; const late = game.time - (ex?.dep ?? game.time); game.score.conductor += late < 30 ? 30 : late < 120 ? 10 : 0; audio.tone([2200], 0.5, 'sine', 0.1, 6000); say('cond.departed', null, 'good'); }
      if (a === 'report' && cs.incident) { cs.incident.reported = true; game.score.conductor += 50; say('cond.reported', null, 'good'); sim.dwellExtra = 180; }
    };
    listenOn(game, 'traffic', ({ type, d }) => {
      if (d === sim && type === 'arrive') { if (rnd() < 0.15) { const v = game.views.get(sim.id); const ci = Math.floor(rnd() * v.cars.length); const c = v.cars[ci]; if (c.doors.length) { cs.obstruction = { ci, door: c.doors[0] }; say('cond.obstruction', { car: ci + 1 }, 'bad'); } } }
      if (d?.train === sim && type === 'depart') { cs.annNext = false; }
    });
    game.clearObstruction = () => { if (!cs.obstruction) return false; const sp = P.space; if (sp?.kind !== 'car' || sp.ci !== cs.obstruction.ci) return false; if (Math.abs(P.p.x - cs.obstruction.door.d.x) > 2) return false; cs.obstruction = null; game.score.conductor += 20; say('cond.cleared', null, 'good'); return true; };
    game.announcements = () => { const nx = sim.nextStop; const st = game.infra.stationById[nx?.station] || game.infra.stationById[sim.run.stops[Math.max(0, sim.stopIdx - 1)]?.station]; /* 9.4: in de taal van de streek waar de trein rijdt */ const A = (id, key, vars, ok) => { const parts = stationText(key, st, vars); return { id, de: joinText(parts), parts, ok }; };
      const L = [A('next', 'next', { st: nx?.name || '' }, () => sim.state === 'run' && !cs.annNext), A('arriving', 'arriving', { st: nx?.name || '', side: (sim.assign[nx?.station]?.doorSide || 1) > 0 ? 'right' : 'left' }, () => nx && Math.abs(sim.sFront - (sim.stopTarget ?? 1e9)) < 2500), A('welcome', 'welcome', { line: sim.run.line || '', dest: sim.run.dest }, () => sim.stopIdx <= 1), A('delay', 'delay', { min: Math.max(1, Math.round(sim.delay / 60)) }, () => sim.delay > 180), A('bistro', 'bistro', {}, () => true)]; return L; };
    game.doAnnouncement = (a) => { const fire = () => bus.emit('announce', { de: a.de, txt: '' }); const o = { channel: 'train', train: sim, prio: PRIO.service, key: 'cond|' + a.id + '|' + sim.id + '|' + sim.stopIdx, cooldown: 60 }; if (a.parts) audio.announceParts(a.parts, fire, o); else audio.announce(a.de, fire, 'de-DE', o); const good = a.ok(); game.score.announcements++; game.score.conductor += good ? 15 : -5; if (a.id === 'next') cs.annNext = true; say(good ? 'cond.annGood' : 'cond.annBad', null, good ? 'good' : 'bad'); };
    // willekeurig incident
    game.incidentT = 600 + rnd() * 900;
  }
  // ---- per frame ----
  game.modeFrame = (dt) => {
    const I = game.input; if (!P.space) return;
    const fw = (I.down('KeyW') || I.down('ArrowUp') ? 1 : 0) - (I.down('KeyS') || I.down('ArrowDown') ? 1 : 0) + (I.axes ? -I.axes.ly : 0) + (game.touchMove?.y || 0);
    const st = (I.down('KeyD') || I.down('ArrowRight') ? 1 : 0) - (I.down('KeyA') || I.down('ArrowLeft') ? 1 : 0) + (I.axes ? I.axes.lx : 0) + (game.touchMove?.x || 0);
    if (game.tramFrame && game.tramFrame(dt, I)) return; // 9.3: meerijden/besturen Kusttram
    if (game.camMode === 'fp' || game.camMode === 'tp' || game.camMode === 'seat') { P.update(dt, { fw: clamp(fw, -1, 1), st: clamp(st, -1, 1), run: I.down('ShiftLeft') }, { portals: game.portals, leave: game.leaveSpace, cityExtra: game.cityStationCollide, ignore: (b) => b.tag && b.tag.startsWith('edge:') && false }); game.cityStationSwitch?.(P); }
    game.assistFrame(); game.navText = game.navUpdate(); game.openWorldTick?.();
    if (game.cfg.restore?.openWorld && !game._posRestored) game._posRestored = game.openWorldRestorePos() || (game.time - (game._t1 ??= game.time) > 60 ? 'timeout' : false); // 9.3: plek uit savegame
    if (game.cfg.startAt === 'home' && !game.cfg.restore && !game._homeStart && game.world?.city) game._homeStart = game.startAtHome() || (game.time - (game._t0 ??= game.time) > 30 ? 'fail' : false); // 9.3: start voor de eigen voordeur
    if (I.hit('KeyE') || I.hit('PadA')) { if (!(conductor && game.clearObstruction())) game.interact(); }
    if (conductor) { if (I.hit('KeyT')) game.conductorAction('close'); if (I.hit('KeyG')) game.conductorAction('depart'); if (I.hit('KeyJ')) bus.emit('ui:announce', game.announcements()); if (I.hit('KeyR') && game.conductorState.incident) game.conductorAction('report'); }
    // eindtussendeuren openen
    if (P.space.kind === 'car') { for (const ed of P.space.I.endDoors) { const near = Math.abs(P.p.x - ed.x) < 1.6 && Math.abs(P.p.z) < 1; ed.open += ((near ? 1 : 0) - ed.open) * Math.min(1, dt * 5); ed.m.position.z = ed.open * 0.85; } }
    // 8.0: wakker worden bij aankomst in de volgende halte
    if (game.sleep && P.space.kind === 'car') { const sim = P.space.view?.sim; if (sim && sim.state === 'dwell' && sim.stopIdx !== game.sleep.stopIdx) wake(); }
    // prompt
    const it = P.sitting ? { kind: 'stand' } : P.nearest(interactables(), 1.6); bus.emit('prompt', it ? t('int.' + it.kind, { name: it.name || '' }) : null);
    // interieurschermen
    if (P.space.kind === 'car') { game.scrT = (game.scrT || 0) - dt; if (game.scrT <= 0) { game.scrT = 1; const sim = P.space.view.sim; const nx = sim.nextStop; const l1 = nx ? joinText(stationText('next', game.infra.stationById[nx.station], { st: nx.name })).replace(/\.(?= —|$)/g, '') : sim.run.dest; const l2 = `${fmtTime(game.time, false)}  ${Math.round(Math.abs(sim.phys.v) * 3.6)} km/h  ${sim.run.line || sim.id} → ${sim.run.dest}`; void l1; void l2; /* 9.6.2: de binnenschermen worden door TrainView.updateDisplays getekend (dienstregeling + status) */ } }
    // 10.0: begeleiding naar het gekozen rijtuig/de gereserveerde plaats
    if (P.space.kind === 'car' && P.space.ci !== game._seatCi) { game._seatCi = P.space.ci; const sim = P.space.view.sim; const tk = (game.tickets || []).find(x => x.seat && x.train && (x.train === sim.id || x.train === sim.run?.id)); const spec = tk && game.catalog?.byId?.[sim.run?.typeId]; const gd = spec && guidance(tk.seat, coachOfCar(spec, P.space.ci)); if (gd) bus.emit('toast', { text: gd.text, kind: gd.here ? 'good' : 'info' }); } else if (P.space.kind !== 'car') game._seatCi = null;
    // kaartcontrole voor de speler-passagier
    if (!conductor && game.passengerTrain && game.ticketCheckDue && game.time > game.ticketCheckDue) { game.ticketCheckDue = null; bus.emit('ui:controlPlayer', { tickets: game.tickets, train: game.passengerTrain }); }
    // conducteur: incident
    if (conductor) { game.incidentT -= dt * game.timeScale; if (game.incidentT < 0 && !game.conductorState.incident) { game.conductorState.incident = { kind: 'medical', at: game.time }; say('cond.incident', null, 'bad'); } }
    game.hud = { mode: game.mode, space: P.space.kind, train: game.passengerTrain || game.playerTrain, station: P.space.kind === 'station' ? P.space.sv.st : null, sitting: !!P.sitting, conductor: conductor ? { ...game.score, state: game.conductorState } : null };
  };
  // 9.6.2: automatische treinomroepen voor de reiziger (in de taal van de streek), via de omroepwachtrij (geen overlap/herhaling)
  if (!conductor) {
    const pa = (key, kind, sim, st, vars, prio = PRIO.info) => { const parts = kind.flatMap(k => stationText(k, st, vars)); audio.announceParts(parts, () => bus.emit('announce', { de: joinText(parts), txt: joinText(parts) }), { channel: 'train', train: sim, prio, key: key + '|' + sim.id }); };
    listenOn(game, 'traffic', ({ type, d }) => { if (game.running === false) return; const sim = game.passengerTrain; if (!sim) return;
      if (type === 'doorsOpen' && d === sim && sim.state === 'dwell') { const stop = sim.run.stops[sim.stopIdx]; const st = stop && game.infra.stationById[stop.station]; if (!st) return; const last = sim.stopIdx >= sim.run.stops.length - 1; pa('gap|' + stop.station, last ? ['mindGap', 'leaveNothing'] : ['mindGap'], sim, st, {}, PRIO.safety); }
      if (type === 'depart' && d?.train === sim) { const nx = sim.nextStop; const st = nx && game.infra.stationById[nx.station]; if (!st) return;
        if (sim.stopIdx <= 1 && !sim._welcomed) { sim._welcomed = true; pa('wel', sim.delay > 180 ? ['welcome', 'delay'] : ['welcome'], sim, st, { line: sim.run.line || sim.run.id, dest: sim.run.dest, min: Math.max(1, Math.round(sim.delay / 60)) }); }
        else pa('nx|' + nx.station, ['next'], sim, st, { st: nx.name }); } });
  }
  // aankondigingen voor de passagier
  let annStop = null;
  game.modeStep = (h) => {
    const sim = game.passengerTrain || (conductor ? game.playerTrain : null); if (!sim) return;
    const nx = sim.nextStop; if (!nx || sim.state !== 'run') return; const d = sim.dir * ((sim.stopTarget ?? nx.s) - sim.sFront);
    if (!conductor && d < 1800 && d > 0 && annStop !== sim.id + nx.station) { annStop = sim.id + nx.station; const side = (sim.assign[nx.station]?.doorSide || 1) > 0 ? 'right' : 'left'; const last = nx.dep == null; const parts = stationText(last ? 'terminus' : 'arriving', game.infra.stationById[nx.station], { st: nx.name, side }); audio.announceParts(parts, () => bus.emit('announce', { de: joinText(parts), txt: t('ann.arriving', { st: nx.name, side: t('side.' + side) }) }), { channel: 'train', train: sim, prio: PRIO.service, key: 'arr|' + sim.id + '|' + nx.station }); }
  };
}
