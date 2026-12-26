import { _t } from '../core/i18n.js';
// 9.7 Life Simulation: behoeften (energie, verzadiging), inventaris en eten/drinken, kleding dragen, agenda met
// herinneringen (dienst, hotel, eigen afspraken), reisgeschiedenis en een dagplanning. Pure logica + localStorage.
// Alles in spelgeld via de bestaande portemonnee (economy.js / shops.js); geen echt geld.
const KEY = 'rw.life';
export const NEEDS = { energy: { perH: -5, label: 'Energie' }, food: { perH: -7, label: 'Verzadiging' } }; /* label: niet getoond (lifeui vertaalt zelf) */
// voeding per artikel (naam uit shops.js); waarde = verzadiging, drank geeft ook wat energie (koffie)
const FOOD = [[/croissant|pain au|appelflap|muffin|chips|chocoladereep|kauwgom/i, 12], [/broodje|sandwich|croque|fruitsalade|salade|soep/i, 30], [/ontbijt|chili|schnitzel|stoofvlees|mosselen|vispannetje|garnaalkroket|portie kaas/i, 55], [/dame blanche|dessert|pralines/i, 15]];
const DRINK = [[/espresso|koffie|cappuccino|latte/i, 0, 12], [/thee/i, 0, 6], [/water|sap|frisdrank/i, 4, 2], [/bier|pils|trappist|wijn/i, 3, -4]];
export const CLOTHES = { 'T-shirt': { slot: 'top', color: 0xd9d9d9 }, 'Regenjas': { slot: 'coat', color: 0xf2c200 }, 'Pet': { slot: 'hat', color: 0x1f3a6b }, 'Sjaal': { slot: 'neck', color: 0xa8322d }, 'Sneakers': { slot: 'feet', color: 0xffffff } };

const read = (store = globalThis.localStorage) => { try { const s = JSON.parse(store?.getItem(KEY) || 'null'); if (s && s.v === 1) return s; } catch (e) { /* leeg */ } return { v: 1, energy: 80, food: 70, t: null, inv: {}, worn: {}, agenda: [], trips: [], days: 0 }; };
const write = (s, store = globalThis.localStorage) => { try { store?.setItem(KEY, JSON.stringify(s)); } catch (e) { /* privévenster */ } };
const clamp = (x) => Math.max(0, Math.min(100, x));
export const state = read;
export const saveState = write;

// voedingswaarde van een artikel (null = geen voeding/kleding)
export function itemKind(name) {
  if (CLOTHES[name]) return { kind: 'clothes', ...CLOTHES[name] };
  for (const [re, f, e] of DRINK) if (re.test(name)) return { kind: 'drink', food: f, energy: e };
  for (const [re, f] of FOOD) if (re.test(name)) return { kind: 'food', food: f, energy: 0 };
  return { kind: 'other' };
}
// behoeften laten verlopen over speltijd (seconden); slapen zet energie op 100 (zie sleep)
export function tick(s, gameTime, { working = false } = {}) {
  if (s.t == null || gameTime < s.t || gameTime - s.t > 86400 * 2) { s.t = gameTime; return s; }
  const h = (gameTime - s.t) / 3600; if (h < 1 / 60) return s; s.t = gameTime;
  s.energy = clamp(s.energy + NEEDS.energy.perH * h * (working ? 1.4 : 1)); s.food = clamp(s.food + NEEDS.food.perH * h); return s;
}
export function sleep(s, hours) { s.energy = clamp(s.energy + hours * 14); s.food = clamp(s.food - hours * 2.5); s.days++; return s; }
// aankoop toevoegen aan de inventaris (de betaling zelf gebeurt in shops.js/economy.js)
export function addItem(s, name, n = 1) { s.inv[name] = (s.inv[name] || 0) + n; return s; }
export function use(s, name) {
  if (!(s.inv[name] > 0)) return { ok: false, why: 'none' }; const k = itemKind(name);
  if (k.kind === 'clothes') { s.worn[k.slot] = s.worn[k.slot] === name ? null : name; return { ok: true, worn: s.worn[k.slot] === name }; }
  if (k.kind !== 'food' && k.kind !== 'drink') return { ok: false, why: 'kind' };
  s.inv[name]--; if (!s.inv[name]) delete s.inv[name]; s.food = clamp(s.food + k.food); s.energy = clamp(s.energy + k.energy); return { ok: true, food: s.food, energy: s.energy };
}
// eten in een restaurant/bar: direct consumeren (geen inventaris)
export function eat(s, name) { const k = itemKind(name); if (k.kind !== 'food' && k.kind !== 'drink') return false; s.food = clamp(s.food + k.food); s.energy = clamp(s.energy + k.energy); return true; }
export function mood(s) { const m = Math.min(s.energy, s.food); return m > 60 ? 'goed' : m > 30 ? 'moe' : 'uitgeput'; }
export function warnings(s) { const w = []; if (s.energy < 25) w.push(_t('Je bent moe: slaap thuis of in een hotel.')); if (s.food < 25) w.push(_t('Je hebt honger: eet iets in een bakker, restaurant of uit je inventaris.')); return w; }

