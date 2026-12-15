// 9.6.2 Omroepbeheer: één wachtrij voor alle omroepen (station, trein, cabine).
// - nooit twee omroepen door elkaar: de volgende start pas als de vorige uitgesproken is (+ korte pauze)
// - geen herhaling: dezelfde sleutel binnen de afkoeltijd wordt genegeerd, dubbele items in de rij ook
// - prioriteit: veiligheid (spoorwijziging, binnenrijdende trein, 'let op de opening') vóór dienst- en info-omroepen
// - verlopen info (te laat om nog zinvol te zijn) wordt overgeslagen; alleen hoorbare kanalen spelen
// De klasse is zuiver (tijd komt van buiten) zodat de logica in Node getest kan worden; afspelen gebeurt via een adapter.
export const PRIO = { info: 1, service: 2, safety: 3 };
export const CHANNELS = ['station', 'train', 'cab'];

export function estimateSeconds(item) { // geschatte spreekduur (spraaksynthese ~ 14 tekens/s) + gong
  const txt = (item.parts || []).map(p => p.text || '').join(' ') || item.text || '';
  return 1.4 + txt.length / 14 + 0.5 * Math.max(0, (item.parts || []).length - 1);
}

export class Announcer {
  constructor(adapter = null, opt = {}) {
    this.adapter = adapter; this.q = []; this.cur = null; this.recent = new Map();
    this.cooldown = opt.cooldown ?? 120; this.maxAge = opt.maxAge ?? 60; this.max = opt.max ?? 6; this.gap = opt.gap ?? 1.0; this.nextAt = 0;
    this.audible = opt.audible || (() => true); this.log = [];
  }
  push(item, now) {
    if (!item || !(item.parts?.length || item.text)) return 'empty';
    const key = item.key || (item.channel || 'station') + '|' + (item.parts || []).map(p => p.text).join('|') + (item.text || '');
    const last = this.recent.get(key); if (last != null && now - last < (item.cooldown ?? this.cooldown)) return 'dup';
    if (this.cur?.key === key || this.q.some(x => x.key === key)) return 'dup';
    const it = { ...item, key, channel: item.channel || 'station', prio: item.prio ?? PRIO.info, t0: now };
    this.recent.set(key, now);
    // invoegen op prioriteit (stabiel: gelijke prioriteit achteraan)
    let i = this.q.length; while (i > 0 && this.q[i - 1].prio < it.prio) i--; this.q.splice(i, 0, it);
    while (this.q.length > this.max) { let lo = this.q.length - 1; for (let k = this.q.length - 1; k >= 0; k--) if (this.q[k].prio < this.q[lo].prio) lo = k; this.q.splice(lo, 1); }
    if (this.recent.size > 400) { for (const [k, t] of this.recent) if (now - t > this.cooldown * 2) this.recent.delete(k); }
    return 'queued';
  }
  busy() { return !!this.cur; }
  clear() { this.q.length = 0; }
  tick(now) {
    if (this.cur) {
      const c = this.cur, speaking = this.adapter?.speaking?.() ?? false;
      if ((c.done && !speaking) || (now >= c.endAt && !speaking) || now >= c.endAt + 30) { this.cur = null; this.nextAt = now + this.gap; }
      else return null;
    }
    if (now < this.nextAt || !this.q.length) return null;
    while (this.q.length) {
      const it = this.q.shift();
      if (it.prio < PRIO.safety && now - it.t0 > (it.maxAge ?? this.maxAge)) { this.log.push(['expired', it.key]); continue; }
      if (it.valid && !it.valid()) { this.log.push(['invalid', it.key]); continue; }
      if (!this.audible(it)) { this.log.push(['inaudible', it.key]); continue; }
      this.cur = it; it.start = now; it.endAt = now + estimateSeconds(it); this.log.push(['play', it.key, it.channel]); if (this.log.length > 200) this.log.splice(0, 100);
      try { it.onText && it.onText(it); } catch (e) { }
      try { this.adapter?.play?.(it, () => { it.done = true; }); } catch (e) { it.done = true; }
      return it;
    }
    return null;
  }
}
