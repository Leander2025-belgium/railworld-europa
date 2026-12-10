// Generiek rijtuig volgens een ontwerp ('design') + de afmetingen uit het spel (carDef), in drie LOD's.
// Het ontwerp beschrijft neusvorm, livery, ruiten, voorruit, lampen en onderbouw; alles wat het spel
// animeert (deurbladen, wielstellen, pantografen, lampbollen) krijgt maatvaste posities zodat het aansluit.
import * as THREE from 'three';
import { arcMap, colorize, bodyProfile, roundProfile, blendProfile, loft, Surface, rrect, patch, band, sideMap, wrapMap, box, cyl, extrudeXY, lathe, helix, tube, Model, clamp, lerp, smooth } from './lib.mjs';

export const srgb = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; }; // THREE.Color zet hex om naar lineair
export const LOD = [{ n: 168, nose: 110, dx: 0.5, detail: 2, name: 'LOD0' }, { n: 72, nose: 36, dx: 1.6, detail: 1, name: 'LOD1' }, { n: 32, nose: 12, dx: 4, detail: 0, name: 'LOD2' }];
// 7.0: lichtere LOD-reeks voor de generieke families (houdt de ZIP beperkt)
export const LOD_LITE = [{ n: 96, nose: 36, dx: 1.0, detail: 1, name: 'LOD0' }, { n: 48, nose: 14, dx: 2.5, detail: 0, name: 'LOD1' }, { n: 24, nose: 6, dx: 6, detail: 0, name: 'LOD2' }];

