// 9.2 Railway Network Engine 3.0 (puur): berijdbare zij- en opstelsporen.
// Bron: de echte OSM-zijsporen van tools/routegen/sidings.mjs (Overture/OSM, ODbL). Alleen sporen met een echte aansluiting
// op het hoofdspoor (vlag sw in de routedata) worden berijdbaar; er worden geen verbindingen verzonnen. Sporen zonder
// aansluiting blijven decor. Een zijspoor ligt in (s, lat)-vorm naast het hoofdspoor van richting `side`; aan de
// wisselkant loopt het (volgens de echte geometrie) in tot op de ligging van het hoofdspoor.
//
// Functies:
//  • wissels met omlooptijd (3 s), vergrendeling bij bezetting (spoorstroomkring) en bij een naderende trein (≤ 2 km)
//  • laterale baan voor treinen in een zijspoor (infra.latAt), in- en uitrijden in beide richtingen (ook achteruit)
//  • stootjuk aan het doodlopende einde, uitrijsein (dwergsein) dat alleen vrij is als het hoofdspoor vrij is
//  • conflictdetectie: AI-treinen stoppen vóór een afbuigend liggende wissel of een trein die het profiel van vrije ruimte raakt
//  • opgestelde wagens (cuts) op lange zijsporen; koppelen en ontkoppelen
import { MAIN_LAT, sidingLat } from '../world/routeCore.js';

export const THROW_S = 3;
export const SHUNT_KMH = 40;                // rangeerbeweging / zijspoor: max. 40 km/h (zoals Rangierfahrt / rangeerbeweging)
const FOUL = 3.6;                           // laterale afstand tot de hartlijn van het hoofdspoor waarbinnen een voertuig het profiel raakt (m)
const APPROACH = 2000;                      // geen wisselomloop als een trein binnen 2 km nadert

