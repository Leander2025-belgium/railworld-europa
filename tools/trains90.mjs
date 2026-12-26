#!/usr/bin/env node
// 9.0: treinen voor GB, IT, ES, SE, PL, CZ, HU. Echte types met afgeronde publieke kerngegevens
// (massa, vermogen, vmax, lengte, stroomsystemen). Geometrie: hergebruik van een bestaande vormfamilie,
// eigen livery en eigen rijtuiglengtes ('shape' hieronder) — dit zijn GEEN unieke 3D-modellen.
// Idempotent: node tools/trains90.mjs
import fs from 'node:fs';
const P = new URL('../data/trains.json', import.meta.url); const D = JSON.parse(fs.readFileSync(P, 'utf8'));
const get = id => D.trains.find(t => t.id === id);
const L = (f, carLen) => +f.reduce((s, c) => s + ((carLen && carLen[c]) || D.carLengths[c] || D.carLengths[c + 'R'] || 0), 0).toFixed(1);
const rep = (c, n) => Array(n).fill(c);
function mk(base, o) { const b = get(base); const phys = { ...b.phys, ...o.phys }; phys.edKW = Math.min(phys.powerKW, o.phys.edKW ?? phys.powerKW); phys.adhesionRatio = o.phys.adhesionRatio ?? b.phys.adhesionRatio; /* 10.0 RC: aandeel van de massa op aangedreven assen, zoals de basisfamilie (was ten onrechte trekkracht/gewicht) */
  const t = { ...b, ...o, phys, v90: true }; delete t.customLivery; t.lengthM = L(t.formation, t.carLen); return t; }
