// RC2 Language Engine 3.0 – één centraal vertaalsysteem voor NL, FR, DE en EN (Deens blijft als extra, met terugval).
//   t('sleutel', {var})       : vertaalsleutels uit data/i18n/<taal>.json (menu, instellingen, HUD, …)
//   _t('Nederlandse tekst')   : brontekst als sleutel (gettext-stijl) voor losse interfaceteksten; vertalingen in
//                               data/i18n/text/<taal>.json. Nederlands is de brontaal en heeft dus geen woordenboek nodig.
//   fmt.num/fmt.time/fmt.date/fmt.money/fmt.km : lokale notatie via Intl (nl-BE, fr-BE, de-DE, en-GB)
//   setLang(taal)             : wisselen zonder herstart (DOM bijwerken + gebeurtenis 'rw:lang' voor menu, HUD, RailPhone)
// Ontbrekende vertalingen vallen terug op Nederlands en worden geregistreerd (i18nMissing) voor de diagnose en de tests.
import { settings, saveSettings } from './settings.js';
import { iconize } from '../ui/icons.js'; // 10.2 Mobile UI 3.0: emoji in vertaalde teksten → vectoriconen
const dicts = {}, texts = {};
export const LANGS = [['nl', 'Nederlands'], ['fr', 'Français'], ['de', 'Deutsch'], ['en', 'English'], ['da', 'Dansk']];
export const MAIN_LANGS = ['nl', 'fr', 'de', 'en'];
export const LOCALE = { nl: 'nl-BE', fr: 'fr-BE', de: 'de-DE', en: 'en-GB', da: 'da-DK' };
export const i18nMissing = new Set();
const base = () => new URL('../../data/i18n/', import.meta.url);
async function getJSON(u) { try { const r = await fetch(u); return r.ok ? await r.json() : {}; } catch (e) { return {}; } }
export async function loadLang(lang) {
  for (const l of new Set(['nl', lang])) { if (!dicts[l]) dicts[l] = await getJSON(new URL(`${l}.json`, base())); if (l !== 'nl' && !texts[l]) texts[l] = await getJSON(new URL(`text/${l}.json`, base())); }
}
// voor tests en de server: woordenboeken rechtstreeks zetten (geen fetch)
export function setDicts(lang, keyDict, textDict) { if (keyDict) dicts[lang] = keyDict; if (textDict) texts[lang] = textDict; }
const fill = (s, vars) => (vars ? s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? '')) : s);
export function t(key, vars) {
  const L = settings.lang, d = dicts[L] || {}, f = dicts.nl || {}; let s = d[key];
  if (s == null) { if (L !== 'nl' && L !== 'da' && dicts[L]) i18nMissing.add(L + ':' + key); s = f[key] ?? key; }
  return fill(s, vars);
}
export function _t(nl, vars) {
  const L = settings.lang; if (L === 'nl' || !nl) return fill(nl, vars);
  const d = texts[L]; let s = d && d[nl]; if (s == null) { if (d && L !== 'da') i18nMissing.add(L + ':' + nl); s = nl; }
  return fill(s, vars);
}
// tabel met Nederlandse bronteksten die pas bij het lezen vertaald wordt (volgt dus ook een taalwissel zonder herstart)
export function trMap(obj) { return new Proxy(obj, { get(o, k) { const v = o[k]; return typeof v === 'string' ? _t(v) : v; } }); }
export const locale = () => LOCALE[settings.lang] || 'nl-BE';
const _nf = new Map(); const nf = (o) => { const k = locale() + JSON.stringify(o); let f = _nf.get(k); if (!f) { f = new Intl.NumberFormat(locale(), o); _nf.set(k, f); } return f; };
export const fmt = {
  num: (x, d = 0) => (x == null || !Number.isFinite(+x) ? '—' : nf({ minimumFractionDigits: d, maximumFractionDigits: d }).format(+x)),
  km: (x, d = 1) => fmt.num(x, d) + ' km',
  money: (eur, d = 2) => (eur == null ? '—' : nf({ style: 'currency', currency: 'EUR', minimumFractionDigits: d, maximumFractionDigits: d }).format(+eur)),
  // speltijd in seconden sinds middernacht → 24-uursnotatie volgens de taal (Engels: Brits 24-uurs, zoals in de spoorwereld)
  time: (sec, withSec = false) => { if (sec == null || !Number.isFinite(+sec)) return '—'; const s = ((Math.round(+sec) % 86400) + 86400) % 86400; const d = new Date(Date.UTC(2026, 0, 1, Math.floor(s / 3600), Math.floor(s / 60) % 60, s % 60));
    return new Intl.DateTimeFormat(locale(), { hour: '2-digit', minute: '2-digit', second: withSec ? '2-digit' : undefined, hour12: false, timeZone: 'UTC' }).format(d); },
  date: (d, long = false) => { const x = d instanceof Date ? d : new Date(d); return Number.isNaN(+x) ? '—' : new Intl.DateTimeFormat(locale(), long ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' } : { day: '2-digit', month: '2-digit', year: 'numeric' }).format(x); },
};
// RC2: aantallen in teksten (menu.sub) uit de geladen gegevens, niet hardgecodeerd; getallen in de notatie van de taal
export const I18N_STATS = {};
export function setI18nStats(o) { Object.assign(I18N_STATS, o); }
function withStats(s) {
  if (typeof s !== 'string' || s.indexOf('{') < 0) return s;
  const nf = (n) => { try { return new Intl.NumberFormat(locale()).format(n); } catch { return String(n); } };
  return s.replace(/\{(routes|km|trains|countries)\}/g, (m, k) => (I18N_STATS[k] == null ? '…' : nf(I18N_STATS[k])));
}
export function applyI18n(root = document) {
  // 10.1: ontbreekt een vertaling (bv. taalbestand niet geladen), dan blijft de bestaande tekst staan (Nederlandse terugvaltekst
  // uit index.html) in plaats van de ruwe sleutel ('menu.new') te tonen
  const tr = (k) => { const v = t(k); return v === k ? null : v; };
  root.querySelectorAll('[data-i18n]').forEach(el => { const v = tr(el.dataset.i18n); if (v != null || !el.textContent.trim()) el.textContent = withStats(v ?? el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { const v = tr(el.dataset.i18nTitle); if (v != null || !el.title) el.title = v ?? el.dataset.i18nTitle; });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { const v = tr(el.dataset.i18nPh); if (v != null || !el.placeholder) el.placeholder = v ?? el.dataset.i18nPh; });
  root.querySelectorAll('[data-tx]').forEach(el => { if (!el.dataset.txSrc) el.dataset.txSrc = el.textContent.trim(); el.textContent = _t(el.dataset.txSrc); });
  try { iconize(root.body || root); } catch (e) { /* geen DOM (tests) */ }
  if (root.documentElement) root.documentElement.lang = settings.lang;
}
// taal wisselen zonder herstart: woordenboeken laden, instelling bewaren, DOM vertalen en de interface laten herrenderen
export async function setLang(lang) {
  if (!LANGS.some(([l]) => l === lang)) return false; await loadLang(lang); settings.lang = lang; try { saveSettings(); } catch (e) { /* geen opslag */ }
  if (typeof document !== 'undefined') { applyI18n(document); globalThis.dispatchEvent?.(new CustomEvent('rw:lang', { detail: { lang } })); }
  return true;
}
export function i18nInfo() { return { lang: settings.lang, locale: locale(), loaded: Object.keys(dicts), texts: Object.fromEntries(Object.entries(texts).map(([k, v]) => [k, Object.keys(v).length])), missing: [...i18nMissing].slice(0, 50), missingCount: i18nMissing.size }; }

// RC2: beschrijvende velden uit gegevensbestanden (treinnaam, -model, -beschrijving) volgen de taal zonder herladen.
// De Nederlandse brontekst blijft bewaard in <veld>Nl; het veld zelf is een getter die vertaalt bij elk lezen.
export function localizeFields(obj, fields) {
  if (!obj) return obj;
  for (const f of fields) {
    const d = Object.getOwnPropertyDescriptor(obj, f); if (!d || typeof d.value !== 'string') continue;
    const nl = d.value; Object.defineProperty(obj, f + 'Nl', { value: nl, enumerable: false, writable: true, configurable: true });
    Object.defineProperty(obj, f, { get() { return _t(this[f + 'Nl']); }, set(v) { this[f + 'Nl'] = v; }, enumerable: true, configurable: true });
  }
  return obj;
}