export function buildCar(D, d, L, lodIx) {
  const Q = (D.lite ? LOD_LITE : LOD)[lodIx], M = new Model(); const { W, H, by } = d; const yb = by - (D.skirtDrop ?? 0.08), yt = by + H;
  const prof = (o) => bodyProfile({ w: W / 2, yb, yt, r: D.r ?? 0.3, tumble: D.tumble ?? 0.07, ys: by + H * (D.shoulder ?? 0.72), ...o }, Q.n);
  // --- stations langs x ---
  const nose = D.nose, xr = -L / 2, xf = L / 2, xn = nose ? xf - nose.len : xf; const rn = D.noseRear ? nose : null, xb = rn ? xr + rn.len : xr; // 7.0: gespiegelde achterneus (locomotieven)
  const xs = new Set(); const addX = (x) => { if (x > xr - 1e-6 && x < xn + 1e-6) xs.add(+x.toFixed(4)); };
  if (rn) { xs.add(+xb.toFixed(4)); for (let x = xb; x < xn; x += Q.dx) xs.add(+x.toFixed(4)); xs.add(+xn.toFixed(4)); } else { addX(xr); addX(xn); for (let x = xr; x < xn; x += Q.dx) addX(x); }
  for (const w of D.windows || []) { addX(w.x0); addX(w.x1); } for (const s of D.breaks || []) addX(s);
  const st = [...xs].sort((a, b) => a - b).map(x => ({ x, prof: prof({}) }));
  if (nose) for (let i = 1; i <= Q.nose; i++) { const t = i / Q.nose; const tt = 1 - Math.pow(1 - t, 1.0); const q = nose.at(Math.min(tt, 0.9995), { W, H, by, yb, yt });
    const a = bodyProfile({ w: q.w, yb: q.yb, yt: q.yt, r: Math.min(D.r ?? 0.3, (q.yt - q.yb) * 0.3), tumble: (D.tumble ?? 0.07) * q.w / (W / 2), ys: lerp(q.yb, q.yt, q.ys ?? D.shoulder ?? 0.72), round: q.round ?? 0 }, Q.n);
    const b = roundProfile({ w: q.w, yb: q.yb, yt: q.yt, e: q.e ?? 2.4, eb: q.eb ?? 3 }, Q.n); const pr = blendProfile(a, b, q.round ?? 0); st.push({ x: xn + t * nose.len, prof: pr }); if (rn) st.push({ x: xb - t * rn.len, prof: pr }); }
  st.sort((a, b) => a.x - b.x);
  const S = new Surface(st);
  // --- livery (vertexkleuren) incl. 'ingebakken' ruiten zodat er op afstand niets flikkert ---
  const glassC = srgb(0x0c1118); const perC = new Map(); const per = (x) => { const k = x.toFixed(3); if (!perC.has(k)) perC.set(k, S.perim(x)); return perC.get(k); };
  const inWs = (x, u) => (D.windscreen || []).some(ws => x > ws.x0 + 0.1 && x < ws.x1 - 0.1 && Math.abs((u - 0.5) * per(x)) < ws.s * (ws.taper ? ws.taper(x) : 1) - 0.1);
  const colorAt0 = (x, y, z, u) => { for (const w of D.windows || []) if (x >= w.x0 - 0.02 && x <= w.x1 + 0.02 && y > w.y0 + 0.01 && y < w.y1 - 0.01) return glassC; if (inWs(x, u)) return glassC; return srgb(D.livery(x, y, z, u)); };
  // livery met supersampling (zachte, niet-gekartelde overgangen tussen kleurvlakken)
  const OFF = [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1], [-1, 0], [1, 0]]; const sx = Q.detail > 1 ? 0.05 : 0.12, sy = Q.detail > 1 ? 0.025 : 0.06;
  const colorAt = (x, y, z, u) => { const c = [0, 0, 0]; for (const [a, b] of OFF) { const k = colorAt0(x + a * sx, y + b * sy, z, u + b * 0.002); c[0] += k[0]; c[1] += k[1]; c[2] += k[2]; } return c.map(v => v / OFF.length); };
  M.add('paint', loft(st, colorAt, { capStart: true, capEnd: !!nose }));
  // --- ruiten met rubberrand ---
  for (const side of [1, -1]) { const sm = sideMap(S, side);
    for (const w of D.windows || []) { const bd = rrect(w.x0, w.x1, w.y0, w.y1, w.r ?? 0.12, Q.detail ? 32 : 12);
      M.add('glass', patch(bd, sm, Q.detail ? 0.006 : 0.03, Q.detail > 1 ? 6 : 2)); if (Q.detail) M.add('rubber', band(bd, sm, 0.009, 0.035, 0.004)); }
    for (const sp of D.stripes || []) { const g = patch(rrect(sp.x0, sp.x1, sp.y0, sp.y1, 0.005, Q.detail ? 160 : 40), sm, Q.detail ? 0.003 : 0.02, Q.detail > 1 ? 8 : 3); M.add('paint', colorize(g, srgb(sp.c))); }
    if (Q.detail) for (const dr of D.doorFrames || []) { const bd = rrect(dr.x - dr.w / 2, dr.x + dr.w / 2, dr.y0, dr.y0 + dr.h, 0.08, 32); M.add('rubber', band(bd, sm, 0.004, 0.03, 0.001)); }
    if (Q.detail > 1) for (const g of D.grilles || []) { for (let x = g.x0; x < g.x1; x += g.pitch) { const bd = rrect(x, x + g.pitch * 0.55, g.y0, g.y1, 0.02, 8); M.add('grille', patch(bd, sm, 0.008, 1)); } M.add('rubber', band(rrect(g.x0 - 0.04, g.x1, g.y0 - 0.04, g.y1 + 0.04, 0.04, 24), sm, 0.004, 0.03)); }
    for (const s of (Q.detail ? D.sidePanels : []) || []) M.add(s.mat, patch(rrect(s.x0, s.x1, s.y0, s.y1, s.r ?? 0.05, 24), sm, s.off ?? 0.004, 2));
  }
  // --- voorruit en neusdetails (in contourparameter u: 0.5 = bovenmidden) ---
  if (nose) { const wm = wrapMap(S);
    // gekleurde vlakken op de neus (scherpe randen), in (x, booglengte vanaf onder- of bovenmidden)
    for (const rg of D.noseRegions || []) { const am = arcMap(S, rg.taper, rg.centre ?? 0); const g = patch(rrect(rg.x0, rg.x1, -rg.s, rg.s, rg.r ?? 0.05, Q.detail ? 96 : 32), am, Q.detail ? 0.003 : 0.02, Q.detail > 1 ? 24 : 8); M.add('paint', colorize(g, srgb(rg.c))); }
    for (const ws of D.windscreen || []) { const am = arcMap(S, ws.taper); const bd = rrect(ws.x0, ws.x1, -ws.s, ws.s, ws.r ?? 0.2, Q.detail ? 96 : 24); M.add('glass', patch(bd, am, Q.detail ? 0.008 : 0.03, Q.detail > 1 ? 18 : 6)); if (Q.detail) M.add('black', band(bd, am, 0.011, ws.frame ?? 0.05, 0.004)); }
    for (const lp of D.lamps || []) for (const sd of [1, -1]) { const u = 0.5 + sd * lp.du; const bd = rrect(lp.x0, lp.x1, u - lp.w, u + lp.w, 0.02, Q.detail ? 24 : 8); M.add('black', patch(bd, wm, 0.007, Q.detail > 1 ? 10 : 4)); if (Q.detail) { M.add('chrome', band(bd, wm, 0.009, [0.015, 0.0015], 0.005)); for (const k of lp.lenses || [0.5]) { const lx = lerp(lp.x0, lp.x1, k); const lb = rrect(lx - lp.lens, lx + lp.lens, u - lp.w * 0.7, u + lp.w * 0.7, lp.lens * 0.9, 16); M.add(lp.tail && k === lp.lenses.at(-1) ? 'lampTail' : 'lampHead', patch(lb, wm, 0.011, 5)); } } }
    if (Q.detail) for (const sm of D.noseSeams || []) M.add('black', band(rrect(sm.x0, sm.x1, 0.5 - sm.du, 0.5 + sm.du, 0.02, 48), wm, 0.002, [0.01, 0.001]));
    if (Q.detail > 1 && D.wipers) for (const wp of D.wipers) { const a = S.at(wp.x, 0.5 + wp.du), b = S.at(wp.x + wp.len, 0.5 + wp.du * 0.6); const off = (s, k) => [s.p.x + s.n.x * k, s.p.y + s.n.y * k, s.p.z + s.n.z * k]; M.add('black', tube([off(a, 0.02), off(b, 0.025)], 0.012, 6)); M.add('black', tube([off(a, 0.03), off(S.at(wp.x + wp.len * 0.5, 0.5 + wp.du * 0.8), 0.035), off(b, 0.035)], 0.018, 6)); }
    if (D.coupler) M.add('black', cyl(0.18, 0.18, 0.06, xf + 0.02, D.coupler.y, 0, 'x', 20));
  }
  // --- kopse kant zonder neus: rubberen balg (loopbrug) + kopplaat ---
  for (const [x0, s, open] of [[xr, -1, !rn], [xn, 1, !nose]]) { if (!open) continue; const gw = W * 0.7, gh = H * 0.82, gy = by + 0.08;
    const n = Q.detail > 1 ? 9 : Q.detail ? 4 : 1; for (let i = 0; i < n; i++) { const k = i / Math.max(1, n - 1); M.add('rubber', box(0.46 / n * 0.75, gh - (i % 2) * 0.04, gw - (i % 2) * 0.04, x0 + s * (0.04 + k * 0.4), gy + gh / 2, 0, Q.detail ? 0.03 : 0)); }
    M.add('frame', box(0.05, gh + 0.1, gw + 0.12, x0 + s * 0.46, gy + gh / 2, 0, Q.detail ? 0.02 : 0)); }
  // --- onderbouw ---
  const uf = srgb(0x2a2d31); const bog = d.bogies || [];
  if (D.underfloor !== false) { const segs = []; const bs = [...bog].sort((a, b) => a - b); let a = xr + 0.6; for (const b of bs) { if (b - 1.9 > a) segs.push([a, b - 1.9]); a = b + 1.9; } if (xn - 0.6 > a) segs.push([a, Math.min(xn, xf - 0.4)]);
    for (const [a0, a1] of segs) { const len = a1 - a0; if (len < 0.8) continue; M.add('under', box(len, 0.5, W - 0.7, (a0 + a1) / 2, by - 0.28, 0, Q.detail ? 0.03 : 0));
      if (Q.detail > 1) for (let x = a0 + 0.4; x < a1 - 0.6; x += 1.7) { M.add('under', box(1.2, 0.42, 0.06, x + 0.6, by - 0.3, (W - 0.7) / 2 + 0.03, 0.01)); M.add('under', box(1.2, 0.42, 0.06, x + 0.6, by - 0.3, -(W - 0.7) / 2 - 0.03, 0.01)); for (let k = 0; k < 6; k++) for (const sd of [1, -1]) M.add('frame', box(0.025, 0.36, 0.02, x + 0.15 + k * 0.18, by - 0.3, sd * ((W - 0.7) / 2 + 0.065))); } }
    if (D.skirt) for (const [a0, a1] of segs) for (const sd of [1, -1]) M.add('paintSkirt', box(a1 - a0, D.skirt.h, 0.03, (a0 + a1) / 2, yb - D.skirt.h / 2 + 0.02, sd * (W / 2 - 0.06), Q.detail ? 0.012 : 0)); }
  // --- draaistellen ---
  for (const bx of bog) bogie(M, bx, d.axleR || 0.46, D.bogie || {}, Q.detail, by, W);
  // --- dak ---
  for (const r of D.roof || []) { if (r.detail && Q.detail < r.detail) continue; const y = yt + (r.h ?? 0.2) / 2 - 0.03; if (r.kind === 'fairing') { const sh = new THREE.Shape(); const hw = r.w / 2; sh.moveTo(-hw, 0); sh.quadraticCurveTo(-hw * 0.9, r.h, -hw * 0.4, r.h); sh.lineTo(hw * 0.4, r.h); sh.quadraticCurveTo(hw * 0.9, r.h, hw, 0); sh.lineTo(-hw, 0);
      const g = extrudeXY(sh, r.len, 0, Q.detail ? 0.04 : 0, Q.detail ? 8 : 3); g.rotateY(Math.PI / 2); g.translate(r.x, yt - 0.06, 0); M.add(r.mat || 'paint', g); }
    else if (r.kind === 'grille') { M.add('grille', box(r.len, 0.04, r.w, r.x, yt - 0.01, 0)); }
    else if (r.kind === 'insulator') { for (let k = 0; k < 4; k++) M.add('ceramic', cyl(0.07, 0.07, 0.04, r.x, yt + 0.05 + k * 0.06, r.z ?? 0, 'y', 14)); M.add('chrome', cyl(0.025, 0.025, 0.3, r.x, yt + 0.15, r.z ?? 0, 'y', 8)); }
    else if (r.kind === 'antenna') { M.add('black', box(0.25, 0.05, 0.12, r.x, yt + 0.0, r.z ?? 0, 0.02)); M.add('black', cyl(0.012, 0.006, 0.35, r.x, yt + 0.18, r.z ?? 0, 'y', 6)); }
    else if (r.kind === 'box') M.add(r.mat || 'roofgrey', box(r.len, r.h, r.w, r.x, yt + r.h / 2 - 0.08, r.z ?? 0, Q.detail ? 0.04 : 0)); }
  // --- buffers/koppeling aan een stompe kop ---
  for (const bf of D.buffers || []) for (const z of [-0.88, 0.88]) { M.add('steel', lathe([[0, 0], [0.19, 0], [0.19, 0.04], [0.11, 0.06], [0.1, 0.42], [0.17, 0.43], [0.2, 0.47], [0.2, 0.5], [0, 0.5]], Q.detail ? 24 : 10, 0, 0, 0, 'x').translate(bf.x, by + 0.02, z)); }
  if (Q.detail && D.details !== false) addDetails(M, { S, Q, D, d, W, by, yb, yt, xb, xn, bog });
  if (D.extra) D.extra(M, { S, Q, W, H, by, yb, yt, L, xf, xn, xr });
  // lampposities voor het spel (lampbollen/lichtbundels vallen samen met de modellenzen)
  const lights = { w: [], r: [] }; if (D.lampsGameAbs) { lights.w = D.lampsGameAbs.w; lights.r = D.lampsGameAbs.r; }
  else if (nose && D.lamps) for (const lp of D.lamps) for (const sd of [1, -1]) lp.lenses.forEach((k, i) => { const q = S.at(lerp(lp.x0, lp.x1, k), 0.5 + sd * lp.du); const p = [q.p.x + q.n.x * 0.04, q.p.y + q.n.y * 0.04, q.p.z + q.n.z * 0.04].map(v => +v.toFixed(3)); (lp.tail && i === lp.lenses.length - 1 ? lights.r : lights.w).push(p); });
  // oogpunt van de machinist (cabine sluit aan op de echte voorruit van het model)
  let cabEye = null; const ws0 = (D.windscreen || [])[0]; if (nose && ws0) { const top = S.at(ws0.x0, 0.5).p.y, bot = S.at(ws0.x1, 0.5).p.y; cabEye = [+(ws0.x0 - (D.eyeBack ?? 0.35)).toFixed(3), +Math.min(top - 0.35, lerp(bot, top, 0.62)).toFixed(3), +(ws0.x1 - ws0.x0).toFixed(3), +bot.toFixed(3), +top.toFixed(3)]; }
  if (!cabEye && D.cabEye) cabEye = D.cabEye; // 9.0: vlakke frontruit (faceGlass) levert zelf het oogpunt
  return { meshes: M.meshes(), lights, xn, cabEye };
}