const N = [
 mk('ice4', { id: 'lner_azuma', name: 'LNER Azuma (Class 801)', model: 'Hitachi AT300 Class 801, 9 rijtuigen', cat: 'hst', built: 2017, family: 'coradia', cab: 'emu', sound: 'emu', lzb: false,
  livery: { body: '#f4f1ea', stripe: '#c8102e', window: '#1a1f27', front: '#b8102a' }, formation: ['core', ...rep('corm', 7), 'coreR'], carLen: { core: 26, coreR: 26, corm: 26 }, seats: 611,
  phys: { massT: 438, powerKW: 5600, tractiveKN: 260, vmax: 200, davis: [4.2, 0.035, 0.0007] }, desc: 'Hitachi-elektrisch treinstel van LNER op de East Coast Main Line (125 mph). Vorm: generiek treinstel (Coradia-familie), eigen livery en lengtes.',
  country: 'GB', volts: ['25kV'], protect: ['AWS', 'TPWS', 'ETCS'], admit: ['GB'] }),
 mk('ice411', { id: 'avanti_390', name: 'Avanti Pendolino (Class 390)', model: 'Alstom Class 390, 11 rijtuigen, kantelbak', cat: 'hst', built: 2002, family: 'iceT', cab: 'ice', sound: 'ice3', tilt: true,
  livery: { body: '#1f2d3a', stripe: '#00a3ad', window: '#141b24' }, formation: ['icete', ...rep('icetm', 9), 'iceteR'], carLen: { icete: 25.1, icetm: 23.9 }, seats: 589,
  phys: { massT: 471, powerKW: 5100, tractiveKN: 210, vmax: 200, davis: [4.6, 0.04, 0.0008] }, desc: 'Kantelbaktrein op de West Coast Main Line (125 mph met kanteling). Vorm: ICE-T-kantelbakfamilie, eigen livery en lengtes.',
  country: 'GB', volts: ['25kV'], protect: ['AWS', 'TPWS'], admit: ['GB'] }),
 mk('mireo', { id: 'gb_class350', name: 'Class 350 Desiro', model: 'Siemens Desiro UK Class 350, 4 rijtuigen', cat: 'regional', built: 2004, family: 'mireo', cab: 'emu', sound: 'emu',
  livery: { body: '#d9dde0', stripe: '#3c8a2e', window: '#141b24' }, formation: ['mire', 'mirm', 'mirm', 'mireR'], carLen: { mire: 20.4, mirm: 20, mireR: 20.4 }, seats: 249,
  phys: { massT: 179, powerKW: 1680, tractiveKN: 140, vmax: 177 }, desc: 'Regionaal treinstel (110 mph) op de West Coast Main Line. Vorm: Siemens-treinstelfamilie (Mireo), eigen livery.',
  country: 'GB', volts: ['25kV'], protect: ['AWS', 'TPWS'], admit: ['GB'] }),
 mk('ice3', { id: 'fs_etr1000', name: 'Frecciarossa 1000 (ETR 400)', model: 'Hitachi/Bombardier V300 Zefiro, 8 rijtuigen', cat: 'hst', built: 2015, family: 'ice3',
  livery: { body: '#c8102e', stripe: '#8a8d8f', window: '#141b24' }, carLen: { ice3e: 26.8, ice3m: 24.8, ice3b: 24.8 }, seats: 457,
  phys: { massT: 500, powerKW: 9800, tractiveKN: 370, vmax: 300, davis: [3.6, 0.03, 0.00055] }, desc: 'Italiaanse hogesnelheidstrein (300 km/h in dienst, 360 ontwerp). Vorm: ICE 3-familie (gespreide aandrijving), eigen livery en lengtes.',
  country: 'IT', volts: ['3kV', '25kV', '1.5kV', '15kV'], protect: ['SCMT', 'ETCS'], admit: ['IT', 'FR', 'CH'] }),
 mk('coradia', { id: 'tn_pop', name: 'Trenitalia Pop (ETR 103/104)', model: 'Alstom Coradia Stream, 4 rijtuigen', cat: 'regional', built: 2019, family: 'coradia', cab: 'emu', sound: 'emu',
  livery: { body: '#f2f2f2', stripe: '#1c7c3c', window: '#141b24', front: '#1c7c3c' }, formation: ['core', 'corm', 'corm', 'coreR'], carLen: { core: 22.6, corm: 20.4, coreR: 22.6 }, seats: 300,
  phys: { massT: 165, powerKW: 2600, tractiveKN: 160, vmax: 160 }, desc: 'Regionaal treinstel van Trenitalia. Vorm: Coradia-familie (echt dezelfde fabrikantfamilie), eigen livery.',
  country: 'IT', volts: ['3kV'], protect: ['SCMT'], admit: ['IT'] }),
 mk('ice3', { id: 'renfe_s103', name: 'AVE S-103 (Velaro E)', model: 'Siemens Velaro E, 8 rijtuigen', cat: 'hst', built: 2007, family: 'ice3',
  livery: { body: '#f2f2f2', stripe: '#6b2c91', window: '#141b24' }, carLen: { ice3e: 25.5, ice3m: 24.2, ice3b: 24.2 }, seats: 404,
  phys: { massT: 425, powerKW: 8800, tractiveKN: 283, vmax: 300, davis: [3.4, 0.03, 0.00055] }, desc: 'Spaanse hogesnelheidstrein op normaalspoor (300 km/h in dienst, 350 ontwerp). Velaro is de ICE 3-familie; vorm gedeeld, eigen livery.',
  country: 'ES', volts: ['25kV'], protect: ['ASFA', 'LZB', 'ETCS'], admit: ['ES'] }),
 mk('ice411', { id: 'renfe_s114', name: 'Avant S-114', model: 'Alstom S-114, 4 rijtuigen', cat: 'ic', built: 2009, family: 'iceT', cab: 'emu', sound: 'emu',
  livery: { body: '#f2f2f2', stripe: '#e05206', window: '#141b24' }, formation: ['icete', 'icetm', 'icetm', 'iceteR'], carLen: { icete: 28, icetm: 25.5 }, seats: 236,
  phys: { massT: 215, powerKW: 4000, tractiveKN: 180, vmax: 250 }, desc: 'Middellange-afstandstrein (Avant) op Spaanse hogesnelheidslijnen. Vorm: ICE-T-familie, eigen livery en lengtes.',
  country: 'ES', volts: ['25kV'], protect: ['ASFA', 'LZB', 'ETCS'], admit: ['ES'] }),
 mk('ic101', { id: 'sj_x2000', name: 'SJ X 2000', model: 'X2 + 5 rijtuigen + stuurstandrijtuig, kantelbak', cat: 'hst', built: 1990, family: 'loco', loco: 'br101', tilt: true,
  livery: { body: '#a7aaad', stripe: '#1f2a44', window: '#141b24', loco: '#a7aaad', locoAccent: '#1f2a44' }, formation: ['br101', 'ic_a', 'ic_a', 'ic_b', 'ic_b', 'ic_b', 'ic_ctrlR'], carLen: { br101: 17.4, ic_a: 24.4, ic_b: 24.4 }, seats: 309,
  phys: { massT: 365, powerKW: 3260, tractiveKN: 160, vmax: 200 }, desc: 'Zweedse kantelbaktrein Stockholm–Göteborg/Malmö. Vorm: locomotief + IC-rijtuigen (generiek), eigen livery en lengtes.',
  country: 'SE', volts: ['15kV', '25kV'], protect: ['ATC', 'ETCS'], admit: ['SE', 'DK'] }),
 mk('coradia', { id: 'sj_x55', name: 'SJ X 55 (Regina)', model: 'Bombardier Regina X55, 4 rijtuigen', cat: 'ic', built: 2011, family: 'coradia', cab: 'emu', sound: 'emu',
  livery: { body: '#1f2a44', stripe: '#a7aaad', window: '#141b24', front: '#1f2a44' }, formation: ['core', 'corm', 'corm', 'coreR'], carLen: { core: 27.6, corm: 26.6, coreR: 27.6 }, seats: 230,
  phys: { massT: 225, powerKW: 2120, tractiveKN: 150, vmax: 200 }, desc: 'Snel breedbak-treinstel van SJ. Vorm: generiek treinstel (Coradia-familie), eigen livery en lengtes.',
  country: 'SE', volts: ['15kV'], protect: ['ATC'], admit: ['SE'] }),
 mk('ice411', { id: 'pkp_ed250', name: 'PKP Intercity ED250 (Pendolino)', model: 'Alstom New Pendolino ED250, 7 rijtuigen', cat: 'hst', built: 2014, family: 'iceT', cab: 'ice', sound: 'ice3',
  livery: { body: '#e9ecee', stripe: '#1d3a6e', window: '#141b24' }, formation: ['icete', ...rep('icetm', 5), 'iceteR'], carLen: { icete: 28.2, icetm: 26.2 }, seats: 402,
  phys: { massT: 400, powerKW: 5500, tractiveKN: 245, vmax: 200, davis: [3.9, 0.035, 0.0007] }, desc: 'Poolse hogesnelheidstrein (Warszawa–Kraków/Gdańsk, 200 km/h in dienst, 250 ontwerp). Vorm: ICE-T-familie, eigen livery en lengtes.',
  country: 'PL', volts: ['3kV', '15kV', '25kV'], protect: ['SHP', 'ETCS'], admit: ['PL', 'CZ'] }),
 mk('flirt', { id: 'pkp_ed160', name: 'PKP Intercity ED160 (FLIRT)', model: 'Stadler FLIRT ED160, 8 rijtuigen', cat: 'ic', built: 2015, family: 'flirt',
  livery: { body: '#e9ecee', stripe: '#1d3a6e', window: '#141b24', front: '#1d3a6e' }, formation: ['flre', ...rep('flrm', 6), 'flreR'], carLen: { flre: 31.2, flrm: 25 }, seats: 352,
  phys: { massT: 330, powerKW: 4000, tractiveKN: 220, vmax: 160 }, desc: 'Intercity-treinstel van PKP IC. Vorm: FLIRT-familie (dezelfde fabrikantfamilie), eigen livery en lengtes.',
  country: 'PL', volts: ['3kV'], protect: ['SHP', 'ETCS'], admit: ['PL'] }),
 mk('obb_railjet', { id: 'cd_railjet', name: 'ČD Railjet (380 + rijtuigen)', model: 'Škoda 109E (ČD 380) + 7 Railjet-rijtuigen', cat: 'hst', built: 2014, loco: 'taurus',
  livery: { body: '#1d3a6e', stripe: '#3a8fd6', window: '#141b24', loco: '#1d3a6e', locoAccent: '#e9ecee' }, carLen: { taurus: 20.9 },
  phys: { massT: 440, powerKW: 6400, tractiveKN: 274, vmax: 200 }, desc: 'ČD Railjet Praha–Brno–Wien–Graz met een Škoda 109E. Vorm: Taurus-loc + Railjet-rijtuigen (generiek), eigen livery.',
  country: 'CZ', volts: ['3kV', '25kV', '15kV'], protect: ['LS', 'PZB', 'ETCS'], admit: ['CZ', 'AT', 'SK'] }),
 mk('talent2', { id: 'cd_regiopanter', name: 'ČD RegioPanter (640)', model: 'Škoda 7Ev, 3 rijtuigen', cat: 'regional', built: 2013, family: 'talent2', cab: 'emu', sound: 'emu',
  livery: { body: '#f2f2f2', stripe: '#1d3a6e', window: '#141b24', front: '#3a8fd6' }, formation: ['tl2e', 'tl2m', 'tl2eR'], carLen: { tl2e: 27.5, tl2m: 24.3 }, seats: 218,
  phys: { massT: 150, powerKW: 2040, tractiveKN: 160, vmax: 160 }, desc: 'Regionaal treinstel van ČD. Vorm: generiek regionaal treinstel (Talent-2-familie), eigen livery en lengtes.',
  country: 'CZ', volts: ['3kV', '25kV'], protect: ['LS'], admit: ['CZ'] }),
 mk('flirt', { id: 'mav_flirt', name: 'MÁV FLIRT (5341)', model: 'Stadler FLIRT MÁV 5341, 4 rijtuigen', cat: 'regional', built: 2007, family: 'flirt',
  livery: { body: '#1d4f9c', stripe: '#f4c300', window: '#141b24', front: '#f4c300' }, formation: ['flre', 'flrm', 'flrm', 'flreR'], seats: 200,
  phys: { massT: 132, powerKW: 2600, tractiveKN: 200, vmax: 160 }, desc: 'Regionaal treinstel van MÁV-START. Vorm: FLIRT-familie (dezelfde fabrikantfamilie), eigen livery.',
  country: 'HU', volts: ['25kV'], protect: ['EVM'], admit: ['HU', 'AT'] }),
 mk('ice4', { id: 'gwr_800', name: 'GWR Intercity Express Train (Class 800)', model: 'Hitachi AT300 Class 800/3, 9 rijtuigen (bimodus; hier elektrisch)', cat: 'hst', built: 2017, family: 'coradia', cab: 'emu', sound: 'emu', lzb: false,
  livery: { body: '#0b4d3b', stripe: '#c9a227', window: '#1a1f27', front: '#f4c300' }, formation: ['core', ...rep('corm', 7), 'coreR'], carLen: { core: 26, coreR: 26, corm: 26 }, seats: 647,
  phys: { massT: 438, powerKW: 5600, tractiveKN: 260, vmax: 200, davis: [4.2, 0.035, 0.0007] }, desc: 'Hitachi-treinstel van GWR op de Great Western Main Line (Paddington–Bristol–Cardiff). Vorm: generiek treinstel (Coradia-familie), eigen livery.',
  country: 'GB', volts: ['25kV'], protect: ['AWS', 'TPWS', 'ETCS'], admit: ['GB'] }),
 mk('obb_railjet', { id: 'pkp_eu44', name: 'PKP IC EU44 Husarz + rijtuigen', model: 'Siemens ES64U4 (EU44) + 6 IC-rijtuigen', cat: 'ic', built: 2008, loco: 'taurus',
  livery: { body: '#1d3a6e', stripe: '#e9ecee', window: '#141b24', loco: '#1d3a6e', locoAccent: '#e9ecee' }, formation: ['taurus', 'ec_a', 'ec_b', 'ec_bistro', 'ec_b', 'ec_b', 'ec_b'],
  phys: { massT: 410, powerKW: 6400, tractiveKN: 300, vmax: 200 }, desc: 'Meersysteemlocomotief (Taurus-familie) van PKP Intercity met getrokken rijtuigen, ook naar Berlijn. Vorm: Taurus + EC-rijtuigen (generiek), eigen livery.',
  country: 'PL', volts: ['3kV', '15kV', '25kV'], protect: ['SHP', 'PZB', 'LZB', 'ETCS'], admit: ['PL', 'DE', 'AT', 'CZ'] }),
];
for (const t of N) { const i = D.trains.findIndex(x => x.id === t.id); if (i >= 0) D.trains[i] = t; else D.trains.push(t); }
// ÖBB Railjets rijden echt Wien–Budapest; de Vectron (BR 193) is ook in IT/PL/CZ/HU/SE toegelaten
const rj = get('obb_railjet'); rj.admit = [...new Set([...rj.admit, 'HU', 'CZ'])]; rj.protect = [...new Set([...rj.protect, 'EVM', 'LS'])];
const ec = get('ec'); ec.volts = [...new Set([...ec.volts, '3kV'])]; ec.admit = [...new Set([...ec.admit, 'CZ', 'IT'])]; ec.protect = [...new Set([...ec.protect, 'LS', 'SCMT'])]; // Vectron-MS: EC Hamburg/Berlin–Praha // + IT/SCMT: EC München–Verona over de Brenner
const tpos = get('tgv_pos'); tpos.admit = [...new Set([...(tpos.admit || []), 'CH'])]; tpos.protect = [...new Set([...tpos.protect, 'ZUB'])]; // TGV Lyria (POS) Paris–Basel/Zürich: Zwitserse ZUB/Signum aan boord
const tg = get('tgv_duplex'); tg.admit = [...new Set([...tg.admit, 'ES'])]; // Euroduplex Paris/Perpignan–Barcelona (LFP, ETCS)
const v = get('br193'); v.admit = [...new Set([...v.admit, 'IT', 'PL', 'CZ', 'HU', 'SE'])]; v.protect = [...new Set([...v.protect, 'SCMT', 'SHP', 'LS', 'EVM', 'ATC'])];
fs.writeFileSync(P, JSON.stringify(D, null, 1)); console.log(D.trains.length, 'treinen;', N.map(t => t.id + ' ' + t.lengthM + 'm').join(', '));
