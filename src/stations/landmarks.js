// 6.0: individueel herbouwde grote stations. Elk station heeft een eigen bouwfunctie in plaats van het generieke 'city'-station.
// Dit zijn GELOOFWAARDIGE RECONSTRUCTIES op basis van publiek bekende hoofdkenmerken (vorm, materiaal, orde van grootte),
// niet maatvast uit bouwtekeningen. Zie docs/LIMITATIONS.md.
//  - Liège-Guillemins: wit stalen/glazen gewelf over alle sporen (ribben dwars op het spoor, hoogste punt in het midden), lange luifels.
//  - Frankfurt (Main) Hbf: kopstation met meerdere parallelle tongewelf-hallen (vakwerkspanten, glazen nok), kopgebouw in zandsteen met middenrisaliet.
//  - Oostende: kopstation met een representatief stenen stationsgebouw (middenpaviljoen met hoog leien dak en lantaarn, hoekpaviljoens).
// Lokaal stelsel van StationView: x langs het spoor, z zijwaarts, y t.o.v. spoorstaaf. Alle dakdelen krijgen userData.noOcclude
// (de camera mag door een 30 m hoog dak kijken in plaats van naar binnen te worden getrokken).
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { LANDMARKS7 } from './landmarks7.js';
import { buildOostende40, oostendeWindows } from './oostende40.js';
import { buildHall100, hall6Text, HALL100 } from './hall100.js';
import { addTransferBoard } from './oostendeTram.js';
import { buildOostendeSquare } from './oostendeSquare.js';
import { LANDMARKS90, ALIAS90 } from './landmarks90.js';

export const PH = 0.76;
export const LANDMARKS = {
  'liege-guillemins': { canopy: 'hall', terminus: false, noBuilding: true, reach: 130, lat: 95, build: buildGuillemins },
  'frankfurt-main-hbf': { canopy: 'hall', terminus: true, reach: 120, lat: 110, build: buildFrankfurt },
  'oostende': { canopy: 'modern', terminus: true, reach: 70, lat: 80, build: buildOostende }
};
Object.assign(LANDMARKS, LANDMARKS7); // 7.0: twaalf extra stations
Object.assign(LANDMARKS, LANDMARKS90); // 9.0: tweede reeks echte stations
export const LANDMARK_ALIAS = ALIAS90;
export const landmarkFor = (st) => { if (!st || !st.id) return null; const k = String(st.id).split(':').pop(); return LANDMARKS[k] || LANDMARKS[LANDMARK_ALIAS[k]] || null; };

// kopzijde van een kopstation: +1 als de route hier eindigt, -1 als ze hier begint, 0 bij een doorgaand station
// 8.0: eindpunt volgens de stationsvolgorde (routes hebben vaak een uitloopspoor van enkele km voorbij het kopstation)
export function endSide(st, R) { const S = (R && R.stations) || []; if (S.length > 1) { const id = String(st.id); if (String(S[0].id) === id) return -1; if (String(S[S.length - 1].id) === id) return 1; } return terminusSide(st, R); }
// 9.0: alleen stations met een eigen kophal (Grand Station-concourse) gebruiken de eindzijde volgens de stationsvolgorde;
// de andere landmarks gebruiken de geometrische kopzijde (anders kopgebouw zonder looproute naar het plein).
export const HEAD_HALL = new Set(['antwerpen-centraal', 'frankfurt-main-hbf', 'liege-guillemins', 'oostende']);
export function headSide(st, R) { const k = String(st.id || '').split(':').pop(); return HEAD_HALL.has(k) || HEAD_HALL.has(LANDMARK_ALIAS[k]) ? endSide(st, R) : terminusSide(st, R); }
export function terminusSide(st, R) { const L = st.platLen; if (st.s + L / 2 + 60 >= R.L) return 1; if (st.s - L / 2 - 60 <= 0) return -1; return 0; }

