// 9.8 Sound Engine 2.0 – pure rekenkern (geen WebAudio), zodat alles headless te testen is.
// EERLIJK: de klankopbouw per aandrijving is een MODEL (bekende fysische oorzaken: draaiveldfrequentie, schakelfrequentie
// van de omvormer, tandwielverhouding, cilinderaantal). Het zijn geen opnames van het specifieke treintype. Waar een echte
// opname bestaat (assets/audio/manifest.json) speelt die mee; anders blijft deze synthese hoorbaar.
// Gebruikte vereenvoudigingen staan in LIMITATIONS.md (9.8).

const C_AIR = 343; // m/s

// ---------------------------------------------------------------- aandrijvings-/geluidsprofiel per treintype
// Afgeleid uit data/trains.json (bouwjaar, tractie, familie, categorie). Uitzonderingen met bekende techniek staan expliciet.
const DRIVE_OVERRIDE = {
  ice1: 'gto', ice2: 'gto', db_br120: 'gto', db_br101: 'gto', ic101: 'gto', obb_1144: 'dc', db_br111: 'dc', db_br110: 'dc', db_br140: 'dc',
  br103: 'dc', db_br143: 'dc', pkp_eu07: 'dc', pkp_et22: 'dc', pkp_en57: 'dc', gb_class86: 'dc', ns_1200: 'dc', ns_mat54: 'dc', ns_mat64: 'dc',
  sncf_tgv_pse: 'dc', fs_e402b: 'gto', sbb_re460: 'gto', sncf_bb26000: 'gto', nmbs_hle21: 'dc', nmbs_hle27: 'dc', nmbs_am62: 'dc', nmbs_am75: 'dc'
};
const DIESEL_ELECTRIC = new Set(['gb_class66', 'db_br232', 'nmbs_hld77', 'gb_class43', 'db_br245', 'mav_m41', 'sncf_x72500', 'gb_class220']);
export function soundProfile(spec = {}) {
  const id = spec.id || '', built = +spec.built || 2000, tr = spec.traction || 'electric', cat = spec.cat || '', phys = spec.phys || {};
  let drive;
  if (tr === 'steam') drive = 'steam';
  else if (tr === 'diesel') drive = DIESEL_ELECTRIC.has(id) ? 'diesel_el' : 'diesel_hyd';
  else if (/tram/.test(cat) || /tram/.test(id)) drive = built < 1990 ? 'dc' : 'igbt';
  else drive = DRIVE_OVERRIDE[id] || (built < 1986 ? 'dc' : built < 1998 ? 'gto' : 'igbt');
  const multiple = /emu|dmu|hst|sbahn|regio/.test(cat) || ['emu', 'ice3', 'sbahn', 'ice4'].includes(spec.sound);
  return {
    id, drive, built, sound: spec.sound || null,
    compressor: tr === 'steam' ? 'steam_pump' : built < 1990 ? 'piston' : 'screw',
    brakes: tr === 'steam' || built < 1980 ? 'tread' : (multiple || built >= 1995 ? 'disc' : 'mixed'),
    doors: built >= 1995 ? 'plug' : built >= 1970 ? 'sliding' : 'manual',
    fans: Math.min(1, (phys.powerKW || 2000) / 6400) * (drive === 'steam' ? 0 : 1),
    engine: drive.startsWith('diesel') ? { cyl: (phys.powerKW || 600) > 1500 ? 12 : 6, idle: 600, max: (phys.powerKW || 600) > 1500 ? 1000 : 2100 } : null,
    gear: drive === 'igbt' || drive === 'gto' ? 4.5 : 3.8, wheelD: (phys.vmax || 160) > 200 ? 0.92 : 1.0, poles: 2
  };
}

