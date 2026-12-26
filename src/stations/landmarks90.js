// 9.0: tweede reeks individueel herbouwde stations (echte stations op het netwerk). Elk station krijgt zijn eigen combinatie van
// hoofdkenmerken die het publiek herkent: soort perronoverkapping (tongewelfhallen, doorlopend dak, golfdak, ruitvormig dak,
// membraan, luifels), stationsgebouw (baksteen/natuursteen/modern, lengte, hoogte, middenrisaliet, koepel, torens, uurwerk)
// en bijzondere elementen (kantoorbruggen over de sporen, passerelles, monumentale trappen). Hoogbouw naast stations komt uit de
// echte gebouwdata (Overture/OSM) en wordt hier bewust NIET nagebouwd, om dubbele of verkeerd geplaatste torens te vermijden.
// GELOOFWAARDIGE RECONSTRUCTIES van publiek bekende hoofdkenmerken, niet maatvast uit bouwtekeningen; geen logo's of merken.
// Het sporenplan komt uit de echte OSM-geometrie van de route (stations.js), niet uit dit bestand.
// Lokaal stelsel van StationView: x langs het spoor, z zijwaarts, y t.o.v. spoorstaaf.
import * as THREE from 'three';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { PH, extent, gridGeo, terminusSide } from './landmarks.js';
import { halls, canopies, building, pointedRoof, std, hallX } from './landmarks7.js';

// ---------- extra bouwstenen ----------
// doorlopend dak over alle sporen: flat | wave | diamond | barrel
function spanRoof(B, st, sv, o) {
  const { z0, z1 } = extent(st), zA = z0 - (o.over ?? 3), zB = z1 + (o.over ?? 3), [xa, xb] = hallX(st, sv, o.k ?? 0.7), L = xb - xa;
  const roofM = colorMat(o.color ?? 0xdfe2e4, 0.55, o.metal ?? 0.3), col = colorMat(o.colColor ?? o.color ?? 0xcfd3d6, 0.5, 0.5), glass = mat('glass'), y = PH + (o.h ?? 10);
  const NX = Math.max(8, Math.round(L / 4)), NZ = 8, rows = [];
  const hy = (x, z) => { const u = (x - xa) / L, v = (z - zA) / (zB - zA);
    if (o.shape === 'wave') return y + (o.amp ?? 2) * Math.sin(u * Math.PI * 2 * (o.waves ?? 3) + v * (o.skew ?? 0));
    if (o.shape === 'diamond') { const seg = o.seg ?? 24, f = ((x - xa) / seg) % 1, w = 1 - Math.abs(f * 2 - 1), pz = Math.abs(v * 2 - 1); return y + (o.amp ?? 3) * (w * (1 - pz)); }
    if (o.shape === 'barrel') return y + (o.amp ?? 6) * Math.sin(v * Math.PI);
    return y; };
  for (let j = 0; j <= NZ; j++) { const z = zA + (zB - zA) * j / NZ, r = []; for (let i = 0; i <= NX; i++) { const x = xa + L * i / NX; r.push([x, hy(x, z), z]); } rows.push(r); }
  const g0 = o.glass ?? 0.25, gj0 = Math.floor(NZ * (0.5 - g0 / 2)), gj1 = Math.ceil(NZ * (0.5 + g0 / 2));
  for (let j = 0; j < NZ; j++) { const pair = [rows[j], rows[j + 1]], m = j >= gj0 && j < gj1 && g0 > 0 ? glass : roofM; B.add(m, gridGeo(pair)); B.add(m, gridGeo([rows[j + 1], rows[j]])); }
  // dakrand en kolommen op elk perron
  for (const z of [zA, zB]) for (let i = 0; i < NX; i++) { const x = xa + L * i / NX, x2 = xa + L * (i + 1) / NX; B.beam(roofM, [x, hy(x, z), z], [x2, hy(x2, z), z], o.edge ?? 0.6); }
  const pitch = o.pitch ?? 18;
  for (const pl of st.platforms) { const zc = (pl.lat0 + pl.lat1) / 2; for (let x = xa + pitch / 2; x < xb; x += pitch) {
    if (o.tree) for (const sg of [-1, 1]) B.beam(col, [x, PH + (o.h ?? 10) * 0.45, zc], [x + sg * 3, hy(x + sg * 3, zc + sg * 2) - 0.2, zc + sg * 2], 0.25);
    B.beam(col, [x, PH, zc], [x, (o.tree ? PH + (o.h ?? 10) * 0.45 : hy(x, zc) - 0.2), zc], o.colR ?? 0.45); } }
  for (let x = xa + 10; x < xb; x += 20) for (const pl of st.platforms) B.box(emissiveMat(0xfff4dc, 1.3), x, PH + Math.min(o.h ?? 10, 6.5), (pl.lat0 + pl.lat1) / 2, 3.5, 0.06, 0.25);
}
// kantoorgebouwen die als brug over de sporen lopen (Berlin Hbf-type)
function bridges(B, st, sv, o) {
  const { z0, z1 } = extent(st), glass = mat('glass'), frame = colorMat(o.color ?? 0xd8dcdf, 0.45, 0.6);
  for (const a of o.at) { const x = a * st.platLen / 2, zc = (z0 + z1) / 2, W = (z1 - z0) + (o.extra ?? 40), y0 = PH + (o.y ?? 14), h = o.h ?? 30, w = o.w ?? 16;
    B.box(glass, x, y0 + h / 2, zc, w, h, W); for (let k = 0; k <= h; k += 3.6) B.box(frame, x, y0 + k, zc, w + 0.3, 0.35, W + 0.3);
    for (const sg of [-1, 1]) B.box(frame, x, (y0 + PH) / 2, zc + sg * (W / 2 - 4), w, y0 - PH, 6); }
}
// monumentale voortrap (Marseille Saint-Charles-type): treden naar beneden weg van het station
function stairs(B, st, sv, o) { const { z0, z1 } = extent(st), s = sv.side || 1, z = s > 0 ? z1 + (o.off ?? 40) : z0 - (o.off ?? 40), stone = colorMat(o.color ?? 0xd8d0bf, 0.85);
  for (let i = 0; i < (o.n ?? 12); i++) B.box(stone, 0, -0.7 - i * 0.35, z + s * i * 0.8, o.w ?? 40, 0.35, 0.8); }

// ---------- generieke samensteller ----------
function make(key, o) {
  return { canopy: 'hall', terminus: !!o.terminus, noBuilding: true, reach: o.reach ?? 110, lat: o.lat ?? 95, era: o.era, real: o.real,
    build: (sv) => std(sv, key, (B, st) => {
      const ts = terminusSide(st, sv.W.route);
      if (o.halls) halls(B, st, { ...o.halls, x: hallX(st, sv, o.halls.k ?? 0.6), screens: o.halls.screens ?? (o.terminus && ts ? [ts] : []) });
      if (o.span) spanRoof(B, st, sv, o.span);
      if (o.can) canopies(B, st, o.can);
      if (o.pointed) pointedRoof(B, st, sv, o.pointed);
      if (o.bld) building(B, sv, { terminus: o.terminus, ...o.bld });
      if (o.bridge) bridges(B, st, sv, o.bridge);
      if (o.stairs) stairs(B, st, sv, o.stairs);
    }) };
}
const SAND = 0xcbb48c, LIME = 0xddd3bd, RED_SAND = 0xa65a4a, GREY = 0xb9bcbf, WHITE = 0xeef0f1, SLATE = 0x3f474f, COPPER = 0x6f9c8a, IRON = 0x3a4246;

