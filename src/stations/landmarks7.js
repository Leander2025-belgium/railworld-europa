// 7.0: twaalf extra individueel herbouwde stations, opgebouwd uit parametrische bouwstenen (hal, luifels, stationsgebouw).
// GELOOFWAARDIGE RECONSTRUCTIES van publiek bekende hoofdkenmerken (vorm, materiaal, orde van grootte, torens, kappen);
// niet maatvast uit bouwtekeningen, geen logo's. Lokaal stelsel van StationView: x langs het spoor, z zijwaarts, y t.o.v. spoorstaaf.
import { buildBrugge40 } from './brugge40.js';
import { buildHall100, hall6Of, hall6Layout, hall6Text } from './hall100.js';
import { buildHistoric40, buildModern40 } from './historic40.js';
import { clockMat } from './oostende40.js';
import * as THREE from 'three';
import { Batch } from '../rendering/geo.js';
import { mat, colorMat, emissiveMat } from '../rendering/materials.js';
import { PH, extent, gridGeo, finish, terminusSide, headSide } from './landmarks.js';

// 9.8: werkende wijzerplaat (gedeelde kloktextuur) vóór een klokschijf; (nx, nz) = richting waarin de klok kijkt
function clockFace(B, P, a, d, y, r, nx, nz) { const [x, z] = P(a, d); const g = new THREE.CircleGeometry(r, 32); g.rotateY(Math.atan2(nx, nz)); g.translate(x, y, z); B.add(clockMat(), g); }

// 10.0 Premium Belgium: betreedbare hal in het landmarkgebouw van een doorgaand station (zelfde anker als building())
function hall100(sv, st, o) { const { z0, z1 } = extent(st), s = sv.side || 1, dep = o.dep; const cz = s > 0 ? z1 + 8 + dep / 2 : z0 - 8 - dep / 2;
  try { sv.hall100 = buildHall100(sv.B, sv, { cx: o.x ?? 0, cz, s, ...o }); } catch (e) { console.warn('hall100', st.id, e); } }