// ---------------------------------------------------------------- motor/omvormer
// Draaiveldfrequentie f_el = wielomwenteling × tandwielverhouding × poolparen.
export function rotorHz(prof, kmh) { const v = kmh / 3.6; return v / (Math.PI * prof.wheelD) * prof.gear * prof.poles; }
// GTO: synchrone pulspatronen met afnemend pulsgetal → de bekende 'toonladder' bij optrekken.
const GTO_STEPS = [[0, 0, 420], [14, 21], [32, 15], [55, 9], [85, 5], [120, 3], [999, 1]];
export function gtoCarrier(prof, kmh) {
  if (kmh < 14) return 420; // asynchroon: vaste draaggolf
  const f = rotorHz(prof, kmh); for (let i = 1; i < GTO_STEPS.length - 1; i++) if (kmh < GTO_STEPS[i + 1][0]) return f * GTO_STEPS[i][1];
  return f;
}
// Geeft de tonale componenten {f (Hz), g (0..1 relatief)} voor de huidige toestand. trac/ed: 0..1 (tractie / elektrische rem).
export function motorTones(prof, kmh, trac = 0, ed = 0) {
  const load = Math.min(1, Math.abs(trac) + Math.abs(ed) * 0.8), fr = rotorHz(prof, kmh), out = [];
  switch (prof.drive) {
    case 'igbt': {
      // hoge schakelfrequentie (1–2 kHz) bij lage snelheid, daarna draaiveld-harmonischen (gleufharmonischen ×6, ×12)
      const carrier = kmh < 40 ? 1200 + kmh * 12 : 1680;
      out.push({ f: carrier, g: load * (kmh < 60 ? 0.6 : 0.25), kind: 'carrier' }, { f: fr * 6, g: load * 0.5 + 0.08 * Math.min(1, kmh / 80), kind: 'slot6' }, { f: fr * 12, g: load * 0.25, kind: 'slot12' });
      break;
    }
    case 'gto': out.push({ f: gtoCarrier(prof, kmh), g: load * 0.75, kind: 'carrier' }, { f: fr * 6, g: load * 0.35 + 0.05, kind: 'slot6' }, { f: 2 * 16.7 * 3, g: 0.12, kind: 'trafo' }); break;
    case 'dc': // gelijkstroommotoren + tandwielgejank (tandwiel ±20 tanden), transformatorbrom
      out.push({ f: fr / prof.poles * 20, g: 0.15 + load * 0.45, kind: 'gear' }, { f: fr * 3, g: load * 0.3, kind: 'commutator' }, { f: 100, g: 0.1 + load * 0.15, kind: 'trafo' }); break;
    case 'diesel_hyd': case 'diesel_el': {
      const e = prof.engine, rpm = e.idle + (e.max - e.idle) * Math.min(1, Math.abs(trac)), fire = rpm / 60 * e.cyl / 2;
      out.push({ f: fire, g: 0.35 + Math.abs(trac) * 0.55, kind: 'firing' }, { f: fire * 2, g: 0.18 + Math.abs(trac) * 0.3, kind: 'firing2' }, { f: rpm / 60, g: 0.15, kind: 'shaft' });
      if (prof.drive === 'diesel_el') out.push({ f: fr * 3, g: load * 0.2, kind: 'tm' });
      break;
    }
    default: break; // stoom: tonen komen uit stoomslagen (aparte logica)
  }
  return out.filter(t => t.f > 15 && t.f < 12000);
}
// Trapschakelaar (dc-locs): klik bij elke trapwissel van de tractiehendel (stappen van 1/32).
export function tapChanges(prevTrac, trac, steps = 32) { return Math.abs(Math.round(trac * steps) - Math.round(prevTrac * steps)); }
// Compressor: zuiger = ritmisch kloppen (≈ 8–12 Hz bij de krukas), schroef = constant gezoem.
export function compressorTone(prof, on) { if (!on) return null; return prof.compressor === 'piston' ? { f: 140, pulseHz: 10, g: 0.6 } : prof.compressor === 'screw' ? { f: 320, pulseHz: 0, g: 0.4 } : { f: 80, pulseHz: 2.5, g: 0.5 }; }