export function extent(st) { const z = st.platforms.flatMap(p => [p.lat0, p.lat1]).concat(st.tracks.map(t => t.lat)); return { z0: Math.min(...z) - 4, z1: Math.max(...z) + 4 }; }
// vierhoekstrook-geometrie uit rijen punten (rij i en i+1 vormen quads)
export function gridGeo(rows) { const pos = [], idx = []; const n = rows[0].length; rows.forEach(r => r.forEach(p => pos.push(p[0], p[1], p[2])));
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < n - 1; j++) { const a = i * n + j, b = a + 1, c = a + n, d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g; }
export function finish(B, sv, name) { const grp = new THREE.Group(); grp.name = name; B.build(grp); grp.traverse(o => { if (o.isMesh) { o.userData.noOcclude = true; o.castShadow = !o.material.transparent; o.receiveShadow = true; } }); sv.group.add(grp); return grp; }

// ---------------------------------------------------------------- Liège-Guillemins
function buildGuillemins(sv) {
  const st = sv.st, B = new Batch(), { z0, z1 } = extent(st), zc = (z0 + z1) / 2, hw = Math.max(64, (z1 - z0) / 2 + 36), Lv = Math.min(200, st.platLen * 0.55); /* RC2+: gewelf breder (werkelijk ca. 160 × 200 m), zodat de hal en het plein eronder liggen */
  const white = colorMat(0xf2f3f1, 0.35, 0.25), glass = mat('glass'), conc = colorMat(0xd6d4cc, 0.8);
  const NR = 39, NZ = 28, H = (x) => 9 + 26 * Math.pow(Math.max(0, 1 - (x / (Lv / 2)) ** 2), 0.55); // nokhoogte langs het gewelf
  const prof = (x, t) => { const z = zc + t * hw, e = Math.max(0, 1 - t * t); return [x, PH + 3 + (H(x) - 3) * Math.pow(e, 0.62), z]; };
  const ribs = []; for (let i = 0; i < NR; i++) { const x = -Lv / 2 + Lv * i / (NR - 1); const row = []; for (let j = 0; j <= NZ; j++) row.push(prof(x, -1 + 2 * j / NZ)); ribs.push(row); }
  // ribben (wit staal), met dikkere ribben om de vier; voeten op betonnen sokkels buiten de buitenste sporen
  ribs.forEach((row, i) => { const t = i % 4 === 0 ? 0.9 : 0.5; for (let j = 0; j < row.length - 1; j++) B.beam(white, row[j], row[j + 1], t, t * 1.6);
    for (const p of [row[0], row[row.length - 1]]) { B.beam(white, [p[0], PH - 0.7, p[2]], p, t * 1.3, t * 1.3); B.box(conc, p[0], PH - 0.4, p[2], 2.2, 1.0, 2.2); } });
  // glazen vlakken tussen de ribben en drie langsliggers (nok + twee flanken)
  for (let i = 0; i < NR - 1; i++) B.add(glass, gridGeo([ribs[i], ribs[i + 1]]));
  for (const j of [Math.floor(NZ / 2), Math.floor(NZ * 0.25), Math.ceil(NZ * 0.75)]) for (let i = 0; i < NR - 1; i++) B.beam(white, ribs[i][j], ribs[i + 1][j], 0.7, 0.7);
  // lange witte luifels voorbij het gewelf, per perron, op schuine V-steunen
  const Lc = Math.max(0, st.platLen / 2 - Lv / 2 - 4);
  for (const pl of st.platforms) { const pz = (pl.lat0 + pl.lat1) / 2, w = Math.abs(pl.lat1 - pl.lat0) - 0.8; for (const sg of [-1, 1]) { if (Lc < 10) continue; const xm = sg * (Lv / 2 + Lc / 2);
    B.box(white, xm, PH + 4.6, pz, Lc, 0.22, w); B.box(glass, xm, PH + 4.75, pz, Lc - 2, 0.04, w * 0.4);
    for (let x = sg * (Lv / 2 + 8); Math.abs(x) < Lv / 2 + Lc; x += sg * 16) { B.beam(white, [x, PH, pz], [x - 1.2, PH + 4.5, pz - w * 0.3], 0.22); B.beam(white, [x, PH, pz], [x + 1.2, PH + 4.5, pz + w * 0.3], 0.22); } } }
  // passerelles: twee dwarse loopbruggen op 9 m onder het gewelf
  for (const x of [-Lv * 0.32, Lv * 0.32]) { B.box(white, x, PH + 8.6, zc, 5, 0.5, hw * 2 - 6); B.box(glass, x, PH + 9.6, zc, 5, 1.6, 0.05); B.box(colorMat(0xbfc3c6, 0.6, 0.3), x, PH + 8.9, zc + 2.4, 0.1, 1.1, hw * 2 - 6); }
  /* RC2+: verharding onder het gewelf naast de sporen (was gras) en een betreedbare glazen stationshal aan de stadszijde onder de kap
     (loketten, winkels, café; indeling GESCHAT – in werkelijkheid liggen deze functies deels op het niveau onder de sporen) */
  const pave = mat('paving'), sd = sv.side || 1;
  for (const sg of [-1, 1]) { const za = sg > 0 ? z1 + 3 : zc - hw + 1, zb = sg > 0 ? zc + hw - 1 : z0 - 3; if (zb - za > 2) { B.box(pave, 0, -0.68, (za + zb) / 2, Lv + 20, 0.1, zb - za); sv.floor(-Lv / 2 - 10, Lv / 2 + 10, za, zb, -0.63); } }
  const dep = 20, cz = sd > 0 ? z1 + 8 + dep / 2 : z0 - 8 - dep / 2, tx = hall6Text('bi');
  try { sv.hall100 = buildHall100(B, sv, { cx: 0, cz, s: sd, len: 110, dep, ceil: 6.8, lang: 'bi', colStyle: 'modern', colStep: 10, glassFront: [-50, 50], doorsOut: [-30, 0, 30], doorsIn: [-36, 0, 36], vertical: true, shops: tx.shops, cafe: tx.cafe, wall: 0xf1f2f0, plaza: 0 });
    sv.hall6 = { X0: -55, X1: 55, Z0: Math.min(cz - dep / 2, cz + dep / 2), Z1: Math.max(cz - dep / 2, cz + dep / 2), lang: 'bi' }; } catch (e) { console.warn('hall liege', e); }
  sv.node('plaza', 0, -0.7, cz + sd * (dep / 2 + 10)); sv.node('entrance', -36, -0.7, cz - sd * (dep / 2 - 1));
  return finish(B, sv, 'landmark:liege-guillemins');
}