// draaistel: H-frame met uitsparingen, aslagerhuizen, schroefveren (LOD0), dempers, remklauwen, schorten
export function bogie(M, x, r, o, detail, by, W) {
  const wb = o.wb ?? 2.5, half = 1.02, yAx = r, fy = r + 0.1;
  // zijframe: geëxtrudeerde vorm met verlaagd midden en uitsparingen boven de assen
  const sh = new THREE.Shape(); const a = wb / 2 + 0.55; sh.moveTo(-a, fy - 0.05); sh.lineTo(-a, fy + 0.18); sh.lineTo(-wb / 2 - 0.25, fy + 0.22); sh.quadraticCurveTo(-wb / 2, fy + 0.34, -wb / 2 + 0.3, fy + 0.2); sh.lineTo(-0.55, fy + 0.02); sh.lineTo(-0.55, fy - 0.12); sh.lineTo(0.55, fy - 0.12); sh.lineTo(0.55, fy + 0.02); sh.lineTo(wb / 2 - 0.3, fy + 0.2); sh.quadraticCurveTo(wb / 2, fy + 0.34, wb / 2 + 0.25, fy + 0.22); sh.lineTo(a, fy + 0.18); sh.lineTo(a, fy - 0.05); sh.lineTo(wb / 2 + 0.2, fy - 0.07); sh.quadraticCurveTo(wb / 2, fy - 0.02, wb / 2 - 0.2, fy - 0.07); sh.lineTo(-wb / 2 + 0.2, fy - 0.07); sh.quadraticCurveTo(-wb / 2, fy - 0.02, -wb / 2 - 0.2, fy - 0.07); sh.lineTo(-a, fy - 0.05);
  if (detail) { const hole = new THREE.Path(); hole.absarc(0, fy - 0.03, 0.05, 0, Math.PI * 2, true); sh.holes.push(hole); }
  for (const sd of [1, -1]) { const g = extrudeXY(sh, 0.12, sd * half, detail ? 0.015 : 0, detail ? 6 : 2); g.translate(x, 0, 0); M.add('bogie', g); }
  for (const tx of [-0.45, 0.45]) M.add('bogie', box(0.26, 0.24, half * 2, x + tx, fy - 0.02, 0, detail ? 0.03 : 0));
  for (const ax of [-wb / 2, wb / 2]) for (const sd of [1, -1]) { // aslagerhuis met deksel
    M.add('bogie', box(0.34, 0.26, 0.2, x + ax, yAx + 0.02, sd * (half + 0.05), detail ? 0.03 : 0)); if (detail) M.add('steel', cyl(0.09, 0.09, 0.05, x + ax, yAx, sd * (half + 0.17), 'z', 18));
    if (detail > 1) { for (const k of [-0.13, 0.13]) M.add('spring', helix(0.065, 0.014, 0.2, 5, x + ax + k, yAx + 0.14, sd * (half + 0.03), 6)); M.add('black', cyl(0.035, 0.035, 0.42, x + ax + sd * 0, yAx - 0.02, sd * (half - 0.22), 'x', 8)); }
    if (detail) M.add('brake', box(0.18, 0.3, 0.12, x + ax + Math.sign(ax) * -0.32, yAx + 0.02, sd * (half - 0.35), 0.02)); }
  if (detail > 1) for (const sd of [1, -1]) { M.add('spring', helix(0.17, 0.028, 0.3, 4, x, fy + 0.02, sd * (half - 0.08), 8)); const p0 = [x - 0.9, fy + 0.3, sd * (half + 0.12)], p1 = [x + 0.15, fy + 0.22, sd * (half + 0.12)]; M.add('black', tube([p0, p1], 0.04, 10)); M.add('chrome', tube([p1, [x + 0.45, fy + 0.18, sd * (half + 0.12)]], 0.025, 8)); }
  if (o.skirt) for (const sd of [1, -1]) M.add('paintSkirt', box(wb + 1.6, o.skirt, 0.03, x, by - 0.1 - o.skirt / 2 + 0.12, sd * (W / 2 - 0.08), detail ? 0.012 : 0));
}

