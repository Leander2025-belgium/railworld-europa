// Vertalingen (NL, DE, EN, FR) uit data/i18n/*.json; t('sleutel', {var}) met terugval op Nederlands.
import { settings } from './settings.js';
const dicts = {};
export const LANGS = [['nl', 'Nederlands'], ['de', 'Deutsch'], ['en', 'English'], ['fr', 'Français'], ['da', 'Dansk']];
export async function loadLang(lang) { for (const l of new Set(['nl', lang])) { if (dicts[l]) continue; try { dicts[l] = await (await fetch(new URL(`../../data/i18n/${l}.json`, import.meta.url))).json(); } catch (e) { dicts[l] = {}; } } }
export function t(key, vars) {
  const d = dicts[settings.lang] || {}, f = dicts.nl || {}; let s = d[key] ?? f[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ''));
  return s;
}
export function applyI18n(root = document) { root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); }); root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); }); }