// ---------------------------------------------------------------- Frankfurt (Main) Hbf
function buildFrankfurt(sv) {
  const st = sv.st, R = sv.W.route, B = new Batch(), { z0, z1 } = extent(st), Wd = z1 - z0 + 16, n = Math.max(3, Math.min(5, Math.round(Wd / 42))), w = Wd / n, Lh = Math.min(186, st.platLen * 0.6);
  const side = endSide(st, R) || 1, /* 9.0: ook als de route nog een aanloopstuk achter het kopstation heeft */ xh0 = side * (st.platLen / 2 - Lh), xh1 = side * st.platLen / 2, xa = Math.min(xh0, xh1), xb = Math.max(xh0, xh1);
  const iron = colorMat(0x3d4a45, 0.55, 0.5), roofM = colorMat(0x5b6266, 0.6, 0.35), glass = mat('glass'), stone = colorMat(0xc7ab82, 0.85), slate = colorMat(0x3f454c, 0.6, 0.1), dark = mat('glassDark');
  const spring = PH + 10, rise = Math.min(18, w * 0.4), NS = 14;
  for (let h = 0; h < n; h++) { const zm = z0 - 8 + w * (h + 0.5), arc = (t, r = 0) => { const a = Math.PI * t; return [Math.cos(a) * (w / 2 - r), spring + Math.sin(a) * (rise - r)]; };
    // vakwerkspanten om de 9 m: binnen- en buitenboog met diagonalen
    for (let x = xa; x <= xb + 0.1; x += 9) { for (let k = 0; k < NS; k++) { const [za, ya] = arc(k / NS), [zb, yb] = arc((k + 1) / NS), [zi, yi] = arc(k / NS, 1.1), [zj, yj] = arc((k + 1) / NS, 1.1);
        B.beam(iron, [x, ya, zm + za], [x, yb, zm + zb], 0.25); B.beam(iron, [x, yi, zm + zi], [x, yj, zm + zj], 0.2); B.beam(iron, [x, ya, zm + za], [x, yj, zm + zj], 0.1); }
      for (const sg of [-1, 1]) B.beam(iron, [x, PH - 0.6, zm + sg * w / 2], [x, spring, zm + sg * w / 2], 0.5); } // gietijzeren kolommen tussen de hallen
    // dakhuid: metaal op de flanken, glazen lichtstraat in het midden
    const rows = (t0, t1) => { const out = []; for (const x of [xa, xb]) { const r = []; for (let k = 0; k <= 8; k++) { const [zz, yy] = arc(t0 + (t1 - t0) * k / 8); r.push([x, yy + 0.15, zm + zz]); } out.push(r); } return out; };
    B.add(roofM, gridGeo(rows(0, 0.3))); B.add(roofM, gridGeo(rows(0.7, 1))); B.add(glass, gridGeo(rows(0.3, 0.7)));
    // kopgevel aan de stootjukzijde: halfrond glazen schort met radiale roeden boven de vrije doorgang
    const xe = side > 0 ? xb : xa; for (let k = 0; k <= 10; k++) { const [zz, yy] = arc(k / 10); B.beam(iron, [xe, spring - 2, zm], [xe, yy, zm + zz], 0.14); }
    const fan = []; for (let k = 0; k <= 12; k++) { const [zz, yy] = arc(k / 12); fan.push([[xe, spring - 2, zm + zz * 0.98], [xe, yy, zm + zz]]); } B.add(glass, gridGeo([fan.map(f => f[0]), fan.map(f => f[1])]));
    B.beam(iron, [xe, spring - 2, zm - w / 2], [xe, spring - 2, zm + w / 2], 0.4);
    // langsliggers
    for (const t of [0.15, 0.5, 0.85]) { const [zz, yy] = arc(t); B.beam(iron, [xa, yy, zm + zz], [xb, yy, zm + zz], 0.3); } }
  // kopgebouw (Empfangsgebäude) in zandsteen achter de stootjukken, dwars op de sporen
  const xK = side * (st.platLen / 2 + 14), dK = 26, zA = z0 - 14, zB = z1 + 14, Lk = zB - zA, zcK = (zA + zB) / 2, gy = -0.7, Hw = 20;
  /* RC2+: het kopgebouw is een schil (was een massief blok) met een betreedbare hal op perronhoogte; deuren naar het kopperron naast het
     middenrisaliet. Indeling GESCHAT (geen bouwtekeningen). */
  const a2 = 30, a1 = Math.min(56, Lk / 2 - 26), doorsIn = [-a1, -a2, a2, a1], DW = 3.6, DH = 3.0, xc = xK + side * dK / 2;
  { let a = -Lk / 2; const gaps = doorsIn.map(d => [d - DW / 2, d + DW / 2]); const seg = (p, q, y0, y1) => B.box(stone, xK + side * 0.15, (y0 + y1) / 2, zcK + (p + q) / 2, 0.3, y1 - y0, q - p);
    for (const [g0, g1] of gaps) { seg(a, g0, gy, gy + Hw); seg(g0, g1, PH + DH, gy + Hw); seg(g0, g1, gy, PH); a = g1; } seg(a, Lk / 2, gy, gy + Hw);
    { let b = -Lk / 2; const segO = (p, q, y0, y1) => B.box(stone, xK + side * (dK - 0.15), (y0 + y1) / 2, zcK + (p + q) / 2, 0.3, y1 - y0, q - p);
      for (const [g0, g1] of gaps) { segO(b, g0, gy, gy + Hw); segO(g0, g1, PH + DH, gy + Hw); b = g1; } segO(b, Lk / 2, gy, gy + Hw); }
    /* voordeuren aan het Bahnhofsvorplatz (zelfde assen als de perrondeuren; het middenrisaliet blijft dicht): treden van pleinhoogte naar hal-/perronhoogte */
    for (const d of doorsIn) { const zd = zcK + d, n = 5; for (let k = 0; k < n; k++) { const yt = gy + (PH - gy) * (n - k) / n; B.box(stone, xK + side * (dK + 0.5 + k + 0.5), (gy + yt) / 2 - 0.02, zd, 1, yt - gy, DW + 1.2); }
      sv.ramp?.(xK + side * (dK - 0.4), xK + side * (dK + 5.5), zd - DW / 2 - 0.4, zd + DW / 2 + 0.4, PH, gy); }
    for (const e of [-1, 1]) B.box(stone, xc, gy + Hw / 2, zcK + e * (Lk / 2 - 0.15), dK - 0.6, Hw, 0.3); B.box(stone, xc, gy + Hw - 0.15, zcK, dK - 0.6, 0.3, Lk - 0.6); }
  B.box(slate, xc, gy + Hw + 2.2, zcK, dK - 3, 4.4, Lk - 3);
  try { const tx = hall6Text('de'); sv.hall100 = buildHall100(B, sv, { cx: xc, cz: zcK, s: side, axis: 'z', len: Lk - 1.2, dep: dK - 0.9, gy: PH, ceil: 8.5, lang: 'de', colStyle: 'classic', colStep: 9,
      doorsOut: doorsIn, doorsIn, vertical: false, shops: tx.shops, cafe: tx.cafe, wall: 0xe6dcc6, floor: 0xbdb3a2, plaza: 0 });
    const xa2 = Math.min(xK, xK + side * dK), xb2 = Math.max(xK, xK + side * dK); sv.floor(xa2 + 0.3, xb2 - 0.3, zA + 0.3, zB - 0.3, PH); sv.hall6 = { X0: xa2, X1: xb2, Z0: zA, Z1: zB, lang: 'de' };
    /* pleinvloeren en de oude toegangshelling liepen onder het (vroeger massieve) kopgebouw door: binnen de schil bestaat alleen de halvloer */
    sv.floors = sv.floors.filter(f => { if (f.y >= PH - 0.1 || (f.ramp && f.ramp.ya === PH && f.ramp.yb === gy) || f.z1 <= zA || f.z0 >= zB || f.x1 <= xa2 || f.x0 >= xb2) return true; if (f.x0 >= xa2 - 0.01 && f.x1 <= xb2 + 0.01) return false;
      if (side > 0 && f.x1 > xb2) { f.x0 = Math.max(f.x0, xb2); return true; } if (side < 0 && f.x0 < xa2) { f.x1 = Math.min(f.x1, xa2); return true; } return true; }); } catch (e) { console.warn('hall frankfurt', e); }
  // middenrisaliet: hoger, met groot boogvenster en uurwerk; zijrisalieten op de hoeken
  B.box(stone, xK + side * (dK + 1), gy + 15, zcK, 2, 30, 46); B.box(stone, xc, gy + Hw + (30 - Hw) / 2, zcK, dK, 30 - Hw, 46); /* RC2+: risaliet = voorsprong + bovenbouw, niet meer massief door de hal */ B.box(slate, xK + side * (dK / 2 + 1), gy + 31.5, zcK, dK - 2, 3, 40);
  const fx = xK + side * (dK + 2.05); // buitengevel
  const arch = new THREE.CylinderGeometry(13, 13, 0.3, 28, 1, false, 0, Math.PI); arch.rotateZ(Math.PI / 2); arch.rotateY(Math.PI / 2); arch.translate(fx, gy + 13, zcK); const winG = colorMat(0x6f8796, 0.15, 0.5); B.add(winG, arch);
  B.box(winG, fx, gy + 6.5, zcK, 0.3, 13, 26); for (let k = -3; k <= 3; k++) B.box(colorMat(0x2b3033, 0.5, 0.6), fx + side * 0.2, gy + 9.5, zcK + k * 3.7, 0.15, 19, 0.25); for (const yy of [4.2, 8.6, 13]) B.box(colorMat(0x2b3033, 0.5, 0.6), fx + side * 0.2, gy + yy, zcK, 0.15, 0.25, 26); /* RC2+: roedenverdeling i.p.v. zwart vlak */ B.cyl(colorMat(0xf4f1e6, 0.5), fx + side * 0.2, gy + 26, zcK, 2.2, 2.2, 0.3, 24, 'x'); B.box(colorMat(0x222222, 0.5), fx + side * 0.4, gy + 26.4, zcK, 0.05, 1.6, 0.15);
  for (const sg of [-1, 1]) { const zr = zcK + sg * (Lk / 2 - 9); B.box(stone, xK + side * (dK + 0.8), gy + 12, zr, 1.6, 24, 18); B.box(stone, xc, gy + Hw + 2, zr, dK, 4, 18); B.box(slate, xK + side * (dK / 2 + 0.8), gy + 25.5, zr, dK - 1, 3, 15);
    for (let z = zcK + sg * 26; Math.abs(z - zcK) < Lk / 2 - 20; z += sg * 6) for (const yy of [4, 11, 16.5]) B.box(dark, fx - side * 2, gy + yy, z, 0.3, yy === 4 ? 4.2 : 3.4, 2.4); }
  // beeldengroep op de top van het middenrisaliet (abstract: sokkel + figuurmassa)
  B.box(stone, fx - side * 2, gy + 33.4, zcK, 3, 1.4, 6); B.box(colorMat(0x3a4a44, 0.6, 0.6), fx - side * 2, gy + 35.6, zcK, 2, 3, 4);
  // dwarsperron (kopperron) tussen stootjukken en gebouw: beloopbaar
  const xq0 = side * (st.platLen / 2), xq1 = xK; B.box(mat('paving'), (xq0 + xq1) / 2, PH - 0.05, zcK, Math.abs(xq1 - xq0), 0.1, Lk); sv.floor(xq0, xq1, zA, zB, PH);
  for (const pl of st.platforms) for (const z of [pl.lat0, pl.lat1]) { const tz = st.tracks.reduce((b, t) => Math.abs(t.lat - z) < Math.abs(b - z) ? t.lat : b, z); B.box(colorMat(0xb5121b, 0.5), side * (st.platLen / 2 - 1), PH + 0.1, tz, 1.2, 1.2, 2.6); } // stootjukken
  const g = finish(B, sv, 'landmark:frankfurt-main-hbf'); sv.node('entrance', xK + side * 1, PH, zcK); sv.node('plaza', xK + side * (dK + 10), gy, zcK); return g;
}

