// 9.7 Sound 6.0: ruimteakoestiek per ruimte (cabine, rijtuig, perron, stationshal, onderdoorgang, tunnel).
// EERLIJK GELABELD: dit is een SYNTHETISCH akoestisch model (exponentieel uitstervende, frequentieafhankelijk gedempte
// ruis als impulsrespons, deterministisch gezaaid). Het zijn GEEN gemeten impulsresponsen van echte stations of rijtuigen.
// Waarden (nagalmtijd RT60, demping, voorvertraging) zijn plausibele ordes van grootte, niet maatvast.
export const ROOMS = {
  open: { rt60: 0, wet: 0, damp: 0, pre: 0 },                       // buiten: geen nagalm
  cab: { rt60: 0.18, wet: 0.06, damp: 0.75, pre: 0.002 },           // kleine, bekleede ruimte
  coach: { rt60: 0.38, wet: 0.10, damp: 0.6, pre: 0.004 },          // rijtuig: zachte stoelen, lange smalle ruimte
  platform: { rt60: 0.7, wet: 0.08, damp: 0.45, pre: 0.012 },       // perron onder luifel: half open
  hall: { rt60: 2.6, wet: 0.26, damp: 0.3, pre: 0.035 },            // grote stationshal (glas/staal/steen)
  underpass: { rt60: 1.3, wet: 0.22, damp: 0.35, pre: 0.008 },      // betegelde perrontunnel
  tunnel: { rt60: 1.8, wet: 0.30, damp: 0.5, pre: 0.02 },           // spoortunnel (beton, lange flutter)
  // 9.8 Sound Engine 2.0 (zelfde synthetische methode, geen metingen)
  cab_tunnel: { rt60: 0.9, wet: 0.12, damp: 0.6, pre: 0.006 },      // cabine in een tunnel: tunnelreflecties gedempt door de ruiten
  coach_tunnel: { rt60: 1.0, wet: 0.14, damp: 0.6, pre: 0.008 },    // rijtuig in een tunnel
  coach_upper: { rt60: 0.32, wet: 0.09, damp: 0.62, pre: 0.003 },   // bovendek dubbeldeks: gebogen dak, dichter bij het plafond
  coach_lower: { rt60: 0.28, wet: 0.08, damp: 0.68, pre: 0.003 }    // onderdek dubbeldeks: laag plafond, dichter bij de draaistellen
};

// Welke ruimte hoort bij de huidige luisterpositie? Puur, zodat het headless te testen is.
export function roomFor({ space = 'outside', tunnel = 0, hall = false, under = false } = {}) {
  if (space === 'cab') return 'cab'; // de cabine overheerst; de tunnelecho zit al in de treinbus (Sound 5.0)
  if (space === 'interior') return 'coach';
  if (space === 'station') return under ? 'underpass' : hall ? 'hall' : 'platform';
  if (tunnel > 0.3) return 'tunnel';
  return 'open';
}

// Kanaaldata van een stereo impulsrespons. rt60 = tijd tot -60 dB. damp 0..1 = hoeveel sneller het hoog uitsterft.
export function makeIRData(room, rate = 48000, seed = 1) {
  const R = typeof room === 'string' ? ROOMS[room] : room; if (!R || !(R.rt60 > 0)) return null;
  const len = Math.max(1, Math.ceil((R.rt60 * 1.1 + R.pre) * rate)), pre = Math.floor(R.pre * rate), out = [new Float32Array(len), new Float32Array(len)];
  let s = (seed * 2654435761) >>> 0; const rnd = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296 * 2 - 1; };
  const k = Math.log(1000) / R.rt60; // amplitude e^{-k t} -> -60 dB na rt60
  for (let ch = 0; ch < 2; ch++) {
    const d = out[ch]; let lp = 0; const a0 = 0.15 + 0.8 * (1 - R.damp);
    for (let i = pre; i < len; i++) { const t = (i - pre) / rate; const a = a0 * Math.exp(-R.damp * 3 * t); lp += (rnd() - lp) * Math.min(1, a + 0.05); d[i] = lp * Math.exp(-k * t); }
    // vroege reflecties: een paar duidelijke tikken in de eerste 40 ms (verschillend per kanaal: ruimtelijke breedte)
    for (let r = 0; r < 6; r++) { const i = pre + Math.floor((0.003 + Math.abs(rnd()) * 0.04) * rate); if (i < len) d[i] += (0.5 - r * 0.06) * (rnd() > 0 ? 1 : -1); }
  }
  let peak = 1e-9; for (const d of out) for (let i = 0; i < len; i++) peak = Math.max(peak, Math.abs(d[i]));
  for (const d of out) for (let i = 0; i < len; i++) d[i] /= peak; // genormaliseerd; de natte gain bepaalt het niveau
  return out;
}

// WebAudio-kant: twee convolvers met crossfade, zodat een ruimtewissel niet klikt.
export class Acoustics {
  constructor(ctx, dest) {
    this.ctx = ctx; this.input = ctx.createGain(); this.cache = new Map(); this.room = 'open'; this.slots = [0, 1].map(() => { const c = ctx.createConvolver(), g = ctx.createGain(); g.gain.value = 0; this.input.connect(c); c.connect(g); g.connect(dest); return { c, g, room: null }; }); this.cur = 0;
  }
  buffer(room) {
    if (this.cache.has(room)) return this.cache.get(room); const data = makeIRData(room, this.ctx.sampleRate, room.length); if (!data) return null;
    const b = this.ctx.createBuffer(2, data[0].length, this.ctx.sampleRate); b.copyToChannel(data[0], 0); b.copyToChannel(data[1], 1); this.cache.set(room, b); return b;
  }
  setRoom(room) {
    if (room === this.room || !ROOMS[room]) return; this.room = room; const t = this.ctx.currentTime, old = this.slots[this.cur];
    old.g.gain.setTargetAtTime(0, t, 0.25); const b = this.buffer(room); if (!b) return;
    this.cur = 1 - this.cur; const s = this.slots[this.cur]; if (s.room !== room) { try { s.c.buffer = b; } catch (e) { const c = this.ctx.createConvolver(); c.buffer = b; this.input.disconnect(s.c); s.c.disconnect(); this.input.connect(c); c.connect(s.g); s.c = c; } s.room = room; }
    s.g.gain.setTargetAtTime(ROOMS[room].wet, t, 0.25);
  }
}
