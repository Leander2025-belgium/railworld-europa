// 9.6.2 Door System 6.0: deurtype en tijden per treintype (zuivere functie, testbaar).
// plug: moderne zwenkschuifdeuren (naar buiten, dan opzij) · slide: schuifdeuren van oudere getrokken rijtuigen
// hs: hogesnelheid (langzamer, langere waarschuwing) · swing: historisch (handbediend, geen waarschuwing) · none: goederen
// open/close: looptijd in s; warn: waarschuwingstijd (zoemer + knipperende knoppen) vóór de deuren bewegen; travel: schuifweg (m)
export const DOOR_TYPES = {
  plug: { type: 'plug', open: 3.0, close: 3.5, warn: 2.5, travel: 0.72, plug: 0.07 },
  sbahn: { type: 'plug', open: 2.4, close: 3.0, warn: 2.0, travel: 0.72, plug: 0.06 },
  hs: { type: 'plug', open: 3.5, close: 4.5, warn: 3.0, travel: 0.68, plug: 0.08 },
  slide: { type: 'slide', open: 2.6, close: 3.2, warn: 2.0, travel: 0.62, plug: 0 },
  swing: { type: 'swing', open: 2.0, close: 2.0, warn: 0, travel: 0.55, plug: 0 },
  none: { type: 'none', open: 3, close: 3, warn: 0, travel: 0, plug: 0 },
};
export function doorProfile(spec = {}) {
  const cat = spec.cat || '', built = +spec.built || 2000, id = String(spec.id || '');
  if (cat === 'freight') return DOOR_TYPES.none;
  if (cat === 'historic' || spec.traction === 'steam') return DOOR_TYPES.swing;
  if (cat === 'hst') return DOOR_TYPES.hs;
  if (cat === 'sbahn') return DOOR_TYPES.sbahn;
  if (/i10|i11|m4|m5|_m6|ic101|ec_|nightjet|br1|re460|re4/.test(id) && built < 2005) return DOOR_TYPES.slide;
  return built < 1990 ? DOOR_TYPES.slide : DOOR_TYPES.plug;
}
// vertraging per deur (s): niet alle deuren bewegen tegelijk (pneumatiek/elektromotoren); deterministisch per deur
export function doorStagger(ci, di) { const h = Math.sin((ci + 1) * 12.9898 + (di + 1) * 78.233) * 43758.5453; return (h - Math.floor(h)) * 0.6; }
// selectieve deurvrijgave: deur ligt langs het perron? (s-positie van de deur, perronbereik [s0, s1] met marge)
export function doorAtPlatform(sDoor, range, margin = 1.0) { if (!range) return true; return sDoor >= range[0] + margin && sDoor <= range[1] - margin; }