// ---------------------------------------------------------------- Oostende
// 10.0 Premium Oostende: de stationshal loopt door het hele gebouw (vleugels + hoog middenpaviljoen onder de koepel), op perronhoogte;
// pleinzijde: diepe portiek in het thermenvenster, buitentrap onder de luifel. GESCHAT (geen bouwplannen beschikbaar): hoogte van de
// halvloer t.o.v. het plein (1,46 m = perronhoogte − pleinpeil), trap, plafondhoogtes, indeling (loketten, wachtzaal, winkels, café).
function oostendeHall(sv, B, { side, L, zA, zB, zc, gy, dK }) {
  const X = (o) => side * (L / 2 + o), Lk = zB - zA, dz = PH - gy, xr = (a, b) => [Math.min(X(a), X(b)), Math.max(X(a), X(b))];
  const fo = 12 + dK, po = fo + 2; // pleingevel vleugels / middenpaviljoen (offsets voorbij de stootjukken)
  try { sv.hall100 = buildHall100(sv.B, sv, { cx: X(12 + dK / 2), cz: zc, s: side, axis: 'z', len: Lk - 30.3, dep: dK + 0.3, gy: PH, ceil: 6.5, lantern: { w: 35.4, h: 19.6 },
    arch: { r: 9, cy: 11.5 - dz }, windows: oostendeWindows(zA, zB).map(z => z - zc), winGeom: { w: 2.3, y0: 1.8 - dz, y1: 5.0 - dz }, doorsOut: [-4.2, 0, 4.2], doorsIn: [-7, -3, 3, 7],
    vertical: false, colStyle: 'classic', colStep: 7.8, countersAt: -40, countersLen: 14, machinesAt: 11.5, cafe: 'Brasserie De Kaai', shops: ['Krantenwinkel', 'Wafelhuis', 'Bloemenstand'],
    wall: 0xe9e1d0, floor: 0xc9c1b0, accent: 0x1b3d8f, lang: 'nl' }); } catch (e) { console.warn('hall100 oostende', e); }
  sv.floor(...xr(12, fo), zc - (Lk / 2 - 15), zc + (Lk / 2 - 15), PH); // halvloer (hall100 tekent ze, registreert ze niet)
  const pave = mat('paving'), stoneDk = colorMat(0xcbbd9f, 0.85), iron = colorMat(0x26292c, 0.45, 0.6);
  // portiek in het thermenvenster (tussen binnenbekleding en buitengevel): vloer, dagkanten, gewelf
  { const [x0, x1] = xr(fo - 0.3, po + 0.2); B.box(pave, (x0 + x1) / 2, PH - 0.06, zc, x1 - x0, 0.12, 18); sv.floor(x0, x1, zc - 9, zc + 9, PH);
    const D = po - fo + 0.3, xm2 = X(fo - 0.15 + D / 2); for (const e of [-1, 1]) { B.box(stoneDk, xm2, gy + 1.4 + (11.5 - 1.4) / 2, zc + e * 9.05, D, 11.5 - 1.4, 0.1); sv.block(...xr(fo - 0.3, po + 0.1), zc + e * 9 - 0.1, zc + e * 9 + 0.1, PH, PH + 3, 'wall'); }
    const g = new THREE.CylinderGeometry(9.05, 9.05, D, 28, 1, true, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); g.translate(xm2, gy + 11.5, zc); const sof = stoneDk.clone(); sof.side = THREE.DoubleSide; B.add(sof, g); }
  // buitentrap onder de luifel (9 treden) + leuningen; pleinvloer rond het gebouw; botsvlakken van de buitengevels
  { const n = 9, a0 = po + 0.2, a1 = po + 4.0; for (let k = 0; k < n; k++) { const [x0, x1] = xr(a0 + (a1 - a0) * k / n, a0 + (a1 - a0) * (k + 1) / n), top = PH - dz * (k + 1) / n; B.box(pave, (x0 + x1) / 2, (gy - 0.12 + top) / 2, zc, x1 - x0, top - gy + 0.12, 16); }
    sv.ramp(X(a0), X(a1), zc - 8, zc + 8, PH, gy);
    for (const e of [-1, 1]) for (const zz of [zc + e * 8.05, zc + e * 2.1]) { B.beam(iron, [X(a0), PH + 0.95, zz], [X(a1), gy + 0.95, zz], 0.05); for (const o of [a0 + 0.2, (a0 + a1) / 2, a1 - 0.2]) { const y = PH - dz * (o - a0) / (a1 - a0); B.cyl(iron, X(o), y + 0.47, zz, 0.025, 0.025, 0.95, 6); } }
    for (const e of [-1, 1]) sv.block(...xr(a0, a1), zc + e * 8.05 - 0.05, zc + e * 8.05 + 0.05, gy, PH + 1.1, 'rail');
    for (const [z0, z1] of [[zA - 40, zc - 18], [zc + 18, zB + 40]]) sv.floor(...xr(fo, 42), z0, z1, gy, { plaza: true });
    for (const [z0, z1] of [[zc - 18, zc - 8], [zc + 8, zc + 18]]) sv.floor(...xr(a0, 42), z0, z1, gy, { plaza: true });
    for (const e of [-1, 1]) { sv.block(...xr(fo, po + 0.1), zc + e * 9.1, zc + e * 18, gy - 1, PH + 6, 'wall'); sv.block(...xr(fo - 0.1, fo + 1.6), zc + e * (Lk / 2 - 15.2), zc + e * (Lk / 2 + 0.5), gy - 1, gy + 8, 'wall'); } }
}
function buildOostende(sv) { // 9.3: Stations 4.0 – nieuw gebouwmodel (oostende40.js); kophal, vloer en knopen ongewijzigd (looproutes)
  const st = sv.st, R = sv.W.route, { z0, z1 } = extent(st), side = endSide(st, R) || -1, gy = -0.7;
  const xK = side * (st.platLen / 2 + 12), dK = 24, zA = Math.min(z0 - 30, -60), zB = Math.max(z1 + 30, 60), zc = (zA + zB) / 2;
  const RH = typeof sv.block === 'function' && typeof sv.sign === 'function'; // 10.0 Premium Oostende: betreedbaar gebouw (concourse.js slaat dan de oude ontvangsthal over)
  const B = buildOostende40(sv, { xK, dK, zA, zB, side, gy, PH, realHall: RH });
  if (RH) { oostendeHall(sv, B, { side, L: st.platLen, zA, zB, zc, gy, dK }); try { const S = buildOostendeSquare(sv, B, { side, L: st.platLen, gy, PH, qN: side < 0 ? z1 : -z0 }); const X = (o) => side * (st.platLen / 2 + o);
      addTransferBoard(sv, S, X(23.2), PH + 4.6, zc + 12.5, side < 0 ? -Math.PI / 2 : Math.PI / 2, 4.4); addTransferBoard(sv, S, X(48), gy + 3.2, zc - 20, side < 0 ? -Math.PI / 2 : Math.PI / 2, 3.6, gy);
      sv.block(...[X(47.8), X(48.3)].sort((a, b) => a - b), zc - 21.9, zc - 18.1, gy, gy + 4.5, 'wall'); } catch (e) { console.warn('oostende plein', e); } }
  // perronoverkapping aan de kopzijde (hal tussen gebouw en perrons) en beloopbaar kopperron
  const xq0 = side * st.platLen / 2, xq1 = xK; B.box(mat('paving'), (xq0 + xq1) / 2, PH - 0.05, zc, Math.abs(xq1 - xq0), 0.1, z1 - z0 + 8); sv.floor(xq0, xq1, z0 - 4, z1 + 4, PH);
  B.box(colorMat(0x6b7480, 0.5, 0.4), (xq0 + xq1) / 2, PH + 7, (z0 + z1) / 2, Math.abs(xq1 - xq0) + 2, 0.3, z1 - z0 + 8);
  const g = finish(B, sv, 'landmark:oostende'); sv.node('entrance', xK + side * 1, PH, zc); sv.node('plaza', xK + side * (dK + 10), gy, zc); return g;
}
