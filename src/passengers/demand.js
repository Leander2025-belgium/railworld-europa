// 9.8 Passenger Engine 3.0 – reizigersvraag naar plaats, tijdstip en treindienst (puur, headless testbaar).
// EERLIJK: dit is een MODEL met een algemeen Europees forenzenprofiel (ochtend- en avondspits op werkdagen, vlakker
// weekendprofiel met een middagpiek). Er zijn geen telgegevens per station of per trein in de game opgenomen; de waarden
// zijn plausibele relatieve factoren (1 = gemiddeld daguur), geen gemeten aantallen.

// relatieve vraag per uur (0–23). Werkdag: spits 7–9 en 16–19; weekend: later op gang, piek rond de middag.
const WEEKDAY = [0.10, 0.05, 0.03, 0.03, 0.08, 0.35, 0.95, 1.75, 1.85, 1.10, 0.80, 0.80, 0.90, 0.90, 0.90, 1.10, 1.50, 1.80, 1.55, 1.00, 0.75, 0.60, 0.45, 0.25];
const WEEKEND = [0.15, 0.08, 0.04, 0.03, 0.04, 0.12, 0.30, 0.50, 0.75, 1.00, 1.20, 1.35, 1.40, 1.40, 1.35, 1.30, 1.25, 1.15, 1.00, 0.85, 0.70, 0.60, 0.45, 0.30];

export function hourFactor(T, dayType = 'weekday') {
  const h = ((T % 86400) + 86400) % 86400 / 3600, i = Math.floor(h), f = h - i, P = dayType === 'weekday' ? WEEKDAY : WEEKEND;
  return P[i] + (P[(i + 1) % 24] - P[i]) * f; // lineair tussen de uren: geen sprongen op het hele uur
}
// spits ja/nee (voor stationsdrukte en halteertijd)
export function isPeak(T, dayType = 'weekday') { return hourFactor(T, dayType) >= 1.4; }

// stationsgewicht: categorie (1 klein … 3 groot), hoofdstation/knooppunt, aantal perronsporen
export function stationWeight(st = {}) {
  const cat = st.cat ?? 1, tracks = (st.platforms || []).reduce((a, p) => a + (p.tracks?.length || 0), 0);
  return (0.6 + cat * 0.7) * (st.layout === 'hbf' ? 1.6 : 1) * (1 + Math.min(0.8, Math.max(0, tracks - 2) * 0.06)) * (st.passenger === false ? 0 : 1);
}

// soort dienst: lange afstand (IC/ICE/TGV/EC), regionaal, voorstad (S-Bahn)
export function serviceKind(spec = {}, run = {}) {
  const cat = String(spec.cat || ''), cls = String(run.cls || run.kind || run.line || '');
  if (/hst|ic|ec|nightjet|tgv|ice/i.test(cat) || /^(ICE|IC|EC|TGV|RJ|NJ|EST|THA)/.test(cls)) return 'long';
  if (/sbahn|metro/i.test(cat) || /^S\d/.test(cls)) return 'suburban';
  return 'regional';
}
// spitsrichting: 's ochtends naar het grootste station van de rit, 's avonds ervandaan (vlak in het weekend)
export function directionFactor(T, toBig, dayType = 'weekday') {
  if (dayType !== 'weekday') return 1; const h = ((T % 86400) + 86400) % 86400 / 3600;
  const am = h >= 6 && h < 10, pm = h >= 15.5 && h < 19.5; if (!am && !pm) return 1;
  return (am && toBig) || (pm && !toBig) ? 1.35 : 0.7;
}

// doelbezetting (0..1.5 × zitplaatsen) voor een trein die nu vertrekt
export function targetLoad({ T, dayType = 'weekday', kind = 'regional', toBig = true, base = 0.5 } = {}) {
  const hf = hourFactor(T, dayType), k = kind === 'long' ? 0.75 + 0.25 * hf : kind === 'suburban' ? hf * 1.05 : 0.2 + 0.8 * hf;
  return Math.max(0.03, Math.min(1.5, base * k * directionFactor(T, toBig, dayType)));
}

// instappers aan een halte: stationsgewicht × uurfactor × richting × soort dienst, begrensd door de ruimte in de trein
export function boardingDemand({ cap, onboard, st, T, dayType = 'weekday', kind = 'regional', toBig = true, base = 0.5, r = Math.random } = {}) {
  const want = targetLoad({ T, dayType, kind, toBig, base }) * cap;
  const inflow = cap * base * 0.05 * stationWeight(st) * hourFactor(T, dayType) * directionFactor(T, toBig, dayType) * (kind === 'long' ? 0.8 : 1);
  const fill = Math.max(0, want - onboard) * 0.45;
  return Math.max(0, Math.round((inflow + fill) * (0.75 + 0.5 * r())));
}

// minimale overstaptijd (s): zelfde perron 1 min; anders wandeltijd volgens stationsgrootte (trap/onderdoorgang)
export function minConnection(st = {}, samePlatform = false) {
  if (samePlatform) return 60; const tracks = (st.platforms || []).reduce((a, p) => a + (p.tracks?.length || 0), 0);
  return st.layout === 'hbf' || tracks >= 10 ? 360 : tracks >= 5 ? 240 : 150;
}
export function dayTypeOf(date = new Date()) { const d = date.getDay(); return d === 0 || d === 6 ? 'weekend' : 'weekday'; }
