// Geluid: synthetische geluidsmotor met WebAudio, aangevuld (9.0) met echte opnames met vrije licentie (samples.js, assets/audio/).
// Valt een opname weg (niet geladen, profiel zonder samples), dan blijft de synthetische klank actief. Ruimtelijke 3D-bronnen voor AI-treinen (HRTF),
// Doppler via toonhoogteverschuiving, aparte mixen voor cabine / reizigersruimte / buiten / station.
import { Acoustics } from './acoustics.js';
import { clamp } from '../core/util.js';
import { settings } from '../core/settings.js';
import { samples } from './samples.js';
import { Announcer, PRIO } from './announcer.js';
import { StationSound } from './station100.js';
import { trainSound, motorTones3, doorWarnSequence } from './soundEngine3.js';
import { soundProfile, motorTones, tapChanges, flangeSqueal, brakeSqueal, compressorTone, weatherAmbience, neededSamples, PassByTracker } from './soundEngine2.js';

export class Audio {
  constructor() { this.ctx = null; this.on = true; this.sources = new Map(); this.space = 'outside'; }
  init() {
    if (this.ctx) return; try { this.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    const c = this.ctx; const g = (v = 1) => { const n = c.createGain(); n.gain.value = v; return n; };
    this.master = g(settings.volume.master); this.master.connect(c.destination);
    this.trainBus = g(settings.volume.train); this.envBus = g(settings.volume.env); this.voiceBus = g(settings.volume.voice);
    this.muffle = c.createBiquadFilter(); this.muffle.type = 'lowpass'; this.muffle.frequency.value = 18000; this.trainBus.connect(this.muffle); this.muffle.connect(this.master); this.envBus.connect(this.master); this.voiceBus.connect(this.master);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.noise = nb;
    const bb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), bd = bb.getChannelData(0); let last = 0; for (let i = 0; i < bd.length; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; } this.brown = bb;
    const src = (buf) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.start(); return s; };
    const chain = (input, type, f, q, gain, bus) => { const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gg = g(gain); input.connect(fl); fl.connect(gg); gg.connect(bus); return { fl, g: gg }; };
    // speler-trein
    this.p = {};
    this.p.osc = [c.createOscillator(), c.createOscillator(), c.createOscillator()]; this.p.osc[0].type = 'sawtooth'; this.p.osc[1].type = 'square'; this.p.osc[2].type = 'sine';
    this.p.motF = c.createBiquadFilter(); this.p.motF.type = 'bandpass'; this.p.motF.Q.value = 2; this.p.motG = g(0); this.p.osc.forEach(o => { o.connect(this.p.motF); o.start(); }); this.p.motF.connect(this.p.motG); this.p.motG.connect(this.trainBus);
    this.p.roll = chain(src(this.brown), 'lowpass', 400, 0.7, 0, this.trainBus);
    this.p.hiss = chain(src(this.noise), 'bandpass', 2500, 0.8, 0, this.trainBus);
    this.p.fan = chain(src(this.noise), 'bandpass', 900, 3, 0, this.trainBus);
    this.p.comp = chain(src(this.brown), 'bandpass', 180, 2, 0, this.trainBus);
    this.p.squeal = c.createOscillator(); this.p.squeal.frequency.value = 3200; this.p.sqG = g(0); this.p.squeal.connect(this.p.sqG); this.p.sqG.connect(this.trainBus); this.p.squeal.start();
    this.p.wind = chain(src(this.noise), 'lowpass', 700, 0.5, 0, this.envBus);
    this.p.rain = chain(src(this.noise), 'highpass', 2500, 0.3, 0, this.envBus);
    this.p.chuffF = c.createBiquadFilter(); this.p.chuffF.type = 'bandpass'; this.p.chuffF.frequency.value = 650; this.p.chuffG = g(0); src(this.noise).connect(this.p.chuffF); this.p.chuffF.connect(this.p.chuffG); this.p.chuffG.connect(this.trainBus);
    this.p.station = chain(src(this.brown), 'bandpass', 500, 0.6, 0, this.envBus);
    this.compT = 0; this.jointAcc = 0; this.chuffAcc = 0;
    // 9.6.2 Sound 5.0: tunnelecho (terugkoppelende vertraging op de treinbus), kust (branding), synthetische vogels/meeuwen, voetstappen
    this.echo = { d: c.createDelay(1), fb: g(0), wet: g(0), lp: c.createBiquadFilter() }; this.echo.d.delayTime.value = 0.11; this.echo.lp.type = 'lowpass'; this.echo.lp.frequency.value = 1800;
    this.muffle.connect(this.echo.d); this.echo.d.connect(this.echo.lp); this.echo.lp.connect(this.echo.fb); this.echo.fb.connect(this.echo.d); this.echo.lp.connect(this.echo.wet); this.echo.wet.connect(this.master);
    this.acoustics = new Acoustics(c, this.master); this.muffle.connect(this.acoustics.input); this.envBus.connect(this.acoustics.input); this.voiceBus.connect(this.acoustics.input); // 9.7 Sound 6.0: ruimteakoestiek (synthetisch model)
    this.p.surf = chain(src(this.brown), 'lowpass', 520, 0.4, 0, this.envBus); this.surfPh = 0; this.birdT = 3; this.stepAcc = 0;
    this.trainBus.__id = 'train'; this.envBus.__id = 'env'; this.voiceBus.__id = 'voice';
    // 9.8 Sound Engine 2.0: drie tonale componenten per aandrijving (motorTones), zuigercompressor-ritme, brugdreun
    this.p.part = [0, 1, 2].map(() => { const o = c.createOscillator(), gg = g(0); o.type = 'triangle'; o.frequency.value = 100; o.connect(gg); gg.connect(this.trainBus); o.start(); return { o, g: gg }; });
    this.p.compLfo = c.createOscillator(); this.p.compLfo.type = 'square'; this.p.compLfo.frequency.value = 10; this.p.compDepth = g(0); this.p.compLfo.connect(this.p.compDepth); this.p.compDepth.connect(this.p.comp.g.gain); this.p.compLfo.start();
    this.p.bridge = chain(src(this.brown), 'lowpass', 90, 0.9, 0, this.trainBus);
    this.pb = new PassByTracker(); this.profCache = new Map(); this.stats98 = { frogs: 0, irj: 0, joints: 0, taps: 0, thunder: 0, arrivals: 0 };
    this.sampleLoad = settings.samples === false ? Promise.resolve(false) : samples.load(c, undefined, { stream: true }).then(ok => { this.S = ok ? samples : null; return ok; }); // 9.8: audiostreaming
  }
  resume() { if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); }
  setVolumes() { if (!this.ctx) return; const v = settings.volume; this.master.gain.value = this.on ? v.master : 0; this.trainBus.gain.value = v.train; this.envBus.gain.value = v.env; this.voiceBus.gain.value = v.voice; }
  setSpace(space) { if (!this.ctx || this.space === space) return; this.space = space; const f = { cab: 3500, interior: 1600, outside: 18000, station: 18000 }[space] || 18000; this.muffle.frequency.setTargetAtTime(f, this.ctx.currentTime, 0.2); }
  setRoom(room) { if (this.acoustics) this.acoustics.setRoom(room); this.room = room; }
  profFor(spec) { if (!spec) return null; let p = this.profCache.get(spec.id); if (!p) { p = trainSound(spec); this.profCache.set(spec.id, p); } return p; } // 10.0 Sound Engine 3.0: treinspecifiek profiel
  // 9.8: geplande tik op tijdstip 'when' (voeg / geïsoleerde las / puntstuk van een wissel)
  clickAt(when, vol, kind) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = kind === 'frog' ? 650 : kind === 'irj' ? 1100 : 900; f.Q.value = 1.1;
    const d = kind === 'frog' ? 0.07 : 0.045; g.gain.setValueAtTime(0.0001, when); g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), when + 0.004); g.gain.exponentialRampToValueAtTime(0.0001, when + d); s.connect(f); f.connect(g); g.connect(this.trainBus); s.start(when, Math.random()); s.stop(when + d + 0.02); }
  // speler-trein bijwerken
  update(dt, st) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime, P = this.p, v = Math.abs(st.v), kmh = v * 3.6, prof = st.sound || 'emu';
    const tr = st.trac, br = st.brake, near = st.near ?? 1;
    // motor / omvormer
    let f0 = 60, f1 = 0, gm = 0;
    if (prof === 'ice3' || prof === 'ice4' || prof === 'emu' || prof === 'sbahn') { const step = Math.floor(kmh / 22); f0 = 220 + (kmh % 22) * 26 + step * 60; f1 = f0 * 1.5; gm = (tr * 0.06 + (st.ed > 0 ? 0.04 : 0)) * (kmh > 0.5 || tr > 0.05 ? 1 : 0); if (kmh > 60) f0 = 400 + kmh * 2.2; }
    else if (prof === 'ice1' || prof === 'loco' || prof === 'freight') { f0 = 300 + kmh * 3.5; f1 = f0 * 0.5; gm = tr * 0.05 + (st.ed > 0 ? 0.03 : 0); }
    else if (prof === 'loco103') { f0 = 100 + Math.floor(tr * 39) * 3 + kmh * 0.8; f1 = f0 * 2; gm = 0.03 + tr * 0.05; }
    else if (prof === 'diesel' || prof === 'diesel218') { const rpm = 600 + tr * 1000; f0 = rpm / 60 * 4; f1 = f0 * 2; gm = 0.05 + tr * 0.07; }
    else if (prof === 'steam') { gm = 0; }
    P.osc[0].frequency.setTargetAtTime(f0, t, 0.08); P.osc[1].frequency.setTargetAtTime(f1 || f0 * 0.5, t, 0.08); P.osc[2].frequency.setTargetAtTime(f0 * 0.25, t, 0.08); P.motF.frequency.setTargetAtTime(f0, t, 0.1);
    P.motG.gain.setTargetAtTime(gm * near, t, 0.15);
    const prof98 = st.spec ? this.profFor(st.spec) : null; this.prof = prof98;
    if (prof98 && prof98.drive !== 'steam') { // 9.8: aandrijving per treintype i.p.v. vijf grove klassen
      const edF = st.ed > 0 ? Math.min(1, st.ed / ((st.spec.phys?.edKN || 250) * 1000)) : 0, tones = motorTones3(prof98, kmh, Math.abs(tr), edF), moving = kmh > 0.5 || Math.abs(tr) > 0.05;
      P.motG.gain.setTargetAtTime(0, t, 0.1); this.tones = tones;
      for (let i = 0; i < 3; i++) { const tn = tones[i], o = P.part[i], idle = tn && (tn.kind === 'trafo' || tn.kind === 'firing' || tn.kind === 'shaft');
        o.o.frequency.setTargetAtTime(tn ? tn.f * (tn.spread ? 1 + (Math.random() - 0.5) * tn.spread : 1) : 60, t, 0.06); o.g.gain.setTargetAtTime(tn && (moving || idle) && st.powered !== false ? tn.g * 0.035 * near : 0, t, 0.12); }
      if (prof98.drive === 'dc') { const n = tapChanges(this.prevTrac ?? 0, Math.abs(tr)); if (n > 0) { this.click(0.04 * near * Math.min(3, n), 1); this.stats98.taps += n; } }
      this.prevTrac = Math.abs(tr);
    } else if (P.part) for (const o of P.part) o.g.gain.setTargetAtTime(0, t, 0.1);
    // rollen + voegen + wissels
    P.roll.g.gain.setTargetAtTime(Math.min(0.5, kmh / 200) * 0.6 * near, t, 0.2); P.roll.fl.frequency.setTargetAtTime(200 + kmh * 4, t, 0.3);
    if (st.trackEv) { for (const e of st.trackEv) { this.clickAt(t + e.u * dt, (e.kind === 'frog' ? 0.11 : e.kind === 'irj' ? 0.05 : 0.065) * near * Math.min(1.3, 0.5 + kmh / 120), e.kind); this.stats98[e.kind === 'frog' ? 'frogs' : e.kind === 'irj' ? 'irj' : 'joints']++; } }
    else { this.jointAcc += v * dt; } const jointL = st.inSwitch ? 6 : 60; if (!st.trackEv && this.jointAcc > jointL && v > 1) { this.jointAcc = 0; this.click(0.08 * near * (st.inSwitch ? 1.6 : 0.6), st.inSwitch ? 2 : 1); if (st.inSwitch) setTimeout(() => this.click(0.08 * near, 2), 1000 * Math.min(0.5, 2.5 / Math.max(v, 1))); }
    // boogpiepen bij lage snelheid in krappe bogen
    if (prof98) { const fl = flangeSqueal(st.radius, kmh, st.wet || 0), bs = brakeSqueal(prof98, kmh, br); const dom = fl.g >= bs.g ? fl : bs; this.squeal = { flange: fl.g, brake: bs.g };
      if (dom.f) P.squeal.frequency.setTargetAtTime(dom.f, t, 0.3); P.sqG.gain.setTargetAtTime((fl.g * 0.018 + bs.g * 0.025) * near, t, 0.2); }
    else P.sqG.gain.setTargetAtTime((st.radius < 600 && kmh > 8 && kmh < 70 ? 0.015 : 0) + (br > 0.3 && kmh > 1 && kmh < 18 ? 0.02 * br : 0), t, 0.2);
    // 9.8: brug (holle dreun, vooral stalen bruggen; materiaal ontbreekt in de brondata → één model)
    P.bridge.g.gain.setTargetAtTime(st.bridge && kmh > 5 ? Math.min(0.12, kmh / 900) * near : 0, t, 0.25);
    // ventilatie en compressor
    P.fan.g.gain.setTargetAtTime(prof === 'steam' ? 0 : (0.012 + tr * 0.02) * (prof98 ? 0.5 + prof98.fans : 1) * (prof98?.hvac != null ? 0.6 + prof98.hvac : 1), t, 0.5); // 10.0: klimaat/ventilatie per type
    this.compT -= dt; if (this.compT < 0) { this.compT = 40 + Math.random() * 40; this.compOn = 12; } if (this.compOn > 0) this.compOn -= dt; P.comp.g.gain.setTargetAtTime(prof !== 'steam' && this.compOn > 0 ? 0.05 : 0, t, 0.3);
    { const ct = prof98 && compressorTone(prof98, (prof !== 'steam' && this.compOn > 0) || st.compressor); this.compKind = ct ? prof98.compressor : null; P.comp.fl.frequency.setTargetAtTime(ct ? ct.f : 180, t, 0.3); P.compDepth.gain.setTargetAtTime(ct && ct.pulseHz ? 0.045 : 0, t, 0.2); if (ct?.pulseHz) P.compLfo.frequency.setTargetAtTime(ct.pulseHz, t, 0.2); }
    // perslucht bij lossen
    P.hiss.g.gain.setTargetAtTime(st.releasing ? 0.03 : 0, t, 0.1);
    // stoom
    if (prof === 'steam') { this.chuffAcc += v * dt; const per = 1.57; if (this.chuffAcc > per) { this.chuffAcc %= per; const gg = P.chuffG.gain; gg.cancelScheduledValues(t); gg.setValueAtTime((0.15 + tr * 0.5) * (kmh < 90 ? 1 : 90 / kmh) * near, t); gg.exponentialRampToValueAtTime(0.001, t + Math.min(0.2, per / Math.max(v, 0.2) * 0.8)); } if (st.safety) P.hiss.g.gain.setTargetAtTime(0.08, t, 0.1); }
    // wind + regen + stationsrumoer
    const inside = this.space === 'cab' || this.space === 'interior';
    const wa = weatherAmbience(st.weather98 || { wind: st.windWeather, rain: st.rain, storm: st.storm }, t); this.weather98 = wa;
    P.wind.g.gain.setTargetAtTime((inside ? Math.min(0.08, kmh / 2500) : Math.min(0.3, (kmh / 280) ** 2 * 0.35)) + wa.wind * (inside ? 0.025 : 0.07) * (1 - wa.snowDamp), t, 0.3);
    if (wa.thunderPerMin > 0 && Math.random() < wa.thunderPerMin / 60 * dt) { const dist = 1 + Math.random() * 4; this.stats98.thunder++; setTimeout(() => { if (this.S?.has('thunder')) this.S.play('thunder', this.envBus, (inside ? 0.35 : 0.8) / dist, 0.85 + Math.random() * 0.2); else this.thunder(dist); }, dist * 900); }
    P.rain.g.gain.setTargetAtTime((st.rain || 0) * (inside ? 0.04 : 0.12), t, 0.5);
    P.station.g.gain.setTargetAtTime((st.stationNear || 0) * (this.S ? 0.015 : 0.05), t, 0.8);
    // tunnel: echo neemt toe met de tunneldiepte (binnen gedempt)
    const tun = st.tunnel || 0; this.echo.wet.gain.setTargetAtTime(tun * (inside ? 0.18 : 0.38), t, 0.4); this.echo.fb.gain.setTargetAtTime(tun * 0.42, t, 0.4); this.echoLevel = tun;
    this.ambience(dt, st, inside, t);
    if (this.S) this.updateSamples(dt, st, kmh, prof, inside, near, t);
  }
  // 9.0: echte opnames. Rolgeluid binnen (wielslag op voegen), reizigersruimte (rijgeluid), stationshal, dieselstationair.
  updateSamples(dt, st, kmh, prof, inside, near, t) {
    const S = this.S, sp = this.space, mv = kmh > 1 ? 1 : 0;
    this.ensureT = (this.ensureT || 0) - dt; if (this.ensureT <= 0 && S.ensure) { this.ensureT = 2; this.needed = neededSamples({ prof: this.prof ? { ...this.prof, sound: prof } : null, space: sp, rain: st.rain || 0, storm: !!(st.storm || st.weather98?.storm), station: (st.stationNear || 0) > 0, tram: !!st.tram, crossings: ['crossing_be', 'crossing_de'] }); S.ensure(this.needed); }
    const L = (id, bus) => (S.has(id) ? S.loop(id, bus) : null);
    const roll = L('roll_interior', this.trainBus), ride = L('ride_emu', this.trainBus), hall = L('station_hall', this.envBus), dsl = L('diesel_idle', this.trainBus);
    // wielslag: toonhoogte/tempo volgen de snelheid (opname bij ca. 90 km/u), vooral hoorbaar binnen
    S.set(roll, mv * Math.min(1, kmh / 60) * (sp === 'interior' ? 0.55 : sp === 'cab' ? 0.35 : 0.12 * near), clamp(kmh / 90, 0.55, 1.5), t, 0.3);
    S.set(ride, mv * Math.min(1, kmh / 40) * (sp === 'interior' ? 0.45 : sp === 'cab' ? 0.25 : 0), clamp(0.8 + kmh / 400, 0.8, 1.3), t, 0.4);
    S.set(hall, (st.stationNear || 0) * (sp === 'station' ? 0.5 : 0.15), 1, t, 1.0);
    const isD = prof === 'diesel' || prof === 'diesel218'; S.set(dsl, isD ? (0.25 + (st.trac || 0) * 0.35) * near : 0, isD ? 1 + (st.trac || 0) * 0.45 : 1, t, 0.3);
    // 9.2: extra rollen voor eigen/geïmporteerde opnames (tools/assets/import_sounds.py). Ontbreekt een opname, dan blijft de synthetische klank.
    const inC = sp === 'cab' ? 1 : sp === 'interior' ? 0.6 : 0.35 * near, trac = Math.abs(st.trac || 0), brk = st.brake || 0;
    const mot = L('traction_motor', this.trainBus); S.set(mot, !isD ? trac * inC * Math.min(1, kmh / 8 + 0.2) : 0, clamp(0.5 + kmh / 140, 0.5, 2), t, 0.25);       // tractiemotoren/omvormer: toonhoogte volgt toerental
    const cmp = L('compressor', this.trainBus); S.set(cmp, st.compressor ? 0.5 * inC : 0, 1, t, 0.4);
    const fan = L('cooling_fans', this.trainBus); S.set(fan, (trac > 0.05 || (st.ed || 0) > 1000 ? 0.35 : 0.12) * inC * (st.powered === false ? 0 : 1), 1, t, 1.2);
    const squeal = L('brake_squeal', this.trainBus); S.set(squeal, brk > 0.15 && kmh > 1 && kmh < 25 ? brk * (1 - kmh / 25) * 0.6 * (sp === 'outside' ? near : 0.5) : 0, 1, t, 0.15);
    const flange = L('flange_squeal', this.trainBus); S.set(flange, st.radius && Math.abs(st.radius) < 400 && kmh > 10 ? Math.min(1, 300 / Math.abs(st.radius)) * 0.4 * (sp === 'outside' ? near : 0.3) : 0, 1, t, 0.3);
    const wind = L('wind_train', this.envBus); S.set(wind, mv * Math.min(1, kmh / 250) * (sp === 'outside' ? 0.6 * near : sp === 'cab' ? 0.35 : 0.15), clamp(0.7 + kmh / 400, 0.7, 1.4), t, 0.5);
    const rain = L('rain_roof', this.envBus); S.set(rain, (st.rain || 0) * (sp === 'cab' || sp === 'interior' ? 0.6 : 0.35), 1, t, 1.5);
    // 9.8: nieuwe opnames (zie assets/audio/CREDITS.md)
    S.set(L('rain_window', this.envBus), sp === 'cab' ? (st.rain || 0) * 0.55 : 0, 1, t, 1.2);
    S.set(L('platform_ambience', this.envBus), sp === 'station' && !st.hall ? 0.4 * (st.stationNear || 0) : 0, 1, t, 1.0);
    const loco = prof === 'loco' || prof === 'loco103' || prof === 'steam' || prof === 'diesel'; S.set(L('ride_loco', this.trainBus), sp === 'interior' && loco ? mv * Math.min(1, kmh / 40) * 0.45 : 0, clamp(0.8 + kmh / 400, 0.8, 1.3), t, 0.4);
    if (loco && ride) S.set(ride, 0, 1, t, 0.4);
    S.set(L('steam_release', this.trainBus), prof === 'steam' && kmh < 12 && (st.trac || 0) > 0.05 ? 0.4 * inC : 0, 1, t, 0.2);
    const tun = L('tunnel_roar', this.trainBus); S.set(tun, (st.tunnel || 0) * mv * Math.min(1, kmh / 80) * 0.6, clamp(kmh / 100, 0.6, 1.4), t, 0.3);
  }
  // 9.6.2: omgevingsgeluid. coast 0..1 (Belgische kust), birds 0..1 (overdag, buiten, droog). Alles synthetisch: geen externe opnames.
  ambience(dt, st, inside, t) {
    const coast = st.coast || 0, damp = inside ? 0.25 : 1; this.surfPh += dt * 0.11;
    const swell = 0.55 + 0.45 * Math.sin(this.surfPh * Math.PI * 2) * Math.sin(this.surfPh * 1.7);
    this.p.surf.g.gain.setTargetAtTime(coast * 0.09 * swell * damp * (st.tunnel ? 0 : 1), t, 0.6);
    this.ambLevel = { coast, birds: st.birds || 0 };
    this.birdT -= dt; if (this.birdT > 0) return; this.birdT = 1.5 + Math.random() * 5;
    if (st.tunnel > 0.2) return;
    if (coast > 0.3 && Math.random() < coast) { this.gull(0.05 * damp); this.birdCalls = (this.birdCalls || 0) + 1; }
    else if ((st.birds || 0) > 0.2 && Math.random() < st.birds) { this.chirp(0.025 * damp); this.birdCalls = (this.birdCalls || 0) + 1; }
  }
  gull(vol) { if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, n = 2 + Math.floor(Math.random() * 3), pan = c.createStereoPanner ? c.createStereoPanner() : null; if (pan) { pan.pan.value = Math.random() * 1.6 - 0.8; pan.connect(this.envBus); }
    for (let i = 0; i < n; i++) { const t = t0 + i * 0.32, o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 3;
      o.frequency.setValueAtTime(1350, t); o.frequency.linearRampToValueAtTime(1750, t + 0.06); o.frequency.exponentialRampToValueAtTime(900, t + 0.26);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.28); o.connect(f); f.connect(g); g.connect(pan || this.envBus); o.start(t); o.stop(t + 0.3); } }
  chirp(vol) { if (!this.ctx) return; const c = this.ctx, t0 = c.currentTime, n = 3 + Math.floor(Math.random() * 4), base = 3200 + Math.random() * 1800;
    for (let i = 0; i < n; i++) { const t = t0 + i * 0.13, o = c.createOscillator(), g = c.createGain(); o.type = 'sine'; o.frequency.setValueAtTime(base, t); o.frequency.exponentialRampToValueAtTime(base * (1.3 + Math.random() * 0.3), t + 0.07);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09); o.connect(g); g.connect(this.envBus); o.start(t); o.stop(t + 0.1); } }
  // voetstappen van de speler (perron/hal: harder en helderder, trein: gedempt)
  footsteps(dt, speed, surface) { if (!this.ctx || speed < 0.3) { this.stepAcc = 0; return; } this.stepAcc += speed * dt; const stride = 0.72; if (this.stepAcc < stride) return; this.stepAcc -= stride; this.steps = (this.steps || 0) + 1;
    const c = this.ctx, t = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; f.type = 'bandpass'; f.frequency.value = surface === 'car' ? 420 : 1100 + Math.random() * 300; f.Q.value = 1.4;
    const v = (surface === 'car' ? 0.05 : 0.09) * Math.min(1.4, 0.6 + speed / 3); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0005, t + 0.09); s.connect(f); f.connect(g); g.connect(this.envBus); s.start(t, Math.random() * 1.5); s.stop(t + 0.1); }
  // geluidsculling: alleen de opgegeven (dichtstbijzijnde) AI-bronnen blijven bestaan
  cullAI(keep) { for (const id of [...this.sources.keys()]) if (!keep.has(id)) this.dropAI(id); }
  // overwegen in de buurt: land-specifiek waarschuwingssignaal, ruimtelijk geplaatst (HRTF)
  crossing(c, rel) {
    if (!this.S || !this.ctx) return; const id = { BE: 'crossing_be', NL: 'crossing_be', LU: 'crossing_be', FR: 'crossing_be', IT: 'crossing_it' }[c.cc] || 'crossing_de';
    const sid = S_ID(id, this.S); if (!sid) return; this.lc = this.lc || new Map(); let n = this.lc.get(c.id);
    if (!n) { const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 12; p.maxDistance = 900; p.rolloffFactor = 1.1; p.connect(this.envBus); p.__id = c.id; n = { p, L: this.S.loop(sid, p) }; this.lc.set(c.id, n); }
    const t = this.ctx.currentTime; n.p.positionX.setTargetAtTime(rel.x, t, 0.05); n.p.positionY.setTargetAtTime(rel.y + 3, t, 0.05); n.p.positionZ.setTargetAtTime(rel.z, t, 0.05); this.S.set(n.L, c.ring ? 1 : 0, 1, t, 0.08); n.seen = performance.now();
  }
  pruneCrossings() { if (!this.lc) return; const now = performance.now(); for (const [k, n] of this.lc) if (now - n.seen > 3000) { try { n.L.src.stop(); n.p.disconnect(); } catch (e) { } this.S.loops.delete([...this.S.loops].find(([, v]) => v === n.L)?.[0]); this.lc.delete(k); } }
  click(vol, n = 1) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; for (let i = 0; i < n; i++) { const s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 900 + Math.random() * 400; f.Q.value = 1.2; const g = c.createGain(); g.gain.setValueAtTime(vol, t + i * 0.12); g.gain.exponentialRampToValueAtTime(0.0001, t + i * 0.12 + 0.09); s.connect(f); f.connect(g); g.connect(this.trainBus); s.start(t + i * 0.12, Math.random()); s.stop(t + i * 0.12 + 0.12); } }
  tone(freqs, dur, type = 'square', vol = 0.15, lp = 2200, bus) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime; const g = c.createGain(), f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; f.connect(g); g.connect(bus || this.trainBus); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.04); g.gain.setValueAtTime(vol, t + Math.max(0.05, dur - 0.08)); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); for (const fr of freqs) { const o = c.createOscillator(); o.type = type; o.frequency.value = fr; o.connect(f); o.start(t); o.stop(t + dur + 0.05); } }
  horn(spec, high = false) { if (this.S && !high && spec.traction !== 'steam') { const id = spec.cc === 'NL' || /^ns_/.test(spec.id || '') ? 'horn_ns' : (spec.traction === 'diesel' ? 'horn_db_dmu' : 'horn_db_dmu'); if (this.S.has(id) && this.S.play(id, this.trainBus, 0.9)) return; } const h = spec.hornHz || this.profFor(spec)?.horn || [370, 466]; if (spec.traction === 'steam') this.tone([740, 880, 1110], 1.3, 'sine', 0.18, 4000); else if (high) this.tone([h[1]], 0.6); else { this.tone([h[0]], 0.5); setTimeout(() => this.tone([h[1]], 0.7), 520); } }
  doorBeep(n = 3, spec = null) { // 10.0 Sound Engine 3.0: deurwaarschuwing per vervoerder (model), anders zoals voorheen
    const p = spec ? this.profFor(spec) : this.prof; if (p?.door && n > 1) { this.lastDoorSeq = doorWarnSequence(p); for (const b of this.lastDoorSeq) setTimeout(() => this.tone([b.f], b.d, 'sine', 0.1, 6000), b.t * 1000); return; }
    const f = p?.door?.f?.[0] || 1300; for (let i = 0; i < n; i++) setTimeout(() => this.tone([f], 0.16, 'sine', 0.1, 6000), i * 320); }
  get st100() { return this._st100 || (this._st100 = new StationSound(this)); } // 10.0 Station Sound Engine (eigen synthese)
  doorHiss() { if (!this.ctx) return; if (this.S?.has('doors_open') && this.S.play('doors_open', this.trainBus, 0.7)) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.noise; const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = 2000; const g = c.createGain(); g.gain.setValueAtTime(0.05, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.2); s.connect(f); f.connect(g); g.connect(this.trainBus); s.start(t); s.stop(t + 1.3); }
  whistle() { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain(); o.type = 'sine'; o.frequency.value = 2900; lfo.frequency.value = 28; lg.gain.value = 140; lfo.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.04); g.gain.setValueAtTime(0.09, t + 0.75); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.95); o.connect(g); g.connect(this.voiceBus || c.destination); o.start(t); lfo.start(t); o.stop(t + 1); lfo.stop(t + 1); } // 9.6.2: vertrekfluit treinbegeleider (synthetisch: trillerfluit)
  // 9.8: een trein rijdt binnen aan het perron waar de speler staat (echte opname, ruimtelijk geplaatst)
  arrival(rel) { if (!this.ctx || !this.S?.has('arrival_platform')) return false; const p = this.ctx.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 20; p.positionX.value = rel.x; p.positionY.value = rel.y; p.positionZ.value = rel.z; p.connect(this.envBus); this.S.play('arrival_platform', null, 0.8, 1, p); this.stats98.arrivals++; return true; }
  tramDoors() { if (this.S?.has('tram_doors')) return !!this.S.play('tram_doors', this.trainBus, 0.7); return false; }
  doorClose() { if (this.S?.has('doors_close')) this.S.play('doors_close', this.trainBus, 0.6); }
  mainSwitchOn() { if (this.S?.has('loco_startup')) this.S.play('loco_startup', this.trainBus, 0.6); }
  pantoUp() { this.click(0.15, 1); this.tone([50, 100], 1.5, 'sine', 0.05, 300); }
  warn() { this.tone([1000, 1200], 0.3, 'square', 0.08, 4000); }
  pzbBuzz() { this.tone([880], 0.25, 'square', 0.1, 3000); }
  // 9.2 cabinesignalen van de treinbeïnvloeding (synthetisch; eigen opnames via de geluidsimport)
  atpSound(kind) { if (kind === 'bell') { this.tone([1760, 2637], 0.5, 'sine', 0.12, 8000); } else if (kind === 'horn') { this.tone([620, 740], 1.2, 'sawtooth', 0.09, 2500); } else if (kind === 'beep') { this.tone([1200], 0.18, 'sine', 0.1, 6000); } else if (kind === 'gong') { this.tone([988, 784], 0.9, 'sine', 0.1, 5000); } else if (kind === 'trip') { this.tone([440, 330], 0.8, 'square', 0.1, 2000); } }
  thunder(dist = 1) { if (!this.ctx) return; const c = this.ctx, t = c.currentTime, s = c.createBufferSource(); s.buffer = this.brown; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; const g = c.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.6 / dist, t + 0.2); g.gain.exponentialRampToValueAtTime(0.001, t + 4.5); s.connect(f); f.connect(g); g.connect(this.envBus); s.start(t); s.stop(t + 4.6); }
  chime() { if (!this.ctx) return; [784, 659, 523].forEach((f, i) => setTimeout(() => this.tone([f], 0.7, 'sine', 0.14, 5000, this.voiceBus), i * 380)); }
  // ruimtelijke AI-trein (positie relatief aan de luisteraar)
  aiSource(id) {
    if (!this.ctx) return null; if (this.sources.has(id)) return this.sources.get(id);
    const c = this.ctx; const p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 25; p.maxDistance = 3000; p.rolloffFactor = 1.3;
    const s = c.createBufferSource(); s.buffer = this.brown; s.loop = true; const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; const g = c.createGain(); g.gain.value = 0;
    const o = c.createOscillator(); o.type = 'sawtooth'; const og = c.createGain(); og.gain.value = 0; o.connect(og); og.connect(p);
    s.connect(f); f.connect(g); g.connect(p); p.connect(this.envBus); s.start(); o.start();
    const src = { p, s, f, g, o, og, lastD: null }; this.sources.set(id, src); return src;
  }
  updateAI(id, rel, v, radialV, kind) {
    const src = this.aiSource(id); if (!src) return; const t = this.ctx.currentTime;
    src.p.positionX.setTargetAtTime(rel.x, t, 0.05); src.p.positionY.setTargetAtTime(rel.y, t, 0.05); src.p.positionZ.setTargetAtTime(rel.z, t, 0.05);
    const dist = Math.hypot(rel.x, rel.y, rel.z), pbs = this.pb.update(id, dist, t - (src.lastT ?? t)); src.lastT = t; // 9.8: radiale snelheid uit de afstandsverandering (incl. eigen beweging)
    const doppler = radialV == null ? pbs.factor : 343 / (343 - clamp(radialV, -120, 120)); const kmh = Math.abs(v) * 3.6; src.doppler = doppler; src.lp = pbs.lp;
    src.g.gain.setTargetAtTime(Math.min(0.8, kmh / 120) * 0.9, t, 0.2); src.f.frequency.setTargetAtTime(Math.min(pbs.lp, (250 + kmh * 5) * doppler), t, 0.1);
    src.o.frequency.setTargetAtTime((kind === 'freight' ? 120 : 380 + kmh * 2) * doppler, t, 0.1); src.og.gain.setTargetAtTime(kmh > 5 ? 0.02 : 0, t, 0.2);
  }
  dropAI(id) { this.pb?.drop(id); const s = this.sources.get(id); if (!s) return; try { s.s.stop(); s.o.stop(); s.p.disconnect(); } catch (e) { } this.sources.delete(id); }
  listener(pos, fwd, up) { if (!this.ctx) return; const L = this.ctx.listener, t = this.ctx.currentTime; if (L.positionX) { L.positionX.setTargetAtTime(0, t, 0.02); L.positionY.setTargetAtTime(0, t, 0.02); L.positionZ.setTargetAtTime(0, t, 0.02); L.forwardX.setTargetAtTime(fwd.x, t, 0.05); L.forwardY.setTargetAtTime(fwd.y, t, 0.05); L.forwardZ.setTargetAtTime(fwd.z, t, 0.05); L.upX.setTargetAtTime(up.x, t, 0.05); L.upY.setTargetAtTime(up.y, t, 0.05); L.upZ.setTargetAtTime(up.z, t, 0.05); } }
  // 9.6.2 omroepen via één wachtrij (announcer.js): geen overlap, geen herhaling, prioriteiten, aparte kanalen station / trein / cabine.
  // Vroeger brak speechSynthesis.cancel() de lopende omroep af zodra een nieuwe kwam.
  get ann() { return this._ann || (this._ann = new Announcer({ play: (it, done) => this.playAnnouncement(it, done), speaking: () => { try { return typeof speechSynthesis !== 'undefined' && speechSynthesis.speaking; } catch (e) { return false; } } })); }
  annTick(now) { this._annNow = now; this.ann.tick(now); }
  chimeFor(ch) { if (!this.ctx) return; if (ch === 'train') [880, 698].forEach((f, i) => setTimeout(() => this.tone([f], 0.6, 'sine', 0.12, 5000, this.voiceBus), i * 420)); else if (ch === 'cab') this.tone([1047], 0.25, 'sine', 0.08, 6000, this.voiceBus); else this.chime(); }
  playAnnouncement(it, done) {
    this.chimeFor(it.channel); const vol = (settings.volume.voice ?? 0.9) * ({ station: 0.95, train: 1, cab: 0.7 }[it.channel] || 1);
    if (!settings.voice || typeof window === 'undefined' || !('speechSynthesis' in window) || !it.parts?.length) { setTimeout(done, 1500); return; }
    setTimeout(() => { try { const V = speechSynthesis.getVoices(); const n = it.parts.length; it.parts.forEach((p, i) => { const u = new SpeechSynthesisUtterance(p.text); u.lang = p.voice; const vo = V.find(v => v.lang === p.voice) || V.find(v => v.lang && v.lang.startsWith(String(p.voice).slice(0, 2))); if (vo) u.voice = vo; u.rate = it.channel === 'station' ? 0.92 : 0.97; u.volume = clamp(vol, 0, 1); if (i === n - 1) { u.onend = done; u.onerror = done; } speechSynthesis.speak(u); }); } catch (e) { done(); } }, 1300);
  }
  // compatibele API: meertalige omroep (bv. Brussel FR + NL) → in de wachtrij; opt { channel, key, prio, cooldown, maxAge, valid }
  announceParts(parts, onText, opt = {}) { if (!parts?.length) { onText && onText(); return 'empty'; } return this.ann.push({ ...opt, parts, onText: () => onText && onText() }, this._annNow ?? performance.now() / 1000); }
  announce(textDe, onText, lang = 'de-DE', opt = {}) { // 9.1: lang (bv. nl-BE) voor live omroepen
    return this.announceParts([{ lang: String(lang).slice(0, 2), voice: lang, text: textDe }], onText, opt);
  }
  stopAnnouncements() { const a = this._ann; this._ann = null; this._annNow = undefined; if (a) a.clear(); try { speechSynthesis.cancel(); } catch (e) { } } // nieuwe rit: lege rij en geschiedenis (spel-tijd begint opnieuw)

}
const S_ID = (id, S) => (S.has(id) ? id : S.has('crossing_de') ? 'crossing_de' : null);
export const audio = new Audio();
