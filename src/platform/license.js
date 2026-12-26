import { _t } from '../core/i18n.js';
// 9.4 Licenties in de client. DE ECHTE CONTROLE GEBEURT OP DE SERVER: elk beveiligd gamebestand wordt per verzoek gecontroleerd
// (nginx auth_request → /api/internal/authz). Deze module is alleen voor de interface: tonen wat de speler heeft en knoppen voor
// niet-inbegrepen inhoud uitgrijzen. Browsercode kan nooit volledig tegen kopiëren beschermd worden (zie docs/LICENSING-94.md).
//
//  - online platform: status uit globalThis.__RW_ONLINE.license (gezet door de poort in index.html na /api/licenses/check)
//  - lokaal (ZIP/eigen server) en desktop zonder login: geen beperking (de publieke ZIP is geen beveiligde betaalde download)
const info = () => { const o = globalThis.__RW_ONLINE; return o && (o.mode === 'online' || o.mode === 'offline') ? o : null; };
export const LICENSING_ENABLED = !!info();
export const EDITIONS = ['demo', 'beta', 'standard', 'premium', 'developer', 'custom'];

export function licenseStatus() {
  const o = info();
  if (!o) return { enabled: false, active: false, edition: 'local', reason: _t('Lokale versie (ZIP of eigen server): geen licentiecontrole.') };
  const l = o.license || {};
  return { enabled: true, active: !!l.valid, edition: l.type || null, name: l.name || null, expiresAt: l.expiresAt || null, offlineUntil: l.offlineUntil || null, mode: o.mode, entitlements: l.entitlements || [], saveSlots: l.saveSlots || 1 };
}
const ents = () => new Set(info()?.license?.entitlements || []);
// feature: 'route:<id>', 'train:<id>', 'pack:<CC>', 'beta', 'premium', … (zelfde namen als op de server)
export function can(feature) {
  if (!info()) return true;
  const e = ents(); if (e.has('dev')) return true; if (!e.has('play')) return false;
  const f = String(feature || ''); if (!f || f === 'play') return true; if (e.has(f)) return true;
  const [kind] = f.split(':'); if (kind === 'pack' && e.has('pack:*')) return true; if (kind === 'train' && (e.has('train:*') || e.has('pack:trains'))) return true;
  if (kind === 'route' && e.has('pack:*')) return true;
  return false;
}

// route uit data/routes/index.json (of een doorlopende reis met segmenten): zelfde regel als de server (route:<id>, pack:<land>, pack:*)
export function canRoute(entry, index = []) {
  if (!info()) return true; if (!entry) return false;
  if (entry.journey || entry.segments) return (entry.segments || []).every((g) => canRoute(index.find((r) => r.id === g.route) || { id: g.route }, index));
  const cc = entry.country || (entry.countries || [])[0];
  return can('route:' + entry.id) || (!!cc && can('pack:' + cc));
}
