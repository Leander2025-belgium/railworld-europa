// 10.0 Sound Engine 3.0 – treinspecifieke klankprofielen (pure rekenkern, headless testbaar).
// Bovenop Sound Engine 2.0 (soundEngine2.js): per treintype een eigen aandrijvingsklank (omvormerfamilie en draaggolfpatroon),
// deurwaarschuwing per vervoerder, hoorn per land/type en het geluidsniveau van klimaat/ventilatie.
// EERLIJK GELABELD: dit zijn MODELPARAMETERS (benaderingen van bekende techniek: fabrikant/omvormerfamilie, bouwjaar), GEEN
// opnames van het echte treintype. Frequenties en ritmes zijn plausibele ordes van grootte, niet gemeten. Waar een echte opname
// met vrije licentie bestaat (assets/audio/manifest.json) speelt die zoals voorheen mee.
import { soundProfile, motorTones, rotorHz } from './soundEngine2.js';

// omvormerfamilies (model): draaggolf bij aanzetten en overgang naar synchrone sturing
export const CONVERTERS = {
  // getrapte asynchrone draaggolf bij lage snelheid (hoorbare 'trappen'), daarna draaiveldharmonischen
  siemens_igbt: { steps: [[0, 560], [9, 740], [19, 980], [31, 1250]], syncAt: 48, slot: 6, g: 0.55 },
  // vaste draaggolf met gespreid (randomised) PWM: eerder ruis dan toon, zwakker tonaal
  alstom_igbt: { steps: [[0, 1050]], syncAt: 55, slot: 6, g: 0.35, spread: 0.08 },
  bombardier_igbt: { steps: [[0, 1400]], syncAt: 45, slot: 6, g: 0.45 },
  // generieke IGBT (bouwjaar ≥ 1998, fabrikant niet vastgelegd): zoals Sound Engine 2.0
  igbt: null, gto: null, dc: null,
  // thyristor-chopper (gelijkstroommotoren): vaste chopperfrequentie + tandwielgejank
  chopper: { chopHz: 400, g: 0.5 }
};
// deurwaarschuwing per vervoerder (model): f = toonhoogte, n = aantal, on/off = duur in s, chime = tweetonige gong vooraf
export const DOOR_WARN = {
  NMBS: { f: [1250], n: 5, on: 0.11, off: 0.11 },
  DB: { f: [1500], n: 8, on: 0.09, off: 0.16 },
  NS: { f: [880, 1175], n: 3, on: 0.18, off: 0.12 },
  SNCF: { f: [660, 880], n: 2, on: 0.3, off: 0.1, chime: true },
  OBB: { f: [1400], n: 6, on: 0.1, off: 0.14 },
  default: { f: [1300], n: 3, on: 0.16, off: 0.16 }
};
// hoorn (tweetonig, model) per land; een eigen 'horn' in data/trains.json heeft altijd voorrang
export const HORN = { BE: [370, 466], NL: [311, 392], DE: [330, 415], AT: [349, 440], FR: [392, 494], DK: [330, 440], default: [370, 466] };
// treinspecifieke vastleggingen (fabrikant/techniek publiek bekend; overige parameters volgen uit het bouwjaar)
export const TRAIN_SOUND = {
  nmbs_am08: { conv: 'siemens_igbt', op: 'NMBS', hvac: 0.35, note: 'Siemens Desiro ML' },
  nmbs_hle18: { conv: 'siemens_igbt', op: 'NMBS', hvac: 0.3, note: 'Siemens EuroSprinter-familie' },
  nmbs_hle19: { conv: 'siemens_igbt', op: 'NMBS', hvac: 0.3, note: 'Siemens EuroSprinter-familie' },
  nmbs_m7: { conv: 'siemens_igbt', op: 'NMBS', hvac: 0.3, note: 'getrokken/geduwd door HLE 18 (Siemens)' },
  nmbs_m6: { conv: 'siemens_igbt', op: 'NMBS', hvac: 0.45, note: 'met HLE 18 (Siemens)' },
  nmbs_am96: { conv: 'gto', op: 'NMBS', hvac: 0.55, note: 'driefasige aandrijving uit de jaren 1990 (GTO)' },
  nmbs_am80: { conv: 'chopper', op: 'NMBS', hvac: 0.6, note: 'thyristor-chopper met gelijkstroommotoren' },
  ice408: { conv: 'siemens_igbt', op: 'DB', hvac: 0.25, note: 'Siemens Velaro' },
  ice406: { conv: 'siemens_igbt', op: 'DB', hvac: 0.3 }, ice3: { conv: 'siemens_igbt', op: 'DB', hvac: 0.3 },
  ice4: { conv: 'siemens_igbt', op: 'DB', hvac: 0.25, note: 'Siemens-aandrijving' },
  ice411: { conv: 'gto', op: 'DB', hvac: 0.4, note: 'bouwjaar 1999' },
  eurostar: { conv: 'siemens_igbt', op: 'SNCF', hvac: 0.25, note: 'Siemens Velaro e320' },
  tgv_duplex: { conv: 'alstom_igbt', op: 'SNCF', hvac: 0.3, note: 'Alstom' }, ouigo: { conv: 'alstom_igbt', op: 'SNCF', hvac: 0.3 },
  ns_icng: { conv: 'alstom_igbt', op: 'NS', hvac: 0.25, note: 'Alstom Coradia Stream' },
  ns_virm: { conv: 'gto', op: 'NS', hvac: 0.5, note: 'bouwjaar 1994' },
  obb_railjet: { conv: 'siemens_igbt', op: 'OBB', hvac: 0.3, note: 'Siemens Taurus' },
  br193: { conv: 'siemens_igbt', op: 'DB', hvac: 0, note: 'Siemens Vectron' }, dsb_vectron: { conv: 'siemens_igbt', op: 'default', hvac: 0.35, note: 'Siemens Vectron' }
};
const OP_BY_CC = { BE: 'NMBS', DE: 'DB', NL: 'NS', FR: 'SNCF', AT: 'OBB' };