// wielstel als los knooppunt (het spel laat het draaien): wiel met loopvlak en flens, schijf, as, remschijven
export function wheelset(r, gaugeHalf = 0.75, detail = 2) { const M = new Model(); const seg = detail > 1 ? 36 : detail ? 20 : 12;
  const prof = [[0, -0.07], [r * 0.25, -0.07], [r * 0.3, -0.05], [r * 0.82, -0.02], [r * 0.9, -0.06], [r - 0.01, -0.065], [r, -0.06], [r, 0.03], [r + 0.028, 0.045], [r + 0.03, 0.06], [r - 0.02, 0.07], [r * 0.86, 0.06], [r * 0.8, 0.02], [r * 0.3, 0.05], [r * 0.25, 0.08], [0, 0.08]];
  for (const sd of [1, -1]) { const g = new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a, b * -sd)), seg); g.rotateX(Math.PI / 2); g.translate(0, 0, sd * gaugeHalf); for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k); M.add('wheel', g); }
  M.add('steel', cyl(0.085, 0.085, gaugeHalf * 2 + 0.3, 0, 0, 0, 'z', detail ? 14 : 8));
  if (detail) for (const z of [-0.3, 0.3]) { M.add('brakeDisc', cyl(r * 0.72, r * 0.72, 0.045, 0, 0, z, 'z', seg)); M.add('steel', cyl(r * 0.3, r * 0.3, 0.1, 0, 0, z, 'z', 14)); }
  return M.meshes(); }