// ---------------------------------------------------------------- spoorgeluid
// Context uit ECHTE routegegevens: overloopwissels (OSM), 9.8: OSM-wissels (railway=switch), zijspooraansluitingen (OSM), seinen (geïsoleerde lassen), bruggen (OSM).
// Aanname (geen brondata): langgelaste spoorstaven (LGS) op hoofdlijnen; voegen om de 30 m alleen bij lijnen ≤ 80 km/u.
export function trackContext(route, infra, opt = {}) {
  const pts = [];
  for (const x of route?.crossovers || []) pts.push(x.sA, x.sB);
  for (const w of route?.osmSwitches || []) if (Math.abs(w.off) < 3.5) pts.push(w.s); // 9.8: echte OSM-wissels in het hoofdspoor (puntstuk)
  for (const sd of route?.sidings || []) { if (sd.s0 != null) pts.push(sd.s0); if (sd.s1 != null) pts.push(sd.s1); }
  const irj = (infra?.signals || []).filter(s => s.kind !== 'distant').map(s => s.s);
  const vmax = opt.vmax ?? route?.vmaxKmh ?? 160;
  return { points: [...new Set(pts.map(p => Math.round(p)))].sort((a, b) => a - b), irj: [...new Set(irj.map(p => Math.round(p)))].sort((a, b) => a - b),
    bridges: (route?.bridges || []).map(b => [b.s0, b.s1]), cwr: opt.cwr ?? vmax > 80, jointSpacing: 30 };
}
// Assen van de luisterauto (afstand achter de wagenkop): draaistel op 2,4 m van de kop, wielbasis 2,5 m, wagen L m.
export function axleOffsets(L = 26.4, bogieInset = 2.4, wb = 2.5) { return [bogieInset, bogieInset + wb, L - bogieInset - wb, L - bogieInset]; }
function crossingsIn(list, a, b) { const out = []; let lo = 0, hi = list.length; while (lo < hi) { const m = (lo + hi) >> 1; if (list[m] <= a) lo = m + 1; else hi = m; } for (let i = lo; i < list.length && list[i] <= b; i++) out.push(list[i]); return out; }
// Welke assen raken tussen sPrev en sNow (positie wagenkop, rijrichting +) een voeg / lassen / puntstuk?
// Geeft events { u (0..1 binnen het frame), kind, axle, vol } terug.
export function trackEvents(ctx, sPrev, sNow, offsets = axleOffsets()) {
  const ev = []; if (!(sNow > sPrev)) return ev; const span = sNow - sPrev;
  for (let k = 0; k < offsets.length; k++) {
    const a = sPrev - offsets[k], b = sNow - offsets[k];
    for (const p of crossingsIn(ctx.points, a, b)) ev.push({ u: (p - a) / span, kind: 'frog', axle: k, vol: 1 });
    for (const p of crossingsIn(ctx.irj, a, b)) ev.push({ u: (p - a) / span, kind: 'irj', axle: k, vol: 0.45 });
    if (!ctx.cwr) { const J = ctx.jointSpacing; for (let j = Math.ceil(a / J) * J; j <= b; j += J) if (j > a) ev.push({ u: (j - a) / span, kind: 'joint', axle: k, vol: 0.6 }); }
  }
  return ev.sort((x, y) => x.u - y.u);
}
export function onBridge(ctx, s) { for (const [a, b] of ctx.bridges) if (s >= a && s <= b) return true; return false; }
// Flenspiepen: krappe bogen (R < 500 m), tussen 10 en 70 km/u; nat spoor dempt sterk (smering door water).
export function flangeSqueal(radius, kmh, wet = 0) {
  const R = Math.abs(radius || 1e9); if (R >= 500 || kmh < 10 || kmh > 70) return { g: 0, f: 0 };
  return { g: Math.min(1, (500 - R) / 350) * Math.min(1, (kmh - 10) / 15) * (1 - 0.7 * wet), f: 2800 + (500 - R) * 3 };
}
// Remgepiep: blokremmen (gietijzer) piepen meer dan schijfremmen, vooral in de laatste 20 km/u.
export function brakeSqueal(prof, kmh, brake) {
  if (brake < 0.1 || kmh < 0.5 || kmh > 25) return { g: 0, f: 0 };
  const k = prof.brakes === 'tread' ? 1 : prof.brakes === 'mixed' ? 0.7 : 0.4;
  return { g: k * brake * (1 - kmh / 25), f: prof.brakes === 'tread' ? 3600 : 5200 };
}