// ---------- stations (sleutel = station-id op het netwerk) ----------
const D = {
  // ===== Duitsland =====
  'berlin-hauptbahnhof': { real: 'gebogen glazen oost-westhal (ca. 320 m) en twee kantoorbruggen over de sporen', era: 2006,
    halls: { n: 1, k: 0.75, spring: 6, rise: 0.22, riseMax: 16, iron: 0xd9dde0, roof: 0x9aa4aa, glass: 0.95, bay: 6 }, bridge: { at: [-0.18, 0.18], y: 14, h: 32, w: 18 }, bld: { len: 90, dep: 40, h: 12, wall: 0xc8ccd0, trim: 0x9aa1a6, flat: true, winPitch: 3 } },
  'hamburg-hauptbahnhof': { real: 'één grote stalen hal (ca. 140 m breed) met glazen kopgevels en twee uurwerktorens', era: 1906,
    halls: { n: 1, k: 0.6, spring: 10, rise: 0.25, riseMax: 37, iron: 0x41504d, roof: 0x5d686b, glass: 0.5, bay: 10, screens: [1, -1] }, bld: { len: 140, dep: 22, h: 14, wall: 0x9c8f78, trim: 0xd8cfbd, roofC: SLATE, towers: [{ at: -0.95, h: 36, w: 9, clock: true, spire: 6 }, { at: 0.95, h: 36, w: 9, clock: true, spire: 6 }] } },
  'koln-hauptbahnhof': { real: 'gebogen perronhal met hoge middenboog, vlakke glazen ontvangsthal uit 1957', era: 1894,
    halls: { n: 3, k: 0.6, spring: 9, rise: 0.36, riseMax: 24, iron: 0x3c4446, roof: 0x5a6266, glass: 0.6, bay: 9 }, bld: { len: 120, dep: 28, h: 14, wall: GREY, trim: 0x8e9398, flat: true, winPitch: 2.6 } },
  'munchen-hauptbahnhof': { terminus: true, real: 'kopstation met vlakke stalen hal over alle sporen en modern ontvangstgebouw', era: 1960,
    span: { k: 0.55, h: 16, shape: 'flat', color: 0x7b8288, glass: 0.4, pitch: 22 }, bld: { len: 200, dep: 30, h: 18, wall: 0xc3c6c8, trim: 0x8a9096, flat: true, winPitch: 2.4 } },
  'stuttgart-hauptbahnhof': { terminus: true, real: 'Bonatz-gebouw in schelpkalk met 56 m hoge vierkante toren, vlakke perronluifels', era: 1928,
    can: { type: 'butterfly', len: 0.55, h: 4.6, color: 0x5c6468 }, bld: { len: 160, dep: 26, h: 20, wall: 0xc9bfa8, trim: 0xd9d0bd, flatRoof: true, flat: false, roof: 'pitched', roofH: 1.5, centre: { w: 30, h: 28, arch: 10, roofH: 1 }, towers: [{ at: 0.82, h: 56, w: 18, clock: false }] } },
  'leipzig-hauptbahnhof': { terminus: true, real: 'kopstation met zes stalen tongewelfhallen en een 298 m lange natuurstenen gevel met twee ingangshallen', era: 1915,
    halls: { n: 6, k: 0.55, spring: 9, rise: 0.34, riseMax: 18, iron: 0x3e4a48, roof: 0x5b6468, glass: 0.55, bay: 9 }, bld: { len: 298, dep: 26, h: 22, wall: 0xc3b79e, trim: 0xd8cfbb, roofC: SLATE, roofH: 6, towers: [{ at: -0.45, h: 30, w: 34 }, { at: 0.45, h: 30, w: 34 }] } },
  'hannover-hauptbahnhof': { real: 'neorenaissance-gebouw in baksteen met grote boogingang, vlakke perronoverkappingen', era: 1879,
    can: { type: 'flat', len: 0.7, h: 5, color: 0x6b7378, glassStrip: true, pitch: 12 }, bld: { brick: true, len: 160, dep: 24, h: 16, trim: 0xe4d7bd, roofC: SLATE, centre: { w: 34, h: 26, arch: 9, roofH: 9 }, towers: [{ at: -0.8, h: 22, w: 10, spire: 5 }, { at: 0.8, h: 22, w: 10, spire: 5 }] } },
  'nurnberg-hauptbahnhof': { real: 'neobarok zandstenen gebouw met koepelhal, perronhallen per perron', era: 1906,
    can: { type: 'arch', len: 0.7, h: 5.2, color: 0x4a5355, pitch: 9 }, bld: { len: 180, dep: 24, h: 16, wall: 0xc29a74, trim: 0xd9c3a3, roofC: SLATE, centre: { w: 32, h: 24, dome: 13, arch: 8 }, towers: [{ at: -0.9, h: 22, w: 10, spire: 7 }, { at: 0.9, h: 22, w: 10, spire: 7 }] } },
  'dresden-hbf': { real: 'drie stalen hallen met lichtdoorlatend wit membraandak (renovatie Foster), middelste hal het hoogst', era: 1898,
    halls: { n: 3, k: 0.6, spring: 9, rise: 0.4, riseMax: 30, iron: 0x5a6466, roof: 0xf3f1ea, glass: 0.15, bay: 10 }, bld: { len: 140, dep: 26, h: 18, wall: 0xb9a786, trim: 0xd6c9ad, roofC: SLATE, centre: { w: 36, h: 28, dome: 14, arch: 9 } } },
  'erfurt-hauptbahnhof': { real: 'nieuwe glazen tongewelfhal over het verhoogde ICE-knooppunt', era: 2008,
    halls: { n: 1, k: 0.55, spring: 7, rise: 0.28, riseMax: 18, iron: 0xd8dcdf, roof: 0x9aa4aa, glass: 0.9, bay: 7 }, bld: { len: 120, dep: 22, h: 14, wall: 0xc7b597, trim: 0xd8cbb0, roofC: SLATE } },
  'kassel-wilhelmshohe': { real: 'ICE-station uit 1991 met lang vlak overkappingsdak op stalen boomkolommen', era: 1991,
    span: { k: 0.8, h: 11, shape: 'flat', color: 0xd9dde0, glass: 0.3, tree: true, pitch: 20 }, bld: { len: 120, dep: 22, h: 10, wall: 0xc6cacc, trim: 0x9aa1a6, flat: true, winPitch: 3 } },
  'dortmund-hbf': { real: 'naoorlogs ontvangstgebouw met glasbouwstenengevel, vlakke perronluifels', era: 1952,
    can: { type: 'flat', len: 0.75, h: 4.8, color: 0x5d6368, pitch: 12 }, bld: { len: 150, dep: 24, h: 14, wall: 0xd8dcdc, trim: 0x9aa0a4, flat: true, winPitch: 1.8 } },
  'essen-hauptbahnhof': { real: 'modern ontvangstgebouw en lange vlakke perronoverkapping', era: 2010,
    can: { type: 'flat', len: 0.75, h: 5, color: 0x6a7176, glassStrip: true, pitch: 14 }, bld: { len: 140, dep: 26, h: 16, wall: 0xb5babe, trim: 0x8a9096, flat: true, winPitch: 2.6 } },
  'duisburg-hauptbahnhof': { real: 'nieuw golvend dak over alle perrons (2020-2024)', era: 2024,
    span: { k: 0.75, h: 9, shape: 'wave', amp: 2.2, waves: 4, skew: 2.4, color: 0xe7e9ea, glass: 0.2, pitch: 16 }, bld: { len: 110, dep: 22, h: 14, wall: 0xc1c5c8, trim: 0x8e9398, flat: true, winPitch: 3 } },
  'dusseldorf-hauptbahnhof': { real: 'modern stationsgebouw met klokketoren, vlakke perronluifels', era: 1985,
    can: { type: 'flat', len: 0.75, h: 4.8, color: 0x5f666c, glassStrip: true, pitch: 12 }, bld: { len: 170, dep: 30, h: 16, wall: 0xc2c4c4, trim: 0x8a8f94, flat: true, winPitch: 2.8, towers: [{ at: 0.7, h: 42, w: 8, clock: true }] } },
  'bochum-hauptbahnhof': { real: 'naoorlogs gebouw met hoog schuin opstekend "Schmetterlingsdach"', era: 1957,
    can: { type: 'butterfly', len: 0.7, h: 4.6, color: 0x5a6266 }, pointed: { h: 22, hw: 36, color: 0x9aa1a6 }, bld: { len: 80, dep: 20, h: 9, wall: 0xd4d6d6, trim: 0x9aa0a4, flat: true, winPitch: 2.4 } },
  'mulheim-ruhr-hauptbahnhof': { real: 'verhoogd station met modern glazen ontvangstgebouw', era: 1974, can: { type: 'flat', len: 0.7, h: 4.6, color: 0x6b7276, pitch: 12 }, bld: { len: 90, dep: 22, h: 12, wall: 0xb8bcc0, flat: true, winPitch: 3 } },
  'bremen-hauptbahnhof': { real: 'neorenaissance-gebouw met groot boogvenster en één stalen perronhal', era: 1889,
    halls: { n: 1, k: 0.55, spring: 9, rise: 0.33, riseMax: 22, iron: 0x41484a, roof: 0x5a6266, glass: 0.55, bay: 9 }, bld: { brick: true, len: 150, dep: 22, h: 16, trim: 0xe0d4bb, roofC: SLATE, centre: { w: 30, h: 26, arch: 10, roofH: 6 }, towers: [{ at: -0.65, h: 26, w: 8, spire: 6 }, { at: 0.65, h: 26, w: 8, spire: 6 }] } },
  'osnabruck-hauptbahnhof': { real: 'torenstation (twee lijnen kruisen), bakstenen gebouw met luifels', era: 1895,
    can: { type: 'umbrella', len: 0.65, h: 4.4, color: 0x5c6466, pitch: 11 }, bld: { brick: true, len: 110, dep: 20, h: 13, trim: 0xe2d4b7, roofC: SLATE, centre: { w: 22, h: 18, arch: 6, roofH: 8 } } },
  'bielefeld-hauptbahnhof': { real: 'neoklassiek gebouw met uurwerktoren, perronluifels', era: 1910,
    can: { type: 'butterfly', len: 0.65, h: 4.4, color: 0x59615e }, bld: { len: 120, dep: 20, h: 13, wall: 0xd5c7a8, trim: 0xe6dcc6, roofC: SLATE, towers: [{ at: 0.6, h: 38, w: 8, clock: true, spire: 8 }] } },
  'hamm-westf-hbf': { real: 'wilhelminisch gebouw met middenrisaliet, lange luifels in het grote knooppunt', era: 1920,
    can: { type: 'flat', len: 0.65, h: 4.4, color: 0x5d6466, pitch: 12 }, bld: { brick: true, len: 120, dep: 20, h: 12, trim: 0xd6c8ac, roofC: SLATE, centre: { w: 24, h: 18, arch: 6, roofH: 8 } } },
  'karlsruhe-hauptbahnhof': { real: 'jugendstilgebouw (1913) in rode zandsteen met klokketoren, drie perronhallen', era: 1913,
    halls: { n: 3, k: 0.55, spring: 8, rise: 0.36, riseMax: 16, iron: 0x3f4a48, roof: 0x5b6468, glass: 0.5, bay: 9 }, bld: { len: 170, dep: 24, h: 16, wall: RED_SAND, trim: 0xc9a08e, roofC: SLATE, centre: { w: 34, h: 26, arch: 11, roofH: 9 }, towers: [{ at: 0.55, h: 44, w: 9, clock: true, spire: 9 }] } },
  'mannheim-hauptbahnhof': { real: 'historisch gebouw met middenrisaliet en moderne perronoverkappingen', era: 1876,
    can: { type: 'flat', len: 0.75, h: 4.9, color: 0x6b7378, glassStrip: true, pitch: 12 }, bld: { len: 150, dep: 22, h: 14, wall: 0xc8b796, trim: 0xe0d4ba, roofC: SLATE, centre: { w: 30, h: 22, arch: 8, roofH: 8 } } },
  'augsburg-hauptbahnhof': { real: 'een van de oudste grote stationsgebouwen in gebruik (1846), classicistisch, luifels', era: 1846,
    can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5c6466, pitch: 11 }, bld: { len: 140, dep: 18, h: 13, wall: 0xe4d6b8, trim: 0xf0e8d6, roofC: 0x6a4a3a, roof: 'pitched', roofH: 6, centre: { w: 30, h: 18, arch: 7, roof: 'pitched', roofH: 7 } } },
  'regensburg-hauptbahnhof': { real: 'neorenaissance-gebouw met middenpaviljoen, perronluifels', era: 1892,
    can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5a6262 }, bld: { len: 130, dep: 20, h: 14, wall: 0xd4c19b, trim: 0xe8dcc0, roofC: SLATE, centre: { w: 28, h: 22, arch: 8, roofH: 9 } } },
  'ulm-hauptbahnhof': { real: 'modern ontvangstgebouw na de oorlog, vlakke luifels', era: 1957,
    can: { type: 'flat', len: 0.65, h: 4.5, color: 0x62696e, pitch: 12 }, bld: { len: 110, dep: 22, h: 11, wall: 0xcfd1d0, trim: 0x9ca1a5, flat: true, winPitch: 3 } },
  'magdeburg-hauptbahnhof': { real: 'lang neoromaans gebouw in baksteen met torens, perronluifels', era: 1893,
    can: { type: 'butterfly', len: 0.65, h: 4.4, color: 0x5a6060 }, bld: { brick: true, len: 220, dep: 22, h: 15, trim: 0xdcc9a6, roofC: SLATE, centre: { w: 30, h: 22, arch: 9, roofH: 9 }, towers: [{ at: -0.35, h: 30, w: 9, spire: 8 }, { at: 0.35, h: 30, w: 9, spire: 8 }] } },
  'halle-saale-hauptbahnhof': { real: 'neorenaissance-gebouw met ijzeren perronhal', era: 1890,
    halls: { n: 2, k: 0.5, spring: 8, rise: 0.32, riseMax: 14, iron: 0x42494a, roof: 0x5b6468, glass: 0.5, bay: 9 }, bld: { len: 140, dep: 22, h: 15, wall: 0xc8b48e, trim: 0xe0d2b4, roofC: SLATE, centre: { w: 30, h: 22, arch: 8, roofH: 8 } } },
  'lubeck-hauptbahnhof': { real: 'neorenaissance-gebouw met middentoren en stalen perronhal', era: 1908,
    halls: { n: 2, k: 0.5, spring: 8, rise: 0.3, riseMax: 14, iron: 0x3e4a48, roof: 0x5a6266, glass: 0.45, bay: 9 }, bld: { len: 120, dep: 20, h: 14, wall: 0xd0c3a8, trim: 0xe4dac4, roofC: COPPER, centre: { w: 26, h: 20, arch: 8, roofH: 8 }, towers: [{ at: 0, h: 40, w: 8, clock: true, spire: 10, spireC: COPPER }] } },
  'kiel-hauptbahnhof': { terminus: true, real: 'kopstation met stalen hal en bakstenen gebouw met toren', era: 1899,
    halls: { n: 2, k: 0.55, spring: 8, rise: 0.32, riseMax: 15, iron: 0x3e4a48, roof: 0x5a6266, glass: 0.5, bay: 9 }, bld: { brick: true, len: 90, dep: 20, h: 13, trim: 0xdcc9a6, roofC: SLATE, towers: [{ at: 0.7, h: 34, w: 8, clock: true, spire: 8 }] } },
  'rostock-hauptbahnhof': { real: 'gerenoveerd gebouw met glazen perronoverkapping op het station', era: 2003,
    can: { type: 'arch', len: 0.65, h: 4.6, color: 0xe2e5e7, pitch: 10 }, bld: { len: 110, dep: 22, h: 12, wall: 0xd6cdb9, trim: 0xe8e1d0, roofC: SLATE } },
  'braunschweig-hauptbahnhof': { real: 'naoorlogs modern gebouw (1960) met vlak dak', era: 1960,
    can: { type: 'flat', len: 0.65, h: 4.5, color: 0x5f666b, pitch: 12 }, bld: { len: 180, dep: 24, h: 12, wall: 0xd1d3d2, trim: 0x9ca2a6, flat: true, winPitch: 2.6 } },
  'potsdam-hauptbahnhof': { real: 'modern stationscomplex met winkelcentrum, glazen overkappingen', era: 1999,
    can: { type: 'arch', len: 0.6, h: 4.8, color: 0xd6dadd, pitch: 10 }, bld: { len: 160, dep: 30, h: 14, wall: 0xc9ccce, flat: true, winPitch: 2.4 } },
  'mainz-hauptbahnhof': { real: 'neobarok gebouw in rode zandsteen met uurwerktoren', era: 1884,
    can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 130, dep: 22, h: 15, wall: RED_SAND, trim: 0xd0a898, roofC: SLATE, centre: { w: 28, h: 24, arch: 9, roofH: 9 }, towers: [{ at: 0.35, h: 34, w: 7, clock: true, spire: 7 }] } },
  'koblenz-hbf': { real: 'neobarok zandstenen gebouw (1902) met mansardedaken', era: 1902,
    can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5b6261 }, bld: { len: 130, dep: 22, h: 15, wall: 0xcfc0a0, trim: 0xe6dcc6, roofC: SLATE, centre: { w: 30, h: 22, arch: 9, roofH: 10 } } },
  'saarbrucken-hauptbahnhof': { real: 'gerenoveerd station met modern glazen gebouw', era: 2011,
    can: { type: 'flat', len: 0.65, h: 4.6, color: 0x5f666b, glassStrip: true, pitch: 12 }, bld: { len: 120, dep: 26, h: 13, wall: 0xc8ccce, flat: true, winPitch: 2.2 } },
  'freiburg-breisgau-hauptbahnhof': { real: 'modern stationsgebouw met hoogbouw (hoteltoren) ernaast', era: 2001,
    can: { type: 'flat', len: 0.65, h: 4.6, color: 0x62696e, pitch: 12 }, bld: { len: 110, dep: 22, h: 12, wall: 0xcfd2d4, flat: true, winPitch: 2.8 } },
  'wurzburg-hauptbahnhof': { real: 'naoorlogs gebouw (1960) in lichte steen, perronluifels', era: 1960,
    can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5a6262 }, bld: { len: 150, dep: 20, h: 12, wall: 0xdcd4c2, trim: 0xb8b0a0, flat: true, winPitch: 3.2 } },
  'fulda': { real: 'neobarok station (1906) met middenpaviljoen', era: 1906,
    can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 110, dep: 20, h: 13, wall: 0xc9a98b, trim: 0xe2cfb8, roofC: SLATE, centre: { w: 24, h: 20, arch: 7, roofH: 9 } } },
  'darmstadt-hbf': { real: 'jugendstilgebouw (1912) met hoge klokketoren en ontvangsthal met grote boog', era: 1912,
    halls: { n: 3, k: 0.45, spring: 7, rise: 0.36, riseMax: 12, iron: 0x404a48, roof: 0x5a6266, glass: 0.45, bay: 9 }, bld: { len: 140, dep: 22, h: 15, wall: 0xd8c9ae, trim: 0xece2cf, roofC: 0x7a4c3a, centre: { w: 30, h: 24, arch: 11, roof: 'pitched', roofH: 10 }, towers: [{ at: 0.75, h: 46, w: 8, clock: true, spire: 9 }] } },
  'hanau-hbf': { real: 'naoorlogs gebouw met vlakke luifels', era: 1960, can: { type: 'flat', len: 0.65, h: 4.4, color: 0x5f666b, pitch: 12 }, bld: { len: 110, dep: 20, h: 11, wall: 0xd2d3d0, flat: true, winPitch: 3 } },
  'aschaffenburg-hbf': { real: 'nieuw stationsgebouw (2011) met golvende luifels', era: 2011, can: { type: 'wave', len: 0.6, h: 4.8, color: 0x8e969c, pitch: 14 }, bld: { len: 100, dep: 22, h: 11, wall: 0xc9ccce, flat: true, winPitch: 2.6 } },
  'passau-hbf': { real: 'naoorlogs gebouw met hoge kap, Donau-grensstation', era: 1960, can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5a6262 }, bld: { len: 110, dep: 20, h: 12, wall: 0xe4dccb, trim: 0xbcb3a2, roofC: 0x7a4c3a, roof: 'pitched', roofH: 7 } },
  'ingolstadt-hbf': { real: 'gerenoveerd laag gebouw met vlakke luifels', era: 1957, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5f666b, pitch: 12 }, bld: { len: 120, dep: 20, h: 10, wall: 0xd7d6cf, flat: true, winPitch: 3 } },
  'garmisch-partenkirchen': { real: 'Beiers stationsgebouw met schilderingen, hoog zadeldak, bergstation', era: 1912,
    can: { type: 'butterfly', len: 0.5, h: 4.2, color: 0x6a5240 }, bld: { len: 90, dep: 18, h: 10, wall: 0xf0eadb, trim: 0xb08a5a, roofC: 0x5a3e2e, roof: 'pitched', roofH: 8, towers: [{ at: 0.55, h: 22, w: 6, clock: true, spire: 6 }] } },
  'trier-hbf': { real: 'gebouw met middenrisaliet in rode zandsteen', era: 1878, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 100, dep: 20, h: 13, wall: RED_SAND, trim: 0xceaa96, roofC: SLATE, centre: { w: 22, h: 18, arch: 7, roofH: 8 } } },
  'siegburg-bonn': { real: 'ICE-station (2004) met moderne glazen hal over de sporen', era: 2004, span: { k: 0.55, h: 9, shape: 'barrel', amp: 3, color: 0xdadee0, glass: 0.6, pitch: 16 }, bld: { len: 80, dep: 20, h: 10, wall: 0xc6cacc, flat: true, winPitch: 2.4 } },
  'wolfsburg-hauptbahnhof': { real: 'modern station tegenover de autofabriek, vlakke glazen overkapping', era: 1999, can: { type: 'flat', len: 0.7, h: 5, color: 0xd5d9dc, glassStrip: true, pitch: 12 }, bld: { len: 100, dep: 22, h: 10, wall: 0xc8ccce, flat: true, winPitch: 2.4 } },

  // ===== België / Nederland / Luxemburg =====
  'antwerpen-berchem': { real: 'nieuwe overkapping over alle sporen bij de HSL-vertakking', era: 2006, span: { k: 0.6, h: 8, shape: 'flat', color: 0xd3d6d8, glass: 0.35, pitch: 14 }, bld: { brick: true, len: 70, dep: 18, h: 10, trim: 0xe0d4ba, roofC: SLATE } },
  'brussel-centraal': { real: 'modernistisch station van Victor Horta (1952) in lichte natuursteen, ondergronds', era: 1952,
    bld: { len: 130, dep: 30, h: 16, wall: 0xd4cbb6, trim: 0xc0b59c, flat: true, winPitch: 2.2, towers: [{ at: 0.85, h: 30, w: 10 }] }, span: { k: 0.9, h: 6.5, shape: 'flat', color: 0x8c8f8f, glass: 0, pitch: 10 } },
  'brussel-noord': { real: 'station onder de kantoortorens van de Noordwijk', era: 1956, can: { type: 'flat', len: 0.8, h: 5.4, color: 0x5e656c, pitch: 14 }, bld: { len: 120, dep: 28, h: 12, wall: 0xb9bcbf, flat: true, winPitch: 3 } },
  'charleroi-central': { real: 'gerenoveerd stationsgebouw met lange luifels', era: 1874, can: { type: 'flat', len: 0.7, h: 4.6, color: 0x5d6468, pitch: 12 }, bld: { len: 110, dep: 22, h: 14, wall: 0xd3c6ac, trim: 0xe7dfcf, roofC: SLATE, centre: { w: 24, h: 18, arch: 7, roofH: 6 } } },
  'kortrijk': { real: 'bakstenen stationsgebouw (1957) met klokketoren', era: 1957, can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5b6266 }, bld: { brick: true, len: 110, dep: 20, h: 12, trim: 0xe2d6bc, flat: true, winPitch: 3, towers: [{ at: 0.65, h: 34, w: 7, clock: true }] } },
  'verviers-central': { real: 'neogotisch-eclectisch gebouw met hoge torens', era: 1930, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 100, dep: 20, h: 14, wall: 0xc9b79b, trim: 0xe1d4ba, roofC: SLATE, roof: 'pitched', roofH: 9, towers: [{ at: -0.7, h: 30, w: 7, spire: 10 }, { at: 0.2, h: 36, w: 8, clock: true, spire: 12 }] } },
  'utrecht-centraal': { real: 'golvend wit dak over alle perrons (2016)', era: 2016, span: { k: 0.7, h: 10, shape: 'wave', amp: 2.6, waves: 3, color: 0xf2f3f2, glass: 0.25, pitch: 18 }, bld: { len: 160, dep: 34, h: 14, wall: 0xd8dadb, flat: true, winPitch: 2.4 } },
  'leiden-centraal': { real: 'glazen overkapping met groot schuin dak (1996, vernieuwd 2018)', era: 1996, span: { k: 0.6, h: 9, shape: 'flat', color: 0xc8ccce, glass: 0.55, pitch: 14 }, pointed: { h: 20, hw: 30, color: 0xb6bcc0 }, bld: { len: 80, dep: 22, h: 10, wall: 0xc9cdcf, flat: true, winPitch: 2.4 } },
  'arnhem-centraal': { real: 'gedraaide betonnen transferhal met golvend dak (UNStudio, 2015)', era: 2015, span: { k: 0.55, h: 9, shape: 'wave', amp: 3.5, waves: 1.5, skew: 3, color: 0xc4c6c4, glass: 0.15, pitch: 16 }, bld: { len: 90, dep: 40, h: 16, wall: 0xa9adae, flat: true, winPitch: 2 } },
  'schiphol-airport': { real: 'ondergronds station onder de luchthavenplaza: perrons onder een betonnen dek', era: 1981, span: { k: 0.95, h: 6, shape: 'flat', color: 0x8d9295, glass: 0, pitch: 12 }, bld: { len: 200, dep: 40, h: 12, wall: 0xb8c2c8, flat: true, winPitch: 2 } },
  'eindhoven-centraal': { real: 'modernistisch station (1956) in de vorm van een radio, met hoge seinpost-toren', era: 1956, can: { type: 'flat', len: 0.65, h: 4.6, color: 0x5f666b, pitch: 12 }, bld: { len: 140, dep: 18, h: 12, wall: 0xdcdcd4, trim: 0x8a8f94, flat: true, winPitch: 1.6, towers: [{ at: 0.92, h: 36, w: 8 }] } },
  'breda': { real: 'nieuw station (2016) met groot vlak dak dat ver over het plein uitkraagt', era: 2016, span: { k: 0.6, h: 11, shape: 'flat', color: 0x3d4248, glass: 0.2, over: 14, pitch: 18 }, bld: { len: 120, dep: 26, h: 12, wall: 0xc4c8ca, flat: true, winPitch: 2 } },
  'den-haag-hs': { real: 'bakstenen gebouw (1893) met ijzeren perronhal', era: 1893, halls: { n: 2, k: 0.5, spring: 7, rise: 0.3, riseMax: 12, iron: 0x3e4644, roof: 0x5a6266, glass: 0.5, bay: 8 }, bld: { brick: true, len: 110, dep: 20, h: 13, trim: 0xe6dcc2, roofC: SLATE, centre: { w: 24, h: 18, arch: 7, roofH: 7 } } },
  'amersfoort-centraal': { real: 'modern stationsgebouw en lange perronoverkappingen', era: 1996, can: { type: 'butterfly', len: 0.7, h: 4.6, color: 0x5c6468 }, bld: { len: 110, dep: 22, h: 11, wall: 0xc9ccce, flat: true, winPitch: 2.6 } },
  'zwolle': { real: 'neorenaissance-gebouw (1868) en nieuwe glazen overkapping', era: 1868, can: { type: 'arch', len: 0.65, h: 4.8, color: 0xd9dcde, pitch: 9 }, bld: { brick: true, len: 130, dep: 20, h: 13, trim: 0xe8dcc2, roofC: SLATE, centre: { w: 26, h: 18, arch: 7, roofH: 9 } } },
  'amsterdam-sloterdijk': { real: 'kruisingsstation op twee niveaus met glazen hal', era: 1986, span: { k: 0.5, h: 12, shape: 'barrel', amp: 4, color: 0xcfd3d6, glass: 0.6, pitch: 16 }, bld: { len: 90, dep: 26, h: 12, wall: 0xc4c9cc, flat: true, winPitch: 2.4 } },

  // ===== Zwitserland / Oostenrijk =====
  'zurich-hauptbahnhof': { terminus: true, real: 'kopstation met neorenaissance-gebouw (1871) en grote vlakke perronoverkapping', era: 1871,
    span: { k: 0.55, h: 12, shape: 'flat', color: 0x6c7378, glass: 0.4, pitch: 16 }, bld: { len: 170, dep: 30, h: 20, wall: 0xc8bfa8, trim: 0xe4dccb, roofC: SLATE, centre: { w: 40, h: 30, arch: 12, roofH: 6 } } },
  'basel-sbb': { real: 'neobarok gebouw (1907) en ijzeren perronhal; passerelle over de sporen', era: 1907,
    halls: { n: 2, k: 0.5, spring: 8, rise: 0.33, riseMax: 15, iron: 0x3f4846, roof: 0x5a6266, glass: 0.5, bay: 9 }, bridge: { at: [0.2], y: 7, h: 8, w: 30, extra: 30, color: 0xb8bfc4 }, bld: { len: 200, dep: 22, h: 16, wall: 0xcfc0a2, trim: 0xe6dcc8, roofC: SLATE, centre: { w: 40, h: 26, arch: 12, roofH: 8 }, towers: [{ at: -0.9, h: 24, w: 10, clock: true, spire: 6 }] } },
  'bern': { real: 'glazen baldakijn boven de ingang en lange vlakke perronoverkapping', era: 2008, span: { k: 0.6, h: 8, shape: 'flat', color: 0x7a8288, glass: 0.3, pitch: 14 }, bld: { len: 180, dep: 30, h: 16, wall: 0xc5c3bd, trim: 0x9a9b9a, flat: true, winPitch: 2.4 } },
  'lausanne': { real: 'stationsgebouw (1916) met middenpaviljoen en uurwerk, op een helling', era: 1916, can: { type: 'butterfly', len: 0.65, h: 4.5, color: 0x5c6466 }, bld: { len: 140, dep: 20, h: 14, wall: 0xd9cfbb, trim: 0xebe4d6, roofC: SLATE, centre: { w: 30, h: 22, arch: 9, clock: true, roofH: 7 } } },
  'geneve': { real: 'Cornavin: monumentaal natuurstenen gebouw (1931) met vlak dak', era: 1931, can: { type: 'flat', len: 0.7, h: 4.8, color: 0x5d6468, pitch: 12 }, bld: { len: 200, dep: 24, h: 18, wall: 0xd8d0bf, trim: 0xc8bea9, flat: true, winPitch: 3.2, centre: { w: 40, h: 22, arch: 10, roofH: 2 } } },
  'chur': { real: 'busterminal op het dak en grote glazen boog over het stationsplein', era: 2008, span: { k: 0.5, h: 10, shape: 'barrel', amp: 6, color: 0xd6dadd, glass: 0.8, pitch: 14 }, bld: { len: 110, dep: 22, h: 12, wall: 0xd1d1cd, flat: true, winPitch: 3 } },
  'brig': { real: 'stationsgebouw met hoog zadeldak, Simplon- en MGB-knooppunt', era: 1910, can: { type: 'butterfly', len: 0.55, h: 4.4, color: 0x5a6262 }, bld: { len: 90, dep: 18, h: 12, wall: 0xe8e0cc, trim: 0xc9bc9f, roofC: 0x4a4a4a, roof: 'pitched', roofH: 8 } },
  'st-moritz': { real: 'klein bergstation aan het meer met rhätische luifels', era: 1904, can: { type: 'butterfly', len: 0.5, h: 4, color: 0x6a5240 }, bld: { len: 60, dep: 14, h: 9, wall: 0xe9e3d3, trim: 0xb59c78, roofC: 0x4a4a4a, roof: 'pitched', roofH: 6 } },
  'basel-badischer-bahnhof': { real: 'jugendstilgebouw (1913) met hoge klokketoren', era: 1913, can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 160, dep: 22, h: 14, wall: 0xc9b89a, trim: 0xe2d6bf, roofC: 0x7a4c3a, roof: 'pitched', roofH: 8, towers: [{ at: 0.82, h: 46, w: 8, clock: true, spire: 9 }] } },
  'fribourg-freiburg': { real: 'stationsgebouw met hoge kap', era: 1873, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 100, dep: 18, h: 12, wall: 0xdcd2bd, trim: 0xece5d6, roofC: SLATE, centre: { w: 22, h: 16, arch: 6, roofH: 8 } } },
  'wien-hauptbahnhof': { real: 'ruitvormig gevouwen dak over alle perrons (2014)', era: 2014, span: { k: 0.75, h: 9, shape: 'diamond', amp: 4, seg: 26, color: 0xd8dbdc, glass: 0.18, pitch: 26 }, bld: { len: 140, dep: 30, h: 14, wall: 0xc7cbce, flat: true, winPitch: 2.2 } },
  'salzburg-hauptbahnhof': { real: 'gerestaureerde historische ijzeren hal plus nieuwe golvende overkapping', era: 2014, halls: { n: 1, k: 0.3, spring: 8, rise: 0.3, riseMax: 12, iron: 0x3f4a48, roof: 0x5b6468, glass: 0.6, bay: 8 }, can: { type: 'wave', len: 0.8, h: 5.2, color: 0xd6dadc, pitch: 14 }, bld: { len: 120, dep: 22, h: 12, wall: 0xe6dfcd, trim: 0xc7bba3, roofC: SLATE } },
  'innsbruck-hauptbahnhof': { real: 'modern station (2004) met grote glazen voorgevel en paraplu-overkapping', era: 2004, can: { type: 'umbrella', len: 0.7, h: 5, color: 0xd5d9dc, pitch: 12 }, bld: { len: 140, dep: 26, h: 15, wall: 0xc9cdcf, flat: true, winPitch: 2 } },
  'linz-hauptbahnhof': { real: 'modern station (2004) met glazen hal en kantoortoren', era: 2004, span: { k: 0.6, h: 10, shape: 'barrel', amp: 4, color: 0xd3d7da, glass: 0.6, pitch: 16 }, bld: { len: 120, dep: 26, h: 14, wall: 0xc4c8cb, flat: true, winPitch: 2.2 } },
  'st-polten-hauptbahnhof': { real: 'vernieuwd station met lange witte overkapping', era: 2011, can: { type: 'flat', len: 0.75, h: 5, color: 0xe4e6e7, glassStrip: true, pitch: 12 }, bld: { len: 120, dep: 24, h: 12, wall: 0xcfd2d4, flat: true, winPitch: 2.4 } },
  'wels-hauptbahnhof': { real: 'gebouw met middenrisaliet, perronluifels', era: 1950, can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5b6262 }, bld: { len: 100, dep: 20, h: 12, wall: 0xe3dbc8, trim: 0xc7bca5, roofC: 0x7a4c3a, roof: 'pitched', roofH: 6 } },
  'wiener-neustadt-hauptbahnhof': { real: 'functionalistisch gebouw (1950-er jaren)', era: 1955, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 120, dep: 20, h: 11, wall: 0xdedbd2, flat: true, winPitch: 3 } },

  // ===== Italië / Frankrijk / Spanje =====
  'milano-centrale': { terminus: true, real: 'monumentaal kopstation (1931), vijf ijzeren hallen, middelste overspanning ca. 72 m', era: 1931,
    halls: { n: 5, k: 0.55, spring: 12, rise: 0.32, riseMax: 34, iron: 0x3c4344, roof: 0x5a6164, glass: 0.55, bay: 10 }, bld: { len: 200, dep: 40, h: 34, wall: 0xd9d1bf, trim: 0xe9e3d6, roofC: 0x6b6a66, flatRoof: true, roof: 'pitched', roofH: 2, centre: { w: 60, h: 46, arch: 16, roofH: 2 }, statues: [-0.8, -0.5, 0.5, 0.8] } },
  'roma-termini': { terminus: true, real: 'lange modernistische gevel (1950) met golvende overkragende "dinosaurus"-luifel', era: 1950,
    can: { type: 'flat', len: 0.6, h: 4.8, color: 0x666c70, pitch: 12 }, bld: { len: 240, dep: 30, h: 14, wall: 0xe0dcd2, trim: 0xb7b2a6, flat: true, winPitch: 2.2 }, span: { k: 0.15, h: 15, shape: 'wave', amp: 2.5, waves: 6, color: 0xe2ddd2, glass: 0, pitch: 40 } },
  'firenze-santa-maria-novella': { terminus: true, real: 'rationalistisch kopstation (1935) in pietraforte met lange glasstrook', era: 1935, can: { type: 'flat', len: 0.6, h: 4.8, color: 0x6a6e70, glassStrip: true, pitch: 12 }, bld: { len: 180, dep: 30, h: 13, wall: 0x9e8a6e, trim: 0x7d6b55, flat: true, winPitch: 1.6 } },
  'bologna-centrale': { real: 'neoklassiek gebouw en ondergronds HS-station', era: 1871, can: { type: 'umbrella', len: 0.6, h: 4.6, color: 0x5c6466, pitch: 11 }, bld: { len: 180, dep: 22, h: 15, wall: 0xd6b48e, trim: 0xe7d8bf, roofC: 0x8a5a44, roof: 'pitched', roofH: 5, centre: { w: 40, h: 20, arch: 9, roof: 'pitched', roofH: 5 } } },
  'verona-porta-nuova': { real: 'modern gebouw (1949) met lange zuilengalerij', era: 1949, can: { type: 'flat', len: 0.65, h: 4.6, color: 0x5d6468, pitch: 12 }, bld: { len: 160, dep: 22, h: 12, wall: 0xe5ddcc, trim: 0xc4b9a3, flat: true, winPitch: 3.4 } },
  'napoli-centrale': { terminus: true, real: 'modern kopstation (1960) met driehoekige betonnen dakstructuur', era: 1960, can: { type: 'butterfly', len: 0.6, h: 4.8, color: 0x5e656a }, pointed: { h: 24, hw: 46, color: 0xc9c6bd }, bld: { len: 150, dep: 30, h: 12, wall: 0xd2cfc6, flat: true, winPitch: 2.8 } },
  'torino-porta-nuova': { terminus: true, real: 'neoklassieke gevel (1868) met grote arcade en ijzeren hal', era: 1868, halls: { n: 1, k: 0.5, spring: 12, rise: 0.3, riseMax: 22, iron: 0x3c4446, roof: 0x5a6266, glass: 0.5, bay: 9 }, bld: { len: 150, dep: 22, h: 20, wall: 0xd8c39e, trim: 0xecdfc6, flatRoof: true, roof: 'pitched', roofH: 2, centre: { w: 60, h: 28, arch: 12, roofH: 2 } } },
  'torino-porta-susa': { real: 'lange glazen tunnelvormige hal (2012) boven het ondergrondse station', era: 2012, span: { k: 0.9, h: 6, shape: 'barrel', amp: 8, color: 0xd3d8db, glass: 0.75, pitch: 14 }, bld: { len: 80, dep: 20, h: 8, wall: 0xc9ced1, flat: true, winPitch: 2 } },
  'bari-centrale': { real: 'rationalistisch gebouw met middengedeelte', era: 1930, can: { type: 'flat', len: 0.6, h: 4.6, color: 0x5d6468, pitch: 12 }, bld: { len: 140, dep: 20, h: 13, wall: 0xe8dcc0, trim: 0xccbb98, flat: true, winPitch: 3, centre: { w: 30, h: 18, arch: 8, roofH: 2 } } },
  'pisa-centrale': { real: 'stationsgebouw met lange gevel en middenpartij', era: 1871, can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 140, dep: 20, h: 13, wall: 0xd8c5a2, trim: 0xebe0c8, roofC: 0x8a5a44, roof: 'pitched', roofH: 5 } },
  'la-spezia-centrale': { real: 'laag rationalistisch gebouw tegen de heuvel', era: 1933, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 100, dep: 18, h: 10, wall: 0xe5d8b9, flat: true, winPitch: 3.2 } },
  'pescara-centrale': { real: 'modern verhoogd station (1988)', era: 1988, can: { type: 'flat', len: 0.65, h: 4.6, color: 0x62696e, pitch: 12 }, bld: { len: 150, dep: 26, h: 12, wall: 0xd1d0ca, flat: true, winPitch: 2.4 } },
  'livorno-centrale': { real: 'gebouw met middenrisaliet', era: 1910, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 110, dep: 20, h: 12, wall: 0xdcc6a0, trim: 0xeee2c8, roofC: 0x8a5a44, roof: 'pitched', roofH: 5 } },
  'lille-europe': { real: 'TGV-station (1994) met lange gebogen glazen wand', era: 1994, span: { k: 0.8, h: 10, shape: 'barrel', amp: 3, color: 0xd5d9dc, glass: 0.55, pitch: 16 }, bld: { len: 200, dep: 20, h: 14, wall: 0xc4cad0, flat: true, winPitch: 1.8 } },
  'lille-flandres': { terminus: true, real: 'kopstation met de oude gevel van Paris-Nord, hoge uurwerkpartij', era: 1892, halls: { n: 2, k: 0.55, spring: 10, rise: 0.33, riseMax: 18, iron: 0x3a4042, roof: 0x5c6468, glass: 0.55, bay: 9 }, bld: { len: 110, dep: 18, h: 18, wall: 0xd4c8b0, trim: 0xe8e0cf, roofC: SLATE, centre: { w: 34, h: 26, arch: 10, clock: true, roofH: 6 } } },
  'gare-de-lyon': { terminus: true, real: 'kopstation met 64 m hoge klokketoren en ijzeren hallen', era: 1900, halls: { n: 2, k: 0.55, spring: 11, rise: 0.33, riseMax: 22, iron: 0x3a4042, roof: 0x5c6468, glass: 0.55, bay: 9 }, bld: { len: 150, dep: 22, h: 22, wall: 0xdcd0b8, trim: 0xeee6d6, roofC: SLATE, centre: { w: 30, h: 28, arch: 10, roofH: 8 }, towers: [{ at: 0.95, h: 64, w: 10, clock: true, spire: 8 }] } },
  'paris-gare-de-l-est': { terminus: true, real: 'kopstation met twee hallen, grote halfronde glazen roosgevel', era: 1849, halls: { n: 2, k: 0.55, spring: 11, rise: 0.38, riseMax: 24, iron: 0x3a4042, roof: 0x5c6468, glass: 0.55, bay: 9 }, bld: { len: 140, dep: 20, h: 20, wall: 0xdcd2bf, trim: 0xefe8d8, roofC: SLATE, flatRoof: true, centre: { w: 40, h: 30, arch: 14, roofH: 4 }, statues: [-0.1, 0.1] } },
  'gare-montparnasse': { terminus: true, real: 'kopstation onder een groot betonnen dek, Tour Montparnasse ernaast', era: 1969, span: { k: 0.8, h: 7, shape: 'flat', color: 0x8a8f92, glass: 0.1, pitch: 12 }, bld: { len: 200, dep: 30, h: 28, wall: 0x9ea6ad, flat: true, winPitch: 1.8 } },
  'lyon-part-dieu': { real: 'station (1983) met lange glazen gevel en hoogbouw van de zakenwijk', era: 1983, can: { type: 'flat', len: 0.8, h: 5, color: 0x5d6468, glassStrip: true, pitch: 12 }, bld: { len: 220, dep: 30, h: 14, wall: 0xc2c6c8, flat: true, winPitch: 2.2 } },
  'marseille-saint-charles': { terminus: true, real: 'kopstation op een heuvel met monumentale trap en ijzeren hal', era: 1848, halls: { n: 1, k: 0.55, spring: 10, rise: 0.3, riseMax: 18, iron: 0x3a4042, roof: 0x5c6468, glass: 0.55, bay: 9 }, bld: { len: 150, dep: 22, h: 16, wall: 0xe4d8be, trim: 0xf0e8d6, roofC: 0x8a5a44, roof: 'pitched', roofH: 5 }, stairs: { n: 16, w: 44, off: 44 } },
  'gare-de-perpignan': { real: 'klassiek stationsgebouw met uurwerk', era: 1858, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 100, dep: 18, h: 12, wall: 0xead9b8, trim: 0xf2e7d0, roofC: 0x8a5a44, roof: 'pitched', roofH: 5, centre: { w: 22, h: 16, arch: 6, clock: true, roof: 'pitched', roofH: 5 } } },
  'madrid-puerta-de-atocha-almudena-grandes': { terminus: true, real: 'historische ijzeren hal (1892, nu tropische tuin) en moderne kolommenhal voor de AVE', era: 1992,
    halls: { n: 1, k: 0.25, spring: 10, rise: 0.38, riseMax: 27, iron: 0x3f4648, roof: 0x5c6468, glass: 0.6, bay: 9 }, span: { k: 0.6, h: 9, shape: 'flat', color: 0x9ba2a6, glass: 0.25, pitch: 18, tree: true }, bld: { brick: true, len: 160, dep: 24, h: 16, trim: 0xe6d6b8, roofC: SLATE } },
  'madrid-chamartin-clara-campoamor': { real: 'groot modern station (1975) met kantoortorens', era: 1975, can: { type: 'flat', len: 0.8, h: 5, color: 0x5e656b, pitch: 14 }, bld: { len: 220, dep: 30, h: 12, wall: 0xc5c3bc, flat: true, winPitch: 2.4 } },
  'zaragoza-delicias': { real: 'zeer grote hal (2003) met zeshoekig ruitvormig dakpatroon', era: 2003, span: { k: 0.8, h: 22, shape: 'diamond', amp: 4, seg: 18, color: 0xd5d5d0, glass: 0.3, pitch: 24 }, bld: { len: 200, dep: 30, h: 16, wall: 0xc9c9c3, flat: true, winPitch: 2 } },

  // ===== VK / Scandinavië / Centraal-Europa =====
  'london-euston': { terminus: true, real: 'modernistisch kopstation (1968) met lage vlakke gevel', era: 1968, span: { k: 0.6, h: 7, shape: 'flat', color: 0x6e7376, glass: 0.15, pitch: 14 }, bld: { len: 200, dep: 40, h: 12, wall: 0x4c4f52, trim: 0x6a6e72, flat: true, winPitch: 1.6 } },
  'glasgow-central': { terminus: true, real: 'grote glazen hal met houten "ridge and furrow"-dak en hotelgebouw', era: 1879, halls: { n: 4, k: 0.6, spring: 9, rise: 0.25, riseMax: 10, iron: 0x40403c, roof: 0x5a5c5e, glass: 0.75, bay: 7 }, bld: { len: 150, dep: 26, h: 24, wall: 0xb9a98e, trim: 0xd6c9ae, roofC: SLATE, towers: [{ at: -0.85, h: 34, w: 10, spire: 8 }] } },
  'crewe': { real: 'groot spoorknooppunt met lange perronoverkappingen', era: 1867, can: { type: 'butterfly', len: 0.65, h: 4.6, color: 0x5a6264 }, bld: { brick: true, len: 90, dep: 18, h: 10, trim: 0xd8c9a8, roofC: SLATE, roof: 'pitched', roofH: 5 } },
  'preston': { real: 'victoriaans station met ijzeren perronkappen', era: 1880, halls: { n: 2, k: 0.45, spring: 7, rise: 0.28, riseMax: 10, iron: 0x3c4a4c, roof: 0x5a6266, glass: 0.55, bay: 7 }, bld: { brick: true, len: 90, dep: 18, h: 11, trim: 0xd8c9a8, roofC: SLATE, roof: 'pitched', roofH: 6 } },
  'carlisle': { real: 'Tudor-neogotisch gebouw (1847) met kantelen en klokketoren', era: 1847, halls: { n: 1, k: 0.45, spring: 8, rise: 0.25, riseMax: 10, iron: 0x3a4042, roof: 0x5a6266, glass: 0.5, bay: 8 }, bld: { len: 110, dep: 18, h: 12, wall: 0xb48c6e, trim: 0xcaa890, roofC: SLATE, roof: 'pitched', roofH: 6, towers: [{ at: 0.1, h: 26, w: 7, clock: true }] } },
  'milton-keynes-central': { real: 'modern glazen stationsgebouw (1982) met vlak dak', era: 1982, can: { type: 'flat', len: 0.7, h: 4.6, color: 0x5d6468, pitch: 12 }, bld: { len: 160, dep: 26, h: 12, wall: 0x6b7478, flat: true, winPitch: 1.6 } },
  'k-benhavn-h': { terminus: false, real: 'rood bakstenen gebouw (1911) met houten boogspanten in de hal', era: 1911, halls: { n: 1, k: 0.45, spring: 6, rise: 0.3, riseMax: 16, iron: 0x6a4a32, roof: 0x4c4a48, glass: 0.4, bay: 8 }, bld: { brick: true, len: 160, dep: 24, h: 14, trim: 0xd9c8a6, roofC: 0x4a5a4c, roof: 'pitched', roofH: 10, towers: [{ at: -0.9, h: 34, w: 8, clock: true, spire: 10, spireC: COPPER }, { at: 0.9, h: 30, w: 7, spire: 8, spireC: COPPER }] } },
  'malmo-central': { real: 'historisch bakstenen gebouw (1891) plus glazen hal van de Citytunnel', era: 1891, span: { k: 0.4, h: 10, shape: 'barrel', amp: 5, color: 0xd8dcde, glass: 0.75, pitch: 16 }, bld: { brick: true, len: 120, dep: 20, h: 13, trim: 0xe0d0b0, roofC: SLATE, roof: 'pitched', roofH: 7 } },
  'goteborgs-central': { terminus: true, real: 'oudste nog gebruikte stationsgebouw van Zweden (1858), kopstation', era: 1858, can: { type: 'flat', len: 0.6, h: 4.6, color: 0x5d6468, pitch: 12 }, bld: { len: 110, dep: 22, h: 13, wall: 0xe0d6c2, trim: 0xf0e8d8, roofC: SLATE, roof: 'pitched', roofH: 6, centre: { w: 26, h: 18, arch: 8, roof: 'pitched', roofH: 7 } } },
  'stockholm-central': { real: 'stationsgebouw (1871) in lichte pleister met lange gevel', era: 1871, can: { type: 'flat', len: 0.7, h: 4.8, color: 0x5d6468, pitch: 12 }, bld: { len: 200, dep: 26, h: 16, wall: 0xe6dcc6, trim: 0xf2ead8, roofC: SLATE, centre: { w: 40, h: 22, arch: 9, roofH: 8 } } },
  'odense': { real: 'modern stationscentrum met het historische gebouw ernaast', era: 1995, can: { type: 'butterfly', len: 0.6, h: 4.5, color: 0x5c6468 }, bld: { len: 120, dep: 26, h: 12, wall: 0xc6c9cb, flat: true, winPitch: 2.4 } },
  'aarhus-h': { real: 'neoklassiek gebouw (1927) met zuilengalerij', era: 1927, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 140, dep: 22, h: 14, wall: 0xe1d7c3, trim: 0xf0e8d6, roofC: 0x4a5a4c, roof: 'pitched', roofH: 8 } },
  'fredericia': { real: 'functionalistisch stationsgebouw bij het grote knooppunt', era: 1935, can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5a6262 }, bld: { brick: true, len: 100, dep: 18, h: 10, trim: 0xd6c6a6, roofC: SLATE, flat: true, winPitch: 3 } },
  'praha-hlavni-nadrazi': { real: 'art-nouveaugebouw van Fanta (1909) met twee torens en grote ijzeren hal', era: 1909, halls: { n: 2, k: 0.5, spring: 10, rise: 0.38, riseMax: 22, iron: 0x3a4446, roof: 0x5b6466, glass: 0.55, bay: 9 }, bld: { len: 160, dep: 24, h: 18, wall: 0xd8c9a8, trim: 0xebe2cd, roofC: COPPER, centre: { w: 40, h: 28, dome: 12, arch: 13 }, towers: [{ at: -0.4, h: 42, w: 7, spire: 8, spireC: 0xc9a23c }, { at: 0.4, h: 42, w: 7, spire: 8, spireC: 0xc9a23c }] } },
  'brno-hlavni-nadrazi': { real: 'neorenaissance-gebouw (1905) met ijzeren perronhallen', era: 1905, halls: { n: 2, k: 0.45, spring: 7, rise: 0.3, riseMax: 10, iron: 0x3f4846, roof: 0x5a6266, glass: 0.45, bay: 8 }, bld: { len: 140, dep: 20, h: 14, wall: 0xd9c6a2, trim: 0xece2cb, roofC: SLATE, centre: { w: 28, h: 20, arch: 8, roofH: 9 } } },
  'decin-hlavni-nadrazi': { real: 'grensstation aan de Elbe met lang gebouw', era: 1851, can: { type: 'umbrella', len: 0.6, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 140, dep: 18, h: 12, wall: 0xd9cdb2, trim: 0xebe3d1, roofC: SLATE, roof: 'pitched', roofH: 6 } },
  'pardubice-hlavni-nadrazi': { real: 'functionalistisch station (1958) met lange glasgevel en uurwerktoren', era: 1958, can: { type: 'flat', len: 0.65, h: 4.5, color: 0x5d6468, pitch: 12 }, bld: { len: 180, dep: 22, h: 12, wall: 0xdcdad2, flat: true, winPitch: 1.8, towers: [{ at: 0.75, h: 30, w: 6, clock: true }] } },
  'plzen-hlavni-nadrazi': { real: 'neorenaissance-gebouw (1907) met koepels', era: 1907, can: { type: 'butterfly', len: 0.6, h: 4.4, color: 0x5a6262 }, bld: { len: 150, dep: 20, h: 14, wall: 0xdfc8a0, trim: 0xefe3c9, roofC: COPPER, centre: { w: 30, h: 22, dome: 9, arch: 8 }, towers: [{ at: -0.85, h: 22, w: 9, spire: 6, spireC: COPPER }, { at: 0.85, h: 22, w: 9, spire: 6, spireC: COPPER }] } },
  'olomouc-hlavni-nadrazi': { real: 'gerenoveerd gebouw met hoge vensters', era: 1930, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 140, dep: 20, h: 13, wall: 0xe0d6c2, trim: 0xc0b49c, flat: true, winPitch: 2.6 } },
  'usti-nad-labem-hlavni-nadrazi': { real: 'naoorlogs gebouw aan de Elbe', era: 1960, can: { type: 'flat', len: 0.6, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 120, dep: 20, h: 11, wall: 0xd9d6cc, flat: true, winPitch: 2.8 } },
  'krakow-g-owny': { real: 'nieuwe overdekte perrons onder het winkelcentrum, historisch gebouw ernaast', era: 2014, span: { k: 0.7, h: 7, shape: 'flat', color: 0x8b9094, glass: 0.1, pitch: 14 }, bld: { len: 120, dep: 20, h: 14, wall: 0xe8dcc2, trim: 0xf3eadb, roofC: SLATE, centre: { w: 26, h: 20, arch: 8, roofH: 8 } } },
  'warszawa-centralna': { real: 'ondergronds station (1975) onder een grote glazen hal met hyperbolisch dak', era: 1975, span: { k: 0.9, h: 7, shape: 'flat', color: 0x7a7e80, glass: 0, pitch: 12 }, pointed: { h: 26, hw: 50, color: 0xa5abaf }, bld: { len: 140, dep: 60, h: 14, wall: 0xb8c0c4, flat: true, winPitch: 2 } },
  'poznan-g-owny': { real: 'nieuw station (2012) boven de sporen met winkelcentrum', era: 2012, span: { k: 0.4, h: 10, shape: 'flat', color: 0xbcc2c6, glass: 0.2, pitch: 16 }, can: { type: 'flat', len: 0.7, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 160, dep: 40, h: 16, wall: 0xc9ced2, flat: true, winPitch: 2.2 } },
  'wroc-aw-g-owny': { real: 'neogotisch Tudor-gebouw (1857) met kantelen en hoektorens', era: 1857, halls: { n: 2, k: 0.45, spring: 8, rise: 0.3, riseMax: 12, iron: 0x3c4446, roof: 0x5a6266, glass: 0.45, bay: 8 }, bld: { len: 200, dep: 22, h: 14, wall: 0xe6d6aa, trim: 0xf3e8c8, roofC: SLATE, flatRoof: true, roof: 'pitched', roofH: 1.5, towers: [{ at: -0.95, h: 22, w: 9 }, { at: -0.3, h: 24, w: 8 }, { at: 0.3, h: 24, w: 8 }, { at: 0.95, h: 22, w: 9 }] } },
  'warszawa-zachodnia': { real: 'groot overstapknooppunt met nieuw stationsgebouw (2021)', era: 2021, can: { type: 'flat', len: 0.7, h: 4.6, color: 0x5d6468, glassStrip: true, pitch: 12 }, bld: { len: 140, dep: 28, h: 12, wall: 0xc6cbcf, flat: true, winPitch: 2.2 } },
  'rzeszow-g-owny': { real: 'neorenaissance-gebouw met middenpaviljoen', era: 1900, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 120, dep: 18, h: 12, wall: 0xe7dac0, trim: 0xf4ecda, roofC: SLATE, centre: { w: 24, h: 18, arch: 7, roofH: 8 } } },
  'przemysl-g-owny': { real: 'neobarok gebouw (1895) met rijk versierde gevel en koepels', era: 1895, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 120, dep: 18, h: 13, wall: 0xe9dcbd, trim: 0xf5eddc, roofC: COPPER, centre: { w: 24, h: 20, dome: 8, arch: 7 }, towers: [{ at: -0.8, h: 18, w: 8, spire: 5, spireC: COPPER }, { at: 0.8, h: 18, w: 8, spire: 5, spireC: COPPER }] } },
  'budapest-nyugati': { terminus: true, real: 'ijzeren-glazen kopgevel en hal van het Eiffel-bureau (1877)', era: 1877, halls: { n: 1, k: 0.6, spring: 12, rise: 0.25, riseMax: 18, iron: 0x3c5a6a, roof: 0x5a6266, glass: 0.55, bay: 8, screens: [1, -1] }, bld: { len: 120, dep: 18, h: 16, wall: 0xc4b79a, trim: 0xdcd2bc, roofC: SLATE, centre: { w: 42, h: 22, arch: 14, roofH: 2 }, towers: [{ at: -0.7, h: 22, w: 10, spire: 6 }, { at: 0.7, h: 22, w: 10, spire: 6 }] } },
  'budapest-kelenfold': { real: 'groot overstapstation met naoorlogs gebouw', era: 1960, can: { type: 'flat', len: 0.65, h: 4.4, color: 0x5d6468, pitch: 12 }, bld: { len: 120, dep: 20, h: 11, wall: 0xd6d2c6, flat: true, winPitch: 2.8 } },
  'cegled': { real: 'eclectisch stationsgebouw bij het grote knooppunt', era: 1900, can: { type: 'umbrella', len: 0.55, h: 4.4, color: 0x5a6262, pitch: 11 }, bld: { len: 110, dep: 18, h: 11, wall: 0xe4d6b4, trim: 0xf0e6d0, roofC: 0x7a4c3a, roof: 'pitched', roofH: 6 } },
};

// stations met meerdere id's op het netwerk (hetzelfde fysieke station via verschillende OSM-objecten/routes)
export const ALIAS90 = {
'koln-hbf': 'koln-hauptbahnhof', 'munchen-hbf': 'munchen-hauptbahnhof', 'hannover-hbf': 'hannover-hauptbahnhof',
  'frankfurt-main-hauptbahnhof': 'frankfurt-main-hbf', 'k-benhavns-hovedbanegard': 'k-benhavn-h', 'luxembourg-gare-centrale': 'luxembourg', 'mannheim-hbf': 'mannheim-hauptbahnhof',
};
export const BLD90 = D;
export const LANDMARKS90 = Object.fromEntries(Object.entries(D).map(([k, o]) => [k, make(k, o)]));