export class SidingNet {
  constructor(route) {
    this.route = route; this.sidings = []; this.switches = []; this.cuts = []; this.log = [];
    let i = 0;
    for (const sd of route.sidings || []) {
      if (!sd.sw || !(sd.sw[0] || sd.sw[1])) continue;               // geen echte aansluiting → decor
      const k = sd.sw[0] ? 0 : 1, swS = k ? sd.s1 : sd.s0, stubS = k ? sd.s0 : sd.s1, len = sd.s1 - sd.s0;
      if (len < 60) continue;
      const id = 'ZS' + (++i), sp = { id, sd, side: Math.sign(sd.side) || 1, swEnd: k, swS, stubS, len, both: !!(sd.sw[0] && sd.sw[1]), name: `Zijspoor ${id} (km ${(swS / 1000).toFixed(1)})` };
      // wisselpositie: waar het zijspoor meer dan een spoorwijdte van het hoofdspoor af ligt (begin van de afbuiging)
      const sw = { id: 'W' + id.slice(2), siding: sp, s: swS, side: sp.side, set: 'straight', k: 0, target: 0, lockedBy: null };
      sp.sw = sw; this.sidings.push(sp); this.switches.push(sw);
    }
  }
  latAt(sp, s) { return sidingLat(sp.sd, s); }
  inRange(sp, s) { return s >= sp.sd.s0 - 0.5 && s <= sp.sd.s1 + 0.5; }
  // ---- wissels ----
  // trains: [{ id, dir, sFront, len, siding? }]; geeft reden terug als omleggen niet mag
  canThrow(sw, trains, by) {
    for (const t of trains) {
      if (t.inactive) continue; const lo = Math.min(t.sFront, t.sFront - t.dir * t.len), hi = Math.max(t.sFront, t.sFront - t.dir * t.len);
      if (sw.s >= lo - 25 && sw.s <= hi + 25 && (t.dir === sw.side || t.siding?.sw === sw)) return 'wissel bezet';
      if (t.id !== by && t.dir === sw.side && !t.siding) { const dist = t.dir * (sw.s - t.sFront); if (dist > 0 && dist < APPROACH) return `trein ${t.id} nadert`; }
    }
    return null;
  }
  throwSwitch(sw, trains, by) { const why = this.canThrow(sw, trains, by); if (why) return why; sw.target = sw.target ? 0 : 1; this.log.push({ sw: sw.id, to: sw.target ? 'afbuigend' : 'rechtdoor' }); return null; }
  step(dt) { for (const sw of this.switches) { const k0 = sw.k; sw.k = sw.target ? Math.min(1, sw.k + dt / THROW_S) : Math.max(0, sw.k - dt / THROW_S); sw.set = sw.k >= 1 ? 'diverging' : sw.k <= 0 ? 'straight' : 'moving'; sw.changed = sw.k !== k0; } }
  // volgende wissel vóór de trein (in de bewegingsrichting) op zijn eigen hoofdspoorkant, of de wissel van het zijspoor waarin hij staat
  nextSwitch(t, range = 600, motion = 1) {
    if (t.siding) return t.siding.sw;
    const m = Math.sign(motion) || 1; let best = null, bd = Infinity;
    for (const sw of this.switches) { if (sw.side !== t.dir) continue; const ref = m > 0 ? t.sFront : t.sFront - t.dir * t.len; const d = m * t.dir * (sw.s - ref); if (d > -5 && d < range && Math.abs(d) < bd) { bd = Math.abs(d); best = sw; } }
    return best;
  }
  // ---- treinen in zijsporen ----
  // Bijwerken na een fysicastap. prevS = sFront vóór de stap. Geeft gebeurtenissen terug: 'enter', 'exit', 'buffer', 'trailedThrough'.
  updateTrain(t, prevS) {
    const ev = [];
    const d = t.dir, motion = Math.sign(d * (t.sFront - prevS)); if (!motion) return ev;
    const head = (s) => s, tail = (s) => s - d * t.len; // positie van kop en staart
    if (!t.siding) {
      for (const sw of this.switches) {
        if (sw.side !== d) continue; const sp = sw.siding, intoDir = Math.sign(sp.stubS - sp.swS); // richting (in s) van de wissel naar het doodlopende eind
        // het voorste voertuig in de bewegingsrichting passeert de wisselpositie in de richting van het zijspoor
        const lead0 = motion * d > 0 ? head(prevS) : tail(prevS), lead1 = motion * d > 0 ? head(t.sFront) : tail(t.sFront), moveDir = Math.sign(lead1 - lead0);
        const crossed = (lead0 - sw.s) * (lead1 - sw.s) <= 0 && lead0 !== lead1;
        if (!crossed) continue;
        if (moveDir === intoDir) { if (sw.set === 'diverging') { t.siding = sp; ev.push({ type: 'enter', sw, sp }); } else if (sw.set === 'moving') ev.push({ type: 'trailedThrough', sw }); }
        else if (sw.set !== 'straight') ev.push({ type: 'trailedThrough', sw }); // tegen een afbuigend liggende wissel in openrijden (staart komt van het hoofdspoor)
      }
      return ev;
    }
    const sp = t.siding, intoDir = Math.sign(sp.stubS - sp.swS);
    const pts = [head(t.sFront), tail(t.sFront)];
    // stootjuk: een voertuig voorbij het doodlopende einde
    const beyond = Math.max(...pts.map(s => intoDir * (s - sp.stubS)));
    if (beyond > 0) ev.push({ type: 'buffer', sp, over: beyond });
    const hit = this.cutHit(t, prevS); if (hit) ev.push({ type: 'cut', cut: hit });
    // uitgereden: de hele trein aan de hoofdspoorzijde van de wissel
    if (pts.every(s => intoDir * (s - sp.swS) < -1)) { ev.push({ type: 'exit', sp }); t.siding = null; }
    return ev;
  }
  // laterale ligging van een punt van de trein (voor infra.latAt): in het zijspoor volgt hij de echte geometrie
  latFor(t, s) { const sp = t.siding; if (!sp) return null; const into = Math.sign(sp.stubS - sp.swS); if (into * (s - sp.swS) < 0) return null; return this.latAt(sp, Math.max(sp.sd.s0, Math.min(sp.sd.s1, s))); }
  // raakt de trein het profiel van het hoofdspoor (deels nog op of naast het hoofdspoor)?
  fouls(t) { const sp = t.siding; if (!sp) return false; for (let x = 0; x <= t.len; x += 5) { const s = t.sFront - t.dir * x; const l = this.latFor(t, s); if (l == null || Math.abs(l - sp.side * MAIN_LAT) < FOUL) return true; } return false; }
  // ---- conflicten ----
  // stopdoelen voor AI-treinen op het hoofdspoor: vóór een niet-rechtdoor liggende wissel of een voertuig dat het profiel raakt
  targetsFor(t, others) {
    const out = []; if (t.siding) return out;
    for (const sw of this.switches) {
      if (sw.side !== t.dir) continue; const dist = t.dir * (sw.s - t.sFront); if (dist < -5 || dist > 4000) continue;
      let block = sw.set !== 'straight';
      if (!block) for (const o of others) if (o !== t && o.siding === sw.siding && this.fouls(o)) { block = true; break; }
      if (block) out.push({ dist: Math.max(0, dist - 60), v: 0, kind: 'signal', why: 'wissel/flankbescherming' });
    }
    return out;
  }
  // uitrijsein (dwergsein) van een zijspoor: vrij als de wissel afbuigend ligt en geen trein binnen 3 km nadert op dat hoofdspoor
  exitClear(sp, trains, me) {
    if (sp.sw.set !== 'diverging') return false;
    for (const o of trains) { if (o === me || o.inactive || o.siding) continue; if (o.dir !== sp.side) continue; const dist = o.dir * (sp.swS - o.sFront); if (dist > -o.len - 50 && dist < 3000) return false; }
    return true;
  }
  // ---- opgestelde wagens ----
  // Plaatst op een deel van de lange zijsporen een rij opgestelde wagens tegen het stootjuk (deterministisch per route).
  placeCuts(wagonTypes = ['wag_container', 'wag_cover', 'wag_tank', 'wag_coal'], carL = () => 19.5) { // carL(code) = echte voertuiglengte uit de catalogus
    this.cuts = []; let n = 0;
    for (const sp of this.sidings) {
      if (sp.len < 220 || (hash(sp.id + this.route.id) % 3) !== 0) continue;
      const cnt = 3 + hash(sp.id) % 5, into = Math.sign(sp.stubS - sp.swS);
      const formation = Array.from({ length: cnt }, (_, i) => wagonTypes[(hash(sp.id) + i) % wagonTypes.length]);
      const len = formation.reduce((a, x) => a + (carL(x) || 19.5) + 0.9, 0); // incl. 0,9 m buffer/koppeling per wagen
      // de 'kop' van de cut ligt aan de wisselzijde; de cut staat 8 m van het stootjuk
      const far = sp.stubS - into * 8, near = far - into * len;
      this.cuts.push({ id: 'CUT' + (++n), siding: sp, formation, len, sNear: near, sFar: far, into, massT: cnt * 24 });
    }
    return this.cuts;
  }
  // Koppelen: de trein staat (|v| ≤ 0,5 m/s) met zijn kop of staart binnen 1,5 m van een cut in hetzelfde zijspoor.
  couplable(t, v) {
    if (!t.siding || Math.abs(v) > 0.5) return null;
    for (const c of this.cuts) { if (c.siding !== t.siding) continue;
      const ends = [{ s: t.sFront, which: 'front' }, { s: t.sFront - t.dir * t.len, which: 'rear' }];
      for (const e of ends) { const gap = Math.min(Math.abs(e.s - c.sNear), Math.abs(e.s - c.sFar)); if (gap <= 1.5) return { cut: c, end: e.which }; } }
    return null;
  }
  // geeft de nieuwe samenstelling terug; de cut verdwijnt uit het net
  couple(t, formation, hit) {
    const c = hit.cut; this.cuts = this.cuts.filter(x => x !== c);
    const wagons = c.formation.slice();
    // c.formation loopt van de wisselzijde naar het stootjuk; de wagen die de trein raakt komt naast het geraakte einde
    const nearFirst = Math.abs((hit.end === 'front' ? t.sFront : t.sFront - t.dir * t.len) - c.sNear) <= Math.abs((hit.end === 'front' ? t.sFront : t.sFront - t.dir * t.len) - c.sFar);
    const seq = nearFirst ? wagons : wagons.slice().reverse(); // seq[0] = wagen tegen de trein
    const newF = hit.end === 'rear' ? formation.concat(seq) : seq.slice().reverse().concat(formation);
    const endS = hit.end === 'front' ? t.sFront : t.sFront - t.dir * t.len, add = Math.abs(c.sFar - endS); // de wagens blijven staan waar ze stonden; de speling (≤ 1,5 m) wordt opgeschoven
    const frontShift = hit.end === 'front' ? add : 0; // kop van de trein schuift naar de kop van de cut
    this.log.push({ couple: c.id, n: wagons.length, end: hit.end });
    return { formation: newF, addLen: add, frontShift, massT: c.massT, n: wagons.length };
  }
  // Ontkoppelen (alleen in een zijspoor): n voertuigen aan de kop ('front') of de staart ('rear') worden een nieuwe cut
  // op de plek waar ze staan. carL(code) = lengte van een voertuig.
  uncouple(t, formation, n, carL, end = 'rear') {
    if (!t.siding) return null;
    n = Math.max(1, Math.min(n, formation.length - 1));
    const off = end === 'front' ? formation.slice(0, n) : formation.slice(formation.length - n), keep = end === 'front' ? formation.slice(n) : formation.slice(0, formation.length - n);
    const offLen = off.reduce((a, x) => a + (carL(x) || 20) + 0.9, 0), sp = t.siding, into = Math.sign(sp.stubS - sp.swS);
    const a = end === 'front' ? t.sFront : t.sFront - t.dir * t.len, b = end === 'front' ? t.sFront - t.dir * offLen : a + t.dir * offLen;
    const sFar = into * (a - b) > 0 ? a : b, sNear = sFar === a ? b : a;
    // volgorde van de wagens van de wisselzijde naar het stootjuk
    const ordered = (end === 'front') === (t.dir === into) ? off.slice().reverse() : off.slice();
    const cut = { id: 'CUT' + (100 + this.log.length), siding: sp, formation: ordered, len: offLen, sNear, sFar, into, massT: n * 24 };
    this.cuts.push(cut); this.log.push({ uncouple: cut.id, n, end });
    return { formation: keep, cut, removeLen: offLen, frontShift: end === 'front' ? offLen : 0 };
  }
  // Botsing met opgestelde wagens in hetzelfde zijspoor: geeft de cut terug waarin het voorste voertuig (bewegingsrichting) is gereden
  cutHit(t, prevS) {
    if (!t.siding) return null; const motion = Math.sign(t.dir * (t.sFront - prevS)); if (!motion) return null;
    const lead = motion > 0 ? t.sFront : t.sFront - t.dir * t.len;
    for (const c of this.cuts) { if (c.siding !== t.siding) continue; const lo = Math.min(c.sNear, c.sFar), hi = Math.max(c.sNear, c.sFar); if (lead > lo && lead < hi) return c; }
    return null;
  }
}
function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } return (h >>> 0); }