// ---- agenda ----
// eigen afspraak: dag (YYYY-MM-DD), uur (0-24), tekst; herinnering 30 spelminuten vooraf
export function addEvent(s, { date, hour, text, kind = 'own' }) { if (!text || !(hour >= 0 && hour < 24)) return { ok: false }; const e = { id: 'E' + Date.now().toString(36) + Math.floor(Math.random() * 1e4), date, hour, text: String(text).slice(0, 80), kind }; s.agenda.push(e); s.agenda.sort((a, b) => (a.date + a.hour).localeCompare(b.date + b.hour)); if (s.agenda.length > 100) s.agenda.shift(); return { ok: true, e }; }
export function removeEvent(s, id) { const n = s.agenda.length; s.agenda = s.agenda.filter(e => e.id !== id); return n !== s.agenda.length; }
// agenda van een dag samenvoegen: eigen afspraken + diensten (career4-rooster) + hotel/woning
export function dayAgenda(s, date, { roster = null, hotel = null, home = null } = {}) {
  const out = s.agenda.filter(e => e.date === date).map(e => ({ ...e }));
  for (const sh of roster?.shifts || []) if (sh.date === date) { out.push({ kind: 'shift', hour: sh.start, text: _t('Dienst ({k}) – vertrek {p}', { k: _t(sh.kind === 'early' ? 'vroeg' : sh.kind === 'late' ? 'laat' : 'nacht'), p: sh.place || '' }), shift: sh.id, place: sh.place }); out.push({ kind: 'break', hour: sh.brk.at, text: _t('Pauze {m} min', { m: sh.brk.min }) }); }
  if (hotel && !hotel.out) out.push({ kind: 'hotel', hour: 22, text: `${hotel.name}: ${_t(hotel.inn ? 'ingecheckt' : 'inchecken')} (${_t('nog {n} nacht(en)', { n: hotel.left })})` });
  if (home) out.push({ kind: 'home', hour: 23, text: `${_t('Thuis:')} ${home.street || _t('woning')}` });
  return out.sort((a, b) => a.hour - b.hour);
}
// herinneringen die nu (speltijd) moeten afgaan; elk één keer
export function due(s, date, hourNow, items) { s.fired ||= []; const out = [];
  for (const e of items) { const key = date + '|' + e.kind + '|' + e.hour + '|' + e.text; if (s.fired.includes(key)) continue; const dh = e.hour - hourNow; if (dh <= 0.5 && dh > -0.25) { out.push(e); s.fired.push(key); } }
  if (s.fired.length > 200) s.fired = s.fired.slice(-200); return out; }

// ---- reisgeschiedenis (als reiziger én als machinist/begeleider) ----
export function addTrip(s, trip) { s.trips.push({ at: Date.now(), ...trip }); if (s.trips.length > 100) s.trips.shift(); return s; }
export function tripStats(s) { const T = s.trips; return { n: T.length, km: Math.round(T.reduce((a, t) => a + (t.km || 0), 0)), driven: T.filter(t => t.role === 'driver').length, rode: T.filter(t => t.role === 'passenger').length, countries: [...new Set(T.flatMap(t => t.countries || []))] }; }
