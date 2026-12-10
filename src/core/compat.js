// Compatibiliteit trein ↔ route (5.0). Puur, zonder DOM: ook gebruikt door tests en de reisplanner.
// Controleert spoorwijdte, stroomsysteem, treinbeveiliging, tandrad en treinlengte t.o.v. perrons.
// In de realistische modus blokkeert een 'hard' probleem de combinatie; in de sandboxmodus mag het toch (met waarschuwing).
export const SYS = { '15kV': /15 ?kV/i, '25kV': /25 ?kV/i, '3kV': /(^|[^.,\d])3 ?kV/i, '1.5kV': /1[,.]5 ?kV/i, '11kV': /11 ?kV/i };
export function routeSystems(elec) { if (!elec) return []; return Object.keys(SYS).filter(k => SYS[k].test(elec)); }
// standaard stroomsystemen per thuisland (alleen als de trein zelf niets opgeeft)
const HOME_VOLT = { DE: ['15kV'], AT: ['15kV'], CH: ['15kV'], BE: ['3kV'], NL: ['1.5kV'], FR: ['25kV', '1.5kV'], LU: ['25kV', '3kV'], DK: ['25kV'], GB: ['25kV'], IT: ['3kV'], ES: ['25kV'], SE: ['15kV'], PL: ['3kV'], CZ: ['3kV', '25kV'], HU: ['25kV'] };
const HOME_ATP = { DE: ['PZB', 'LZB'], AT: ['PZB', 'LZB'], CH: ['ZUB', 'ETCS'], BE: ['TBL1+'], NL: ['ATB'], FR: ['KVB', 'TVM'], LU: ['ETCS', 'Memor'], DK: ['ATC'], GB: ['AWS', 'TPWS'], IT: ['SCMT'], ES: ['ASFA'], SE: ['ATC'], PL: ['SHP'], CZ: ['LS'], HU: ['EVM'] };
export function trainVolts(t) { if (t.traction === 'diesel' || t.traction === 'steam') return null; if (t.volts) return t.volts; if (t.narrow) return ['11kV']; return HOME_VOLT[t.country || 'DE'] || ['15kV']; }
export function trainATP(t) { const p = (t.protect || []).join(' '); const base = HOME_ATP[t.country || 'DE'] || []; return new Set([...base, ...p.split(/[ /,]+/).map(x => x.replace(/-.*$/, '').replace(/^ATB.*$/, 'ATB').replace(/^ATC.*$/, 'ATC'))].filter(Boolean)); }
// benodigde treinbeveiliging per land op de route: één van de opties volstaat
const NEED_ATP = { DE: ['PZB', 'LZB', 'ETCS'], AT: ['PZB', 'LZB', 'ETCS'], CH: ['ZUB', 'ZSI', 'ETCS'], BE: ['TBL1+', 'ETCS'], NL: ['ATB', 'ETCS'], FR: ['KVB', 'TVM', 'ETCS'], LU: ['ETCS', 'Memor'], DK: ['ATC', 'ETCS'], GB: ['AWS', 'TPWS', 'ETCS'], IT: ['SCMT', 'ETCS'], ES: ['ASFA', 'LZB', 'ETCS'], SE: ['ATC', 'ETCS'], PL: ['SHP', 'ETCS'], CZ: ['LS', 'ETCS'], HU: ['EVM', 'ETCS'] };
export function compat(t, R, opts = {}) {
  const out = []; const add = (key, hard, extra = {}) => out.push({ key, hard, ...extra });
  if (!!t.narrow !== !!R.narrow) add('gauge', true, { train: t.narrow ? 1000 : 1435, route: R.narrow ? 1000 : 1435 });
  const need = routeSystems(R.electrification), have = trainVolts(t);
  if (have && need.length) { const miss = need.filter(v => !have.includes(v)); if (miss.length) add('volt', true, { missing: miss }); }
  if (have && !need.length && R.electrification === 'none') add('noWire', true);
  const atp = trainATP(t), lineETCS = /ETCS/i.test(R.protection || ''), ccs = R.countries || [R.country];
  for (const cc of ccs) { const opt = (NEED_ATP[cc] || []).filter(o => o !== 'ETCS' || lineETCS); if (opt.length && !opt.some(o => atp.has(o))) add('atp', true, { country: cc, needs: opt }); }
  // nationale toelating (binnen de simulatie): standaard alleen het thuisland, meersysteemtreinen hebben een lijst 'admit'
  const admit = t.admit || [t.country || 'DE']; const notAdm = ccs.filter(cc => !admit.includes(cc)); if (notAdm.length) add('admit', true, { countries: notAdm });
  if (R.rack && !t.rack) add('rack', true);
  if (R.minPlatform && t.lengthM && t.lengthM > R.minPlatform + 5) add('length', false, { train: Math.round(t.lengthM), platform: Math.round(R.minPlatform) });
  const hard = out.some(p => p.hard); return { ok: !hard || !!opts.sandbox, hard, problems: out };
}
