// Spoorinfrastructuur (puur): stationssporen, perrons, wisselzones, seinen, blokken, PZB-magneten.
import { MAIN_LAT } from '../world/routeCore.js';
import { smooth } from '../core/util.js';
import { tracksPerSide } from './stationTracks.js';

export const DIRS = [1, -1];
const LAYOUTS = {
  simple: { w: 5.5, tracks: (d) => [{ lat: d * MAIN_LAT, main: true, plat: 0 }], plats: (d) => [{ lat0: 3.9, lat1: 3.9 + 5.5 }] },
  loop: { w: 9, tracks: (d) => [{ lat: d * MAIN_LAT, main: true, plat: 0 }, { lat: d * (3.9 + 9 + 1.65), plat: 0 }], plats: () => [{ lat0: 3.9, lat1: 12.9 }] },
  hbf: { w: 10, tracks: (d) => [{ lat: d * MAIN_LAT, main: true, plat: 0 }, { lat: d * 15.55, plat: 0 }, { lat: d * 20.05, plat: 1 }, { lat: d * 33.35, plat: 1 }], plats: () => [{ lat0: 3.9, lat1: 13.9 }, { lat0: 21.7, lat1: 31.7 }] },
  yard: { w: 0, tracks: (d) => [{ lat: d * MAIN_LAT, main: true, plat: -1 }, { lat: d * 7.25, plat: -1 }, { lat: d * 11.75, plat: -1 }], plats: () => [] }
};