// ---------------------------------------------------------------- Doppler / voorbijrijden
// Volgt per bron de afstand over de tijd: de radiale snelheid bevat zo ook de beweging van de luisteraar (speler in een
// rijdende trein). Doppler f' = f · c / (c − v_r), v_r > 0 = naderend. Luchtdemping: laagdoorlaat daalt met de afstand.
export function dopplerFactor(vRadial) { const v = Math.max(-150, Math.min(150, vRadial)); return C_AIR / (C_AIR - v); }
export function airLowpass(dist) { return Math.max(1200, Math.min(18000, 18000 * Math.exp(-dist / 900))); }
export class PassByTracker {
  constructor(smooth = 0.25) { this.m = new Map(); this.k = smooth; }
  update(id, dist, dt) {
    let e = this.m.get(id); if (!e || !(dt > 0)) { e = { d: dist, vr: 0 }; this.m.set(id, e); return { vr: 0, factor: 1, lp: airLowpass(dist) }; }
    const raw = -(dist - e.d) / dt; e.vr += (raw - e.vr) * Math.min(1, dt / this.k); e.d = dist;
    return { vr: e.vr, factor: dopplerFactor(e.vr), lp: airLowpass(dist) };
  }
  drop(id) { this.m.delete(id); }
  prune(keep) { for (const id of [...this.m.keys()]) if (!keep.has(id)) this.m.delete(id); }
}

// ---------------------------------------------------------------- weer en omgeving
// windKmh/rain (0..1)/storm uit de weertoestand (Wheaterflow-gegevens of simulatie). Windvlagen: deterministische ruis.
export function weatherAmbience(w = {}, t = 0) {
  const wind = Math.max(0, w.windKmh ?? (w.wind || 0) * 60), base = Math.min(1, wind / 70);
  const gust = base * (0.5 + 0.5 * Math.sin(t * 0.37) * Math.sin(t * 0.113 + 1.3)) * Math.min(1, (w.gustKmh ?? wind * 1.4) / 60);
  return { wind: base * 0.7 + gust * 0.3, gust, rain: Math.min(1, w.rain || 0), thunderPerMin: w.storm ? 1.5 + 3 * Math.min(1, w.rain || 0) : 0, snowDamp: Math.min(1, w.snowCover || 0) * 0.35 };
}
// Ruimte voor de akoestiek, uitgebreid voor 9.8: cabine/rijtuig in een tunnel (gedempte tunnelreflecties door de ruiten),
// onder- en bovendek van dubbeldeksrijtuigen.
export function room98({ space = 'outside', tunnel = 0, hall = false, under = false, deck = 0 } = {}) {
  if (space === 'cab') return tunnel > 0.3 ? 'cab_tunnel' : 'cab';
  if (space === 'interior') return tunnel > 0.3 ? 'coach_tunnel' : deck === 1 ? 'coach_upper' : deck === -1 ? 'coach_lower' : 'coach';
  if (space === 'station') return under ? 'underpass' : hall ? 'hall' : 'platform';
  if (tunnel > 0.3) return 'tunnel';
  return 'open';
}

// ---------------------------------------------------------------- audiostreaming: welke opnames zijn nu nodig?
// Alleen deze worden geladen (samples.js ensure); de rest wordt na een tijd zonder gebruik vrijgegeven.
export function neededSamples({ prof, space = 'outside', rain = 0, storm = false, tram = false, station = false, crossings = [] } = {}) {
  const s = new Set(['roll_interior', 'doors_open', 'doors_close']);
  if (tram) { s.add('tram_interior'); s.add('tram_doors'); }
  else if (prof) {
    if (prof.drive.startsWith('diesel')) s.add('diesel_idle'); else if (prof.drive === 'steam') s.add('steam_release'); else s.add('traction_motor');
    if (space === 'interior') s.add(prof.drive.startsWith('diesel') || ['loco', 'loco103', 'steam'].includes(prof.sound) ? 'ride_loco' : 'ride_emu');
  }
  if (station || space === 'station') { s.add('station_hall'); s.add('platform_ambience'); s.add('arrival_platform'); }
  if (rain > 0.05) { s.add('rain_roof'); if (space === 'cab') s.add('rain_window'); }
  if (storm) s.add('thunder');
  for (const c of crossings) s.add(c);
  return s;
}