// 8.0 (P1): generieke detaildelen voor alle families - dakgoot, deurhandgrepen en treeplanken, hoogspanningsleiding tussen
// de isolatoren, hoofdluchtleiding en kabelgoten onder de bak, typeplaatje (zonder tekst/logo). Alleen LOD0/LOD1.
function addDetails(M, c) {
  const { S, Q, D, d, W, by, yt, xb, xn, bog } = c; const x0 = xb + 0.5, x1 = xn - 0.5; if (x1 - x0 < 2) return;
  const winTop = Math.max(by + 1.6, ...(D.windows || []).map(w => w.y1)); const gy = Math.min(yt - 0.28, winTop + 0.22);
  for (const side of [1, -1]) { const sm = sideMap(S, side);
    if (d.kind !== 'wagon' && gy > by + 1.2) M.add('frame', patch(rrect(x0, x1, gy, gy + 0.03, 0.01, Q.detail > 1 ? 32 : 12), sm, 0.012, 1)); // dakgoot
    if (Q.detail > 1) for (const dr of D.doorFrames || []) { if (dr.x < x0 || dr.x > x1) continue;
      for (const s of [-1, 1]) M.add('chrome', patch(rrect(dr.x + s * (dr.w / 2 + 0.09) - 0.018, dr.x + s * (dr.w / 2 + 0.09) + 0.018, dr.y0 + 0.55, dr.y0 + 1.55, 0.015, 12), sm, 0.03, 1));
      const q = sm(dr.x, dr.y0 + 0.02); if (q) M.add('under', box(dr.w + 0.1, 0.05, 0.16, dr.x, dr.y0 - 0.16, q.p.z + side * 0.04, 0.01)); }
    if (Q.detail > 1 && d.kind !== 'wagon') { const px = x0 + 1.2; M.add('black', patch(rrect(px, px + 0.45, by + 0.25, by + 0.43, 0.02, 12), sm, 0.004, 1)); } // typeplaatje
  }
  // hoogspanningsleiding over het dak tussen de isolatoren
  const ins = (D.roof || []).filter(r => r.kind === 'insulator').map(r => r.x).sort((a, b) => a - b);
  if (ins.length >= 2) M.add('chrome', tube([[ins[0], yt + 0.33, 0.18], [(ins[0] + ins[ins.length - 1]) / 2, yt + 0.33, 0.18], [ins[ins.length - 1], yt + 0.33, 0.18]], 0.016, 6));
  // leidingen en kabelgoten onder de bak tussen de draaistellen
  if (Q.detail > 1 && D.underfloor !== false) { const bs = [...bog].sort((a, b) => a - b); const segs = []; let a = x0; for (const b of bs) { if (b - 1.9 > a) segs.push([a, b - 1.9]); a = b + 1.9; } if (x1 > a) segs.push([a, x1]);
    for (const [a0, a1] of segs) { if (a1 - a0 < 1) continue; for (const [z, r] of [[W / 2 - 0.42, 0.022], [-(W / 2 - 0.42), 0.018]]) M.add('steel', cyl(r, r, a1 - a0, (a0 + a1) / 2, by - 0.1, z, 'x', 8));
      M.add('frame', box(a1 - a0, 0.06, 0.22, (a0 + a1) / 2, by - 0.05, W / 2 - 0.7, 0)); } }
}