// 9.0: sporenveld met n sporen per richting (echte grote stations, zie stationTracks.js). Zelfde maatvoering als 'hbf':
// eilandperrons van 10 m met aan beide zijden een spoor, 4,50 m tussen sporen van naburige eilanden.
function bigLayout(n) {
  const isl = Math.ceil(n / 2), P = 17.8; const tr = []; for (let j = 0; j < n; j++) { const k = j >> 1, left = (j & 1) === 0; tr.push({ lat: left ? 3.9 + P * k - 1.65 : 3.9 + P * k + 10 + 1.65, main: j === 0, plat: k }); }
  return { w: 10, tracks: (d) => tr.map(t => ({ ...t, lat: d * (t.main ? MAIN_LAT : t.lat) })), plats: () => Array.from({ length: isl }, (_, k) => ({ lat0: 3.9 + P * k, lat1: 3.9 + P * k + 10 })) };
}
export class Infra {
  constructor(route) {
    this.route = route; const L = route.L;
    this.stations = [];
    // stations + Maschen als 'yard'-station (inhaalsporen voor goederentreinen)
    const list = route.stations.map(st => ({ id: st.id, name: st.name, short: st.short, s: st.s, layout: st.layout, style: st.style, cat: st.cat, platLen: st.platformLen, trackNumbers: st.trackNumbers, town: st.town, buildingSide: st.buildingSide, elev: st.elev, lat: st.lat, lon: st.lon, cc: st.cc || route.countryAt?.(st.s) || route.data?.country || undefined, passenger: true, terminus: st.terminus || null, bufferS: st.bufferS ?? null })); // 9.6.2: land per station (borden/omroep in de juiste taal)
    for (const y of route.yards) if (y.id === 'maschen') list.push({ id: 'maschen', name: 'Maschen Rbf', short: 'Maschen', s: y.s, layout: 'yard', cat: 0, platLen: 750, passenger: false, yard: y });
    list.sort((a, b) => a.s - b.s);
    this.platforms = [];
    for (const st of list) {
      const nReal = st.layout === 'hbf' ? tracksPerSide(st.id) : 0; const lay = nReal ? bigLayout(nReal) : LAYOUTS[st.layout]; st.tracks = []; st.platforms = []; st.realTracks = nReal ? nReal * 2 : 0;
      for (const d of DIRS) {
        const plats = lay.plats(d).map((p, i) => { const lat0 = d > 0 ? p.lat0 : -p.lat1, lat1 = d > 0 ? p.lat1 : -p.lat0; const pl = { id: st.id + ':' + d + ':' + i, station: st, lat0, lat1, s0: st.s - st.platLen / 2, s1: st.s + st.platLen / 2, h: 0.76, tracks: [] }; this.platforms.push(pl); st.platforms.push(pl); return pl; });
        lay.tracks(d).forEach((t, i) => {
          const no = st.trackNumbers && st.trackNumbers[String(d)]?.[i] != null && !st.realTracks ? String(st.trackNumbers[String(d)][i]) : (st.layout === 'yard' ? (d > 0 ? 'A' : 'B') + (i + 1) : String(d > 0 ? 2 * i + 1 : 2 * i + 2)); // zonder opgave: oneven sporen richting +1, even richting −1 (unieke ids per station)
          const dl = Math.abs(t.lat - d * MAIN_LAT); let trans = Math.max(160, Math.min(dl * 13, 650)); { const room = Math.min(st.s - st.platLen / 2 - 30, L - (st.s + st.platLen / 2 + 30)) - 40; if (st.realTracks && room > 60) trans = Math.min(trans, room); } // 9.0: waaier van grote stations binnen de route houden (seinen nodig)
          const sB = st.s - d * (st.platLen / 2 + 30), sA = sB - d * trans, sC = st.s + d * (st.platLen / 2 + 30), sD = sC + d * trans;
          const pl = t.plat >= 0 ? plats[t.plat] : null;
          const tr = { id: st.id + ':' + no, no, station: st, dir: d, lat: t.lat, main: !!t.main, platform: pl, sA, sB, sC, sD, stopS: Math.min(L - 45, Math.max(45, st.s + d * (st.platLen / 2 - 18))) /* 9.7.1: binnen het tracé (eindstation van een samengestelde reis ligt op de rand) */, doorSide: pl ? Math.sign((pl.lat0 + pl.lat1) / 2 - t.lat) * d : 0 };
          if (pl) pl.tracks.push(tr);
          st.tracks.push(tr);
        });
      }
      st.maxTrans = Math.max(...st.tracks.map(t => Math.abs(t.sB - t.sA)));
      st.halfW = Math.max(...st.tracks.map(t => Math.abs(t.lat)), ...st.platforms.map(p => Math.max(Math.abs(p.lat0), Math.abs(p.lat1)))) + 6; // halve breedte van het sporenveld
    }
    this.stations = list; this.stationById = Object.fromEntries(list.map(s => [s.id, s]));
    this._buildSignals();
    this._buildKm();
  }
  tracksOf(st, d) { return st.tracks.filter(t => t.dir === d); }
  mainTrack(st, d) { return st.tracks.find(t => t.dir === d && t.main); }
  // laterale positie van een trein met gegeven sporentoewijzing (map stationId -> track)
  latAt(s, dir, assign) {
    let lat = dir * MAIN_LAT;
    for (const st of this.stations) {
      if (Math.abs(s - st.s) > st.platLen / 2 + 30 + st.maxTrans + 5) continue;
      const tr = assign && assign[st.id]; if (!tr || tr.main) continue;
      const m = dir * MAIN_LAT; const u = dir * s;
      const a = dir * tr.sA, b = dir * tr.sB, c = dir * tr.sC, e = dir * tr.sD;
      if (u <= a || u >= e) continue;
      const k = u < b ? smooth(a, b, u) : u > c ? 1 - smooth(c, e, u) : 1;
      lat = m + (tr.lat - m) * k;
    }
    return lat;
  }
  _buildSignals() {
    const R = this.route, L = R.L; this.signals = []; this.sections = { 1: [], [-1]: [] }; this.magnets = { 1: [], [-1]: [] };
    let sid = 0; const mk = (o) => { const sg = { id: 'S' + (++sid), aspect: 'Hp0', failed: false, hold: false, zs1: false, ...o }; this.signals.push(sg); return sg; };
    for (const d of DIRS) {
      const sts = this.stations.slice().sort((a, b) => d * (a.s - b.s));
      const main = []; let prevExitS = null;
      for (const st of sts) {
        let entryS = st.s - d * (st.platLen / 2 + 30 + st.maxTrans + 60);
        // 10.0 RC: stations dicht op elkaar (Magdeburg-Buckau ↔ Hbf, ...): het inrijsein mag niet vóór het uitrijsein van het
        // vorige station liggen; anders ontstond een bloksectie met negatieve lengte en blokkeerden treinen elkaar wederzijds.
        if (prevExitS != null && d * (entryS - prevExitS) < 25) entryS = Math.min(Math.max(prevExitS + d * 25, d > 0 ? -Infinity : st.s + st.platLen / 2 + 10), d > 0 ? st.s - st.platLen / 2 - 10 : Infinity);
        const exitS = st.s + d * (st.platLen / 2 + 22);
        st['entry' + d] = mk({ dir: d, s: entryS, kind: 'entry', station: st, name: 'A' + (d > 0 ? '' : '') });
        st['exits' + d] = {};
        for (const tr of this.tracksOf(st, d)) { const sg = mk({ dir: d, s: exitS, kind: 'exit', station: st, track: tr, lat: tr.lat }); st['exits' + d][tr.no] = sg; tr.exitSignal = sg; }
        prevExitS = exitS;
      }
      // secties in rijrichting
      const secs = this.sections[d];
      const startS = d > 0 ? 150 : L - 150, endS = d > 0 ? L - 150 : 150;
      let cur = startS, prevExits = null;
      const openSec = (s0, s1) => {
        const len = Math.abs(s1 - s0), n = Math.max(1, Math.ceil(len / 3000));
        for (let k = 0; k < n; k++) {
          const a = s0 + (s1 - s0) * k / n, b = s0 + (s1 - s0) * (k + 1) / n;
          let sig = null;
          if (k > 0) sig = mk({ dir: d, s: a, kind: 'block', name: 'Bk' });
          secs.push({ type: 'open', dir: d, s0: a, s1: b, signal: sig, startSignals: k === 0 ? prevExits : null });
        }
      };
      for (const st of sts) {
        const e = st['entry' + d];
        openSec(cur, e.s);
        secs.push({ type: 'station', dir: d, station: st, s0: e.s, s1: st['exits' + d][this.tracksOf(st, d)[0].no].s, signal: e });
        cur = st['exits' + d][this.tracksOf(st, d)[0].no].s; prevExits = Object.values(st['exits' + d]);
      }
      openSec(cur, endS);
      secs.forEach((sec, i) => { sec.idx = i; sec.next = secs[i + 1] || null; sec.prev = secs[i - 1] || null; });
      // seinen bij secties onderbrengen; startsein van open sectie = blokseinen of uitrijseinen
      for (const sec of secs) { if (sec.type === 'open') sec.entrySignals = sec.signal ? [sec.signal] : (sec.startSignals || []); else sec.entrySignals = [sec.signal]; for (const sg of sec.entrySignals) sg.section = sec; }
      // hoofdseinen gesorteerd in rijrichting
      const mains = this.signals.filter(sg => sg.dir === d && sg.kind !== 'distant').sort((a, b) => d * (a.s - b.s));
      // voorseinen + PZB-magneten
      let prev = null;
      for (const sg of mains) {
        const D = prev ? d * (sg.s - prev.s) : 99999;
        if (sg.kind !== 'exit' || !prev || prev.kind !== 'exit') {
          if (D > 1500 && sg.kind !== 'exit') { const v = mk({ dir: d, s: sg.s - d * 1000, kind: 'distant', main: sg }); sg.distant = v; this.magnets[d].push({ s: v.s, hz: 1000, signal: sg }); }
          else if (prev && sg.kind !== 'exit') { sg.distantAt = prev; this.magnets[d].push({ s: prev.s + d * 1, hz: 1000, signal: sg }); }
        }
        if (sg.kind === 'exit') { if (!this.magnets[d].some(m => m.exitGroup === sg.station.id)) { const ent = sg.station['entry' + d]; this.magnets[d].push({ s: ent.s + d * 1, hz: 1000, exitGroup: sg.station.id, station: sg.station }); } }
        this.magnets[d].push({ s: sg.s - d * 250, hz: 500, signal: sg, track: sg.track || null });
        this.magnets[d].push({ s: sg.s, hz: 2000, signal: sg, track: sg.track || null });
        if (sg.kind !== 'exit' || prev?.kind !== 'exit') prev = sg;
      }
      this.magnets[d].sort((a, b) => d * (a.s - b.s));
    }
    this.signals.sort((a, b) => a.s - b.s);
  }
  // 9.8: met echte OSM-kilometerpalen (railway:position) de echte lijnkilometrering; anders (zoals voorheen) afstand vanaf het routebegin.
  _buildKm() { this.kmPosts = kmPostsFor(this.route); this.kmSource = this.kmPosts.osm ? 'osm' : 'route'; }
  // volgende hoofdseinen voor een trein (rekening houdend met zijn spoor bij uitrijseinen)
  mainSignalsAhead(sFront, dir, assign, range) {
    const out = [];
    for (const sg of this.signals) {
      if (sg.dir !== dir || sg.kind === 'distant') continue;
      const dist = dir * (sg.s - sFront); if (dist < -0.5 || dist > range) continue;
      if (sg.kind === 'exit') { const tr = assign && assign[sg.station.id]; const want = tr || this.mainTrack(sg.station, dir); if (sg.track !== want) continue; }
      out.push({ sg, dist });
    }
    out.sort((a, b) => a.dist - b.dist); return out;
  }
}
// 9.8 Infrastructure 3.0: hectometerpaaltjes. Echte OSM-kilometerpalen worden op hun echte plaats gezet met hun echte waarde
// (bv. 12,3 → "12" / "3"); duplicaten (< 30 m) vallen weg. Minder dan 3 bruikbare palen → berekende paaltjes (afstand vanaf het begin).
export function kmPostsFor(route) {
  const ms = (route.milestones || []).filter(m => Number.isFinite(m.km) && m.km >= 0);
  if (ms.length >= 3) {
    let L = []; for (const m of ms) { const p = L[L.length - 1]; if (p && m.s - p.s < 30 && Math.abs(p.km - m.km) < 0.05) continue; L.push(m); }
    L = kmChains(L);
    if (L.length >= 3) { const out = L.map(m => { const t = Math.round(m.km * 10); return { s: m.s, km: Math.floor(t / 10), hm: t % 10, side: m.side, osm: true }; }); out.osm = true; return out; }
  }
  const out = []; for (let s = 0; s < route.L; s += 100) out.push({ s, km: Math.floor(s / 1000), hm: Math.floor((s % 1000) / 100) }); return out;
}
// Kilometerpalen in ketens met dezelfde kilometrering groeperen (km ≈ c ± s/1000, stijgend of dalend). Parallelle lijnen binnen
// 30 m (bv. oude lijn en HSL naast elkaar) vormen elk een eigen keten; per stuk route blijft de langste keten over, zodat de
// paaltjes één doorlopende echte nummering tonen en enkel op echte lijnovergangen verspringen.
export function kmChains(L, tol = 0.25, gap = 6000) {
  const chains = [];
  for (const m of L) {
    let best = null, bd = tol;
    for (const c of chains) { const last = c.pts[c.pts.length - 1]; if (m.s - last.s > gap) continue;
      for (const dir of c.dir ? [c.dir] : [1, -1]) { const pred = last.km + dir * (m.s - last.s) / 1000, e = Math.abs(pred - m.km); if (e < bd) { bd = e; best = { c, dir }; } } }
    if (best) { best.c.dir = best.c.dir || best.dir; best.c.pts.push(m); } else chains.push({ dir: 0, pts: [m] });
  }
  chains.sort((a, b) => b.pts.length - a.pts.length); const taken = [], out = [];
  for (const c of chains) { if (c.pts.length < 2) continue; const lo = c.pts[0].s, hi = c.pts[c.pts.length - 1].s;
    if (taken.some(([a, b]) => Math.min(b, hi) - Math.max(a, lo) > 300)) continue; taken.push([lo, hi]); out.push(...c.pts); }
  return out.sort((a, b) => a.s - b.s);
}