// ---------- bouwstenen ----------
// tongewelfhallen over alle sporen (n naast elkaar), vakwerkspanten, glazen lichtstraat, optionele kopschermen
export function halls(B, st, o) {
  const { z0, z1 } = extent(st), Wd = z1 - z0 + 12, n = o.n ?? Math.max(1, Math.min(5, Math.round(Wd / (o.span ?? 40)))), w = Wd / n;
  const iron = colorMat(o.iron ?? 0x3d4a45, 0.55, 0.5), roofM = colorMat(o.roof ?? 0x5b6266, 0.6, 0.35), glass = mat('glass');
  const spring = PH + (o.spring ?? 9), rise = Math.min(o.riseMax ?? 22, w * (o.rise ?? 0.4)), NS = 14, [xa, xb] = o.x;
  for (let h = 0; h < n; h++) { const zm = z0 - 6 + w * (h + 0.5); const arc = (t, r = 0) => { const a = Math.PI * t; const k = o.pointed ? Math.pow(Math.sin(a), 0.75) : Math.sin(a); return [Math.cos(a) * (w / 2 - r), spring + k * (rise - r)]; };
    for (let x = xa; x <= xb + 0.1; x += o.bay ?? 10) { for (let k = 0; k < NS; k++) { const [za, ya] = arc(k / NS), [zb, yb] = arc((k + 1) / NS), [zi, yi] = arc(k / NS, 1), [zj, yj] = arc((k + 1) / NS, 1);
        B.beam(iron, [x, ya, zm + za], [x, yb, zm + zb], 0.25); B.beam(iron, [x, yi, zm + zi], [x, yj, zm + zj], 0.18); if (k % 2 === 0) B.beam(iron, [x, ya, zm + za], [x, yj, zm + zj], 0.1); }
      for (const sg of [-1, 1]) B.beam(iron, [x, PH - 0.6, zm + sg * w / 2], [x, spring, zm + sg * w / 2], 0.45); }
    const g0 = o.glass ?? 0.4, rows = (t0, t1) => { const out = []; for (const x of [xa, xb]) { const r = []; for (let k = 0; k <= 8; k++) { const [zz, yy] = arc(t0 + (t1 - t0) * k / 8); r.push([x, yy + 0.15, zm + zz]); } out.push(r); } return out; };
    B.add(roofM, gridGeo(rows(0, 0.5 - g0 / 2))); B.add(roofM, gridGeo(rows(0.5 + g0 / 2, 1))); B.add(glass, gridGeo(rows(0.5 - g0 / 2, 0.5 + g0 / 2)));
    for (const t of [0.12, 0.5, 0.88]) { const [zz, yy] = arc(t); B.beam(iron, [xa, yy, zm + zz], [xb, yy, zm + zz], 0.3); }
    for (const xe of o.screens ?? []) { const x = xe > 0 ? xb : xa; const fan = []; for (let k = 0; k <= 12; k++) { const [zz, yy] = arc(k / 12); fan.push([[x, spring - 1.5, zm + zz * 0.98], [x, yy, zm + zz]]); B.beam(iron, [x, spring - 1.5, zm], [x, yy, zm + zz], 0.12); }
      B.add(glass, gridGeo([fan.map(f => f[0]), fan.map(f => f[1])])); B.beam(iron, [x, spring - 1.5, zm - w / 2], [x, spring - 1.5, zm + w / 2], 0.4); } }
}
// luifels per perron: flat | butterfly (V) | wave | arch | umbrella
export function canopies(B, st, o) {
  const L = (o.len ?? 0.7) * st.platLen, roofM = colorMat(o.color ?? 0x6b7480, 0.5, 0.35), col = colorMat(o.colColor ?? o.color ?? 0x7b828a, 0.5, 0.6), glass = mat('glass'), y = PH + (o.h ?? 4.4), xo = o.x ?? 0;
  for (const pl of st.platforms) { const zc = (pl.lat0 + pl.lat1) / 2, w = Math.abs(pl.lat1 - pl.lat0) - 0.5;
    if (o.type === 'butterfly') { for (const sg of [-1, 1]) B.box(roofM, xo, y + 0.35, zc + sg * w / 4, L, 0.18, w / 2 + 0.2, 0, sg * 0.14); B.box(colorMat(0x30343a, 0.5, 0.5), xo, y, zc, L, 0.3, 0.4); }
    else if (o.type === 'wave') { /* 10.0 Premium: golvende kap met leesbare staalstructuur: dakhuid in twee helften + glazen middenstrook,
         dwarsribben (3 m), randbalken en middenligger die de golf volgen, V-schoren op elke kolom */
      const N = 96, yAt = (x) => y + 0.9 * Math.sin((x - (xo - L / 2)) / L * Math.PI * 6), row = (f) => { const r = []; for (let i = 0; i <= N; i++) { const x = xo - L / 2 + L * i / N; r.push([x, yAt(x), zc + f * w / 2]); } return r; };
      const R = [row(-1), row(-0.22), row(0.22), row(1)], steel = colorMat(o.steel ?? 0x3e454c, 0.45, 0.7);
      for (const [a, b, m] of [[0, 1, roofM], [2, 3, roofM], [1, 2, glass]]) { B.add(m, gridGeo([R[a], R[b]])); B.add(m, gridGeo([R[b], R[a]])); }
      for (let x = xo - L / 2; x <= xo + L / 2 + 0.01; x += 3) B.beam(steel, [x, yAt(x) - 0.12, zc - w / 2], [x, yAt(x) - 0.12, zc + w / 2], 0.09);
      for (let i = 0; i < N; i++) { const xa = xo - L / 2 + L * i / N, xb = xo - L / 2 + L * (i + 1) / N;
        for (const f of [-1, 1]) B.beam(steel, [xa, yAt(xa) - 0.05, zc + f * w / 2], [xb, yAt(xb) - 0.05, zc + f * w / 2], 0.16);
        B.beam(steel, [xa, yAt(xa) - 0.35, zc], [xb, yAt(xb) - 0.35, zc], 0.22); }
      for (let x = xo - L / 2 + 6; x <= xo + L / 2 - 6; x += o.pitch ?? 12) for (const d of [-2.2, 2.2]) B.beam(col, [x, y - 1.8, zc], [x + d, yAt(x + d) - 0.35, zc], 0.12); }
    else if (o.type === 'arch') { const N = 10, rows = []; for (const x of [xo - L / 2, xo + L / 2]) { const r = []; for (let k = 0; k <= N; k++) { const a = Math.PI * k / N; r.push([x, y + Math.sin(a) * 1.6, zc + Math.cos(a) * w / 2]); } rows.push(r); } B.add(glass, gridGeo(rows)); B.add(glass, gridGeo([rows[1], rows[0]]));
      for (let x = xo - L / 2; x <= xo + L / 2; x += 9) for (let k = 0; k < N; k++) { const a = Math.PI * k / N, b = Math.PI * (k + 1) / N; B.beam(roofM, [x, y + Math.sin(a) * 1.6, zc + Math.cos(a) * w / 2], [x, y + Math.sin(b) * 1.6, zc + Math.cos(b) * w / 2], 0.14); } }
    else { B.box(roofM, xo, y, zc, L, 0.3, w); if (o.glassStrip) B.box(glass, xo, y + 0.2, zc, L, 0.05, w * 0.35); if (o.under) B.box(colorMat(o.under, 0.6, 0.2), xo, y - 0.17, zc, L, 0.04, w - 0.1);
      if (o.ribs) { const steel = colorMat(o.steel ?? 0x3e454c, 0.45, 0.7); /* 10.0 Premium: dwarsliggers, randgoten en langsligger onder de vlakke kap */
        for (let x = xo - L / 2; x <= xo + L / 2 + 0.01; x += 3) B.box(steel, x, y - 0.3, zc, 0.14, 0.3, w - 0.2);
        for (const f of [-1, 1]) B.box(steel, xo, y - 0.05, zc + f * (w / 2 - 0.1), L, 0.45, 0.22);
        B.box(steel, xo, y - 0.55, zc, L, 0.5, 0.3); } }
    for (let x = xo - L / 2 + 6; x <= xo + L / 2 - 6; x += o.pitch ?? 12) { if (o.type === 'umbrella') { B.box(roofM, x, y + 0.1, zc, (o.pitch ?? 12) - 0.6, 0.22, w); B.beam(col, [x, PH, zc], [x, y, zc], 0.32); for (const sg of [-1, 1]) B.beam(col, [x, y - 1.6, zc], [x, y, zc + sg * w * 0.42], 0.14); }
      else if (o.type === 'arch') { for (const sg of [-1, 1]) B.beam(col, [x, PH, zc + sg * w / 2 * 0.96], [x, y, zc + sg * w / 2 * 0.96], 0.2); }
      else B.beam(col, [x, PH, zc], [x, y, zc], o.colR ?? 0.3); }
    if (o.lightLines) { for (const f of [-0.3, 0.3]) for (let x = xo - L / 2 + 5; x < xo + L / 2; x += 10) B.box(emissiveMat(0xfff4dc, 1.4), x, y - 0.45, zc + f * w, 3.2, 0.05, 0.12); }
    else for (let x = xo - L / 2 + 10; x < xo + L / 2; x += 20) B.box(emissiveMat(0xfff4dc, 1.4), x, y - 0.2, zc, 4, 0.05, 0.25); }
}
// mansardedak (afgeknotte piramide)
export function mansard(x, y, z, dx, dz, h, top = 0.62) { const g = new THREE.CylinderGeometry(top, 1, 1, 4, 1); g.rotateY(Math.PI / 4); g.scale(dx / 1.414, h, dz / 1.414); g.translate(x, y + h / 2, z); return g; }
export function pitched(x, y, z, dx, dz, h) { const s = new THREE.Shape(); s.moveTo(-dx / 2, 0); s.lineTo(0, h); s.lineTo(dx / 2, 0); s.lineTo(-dx / 2, 0); const g = new THREE.ExtrudeGeometry(s, { depth: dz, bevelEnabled: false }); g.translate(0, 0, -dz / 2); g.translate(x, y, z); return g; }
// stationsgebouw: langs het spoor (doorgaand station) of dwars achter de stootjukken (kopstation)
export function building(B, sv, o) {
  const st = sv.st, R = sv.W.route, { z0, z1 } = extent(st), gy = -0.7, side = o.terminus ? (headSide(st, R) || 0) : 0;
  const wall = o.brick ? mat('brick') : colorMat(o.wall ?? 0xd9cdb2, 0.85), trim = colorMat(o.trim ?? 0xefe8d8, 0.7), roofM = colorMat(o.roofC ?? 0x48525c, 0.55, 0.15), dark = mat('glassDark'), accent = colorMat(o.accent ?? 0x6f9c8a, 0.5, 0.5);
  const len = o.len ?? 120, dep = o.dep ?? 22, H = o.h ?? 14;
  // ankerpunt: midden van de gevel, 'out' = richting weg van de sporen, 'al' = as langs de gevel
  let cx, cz, out, al; if (side) { cx = side * (st.platLen / 2 + 10 + dep / 2); cz = (z0 + z1) / 2; out = [side, 0]; al = [0, 1]; }
  else { const s = sv.side || 1; cz = s > 0 ? z1 + 8 + dep / 2 : z0 - 8 - dep / 2; cx = o.x ?? 0; out = [0, s]; al = [1, 0]; }
  const P = (a, d) => [cx + al[0] * a + out[0] * d, cz + al[1] * a + out[1] * d]; // a langs de gevel, d naar buiten
  const bx = (m, a, d, y, la, dd, h) => { const [x, z] = P(a, d); B.box(m, x, y, z, al[0] ? la : dd, h, al[0] ? dd : la); };
  const geoAt = (g, a, d) => { const [x, z] = P(a, d); if (!al[0]) g.rotateY(Math.PI / 2); g.translate(x, 0, z); B.add(o.flat ? trim : roofM, g); };
  // 10.0 RC2 Station Experience 6.0: betreedbare hal → het gebouw wordt een schil met deuropeningen (zelfde buitenmaten)
  const h6 = o.noHall ? null : hall6Of(st.id), lay = h6 ? hall6Layout({ ...o, len }) : null, hy = side ? PH : gy, DOORW = 3.5, DOORH = 3.0;
  if (h6 && (h6.len !== len || h6.dep !== dep)) console.warn('hall6: maten wijken af', st.id, len, dep);
  const facade = (dsg, doors) => { const d = dsg * (dep / 2 - 0.15), gaps = doors.map(a => [a - DOORW / 2, a + DOORW / 2]).sort((p, q) => p[0] - q[0]); let a = -len / 2;
    for (const [g0, g1] of gaps) { if (g0 > a) bx(wall, (a + g0) / 2, d, gy + H / 2, g0 - a, 0.3, H); bx(wall, (g0 + g1) / 2, d, (hy + DOORH + gy + H) / 2, g1 - g0, 0.3, gy + H - hy - DOORH); if (hy > gy) bx(wall, (g0 + g1) / 2, d, (gy + hy) / 2, g1 - g0, 0.3, hy - gy); a = g1; }
    if (a < len / 2) bx(wall, (a + len / 2) / 2, d, gy + H / 2, len / 2 - a, 0.3, H); };
  if (lay) { facade(1, side ? [] : lay.doorsOut); facade(-1, lay.doorsIn); for (const e of [-1, 1]) bx(wall, e * (len / 2 - 0.15), 0, gy + H / 2, 0.3, dep - 0.6, H); bx(wall, 0, 0, gy + H - 0.15, len - 0.6, dep - 0.6, 0.3); }
  else bx(wall, 0, 0, gy + H / 2, len, dep, H);
  bx(trim, 0, 0, gy + H + 0.3, len + 0.6, dep + 0.6, 0.6);
  if (o.flat) bx(colorMat(0x8a9096, 0.6, 0.3), 0, 0, gy + H + 0.7, len - 2, dep - 2, 0.3); else if (o.roof === 'pitched') geoAt(pitched(0, gy + H + 0.6, 0, dep, len, o.roofH ?? 7).rotateY(Math.PI / 2), 0, 0); /* RC2 eind: nok langs de gevel (stond 90° gedraaid: dakplaat van 120 m over plein en sporen, Luxembourg) */ else geoAt(mansard(0, gy + H + 0.6, 0, len, dep, o.roofH ?? 5), 0, 0);
  // ramen: rijen langs de buitengevel en de spoorzijde
  const rows = o.flat ? [[H * 0.5, H * 0.8]] : [[H * 0.3, H * 0.34], [H * 0.72, H * 0.24]]; const pitch = o.winPitch ?? 4.5;
  for (const dsg of [1, -1]) for (let a = -len / 2 + 4; a <= len / 2 - 4; a += pitch) { if (o.centre && Math.abs(a) < o.centre.w / 2 + 1) continue; if (lay && (dsg > 0 ? (side ? [] : lay.doorsOut) : lay.doorsIn).some(dA => Math.abs(a - dA) < 2.2 + pitch * 0.25)) continue; for (const [yy, hh] of rows) bx(o.flat ? mat('glass') : dark, a, dsg * (dep / 2 + 0.05), gy + yy, o.flat ? pitch - 0.2 : pitch * 0.45, 0.3, hh); }
  if (o.centre) { const c = o.centre; if (lay) { const dd = c.dd ?? 1.5, df = dd + (dep + 3) / 2; /* schil: voorgevel, uitsprong-zijwanden, deel boven het hoofddak */
      bx(wall, 0, df - 0.15, gy + c.h / 2, c.w, 0.3, c.h); for (const e of [-1, 1]) bx(wall, e * (c.w / 2 - 0.15), (dep / 2 + df) / 2, gy + c.h / 2, 0.3, df - dep / 2, c.h);
      if (c.h > H) { bx(wall, 0, dd, gy + H + (c.h - H) / 2, c.w, dep + 3, c.h - H); } }
    else bx(wall, 0, c.dd ?? 1.5, gy + c.h / 2, c.w, dep + 3, c.h); bx(trim, 0, c.dd ?? 1.5, gy + c.h + 0.3, c.w + 0.6, dep + 3.6, 0.6);
    if (c.dome) { const [x, z] = P(0, 1.5); B.add(roofM, new THREE.SphereGeometry(c.dome, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2).translate(x, gy + c.h + 0.6, z)); B.cyl(accent, x, gy + c.h + c.dome + 2, z, 0.6, 1.6, 4, 12); }
    else if (c.roof === 'pitched') geoAt(pitched(0, gy + c.h + 0.6, 0, c.w, dep + 3, c.roofH ?? 8), 0, 1.5); /* RC2 eind: topgevel naar het plein, breedte c.w langs de gevel */ else geoAt(mansard(0, gy + c.h + 0.6, 0, c.w, dep + 3, c.roofH ?? 8), 0, 1.5);
    if (c.arch) { const g = new THREE.CylinderGeometry(c.arch, c.arch, 0.3, 24, 1, false, 0, Math.PI); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); if (!al[0]) g.rotateY(Math.PI / 2); const [x, z] = P(0, dep / 2 + 3.1); g.translate(x, gy + c.h * 0.42, z); const archG = colorMat(0x5f7787, 0.15, 0.5); B.add(archG, g); /* RC2+: lichter glas met roeden i.p.v. donker vlak */ for (let k = -2; k <= 2; k++) { const hm = c.h * 0.42 + c.arch * Math.sqrt(1 - (k * 0.38) ** 2) - 0.3; bx(colorMat(0x2b3033, 0.5, 0.6), k * c.arch * 0.38, dep / 2 + 3.3, gy + hm / 2, 0.22, 0.12, hm); } bx(colorMat(0x2b3033, 0.5, 0.6), 0, dep / 2 + 3.3, gy + c.h * 0.42, c.arch * 2, 0.12, 0.25); bx(archG, 0, dep / 2 + 3.1, gy + c.h * 0.21, c.arch * 2, 0.3, c.h * 0.42); }
    if (c.clock) { const [x, z] = P(0, dep / 2 + 3.2); B.cyl(colorMat(0xf4f1e6, 0.5), x, gy + c.h - 2.5, z, 1.6, 1.6, 0.3, 24, out[0] ? 'x' : 'z'); clockFace(B, P, 0, dep / 2 + 3.2 + 0.17, gy + c.h - 2.5, 1.5, out[0], out[1]); } }
  for (const t of o.towers || []) { const a = t.at * len / 2, tw = t.w ?? 7, inner = lay && tw < dep && Math.abs(a) + tw / 2 <= len / 2 - 1.5 && t.h > H; /* RC2+: binnentoren pas boven het dak (stond als massief blok midden in de betreedbare hal: Luxembourg) */
    if (inner) bx(wall, a, 0, gy + H + (t.h - H) / 2, tw, tw, t.h - H); else bx(wall, a, 0, gy + t.h / 2, tw, tw, t.h); bx(trim, a, 0, gy + t.h + 0.3, tw + 0.5, tw + 0.5, 0.6);
    const [x, z] = P(a, 0); if (t.spire) { const g = new THREE.ConeGeometry(tw * 0.62, t.spire, 4); g.rotateY(Math.PI / 4); g.translate(x, gy + t.h + 0.6 + t.spire / 2, z); B.add(t.spireC ? colorMat(t.spireC, 0.5, 0.4) : roofM, g); }
    if (t.clock) for (const dsg of [1, -1]) { const [cx2, cz2] = P(a, dsg * (tw / 2 + 0.1)); B.cyl(colorMat(0xf4f1e6, 0.5), cx2, gy + t.h - 2.4, cz2, 1.2, 1.2, 0.2, 20, out[0] ? 'x' : 'z'); clockFace(B, P, a, dsg * (tw / 2 + 0.22), gy + t.h - 2.4, 1.12, out[0] * dsg, out[1] * dsg); } }
  for (const s of o.statues || []) { const [x, z] = P(s * len / 2, dep / 2); B.box(trim, x, gy + H + 1.6, z, 1.2, 2.6, 1.2); }
  if (side) { const xq0 = side * st.platLen / 2, xq1 = cx - side * dep / 2; B.box(mat('paving'), (xq0 + xq1) / 2, PH - 0.05, cz, Math.abs(xq1 - xq0), 0.1, z1 - z0 + 8); sv.floor(xq0, xq1, z0 - 4, z1 + 4, PH);
    for (const t of st.tracks) B.box(colorMat(0xb5121b, 0.5), side * (st.platLen / 2 - 1), PH + 0.1, t.lat, 1.2, 1.2, 2.6); }
  const ent = P(lay?.doorsIn[0] ?? 0, -dep / 2 + 1), pz = P(0, dep / 2 + 12); sv.node('entrance', ent[0], side ? PH : gy, ent[1]); sv.node('plaza', pz[0], gy, pz[1]);
  if (lay) { const tx = hall6Text(h6.lang), Hc = Math.min(7.5, H - 1.4);
    try { sv.hall100 = buildHall100(B, sv, { cx, cz, s: side || sv.side || 1, axis: side ? 'z' : undefined, len: lay.len, dep: dep - 0.6, gy: hy, ceil: Hc, lang: h6.lang, colStyle: o.flat ? 'modern' : 'classic',
      doorsOut: side ? [] : lay.doorsOut, doorsIn: lay.doorsIn, pillars: lay.pillars, shops: tx.shops, cafe: tx.cafe, plaza: side ? 0 : 30, vertical: !side, wall: o.flat ? 0xdedcd6 : 0xe8e0cf }); }
    catch (e) { console.warn('hall6', st.id, e); }
    // oudere afsluitingen (rand van het haltepleintje) die nu dwars door de hal zouden lopen, vervallen: de hal is de afsluiting
    const [hxa, hza] = P(-len / 2, -dep / 2), [hxb, hzb] = P(len / 2, dep / 2), X0 = Math.min(hxa, hxb), X1 = Math.max(hxa, hxb), Z0 = Math.min(hza, hzb), Z1 = Math.max(hza, hzb);
    if (sv.blocks) sv.blocks = sv.blocks.filter(b => !(b.tag === 'boundary' && b.x0 < X1 + 2.5 && b.x1 > X0 - 2.5 && b.z0 < Z1 + 2.5 && b.z1 > Z0 - 2.5)); sv.hall6 = { X0, X1, Z0, Z1, lang: h6.lang }; }
  return { side, cx, cz };
}
// over de sporen hellend puntdak (Rotterdam-type) + doorlopende glazen perronkap
export function pointedRoof(B, st, sv, o) { const { z0, z1 } = extent(st), s = sv.side || 1, zf = s > 0 ? z1 + 6 : z0 - 6, steel = colorMat(o.color ?? 0x9aa1a6, 0.45, 0.7);
  const tip = [0, PH + (o.h ?? 30), zf + s * 28], back = zf - s * 14, hw = o.hw ?? 40; const pts = [[-hw, PH + 10, back], [hw, PH + 10, back], tip];
  const tri = (q) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(q.flat(), 3)); g.computeVertexNormals(); return g; };
  /* RC2+: voor- en achterzijde als aparte driehoeken. Eén driehoek met indices 0,1,2,2,1,0 gaf genormaliseerde nul-normalen (beide zijden heffen elkaar op): een zwart vlak boven Rotterdam Centraal */
  const g = tri(pts); B.add(steel, g); B.add(steel, tri([pts[1], pts[0], pts[2]]));
  /* RC2 eind: onderzijde in geborsteld roestvrij staal (was donkerbruin hout: vanaf het plein zag je vooral dat vlak) + stalen randprofiel langs beide schuine zijden */
  const inox = colorMat(0xc9ced2, 0.32, 0.85); for (const q of [[pts[0], pts[1], pts[2]], [pts[1], pts[0], pts[2]]]) B.add(inox, tri(q.map(([x, y, z]) => [x, y - 0.5, z])));
  for (const e of [pts[0], pts[1]]) B.beam(steel, [e[0], e[1] - 0.25, e[2]], [tip[0], tip[1] - 0.25, tip[2]], 0.7); for (const sg of [-1, 1]) B.beam(steel, [sg * hw * 0.6, PH - 0.5, zf + s * 6], [sg * hw * 0.6, PH + 14, zf + s * 6], 0.6);
  B.box(mat('glass'), 0, PH + 6, zf + s * 4, hw * 1.6, 12, 0.2); }

