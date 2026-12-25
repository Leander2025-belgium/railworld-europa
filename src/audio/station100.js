// 10.0 Station Sound Engine – ruimtelijke stationsgeluiden. ALLES EIGEN SYNTHESE (WebAudio-ruis/oscillatoren),
// geen opnames: geroezemoes van reizigers, roltrappen, automatische schuifdeuren, kaartautomaten, regen op luifel/glasdak.
// Nagalm komt uit de bestaande ruimteakoestiek (acoustics.js: hal / onderdoorgang / perron – synthetisch model).
// De mengverhouding is een pure functie (stationMix) en headless getest in tests/station100.test.mjs.

const clamp01 = (x) => Math.min(1, Math.max(0, x));
// o: { people: aantal reizigers binnen ~30 m, hall: in een hal, under: in de onderdoorgang, platform: op het perron,
//      escDist: afstand tot de dichtstbijzijnde roltrap (m), rain: 0..1, night: 0..1 }
export function stationMix({ people = 0, hall = false, under = false, platform = false, escDist = Infinity, rain = 0, night = 0 } = {}) {
  const crowd = clamp01(Math.sqrt(people) / 9);                                  // ~80 mensen dichtbij = vol geroezemoes
  const murmur = (hall ? 0.11 : under ? 0.09 : platform ? 0.06 : 0.03) * crowd;
  const escalator = escDist < 30 ? 0.07 * clamp01(1 - escDist / 30) ** 1.5 : 0;  // laag gebrom + kettingtikken
  const roof = (hall ? 0.05 : platform ? 0.09 : 0) * clamp01(rain);             // regen op glasdak (dof) of luifel (helder)
  const hum = hall || under ? 0.012 + 0.01 * night : 0;                          // ventilatie / lichtbak-zoem
  return { murmur, escalator, roof, roofBright: platform && !hall, hum, crowd };
}

