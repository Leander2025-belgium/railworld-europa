// 9.7 Sound 6.0: eerlijke lijst van geluidsbronnen. Elke klank is óf een echte opname (met licentie/auteur uit
// assets/audio/manifest.json) óf SYNTHETISCH (in de browser opgewekt). Een synthetische klank die door een opname kan
// worden vervangen, vermeldt die rol; ontbreekt de opname, dan hoort de speler de synthetische versie.
import { _t } from '../core/i18n.js';
export const SYNTH = [
  { id: 'motor', label: 'Tractiemotor / omvormer', role: 'traction_motor' },
  { id: 'roll', label: 'Rolgeluid', role: 'roll_interior' },
  { id: 'joints', label: 'Railvoegen en wissels' },
  { id: 'flange', label: 'Flenspiepen in krappe bogen', role: 'flange_squeal' },
  { id: 'brake', label: 'Remgepiep', role: 'brake_squeal' },
  { id: 'air', label: 'Perslucht bij het lossen van de rem' },
  { id: 'fans', label: 'Koelventilatoren', role: 'cooling_fans' },
  { id: 'comp', label: 'Compressor', role: 'compressor' },
  { id: 'diesel', label: 'Dieselmotor', role: 'diesel_idle' },
  { id: 'steam', label: 'Stoomslagen' },
  { id: 'wind', label: 'Rijwind', role: 'wind_train' },
  { id: 'rain', label: 'Regen', role: 'rain_roof' },
  { id: 'tunnel', label: 'Tunnelecho en tunneldreun', role: 'tunnel_roar' },
  { id: 'coast', label: 'Branding en meeuwen' },
  { id: 'birds', label: 'Vogels' },
  { id: 'steps', label: 'Voetstappen' },
  { id: 'whistle', label: 'Vertrekfluit treinbegeleider' },
  { id: 'atp', label: 'Cabinesignalen treinbeïnvloeding' },
  { id: 'acoustics', label: 'Ruimteakoestiek (cabine, rijtuig, perron, hal, onderdoorgang, tunnel) – synthetisch model, geen gemeten impulsresponsen' },
  { id: 'voice', label: 'Omroep: spraaksynthese van de browser (geen opgenomen stemmen)' }
];
export function soundCatalog(manifest) {
  const rec = (manifest?.sounds || []).map(s => ({ kind: 'opname', id: s.id, role: s.role, license: s.license, author: s.author, source: s.source }));
  const roles = new Set(rec.map(r => r.role));
  const syn = SYNTH.map(s => ({ kind: 'synthetisch', ...s, replacedBy: s.role && roles.has(s.role) ? s.role : null }));
  return { recorded: rec, synthetic: syn };
}
export function catalogHtml(cat, esc = (x) => String(x ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))) {
  const r = cat.recorded.map(s => `<li><b>${esc(s.id)}</b> – ${_t('opname')}, ${esc(s.license)}, ${esc(s.author)}</li>`).join('');
  const y = cat.synthetic.map(s => `<li>${esc(_t(s.label))} – <i>${_t('synthetisch')}</i>${s.replacedBy ? ' ' + _t('(vervangen door opname zodra geladen)') : ''}</li>`).join('');
  return `<details><summary>${_t('Geluidsbronnen')} (${cat.recorded.length} ${_t('opnames')}, ${cat.synthetic.length} ${_t('synthetisch')})</summary><p class="mut small">${_t('Opnames: vrije licenties, zie assets/audio/CREDITS.md.')}</p><ul class="small">${r}</ul><p class="mut small">${_t('Synthetisch opgewekt (geen opname beschikbaar of als terugval):')}</p><ul class="small">${y}</ul></details>`;
}
