// Centrale beveiliging (puur): spoorbezetting, rijwegen (in- en uitrijden), seinbeelden.
// Trein-interface: { id, dir, sFront, len, assign: {stationId: track}, name }
export class Interlocking {
  constructor(infra) {
    this.infra = infra;
    this.routes = {}; // `${stationId}:${dir}` -> { entry: {train, track}|null, exit: {train, track}|null }
    for (const st of infra.stations) for (const d of [1, -1]) this.routes[st.id + ':' + d] = { entry: null, exit: null };
    this.secOcc = new Map(); this.trackOcc = new Map(); this.zoneOcc = new Map();
    this.log = [];
  }
  rt(st, d) { return this.routes[st.id + ':' + d]; }
  static span(t) { const a = t.sFront, b = t.sFront - t.dir * t.len; return [Math.min(a, b), Math.max(a, b)]; }
  updateOccupancy(trains) {
    this.secOcc.clear(); this.trackOcc.clear(); this.zoneOcc.clear();
    this.front = new Map(); for (const t of trains) this.front.set(t.id, t.sFront); // 9.6.1: voor Signalhaltfall
    const add = (m, k, id) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(id); };
    for (const t of trains) {
      if (t.inactive || t.offMain) continue; // 9.2: trein volledig in een zijspoor (buiten het profiel van het hoofdspoor)
      const [lo, hi] = Interlocking.span(t);
      for (const sec of this.infra.sections[t.dir]) {
        const a = Math.min(sec.s0, sec.s1), b = Math.max(sec.s0, sec.s1);
        if (hi < a || lo > b) continue;
        if (sec.type === 'open') add(this.secOcc, sec, t.id);
        else {
          const st = sec.station, tr = t.assign[st.id] || this.infra.mainTrack(st, t.dir);
          add(this.trackOcc, tr.id, t.id);
          const z0 = st['entry' + t.dir].s, z1 = st.s - t.dir * (st.platLen / 2);
          if (!(hi < Math.min(z0, z1) || lo > Math.max(z0, z1))) add(this.zoneOcc, st.id + ':' + t.dir, t.id);
        }
      }
    }
  }
  secFree(sec, except) { const o = this.secOcc.get(sec); if (!o) return true; for (const id of o) if (id !== except) return false; return true; }
  trackFree(tr, except) { const o = this.trackOcc.get(tr.id); if (!o) return true; for (const id of o) if (id !== except) return false; return true; }
  zoneFree(st, d, except) { const o = this.zoneOcc.get(st.id + ':' + d); if (!o) return true; for (const id of o) if (id !== except) return false; return true; }
  // --- rijwegen ---
  canEntry(st, d, train, tr) {
    const r = this.rt(st, d);
    if (tr.dir !== d) return 'richting';
    if (r.entry && r.entry.train !== train.id) return 'rijweg_bezet';
    if (!this.trackFree(tr, train.id)) return 'spoor_bezet';
    if (!this.zoneFree(st, d, train.id)) return 'wisselzone_bezet';
    if (tr.closed) return 'spoor_gesperrt';
    return null;
  }
  setEntry(st, d, train, tr) { const why = this.canEntry(st, d, train, tr); if (why) return why; this.rt(st, d).entry = { train: train.id, track: tr }; train.assign[st.id] = tr; return null; }
  cancelEntry(st, d) { this.rt(st, d).entry = null; }
  canExit(st, d, train) {
    const r = this.rt(st, d), tr = train.assign[st.id] || this.infra.mainTrack(st, d);
    if (r.exit && r.exit.train !== train.id) return 'rijweg_bezet';
    const sec = tr.exitSignal.section; if (!sec) return 'geen_sectie';
    if (!this.secFree(sec, train.id)) return 'blok_bezet';
    return null;
  }
  setExit(st, d, train) { const why = this.canExit(st, d, train); if (why) return why; const tr = train.assign[st.id] || this.infra.mainTrack(st, d); this.rt(st, d).exit = { train: train.id, track: tr }; return null; }
  cancelExit(st, d) { this.rt(st, d).exit = null; }
  // vrijgave van rijwegen
  releaseRoutes(trains) {
    const byId = new Map(trains.map(t => [t.id, t]));
    for (const st of this.infra.stations) for (const d of [1, -1]) {
      const r = this.rt(st, d);
      if (r.entry) { const t = byId.get(r.entry.train); if (!t) r.entry = null; else { const rear = t.sFront - d * t.len; if (d * (rear - (st.s - d * st.platLen / 2)) > 0 || d * (t.sFront - st.s) > st.platLen) r.entry = null; } }
      if (r.exit) { const t = byId.get(r.exit.train); if (!t) r.exit = null; else { const rear = t.sFront - d * t.len; if (d * (rear - r.exit.track.exitSignal.s) > 30) r.exit = null; } }
    }
  }
  // 9.6.1 Signalhaltfall: een in- of uitrijsein valt terug op stop zodra de trein waarvoor de rijweg is ingesteld het sein
  // voorbij is. Vroeger bleef het sein op rijden staan tot de rijweg werd vrijgegeven (trein uit het perron), waardoor een
  // volgende trein (zonder eigen rijweg) het bezette perronspoor in mocht – oorzaak van de AI-roodseinpassages op Berlin–Hannover.
  passed(id, sg) { const f = this.front?.get(id); return f != null && sg.dir * (f - sg.s) > 0.5; }
  // --- seinbeelden ---
  updateAspects() {
    const inf = this.infra;
    for (const sg of inf.signals) {
      if (sg.kind === 'distant') continue;
      let go = false, speed = 0;
      if (sg.kind === 'block') go = this.secFree(sg.section);
      else if (sg.kind === 'entry') { const r = this.rt(sg.station, sg.dir); if (r.entry) { go = this.trackFree(r.entry.track, r.entry.train) && this.zoneFree(sg.station, sg.dir, r.entry.train) && !this.passed(r.entry.train, sg); if (!r.entry.track.main) speed = sg.station.layout === 'hbf' ? 60 : 80; else if (sg.station.layout === 'hbf') speed = 60; } }
      else if (sg.kind === 'exit') { const r = this.rt(sg.station, sg.dir); if (r.exit && r.exit.track === sg.track) { go = this.secFree(sg.section, r.exit.train) && !this.passed(r.exit.train, sg); if (!sg.track.main) speed = 80; } }
      if (sg.failed || sg.hold) go = false;
      sg.go = go; sg.speed = speed;
    }
    for (const sg of inf.signals) {
      if (sg.kind === 'distant') continue;
      if (!sg.go) { sg.aspect = sg.zs1 ? 'Zs1' : 'Hp0'; continue; }
      const nx = this.nextMain(sg); sg.nextMain = nx;
      sg.aspect = nx && !nx.go ? 'Ks2' : 'Ks1';
    }
    for (const sg of inf.signals) if (sg.kind === 'distant') { sg.aspect = sg.main.go ? 'Ks1' : 'Ks2'; sg.speed = sg.main.speed; }
    // 9.2: vooraankondiging twee seinen vooruit (GB dubbelgeel, voorseinherhaling): volgend hoofdsein toont 'verwacht stop'
    for (const sg of inf.signals) if (sg.kind !== 'distant') sg.pre = sg.aspect === 'Ks1' && !!sg.nextMain && sg.nextMain.aspect === 'Ks2';
  }
  nextMain(sg) {
    const inf = this.infra, d = sg.dir;
    if (sg.kind === 'entry') { const r = this.rt(sg.station, d); return r.entry ? r.entry.track.exitSignal : inf.mainTrack(sg.station, d).exitSignal; }
    const sec = sg.section; const nx = sec && sec.next; if (!nx) return null;
    return nx.type === 'open' ? (nx.signal || null) : nx.signal;
  }
  // effectief seinbeeld voor een trein (voor AI en weergave)
  aspectFor(sg) { return sg.aspect; }
  snapshot() { return { routes: Object.fromEntries(Object.entries(this.routes).map(([k, r]) => [k, { entry: r.entry && { train: r.entry.train, track: r.entry.track.id }, exit: r.exit && { train: r.exit.train, track: r.exit.track.id } }])), signals: this.infra.signals.map(s => [s.id, s.failed ? 1 : 0, s.hold ? 1 : 0]) }; }
}
