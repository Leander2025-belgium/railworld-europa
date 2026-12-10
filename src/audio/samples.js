// Opnames met vrije licentie (Wikimedia Commons, zie assets/audio/manifest.json en assets/audio/CREDITS.md).
// Laagt echte geluidsopnames bovenop de synthetische geluidsmotor: loops (rollen, regen, vogels, station, stad)
// worden via playbackRate/gain aan de simulatie gekoppeld; eenmalige klanken (hoorn, overweg) als one-shots.
export class SampleBank {
  constructor() { this.buf = new Map(); this.meta = new Map(); this.loops = new Map(); this.ready = false; }
  async load(ctx, base = 'assets/audio/') {
    this.ctx = ctx;
    let man; try { const r = await fetch(base + 'manifest.json'); if (!r.ok) return false; man = await r.json(); } catch (e) { return false; }
    await Promise.all((man.sounds || []).map(async s => {
      try { const r = await fetch(base + s.file); if (!r.ok) return; const ab = await r.arrayBuffer(); const b = await ctx.decodeAudioData(ab); this.buf.set(s.id, b); this.meta.set(s.id, s); } catch (e) { }
    }));
    this.ready = this.buf.size > 0; return this.ready;
  }
  has(id) { return this.buf.has(id); }
  ids(role) { return [...this.meta.values()].filter(m => m.role === role || (role.endsWith('*') && m.role.startsWith(role.slice(0, -1)))).map(m => m.id); }
  gainOf(id) { const m = this.meta.get(id); return m ? Math.pow(10, (m.gainDb || 0) / 20) : 1; }
  // doorlopende loop; geeft {src, g} terug zodat de motor gain/rate per frame kan sturen
  loop(id, bus, filter) {
    if (this.loops.has(id + '@' + (bus.__id || ''))) return this.loops.get(id + '@' + (bus.__id || ''));
    const b = this.buf.get(id); if (!b) return null; const c = this.ctx;
    const src = c.createBufferSource(); src.buffer = b; src.loop = true;
    const m = this.meta.get(id); if (m?.loopStart != null) { src.loopStart = m.loopStart; src.loopEnd = m.loopEnd ?? b.duration; }
    const g = c.createGain(); g.gain.value = 0;
    if (filter) { src.connect(filter); filter.connect(g); } else src.connect(g);
    g.connect(bus); src.start(0, Math.random() * Math.max(0, b.duration - 1));
    const L = { src, g, k: this.gainOf(id), filter }; this.loops.set(id + '@' + (bus.__id || ''), L); return L;
  }
  set(L, gain, rate, t, tau = 0.2) { if (!L) return; L.g.gain.setTargetAtTime(gain * L.k, t, tau); if (rate != null) L.src.playbackRate.setTargetAtTime(Math.max(0.25, Math.min(3, rate)), t, tau); }
  // eenmalige klank (eventueel met offset/duur uit het manifest)
  play(id, bus, vol = 1, rate = 1, dest) {
    const b = this.buf.get(id); if (!b) return null; const c = this.ctx, t = c.currentTime, m = this.meta.get(id);
    const s = c.createBufferSource(); s.buffer = b; s.playbackRate.value = rate; const g = c.createGain(); g.gain.value = vol * this.gainOf(id);
    s.connect(g); g.connect(dest || bus); const off = m?.start || 0, dur = m?.dur || (b.duration - off);
    g.gain.setValueAtTime(vol * this.gainOf(id), t + dur / rate - 0.08); g.gain.linearRampToValueAtTime(0.0001, t + dur / rate);
    s.start(t, off, dur + 0.02); return { s, g };
  }
}
export const samples = new SampleBank();