// ---------- stations ----------
export function std(sv, name, f) { const B = new Batch(); f(B, sv.st, sv); return finish(B, sv, 'landmark:' + name); }
export const hallX = (st, sv, k) => { const side = terminusSide(st, sv.W.route), L = st.platLen * k; return side ? [side > 0 ? st.platLen / 2 - L : -st.platLen / 2, side > 0 ? st.platLen / 2 : -st.platLen / 2 + L] : [-L / 2, L / 2]; };
export const LANDMARKS7 = {
  // Antwerpen-Centraal: ijzeren/glazen overkapping (één brede boog) + stenen stationsgebouw met hoge koepel
  'antwerpen-centraal': { canopy: 'hall', terminus: true, noBuilding: true, reach: 120, lat: 100, build: (sv) => std(sv, 'antwerpen-centraal', (B, st) => {
    halls(B, st, { n: 1, x: hallX(st, sv, 0.55), spring: 12, rise: 0.42, riseMax: 32, iron: 0x2f3a3c, roof: 0x4a5257, glass: 0.6, screens: [1, -1], bay: 9 });
    /* 9.3 Stations 4.0: nieuw gedetailleerd gebouw (anker, kopperron en knopen ongewijzigd) */
    buildHistoric40(B, sv, { anchor: { terminus: true, len: 110, dep: 30, h: 18 }, sign: 'A N T W E R P E N - C E N T R A A L', wall: 0xd9cdb4, stone: 0xece4d2, darkStone: 0x5c5853, roofC: 0x39424a, h: 18, roofH: 6, balcony: true, hallTint: '#d8c49a',
      centre: { w: 34, h: 28 }, dome: { r: 13, rise: 1.3 }, towers: [{ at: -0.92, h: 27, w: 9, cupola: true, stoneBody: true }, { at: 0.92, h: 27, w: 9, cupola: true, stoneBody: true }, { at: -0.42, h: 23, w: 6, d: 13, spire: 7, copperSpire: true, stoneBody: true }, { at: 0.42, h: 23, w: 6, d: 13, spire: 7, copperSpire: true, stoneBody: true }] }); }) },
  // Brussel-Zuid: lange vlakke luifels over alle perrons, modern stationsgebouw
  'brussel-zuid': { canopy: 'hall', reach: 110, lat: 90, noBuilding: true, build: (sv) => std(sv, 'brussel-zuid', (B, st) => {
    canopies(B, st, { type: 'flat', len: 0.9, h: 5.2, color: 0x5e656c, glassStrip: true, pitch: 14, under: 0xd8d8d8, ribs: true, lightLines: true });
    buildModern40(B, sv, { anchor: { len: 220, dep: 34, h: 22, flat: true }, sign: 'BRUSSEL-ZUID  ·  BRUXELLES-MIDI', h: 22, realHall: true }); hall100(sv, st, { len: 76, dep: 34, ceil: 7.8, colStyle: 'modern', colStep: 9, glassFront: [-23, 23], cafe: 'Café Midi', poolRow: { from: -100, to: 100, step: 20, d: 31, posts: false }, countersAt: 3.5, machinesAt: -9, lang: 'bi', shops: ['Boulangerie · Bakkerij', 'Café', 'Presse · Pers', 'Pharmacie · Apotheek'], wall: 0xdcdad4, floor: 0xa9a59e }); /* 9.3 Stations 4.0 (anker en knopen ongewijzigd) */ }) },
  // Gent-Sint-Pieters: eclectisch gebouw met middentoren en uurwerk; golvende perronkap (stalen spanten)
  'gent-sint-pieters': { canopy: 'hall', reach: 110, lat: 90, noBuilding: true, build: (sv) => std(sv, 'gent-sint-pieters', (B, st) => {
    canopies(B, st, { type: 'wave', len: 0.85, h: 5.4, color: 0x7d858c, colColor: 0x5a6166, pitch: 16, lightLines: true });
    /* 9.3 Stations 4.0: nieuw gedetailleerd gebouw (anker en knopen ongewijzigd) */
    buildHistoric40(B, sv, { anchor: { brick: true, len: 130, dep: 20, h: 13 }, realHall: true, sign: 'G E N T - S I N T - P I E T E R S', brick: true, stone: 0xe6dcc6, darkStone: 0x55524d, roofC: 0x3b434c, h: 13, roofH: 6.5, hallTint: '#d6c3a0',
      centre: { w: 26, h: 19 }, towers: [{ at: 0, h: 40, w: 8, d: 13, clock: true, spire: 10, copperSpire: true }, { at: -0.86, h: 21, w: 7, spire: 7 }, { at: 0.86, h: 21, w: 7, spire: 7 }] }); hall100(sv, st, { len: 130, dep: 20, ceil: 7.4, lang: 'nl', colStyle: 'classic', lantern: { w: 24, h: 13.5 }, lanternGlass: 7, porchDepth: 2.1, cafe: 'Brasserie Sint-Pieters', plaza: 60, poolRow: [{ from: -52.5, to: 52.5, step: 15, d: 23 }, { from: -45, to: 45, step: 18, d: 40 }, { from: -45, to: 45, step: 18, d: 56 }], porch: { d0: 13, w: 8 }, pillars: [{ a: -0.86 * 65, d: 0, w: 7 }], countersAt: -51.5, countersLen: 15, shops: ['Bakkerij', 'Koffiebar', 'Krantenwinkel'], wall: 0xe9e1cf, floor: 0xb5ab98 }); }) },
  // Brugge: één lange rode stalen kap over alle sporen, laag glazen stationsgebouw
  'brugge': { canopy: 'hall', reach: 110, lat: 90, noBuilding: true, build: (sv) => std(sv, 'brugge', (B, st) => { const { z0, z1 } = extent(st), L = st.platLen * 0.9, red = colorMat(0xb3262b, 0.55, 0.4), y = PH + 9;
    /* 10.0: geen massieve rode plaat meer maar een leesbare staalconstructie: rode hoofdliggers (6 m), langsgordingen en randbalken,
       lichtgrijze dakplaten met twee doorlopende glasstroken (daglicht op de perrons). Zelfde omhullende als voorheen. */
    const zc = (z0 + z1) / 2, W = z1 - z0 + 6, za = zc - W / 2, deck = colorMat(0xc4c7ca, 0.6, 0.35);
    const strips = [[0, 0.2, deck], [0.2, 0.32, mat('glass')], [0.32, 0.68, deck], [0.68, 0.8, mat('glass')], [0.8, 1, deck]];
    for (const [f0, f1, m] of strips) B.box(m, 0, y + 0.3, za + W * (f0 + f1) / 2, L, m === deck ? 0.1 : 0.04, W * (f1 - f0));
    for (const zz of [za + 0.15, za + W - 0.15]) B.box(red, 0, y + 0.05, zz, L, 0.75, 0.3); // randbalken
    for (const f of [0.2, 0.32, 0.5, 0.68, 0.8]) B.box(red, 0, y + 0.1, za + W * f, L, 0.32, 0.18); // langsgordingen langs de glasstroken
    for (let x = -L / 2; x <= L / 2 + 0.01; x += 6) B.box(red, x, y - 0.05, zc, 0.28, 0.6, W); // hoofdliggers
    for (let x = -L / 2 + 8; x <= L / 2 - 8; x += 24) for (const pl of st.platforms) { const zc = (pl.lat0 + pl.lat1) / 2; B.beam(red, [x, PH, zc], [x - 3, y, zc], 0.4); B.beam(red, [x, PH, zc], [x + 3, y, zc], 0.4); }
    buildBrugge40(B, sv, { z0, z1, len: 110, dep: 18, realHall: true }); hall100(sv, st, { len: 110, dep: 18, ceil: 7.0, lang: 'nl', colStyle: 'steel', lantern: { w: 29, h: 14 }, glassFront: [-14.5, 14.5], cafe: 'Stationsbrasserie', poolRow: [{ from: -52.5, to: 52.5, step: 15, d: 21 }, { from: -45, to: 45, step: 18, d: 40 }, { from: -45, to: 45, step: 18, d: 58 }], shops: ['Bakkerij', 'Koffiebar', 'Krantenwinkel'], wall: 0xeae6dc, floor: 0xb8b4aa }); /* 9.3 Stations 4.0: nieuw gebouw (zelfde anker en knopen als het 7.0-blok) */ }) },
  // Leuven: klassiek stenen gebouw met middenpaviljoen en uurwerk; moderne gebogen glazen kappen
  'leuven': { canopy: 'hall', reach: 100, lat: 90, noBuilding: true, build: (sv) => std(sv, 'leuven', (B, st) => {
    canopies(B, st, { type: 'arch', len: 0.7, h: 4.6, color: 0xe6e8ea, pitch: 9 });
    building(B, sv, { len: 90, dep: 18, h: 12, wall: 0xd3c7ae, trim: 0xebe3d0, roofC: 0x3f474f, centre: { w: 22, h: 18, arch: 6, clock: true, roofH: 7 } }); }) },
  // Mechelen: nieuw station, witte vlakke luifels op ronde kolommen, glazen gebouw
  'mechelen': { canopy: 'hall', reach: 100, lat: 90, noBuilding: true, build: (sv) => std(sv, 'mechelen', (B, st) => {
    canopies(B, st, { type: 'flat', len: 0.75, h: 4.8, color: 0xeef0f1, colColor: 0xdfe3e6, pitch: 10, colR: 0.4, glassStrip: true });
    building(B, sv, { len: 100, dep: 24, h: 12, wall: 0xdadfe3, trim: 0xb7bec4, flat: true, winPitch: 3 }); }) },
  // Amsterdam Centraal: lang neogotisch bakstenen gebouw met twee torens, twee gebogen perronhallen
  'amsterdam-centraal': { canopy: 'hall', reach: 140, lat: 110, noBuilding: true, build: (sv) => std(sv, 'amsterdam-centraal', (B, st) => {
    halls(B, st, { n: 2, x: hallX(st, sv, 0.6), spring: 8, rise: 0.32, iron: 0x40403c, roof: 0x5a6064, glass: 0.45, bay: 8 });
    building(B, sv, { brick: true, len: 300, dep: 26, h: 16, trim: 0xe8dcc0, roofC: 0x3c4249, accent: 0xc9a23c, centre: { w: 40, h: 22, arch: 8, roofH: 8 }, towers: [{ at: -0.12, h: 38, w: 9, clock: true, spire: 12, spireC: 0xc9a23c }, { at: 0.12, h: 38, w: 9, clock: true, spire: 12, spireC: 0xc9a23c }, { at: -1, h: 22, w: 12, spire: 7 }, { at: 1, h: 22, w: 12, spire: 7 }] }); }) },
  // Rotterdam Centraal: puntig, schuin oplopend dak boven de hal en een doorlopende glazen perronkap
  'rotterdam-centraal': { canopy: 'hall', reach: 120, lat: 100, noBuilding: true, build: (sv) => std(sv, 'rotterdam-centraal', (B, st) => { const { z0, z1 } = extent(st), L = st.platLen * 0.7;
    B.box(mat('glass'), 0, PH + 10, (z0 + z1) / 2, L, 0.1, z1 - z0 + 6); for (let x = -L / 2; x <= L / 2; x += 12) { B.beam(colorMat(0x8f979c, 0.5, 0.6), [x, PH + 10.1, z0 - 3], [x, PH + 10.1, z1 + 3], 0.3); for (const pl of st.platforms) B.beam(colorMat(0x8f979c, 0.5, 0.6), [x, PH, (pl.lat0 + pl.lat1) / 2], [x, PH + 10, (pl.lat0 + pl.lat1) / 2], 0.35); }
    pointedRoof(B, st, sv, { h: 30, hw: 42 }); building(B, sv, { len: 90, dep: 24, h: 11, wall: 0xc8ccd0, trim: 0x9aa1a6, flat: true, winPitch: 3 }); }) },
  // Aachen Hbf: zandstenen gebouw met hoog middenvenster en kleine uurwerktoren; vlinderluifels
  'aachen-hauptbahnhof': { canopy: 'hall', reach: 100, lat: 90, noBuilding: true, build: (sv) => std(sv, 'aachen-hauptbahnhof', (B, st) => {
    canopies(B, st, { type: 'butterfly', len: 0.65, h: 4.4, color: 0x4f5a55, pitch: 12 });
    building(B, sv, { len: 110, dep: 20, h: 13, wall: 0xcbb48c, trim: 0xe1d2b0, roofC: 0x40464c, centre: { w: 26, h: 21, arch: 8, roof: 'pitched', roofH: 7 }, towers: [{ at: 0.42, h: 30, w: 6, clock: true, spire: 5 }] }); }) },
  // Luxembourg: zandstenen gebouw met hoge uurwerktoren en spits, twee hoektorens; paraplu-luifels
  'luxembourg': { canopy: 'hall', reach: 110, lat: 90, noBuilding: true, build: (sv) => std(sv, 'luxembourg', (B, st) => {
    canopies(B, st, { type: 'umbrella', len: 0.7, h: 4.6, color: 0x6c7176, pitch: 12 });
    building(B, sv, { len: 120, dep: 20, h: 14, wall: 0xd0b98f, trim: 0xe6d6b4, roofC: 0x3d4248, roof: 'pitched', roofH: 7, towers: [{ at: -0.55, h: 46, w: 8, clock: true, spire: 14 }, { at: 0.2, h: 24, w: 7, spire: 6 }, { at: 0.9, h: 24, w: 7, spire: 6 }] }); }) },
  // Paris-Nord: kopstation, meerdere ijzeren hallen, stenen gevel met beeldenreeks op de kroonlijst
  'paris-nord': { canopy: 'hall', terminus: true, noBuilding: true, reach: 130, lat: 120, build: (sv) => std(sv, 'paris-nord', (B, st) => {
    halls(B, st, { span: 36, x: hallX(st, sv, 0.6), spring: 13, rise: 0.36, iron: 0x3a3f42, roof: 0x5d6468, glass: 0.55, screens: [terminusSide(st, sv.W.route) || 1], bay: 9 });
    building(B, sv, { terminus: true, len: 180, dep: 18, h: 24, wall: 0xdcd2bf, trim: 0xefe8d8, roofC: 0x4a525a, flatRoof: true, centre: { w: 50, h: 32, arch: 12, roofH: 4 }, statues: [-0.9, -0.7, -0.5, -0.3, -0.1, 0.1, 0.3, 0.5, 0.7, 0.9] }); }) },
  // Namur: modern stationsgebouw (beton en glas) met lange vlakke luifels
  'namur': { canopy: 'hall', reach: 100, lat: 90, noBuilding: true, build: (sv) => std(sv, 'namur', (B, st) => {
    canopies(B, st, { type: 'flat', len: 0.7, h: 4.5, color: 0x9aa0a4, pitch: 12, glassStrip: true });
    building(B, sv, { len: 120, dep: 22, h: 12, wall: 0xcfcfcb, trim: 0xa4a7a8, flat: true, winPitch: 3.4, centre: { w: 30, h: 16, roofH: 2 } }); }) },
};
