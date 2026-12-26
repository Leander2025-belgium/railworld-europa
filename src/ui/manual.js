// 9.6.2: handleiding per treintype, volledig afgeleid uit de echte treingegevens (trains.json) – geen verzonnen waarden.
import { _t, trMap } from '../core/i18n.js';
import { doorProfile, DOOR_TYPES } from '../trains/doors.js';
const DOOR_TXT = trMap({ plug: 'Schuif-/zwenkdeuren (plug) · sluitwaarschuwing {w} s · sluiten {c} s', sbahn: 'Brede schuifdeuren (S-Bahn) · sluitwaarschuwing {w} s', hs: 'Hogesnelheidsdeuren · sluitwaarschuwing {w} s · sluiten {c} s', slide: 'Schuifdeuren (ouder type) · sluitwaarschuwing {w} s', swing: 'Draaideuren (historisch) · geen centrale vergrendeling', none: 'Geen reizigersdeuren (goederen)' });
const TRAC = trMap({ electric: 'Elektrisch', diesel: 'Diesel', steam: 'Stoom', hybrid: 'Hybride', battery: 'Accu' });
export function protectList(tr) { const p = Array.isArray(tr?.protect) && tr.protect.length ? [...tr.protect] : ['PZB']; if (tr?.lzb && !p.includes('LZB')) p.push('LZB'); if (tr?.etcs && !p.includes('ETCS')) p.push('ETCS'); return p; }
export function manualFacts(tr) {
  const p = tr.phys || {}, D = doorProfile(tr), prof = Object.keys(DOOR_TYPES).find(k => DOOR_TYPES[k] === D) || D.type;
  const doors = (DOOR_TXT[prof] || prof).replace('{w}', D.warn ?? '–').replace('{c}', D.close ?? '–');
  const brake = [p.brakeSystem, p.edKN ? `ED ${p.edKN} kN` : null, p.mgBrake ? 'Mg' : null, p.wsp ? 'WSP' : null].filter(Boolean).join(' + ');
  const trac = [TRAC[tr.traction] || tr.traction, Array.isArray(tr.volts) ? tr.volts.join(' / ') : tr.volts].filter(Boolean).join(' · ');
  return { doors, doorType: prof, prot: protectList(tr), brake, trac, vmax: p.vmax };
}
export function trainManual(tr, t, keyFn = null) {
  const f = manualFacts(tr); const rows = [[t('man.trac'), f.trac], [t('man.vmax'), f.vmax + ' km/h'], [t('man.brake'), f.brake], [t('man.prot'), f.prot.join(', ')], [t('man.doors'), f.doors]];
  const keys = keyFn ? keyFn() : ''; return `<h4>📘 ${t('man.title')}</h4><table class="manual">${rows.map(([a, b]) => `<tr><td>${a}</td><td>${b || '—'}</td></tr>`).join('')}</table>${keys ? `<details><summary>${t('man.keys')}</summary>${keys}</details>` : ''}`;
}