export class StationSound {
  constructor(audio) { this.A = audio; this.ok = false; this.stats = { doors: 0, beeps: 0 }; }
  init() {
    const A = this.A, c = A.ctx; if (!c || this.ok) return !!c; this.ok = true; const g = (v = 0) => { const n = c.createGain(); n.gain.value = v; return n; };
    const src = (buf, rate = 1) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = rate; s.start(); return s; };
    // geroezemoes: vier banden "spraak-achtige" ruis, elk met eigen lettergreepritme (3–6 Hz) → losse stemmen, geen vlakke ruis
    this.mur = g(0); this.mur.connect(A.envBus); this.voices = [];
    for (const [f, q] of [[320, 3], [520, 4], [900, 5], [1500, 6]]) { const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = q; const vg = g(0.5);
      const lfo = c.createOscillator(); lfo.frequency.value = 3 + Math.random() * 3; const lg = g(0.45); lfo.connect(lg); lg.connect(vg.gain); lfo.start();
      src(A.noise, 0.9 + Math.random() * 0.2).connect(bp); bp.connect(vg); vg.connect(this.mur); this.voices.push({ bp, lfo }); }
    // roltrap: ruimtelijke bron (HRTF) met 100 Hz-brom en tikkende treden
    this.escP = c.createPanner(); this.escP.panningModel = 'HRTF'; this.escP.distanceModel = 'inverse'; this.escP.refDistance = 3; this.escP.connect(A.envBus);
    this.esc = g(0); this.esc.connect(this.escP); const o = c.createOscillator(); o.type = 'triangle'; o.frequency.value = 100; const og = g(0.5); o.connect(og); og.connect(this.esc); o.start();
    const tick = c.createBiquadFilter(); tick.type = 'bandpass'; tick.frequency.value = 2400; tick.Q.value = 4; const tg = g(0); const tl = c.createOscillator(); tl.type = 'square'; tl.frequency.value = 2.2; const tlg = g(0.25); tl.connect(tlg); tlg.connect(tg.gain); tl.start(); src(A.noise).connect(tick); tick.connect(tg); tg.connect(this.esc);
    // regen op het dak
    this.roofF = c.createBiquadFilter(); this.roofF.type = 'lowpass'; this.roofF.frequency.value = 1800; this.roof = g(0); src(A.noise, 0.7).connect(this.roofF); this.roofF.connect(this.roof); this.roof.connect(A.envBus);
    // zoem
    const h = c.createOscillator(); h.frequency.value = 50; const hf = c.createBiquadFilter(); hf.type = 'lowpass'; hf.frequency.value = 160; this.hum = g(0); h.connect(hf); hf.connect(this.hum); this.hum.connect(A.envBus); h.start();
    return true;
  }
  // per frame: mix bijwerken, roltrapbron verplaatsen (rel = positie t.o.v. de camera, wereldassen)
  update(dt, mix, escRel) {
    if (!this.init()) return; const t = this.A.ctx.currentTime;
    this.mur.gain.setTargetAtTime(mix.murmur, t, 0.8); this.esc.gain.setTargetAtTime(mix.escalator > 0 ? 0.8 : 0, t, 0.3);
    if (escRel) { this.escP.positionX.setTargetAtTime(escRel.x, t, 0.05); this.escP.positionY.setTargetAtTime(escRel.y, t, 0.05); this.escP.positionZ.setTargetAtTime(escRel.z, t, 0.05); }
    this.roof.gain.setTargetAtTime(mix.roof, t, 1); this.roofF.frequency.setTargetAtTime(mix.roofBright ? 5200 : 1500, t, 0.5); this.hum.gain.setTargetAtTime(mix.hum, t, 1);
    this.level = mix;
  }
  silence() { if (!this.ok) return; const t = this.A.ctx.currentTime; for (const n of [this.mur, this.esc, this.roof, this.hum]) n.gain.setTargetAtTime(0, t, 0.4); this.level = null; }
  // automatische schuifdeur: korte motorzoem + luchtstroom, ruimtelijk
  door(kind, rel) {
    const A = this.A, c = A.ctx; if (!c || !this.init()) return; const t = c.currentTime, p = c.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 2; p.positionX.value = rel.x; p.positionY.value = rel.y; p.positionZ.value = rel.z; p.connect(A.envBus);
    const s = c.createBufferSource(); s.buffer = A.noise; const f = c.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = 2; f.frequency.setValueAtTime(kind === 'open' ? 600 : 900, t); f.frequency.linearRampToValueAtTime(kind === 'open' ? 1100 : 500, t + 0.7);
    const gg = c.createGain(); gg.gain.setValueAtTime(0, t); gg.gain.linearRampToValueAtTime(0.06, t + 0.08); gg.gain.linearRampToValueAtTime(0.0001, t + 0.8); s.connect(f); f.connect(gg); gg.connect(p); s.start(t); s.stop(t + 0.85);
    const m = c.createOscillator(); m.frequency.value = 140; const mg = c.createGain(); mg.gain.setValueAtTime(0.015, t); mg.gain.linearRampToValueAtTime(0.0001, t + 0.7); m.connect(mg); mg.connect(p); m.start(t); m.stop(t + 0.75);
    if (kind === 'close') { const k = c.createBufferSource(); k.buffer = A.noise; const kf = c.createBiquadFilter(); kf.type = 'lowpass'; kf.frequency.value = 400; const kg = c.createGain(); kg.gain.setValueAtTime(0.0001, t + 0.7); kg.gain.linearRampToValueAtTime(0.08, t + 0.72); kg.gain.linearRampToValueAtTime(0.0001, t + 0.85); k.connect(kf); kf.connect(kg); kg.connect(p); k.start(t); k.stop(t + 0.9); }
    this.stats.doors++;
  }
  // kaartautomaat: bevestigingstoon (eigen synthese)
  beep(ok = true) { this.A.tone?.(ok ? [1568, 2093] : [440], ok ? 0.12 : 0.3, 'sine', 0.06, 6000, this.A.envBus); this.stats.beeps++; }
}
