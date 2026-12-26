// Treindienstleider: interactieve schematische spoorkaart (canvas) met live bezetting, seinen, rijwegen en conflicten.
import { fmtTime, clamp } from '../core/util.js';
import { t, _t } from '../core/i18n.js';
import { TrafficControl } from '../traffic/control100.js';

export class DispatcherUI {
  constructor(game, el) {
    this.g = game; this.el = el; this.cv = el.querySelector('canvas'); this.ctx = this.cv.getContext('2d'); this.view = { s0: 0, s1: 40000 }; this.sel = null; this.hits = []; this.stats = null; // 9.7 Career 4.0: meting voor de dienstbeoordeling
    this.cv.addEventListener('wheel', e => { e.preventDefault(); const m = this.sAt(e.offsetX); const k = e.deltaY > 0 ? 1.15 : 0.87; this.view.s0 = m - (m - this.view.s0) * k; this.view.s1 = m + (this.view.s1 - m) * k; }, { passive: false });
    let drag = null; this.cv.addEventListener('pointerdown', e => { drag = { x: e.offsetX, s0: this.view.s0, s1: this.view.s1, moved: false }; });
    this.cv.addEventListener('pointermove', e => { if (!drag) return; const ds = (e.offsetX - drag.x) / this.cv.clientWidth * (drag.s1 - drag.s0); if (Math.abs(e.offsetX - drag.x) > 3) drag.moved = true; this.view.s0 = drag.s0 - ds; this.view.s1 = drag.s1 - ds; });
    this.cv.addEventListener('pointerup', e => { if (drag && !drag.moved) this.click(e.offsetX, e.offsetY); drag = null; });
  }
  // 9.7: dienstmeting op het echte verkeer (gemiddelde vertraging bij begin/einde, ingestelde rijwegen, STS-passages)
  avgDelay() { const T = this.g.traffic?.trains || []; return T.length ? T.reduce((a, x) => a + Math.max(0, x.delay || 0), 0) / T.length : 0; }
  startStats() { const tr = this.g.traffic; this.stats = { t0: this.g.time || 0, d0: this.avgDelay(), routes: 0, spads: 0 }; if (tr && !this._hooked) { this._hooked = true; tr.on((type) => { if (type === 'spad' && this.stats) this.stats.spads++; }); } }
  shiftStats() { const S = this.stats || { t0: this.g.time || 0, d0: 0, routes: 0, spads: 0 }; return { minutes: ((this.g.time || 0) - S.t0) / 60, delayStart: S.d0, delayEnd: this.avgDelay(), routesSet: S.routes, conflicts: this.conflicts().length, spads: S.spads }; }
  sAt(x) { return this.view.s0 + x / this.cv.clientWidth * (this.view.s1 - this.view.s0); }
  X(s) { return (s - this.view.s0) / (this.view.s1 - this.view.s0) * this.cv.clientWidth; }
  Y(dir, lat) { const mid = this.cv.clientHeight * 0.45; return mid - dir * 40 - (lat - dir * 2.25) * 2.2 * dir * -1 * -1 * (dir > 0 ? -1 : 1); }
  click(x, y) {
    const h = this.hits.find(h => x >= h.x0 && x <= h.x1 && y >= h.y0 && y <= h.y1); const tr = this.g.traffic, ilk = tr.ilk;
    if (!h) { this.sel = null; this.msg = ''; return; }
    if (h.kind === 'signal') { const sg = h.sg; if (sg.failed) { const train = tr.trains.find(t2 => t2.dir === sg.dir && t2.waitSignal > 5 && Math.abs(sg.s - t2.sFront) < 300); if (train) { tr.grantZs1(sg, train); this.msg = t('disp.zs1', { t: train.id }); } else this.msg = t('disp.noTrain'); } else { sg.hold = !sg.hold; this.msg = sg.hold ? t('disp.hold') : t('disp.release'); } return; }
    if (h.kind === 'station') { if (tr.manual.has(h.st.id)) tr.manual.delete(h.st.id); else tr.manual.add(h.st.id); this.msg = tr.manual.has(h.st.id) ? t('disp.manual', { st: h.st.name }) : t('disp.auto', { st: h.st.name }); return; }
    if (h.kind === 'train') { this.sel = h.train; this.msg = t('disp.selected', { t: h.train.id }); return; }
    if (h.kind === 'track' && this.sel) { const st = h.tr.station, sim = this.sel; const why = sim.dir !== h.tr.dir ? 'richting' : ilk.setEntry(st, sim.dir, sim, h.tr); if (!why) { this.stats && this.stats.routes++; this.g.mpRoute?.({ kind: 'entry', from: st.id, to: h.tr.id, train: sim.id }); sim.routedAt = st.id; const stop = sim.run.stops.find(x => x.station === st.id); if (stop && stop.trackId !== h.tr.id) { this.g.platformChanges.set(st.id + '|' + sim.id, h.tr.id); } this.msg = t('disp.routeSet', { t: sim.id, tr: h.tr.no, st: st.name }); } else this.msg = t('disp.conflict') + ': ' + t('why.' + why); return; }
    if (h.kind === 'exit' && this.sel) { const why = ilk.setExit(h.st, this.sel.dir, this.sel); this.msg = why ? t('disp.conflict') + ': ' + t('why.' + why) : t('disp.exitSet', { t: this.sel.id }); if (!why && this.stats) this.stats.routes++; if (!why) this.g.mpRoute?.({ kind: 'exit', from: h.st.id, to: 'EXIT', train: this.sel.id }); }
  }
  conflicts() { // eenvoudige voorspelling: snellere trein haalt langzamere in binnen 15 min
    const out = []; const tr = this.g.traffic.trains;
    for (const a of tr) for (const b of tr) { if (a === b || a.dir !== b.dir) continue; const gap = a.dir * (b.sFront - a.sFront); if (gap <= 0 || gap > 20000) continue; const va = Math.abs(a.phys.v) || 20, vb = Math.abs(b.phys.v) || 5; if (va <= vb + 3) continue; const tc = gap / (va - vb); if (tc < 900) out.push({ a, b, tc }); }
    return out.sort((x, y) => x.tc - y.tc).slice(0, 6);
  }
  draw() {
    const c = this.ctx, W = this.cv.clientWidth, H = this.cv.clientHeight; if (this.cv.width !== W * devicePixelRatio) { this.cv.width = W * devicePixelRatio; this.cv.height = H * devicePixelRatio; } c.setTransform(devicePixelRatio, 0, 0, devicePixelRatio, 0, 0);
    c.fillStyle = '#0b1118'; c.fillRect(0, 0, W, H); this.hits = []; const g = this.g, ilk = g.traffic.ilk, inf = g.infra;
    const Ymain = d => H * 0.42 + (d > 0 ? 34 : -34);
    const yLat = (d, lat) => Ymain(d) + d * (Math.abs(lat) - 2.25) * 2.6;
    // hoofdsporen + bezetting per sectie
    for (const d of [1, -1]) for (const sec of inf.sections[d]) { if (sec.type !== 'open') continue; const occ = ilk.secOcc.get(sec); c.strokeStyle = occ ? '#ff4040' : '#6f8193'; c.lineWidth = occ ? 4 : 2; c.beginPath(); c.moveTo(this.X(sec.s0), Ymain(d)); c.lineTo(this.X(sec.s1), Ymain(d)); c.stroke(); }
    c.font = '12px system-ui'; c.textAlign = 'center';
    for (const st of inf.stations) {
      const x = this.X(st.s); if (x < -200 || x > W + 200) continue;
      for (const tr of st.tracks) { const occ = ilk.trackOcc.get(tr.id); const r = ilk.rt(st, tr.dir); const routed = r.entry && r.entry.track === tr; const y = yLat(tr.dir, tr.lat); const xa = this.X(Math.min(tr.sA, tr.sD)), xb = this.X(Math.max(tr.sA, tr.sD)), x0 = this.X(st.s - st.platLen / 2), x1 = this.X(st.s + st.platLen / 2);
        c.strokeStyle = tr.closed ? '#b07a00' : occ ? '#ff4040' : routed ? '#33dd77' : '#8fa3b6'; c.lineWidth = occ || routed ? 4 : 2; c.beginPath(); if (!tr.main) { c.moveTo(xa, Ymain(tr.dir)); c.lineTo(x0, y); c.lineTo(x1, y); c.lineTo(xb, Ymain(tr.dir)); } else { c.moveTo(xa, y); c.lineTo(xb, y); } c.stroke();
        c.fillStyle = '#cfe0f0'; c.fillText(tr.no, (x0 + x1) / 2, y - 5); this.hits.push({ kind: 'track', tr, x0, x1, y0: y - 10, y1: y + 10 });
        const ex = tr.exitSignal; this.drawSignal(c, ex, this.X(ex.s), y); }
      c.fillStyle = g.traffic.manual.has(st.id) ? '#ffb020' : '#ffffff'; c.font = 'bold 13px system-ui'; c.fillText(st.short || st.name, x, H * 0.42 - 120); c.font = '11px system-ui'; c.fillStyle = '#93a1b3'; c.fillText(g.traffic.manual.has(st.id) ? t('disp.manualShort') : t('disp.autoShort'), x, H * 0.42 - 105);
      this.hits.push({ kind: 'station', st, x0: x - 50, x1: x + 50, y0: H * 0.42 - 135, y1: H * 0.42 - 98 });
    }
    for (const sg of inf.signals) if (sg.kind === 'block' || sg.kind === 'entry') this.drawSignal(c, sg, this.X(sg.s), Ymain(sg.dir));
    for (const z of g.ctx.tsr) { c.fillStyle = 'rgba(255,200,0,.25)'; c.fillRect(this.X(z.s0), H * 0.42 - 60, Math.max(3, this.X(z.s1) - this.X(z.s0)), 120); }
    // treinen
    for (const tr of g.traffic.trains) { const lat = inf.latAt(tr.sFront, tr.dir, tr.assign); const y = yLat(tr.dir, lat); const x0 = this.X(tr.sFront), x1 = this.X(tr.sFront - tr.dir * tr.len); if (Math.max(x0, x1) < 0 || Math.min(x0, x1) > W) continue;
      c.fillStyle = tr === this.sel ? '#ffd400' : tr.player ? '#4aa3ff' : tr.run.freight ? '#b98a5a' : '#ffffff'; c.fillRect(Math.min(x0, x1), y - 4, Math.max(4, Math.abs(x1 - x0)), 8);
      c.fillStyle = tr.delay > 300 ? '#ff6b78' : '#d8e4f0'; c.font = '11px system-ui'; c.fillText(tr.id + (tr.delay > 60 ? ' +' + Math.round(tr.delay / 60) : ''), x0, y + (tr.dir > 0 ? 18 : -10));
      this.hits.push({ kind: 'train', train: tr, x0: Math.min(x0, x1) - 3, x1: Math.max(x0, x1) + 3, y0: y - 8, y1: y + 8 }); }
    // info
    c.textAlign = 'left'; c.fillStyle = '#fff'; c.font = 'bold 15px system-ui'; c.fillText(t('disp.title') + '  ' + fmtTime(g.time), 14, 24);
    c.font = '12px system-ui'; c.fillStyle = '#93a1b3'; c.fillText(t('disp.help'), 14, 44); if (this.msg) { c.fillStyle = '#ffd400'; c.fillText(this.msg, 14, 64); }
    const cf = this.conflicts(); c.fillStyle = '#ffb020'; c.fillText(t('disp.conflicts'), 14, H - 120); cf.forEach((k, i) => { c.fillStyle = '#ffd9a0'; c.fillText(t('disp.catch', { a: k.a.id, b: k.b.id, m: Math.round(k.tc / 60) }), 14, H - 100 + i * 16); });
    const del = g.traffic.trains.filter(x => x.delay > 120).sort((a, b) => b.delay - a.delay).slice(0, 6); c.fillStyle = '#ffb020'; c.fillText(t('disp.delays'), W - 260, H - 120); del.forEach((x, i) => { c.fillStyle = '#ffd9a0'; c.fillText(`${x.id}  +${Math.round(x.delay / 60)} min`, W - 260, H - 100 + i * 16); });
    const ev = g.disruptions.active; c.fillStyle = '#ff8f9a'; ev.slice(0, 4).forEach((e, i) => c.fillText('⚠ ' + t('ev.' + e.kind), W / 2 - 120, H - 100 + i * 16));
    // 10.0 verkeersleiding: laatste automatische dispositiebeslissingen (aansluiting gewacht, rit ingekort)
    const cl = (g.control?.log || []).slice(-3).reverse(); if (cl.length) { c.fillStyle = '#7fd4ff'; c.fillText(_t('🚦 Verkeersleiding'), W / 2 - 120, H - 176); cl.forEach((d, i) => { c.fillStyle = '#cdeeff'; c.fillText(`${fmtTime(d.t, false)} ${TrafficControl.text(d)}`.slice(0, 70), W / 2 - 120, H - 160 + i * 16); }); }
  }
  drawSignal(c, sg, x, y) { const col = sg.failed && !sg.zs1 ? '#b07a00' : sg.aspect === 'Hp0' ? (sg.hold ? '#ff00aa' : '#ff3030') : sg.aspect === 'Zs1' ? '#ffffff' : sg.aspect === 'Ks2' ? '#ffd000' : '#30ff80'; c.fillStyle = col; c.beginPath(); c.arc(x, y + (sg.dir > 0 ? 10 : -10), 3.5, 0, 7); c.fill(); this.hits.push({ kind: 'signal', sg, x0: x - 6, x1: x + 6, y0: y - 16, y1: y + 16 }); }
}