export function trainSound(spec = {}) {
  const base = soundProfile(spec), T = TRAIN_SOUND[spec.id] || {}, cc = spec.country || spec.cc || '';
  const conv = T.conv || (base.drive === 'igbt' ? 'igbt' : base.drive);
  const drive = conv === 'chopper' ? 'chopper' : /_igbt$/.test(conv) ? 'igbt' : base.drive;
  return { ...base, drive, conv, specific: !!TRAIN_SOUND[spec.id], op: T.op || OP_BY_CC[cc] || 'default',
    horn: spec.horn || HORN[cc] || HORN.default, door: DOOR_WARN[T.op || OP_BY_CC[cc]] || DOOR_WARN.default,
    hvac: T.hvac ?? (base.built >= 2005 ? 0.3 : base.built >= 1990 ? 0.45 : 0.6), note: T.note || null, version: 3 };
}
// draaggolf van een omvormerfamilie bij snelheid kmh (null = synchroon, geen aparte draaggolf meer)
export function carrierHz(conv, kmh) {
  const C = CONVERTERS[conv]; if (!C?.steps) return null; if (kmh >= C.syncAt) return null;
  let f = C.steps[0][1]; for (const [v, hz] of C.steps) if (kmh >= v) f = hz; return f;
}
// tonale componenten (max. drie, zoals de mixer van Sound Engine 2.0 verwacht)
export function motorTones3(prof, kmh, trac = 0, ed = 0) {
  const C = CONVERTERS[prof.conv];
  if (!C) return motorTones(prof, kmh, trac, ed);
  const load = Math.min(1, Math.abs(trac) + Math.abs(ed) * 0.8), fr = rotorHz(prof, kmh), out = [];
  if (prof.conv === 'chopper') {
    out.push({ f: C.chopHz, g: load * C.g, kind: 'chopper' }, { f: fr / prof.poles * 20, g: 0.12 + load * 0.4, kind: 'gear' }, { f: C.chopHz * 2, g: load * 0.18, kind: 'chopper2' });
  } else {
    const cf = carrierHz(prof.conv, kmh);
    if (cf) out.push({ f: cf, g: load * C.g, kind: 'carrier', spread: C.spread || 0 });
    out.push({ f: fr * C.slot, g: load * 0.5 + 0.08 * Math.min(1, kmh / 80), kind: 'slot6' }, { f: fr * C.slot * 2, g: load * 0.22, kind: 'slot12' });
  }
  return out.filter(t => t.f > 15 && t.f < 12000).slice(0, 3);
}
// tijdlijn van de deurwaarschuwing: [{ t (s), f (Hz), d (s) }]
export function doorWarnSequence(prof) {
  const D = prof?.door || DOOR_WARN.default, out = []; let t = 0;
  if (D.chime) { out.push({ t: 0, f: D.f[0], d: 0.35 }, { t: 0.38, f: D.f[1] || D.f[0] * 1.25, d: 0.45 }); return out; }
  for (let i = 0; i < D.n; i++) { out.push({ t, f: D.f[i % D.f.length], d: D.on }); t += D.on + D.off; }
  return out;
}
