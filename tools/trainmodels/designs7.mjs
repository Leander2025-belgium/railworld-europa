// 7.0: generieke, parametrische ontwerpen voor 14 extra treinfamilies.
// Alle maten (lengte, breedte, hoogte, deuren, draaistellen, ruitrijen, strepen) komen uit het spel (carDef);
// per neustype bepalen enkele parameters de kopvorm. Eigen reconstructie (geen externe 3D-data, CC0).
// Benaderd: exacte neuscurves, lampclusters, dakuitrusting. Livery = kleuren uit data/trains.json (geen logo's).
import { box, cyl, lerp, clamp, smooth } from './lib.mjs';

const hx = (c) => typeof c === 'number' ? '#' + c.toString(16).padStart(6, '0') : c;
const P = (t, e) => Math.pow(Math.max(0, t), e);
// neustypes: blunt = stompe kop met afgeplatte front (cap), hs = lange hogesnelheidsneus
const NT = {
  ice1: { hs: true, len: 6.2, tip: 0.25, wE: 2.4, wP: 0.55, tE: 1.3, tP: 0.65, ws: [0.3, 0.66, 1.15] },
  ice4: { hs: true, len: 4.6, tip: 0.33, wE: 3.0, wP: 0.45, tE: 1.4, tP: 0.6, ws: [0.26, 0.64, 1.15] },
  iceT: { hs: true, len: 5.0, tip: 0.36, wE: 2.0, wP: 0.5, tE: 1.3, tP: 0.62, ws: [0.26, 0.64, 1.12] },
  talent2: { hs: true, len: 3.0, tip: 0.5, wE: 3.0, wP: 0.35, tE: 1.6, tP: 0.55, ws: [0.2, 0.62, 1.15] },
  traxx: { len: 1.5, k: 0.55, drop: 0.3, wt: 0.12, ws: 0.82 }, br101: { len: 1.7, k: 0.5, drop: 0.32, wt: 0.2, ws: 0.8 },
  vectron: { len: 1.3, k: 0.56, drop: 0.26, wt: 0.06, ws: 0.84 }, taurus: { len: 2.3, k: 0.45, drop: 0.5, wt: 0.14, ws: 0.82, round: 0.25 },
  icctrl: { len: 2.0, k: 0.55, drop: 0.3, wt: 0.15, ws: 0.8 }, dosto: { len: 1.8, k: 0.6, drop: 0.25, wt: 0.14, ws: 0.8 },
  kiss: { len: 3.2, k: 0.5, drop: 0.42, wt: 0.25, ws: 0.82, round: 0.2 }, smooth: { len: 2.4, k: 0.45, drop: 0.48, wt: 0.12, ws: 0.84, round: 0.2 },
  flirt: { len: 2.6, k: 0.42, drop: 0.5, wt: 0.16, ws: 0.84, round: 0.3 }, sb423: { len: 2.0, k: 0.5, drop: 0.38, wt: 0.1, ws: 0.84, round: 0.15 },
};
const winRow = (x0, x1, y0, y1, w, pitch, avoid = [], r = 0.12) => { const out = []; const n = Math.floor((x1 - x0) / pitch); const off = (x1 - x0 - n * pitch) / 2;
  for (let i = 0; i < n; i++) { const c = x0 + off + pitch * (i + 0.5); if (avoid.some(a => Math.abs(a - c) < 1.2)) continue; out.push({ x0: c - w / 2, x1: c + w / 2, y0, y1, r }); } return out; };
const stripeSegs = (x0, x1, doors, y0, y1, c) => { const cuts = [x0, ...doors.filter(d => d > x0 && d < x1).sort((a, b) => a - b).flatMap(d => [d - 0.7, d + 0.7]), x1]; const out = []; for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.2) out.push({ x0: cuts[i], x1: cuts[i + 1], y0, y1, c }); return out; };

export function generic(code, d, L, tr) {
  const { by, H, W } = d; const lv = tr.livery; const nt = d.noseF ? (d.noseP ? { ...(NT[d.noseF] || {}), ...d.noseP, hs: !!d.noseP.hs } : NT[d.noseF]) : null; /* 9.0: per-trein neusparameters */ const loco = d.kind === 'loco';
  const body = hx(d.color), front = d.front != null ? hx(d.front) : null, accent = hx(d.accent ?? body);
  const nl = nt ? nt.len : 0, xn = L / 2 - nl, xb = loco && nt ? -L / 2 + nl : -L / 2;
  let nose = null, windscreen = [], lamps = [], extra = null, lampsGameAbs = null, wipers = [];
  if (nt?.hs) { // lange neus (ICE 1/4/T, Talent 2) – zelfde opbouw als het ICE 3-model
    nose = { len: nl, at: (t) => { const tipY = by + nt.tip * H * 0.6 - 0.1, yt = by + H, yb = by - 0.4;
      return { w: Math.max(0.04, W / 2 * P(1 - P(t, nt.wE), nt.wP)), yt: tipY + (yt - tipY) * P(1 - P(t, nt.tE), nt.tP), yb: tipY - (tipY - yb) * P(1 - P(t, 3.2), 0.5), round: smooth(t * 1.2), e: 2.3, eb: 2.4 }; } };
    const [a, b, s] = nt.ws; windscreen = [{ x0: xn + nl * a, x1: xn + nl * b, s, r: 0.26, frame: 0.06, taper: (x) => lerp(1, 0.65, clamp((x - xn - nl * a) / (nl * (b - a)), 0, 1)) }];
    wipers = [{ x: xn + nl * a + 0.2, du: 0.06, len: Math.min(0.9, nl * (b - a) * 0.6) }];
    lamps = [{ x0: xn + nl * Math.min(0.86, b + 0.08), x1: xn + nl * Math.min(0.95, b + 0.2), du: 0.3, w: 0.024, lens: 0.045, lenses: [0.3, 0.7], tail: true }];
  } else if (nt) { // stompe kop: rechte onderfront, schuine voorruit, afgeronde dakrand
    nose = { len: nl, at: (t) => { const yt = by + H, yb = by - 0.1, k = smooth(t / 0.95); return { w: W / 2 * (1 - nt.wt * t * t), yt: lerp(yt, by + H * (1 - nt.drop * (1 - nt.k)) - H * nt.drop * 0.35, P(k, 0.85)), yb, round: (nt.round ?? 0.1) * t, ys: lerp(0.78, 0.9, t) }; } };
    windscreen = [{ x0: xn + Math.max(0.15, nl * 0.08), x1: xn + nl * 0.93, s: W / 2 * nt.ws, r: 0.16, frame: 0.06 }];
    wipers = [{ x: xn + nl * 0.2, du: 0.07, len: nl * 0.5 }, { x: xn + nl * 0.2, du: -0.07, len: nl * 0.5 }];
    const ly = by + (d.lampY ?? 0.95), lz = W / 2 - (d.lampIn ?? 0.42), ty = by + (d.lampY ?? 0.95) + 0.05; const LS = d.lampStyle || 'pair';
    extra = (M, c) => { for (const [x, s] of [[c.xf, 1], ...(loco ? [[c.xr, -1]] : [])]) { for (const sd of [1, -1]) { M.add('black', box(0.08, 0.32, 0.6, x + s * 0.03, ly, sd * lz, 0.04));
        if (LS === 'band') { M.add('lampHead', box(0.03, 0.07, 0.5, x + s * 0.075, ly + 0.06, sd * (lz - 0.05), 0.02)); M.add('lampTail', box(0.03, 0.05, 0.22, x + s * 0.075, ly - 0.06, sd * (lz + 0.02), 0.01)); }
        else if (LS === 'quad') { for (const dz of [-0.13, 0.13]) M.add('lampHead', cyl(0.055, 0.055, 0.03, x + s * 0.075, ly + 0.02, sd * (lz - 0.12) + dz, 'x', 16)); M.add('lampTail', cyl(0.045, 0.045, 0.03, x + s * 0.075, ly - 0.14, sd * (lz - 0.12), 'x', 14)); }
        else { M.add('lampHead', cyl(0.075, 0.075, 0.03, x + s * 0.075, ly + 0.02, sd * (lz - 0.12), 'x', 20)); M.add('lampTail', cyl(0.05, 0.05, 0.03, x + s * 0.075, ty, sd * (lz + 0.16), 'x', 16)); } }
        if (LS !== 'band' && d.topLamp !== false) M.add('lampHead', cyl(0.06, 0.06, 0.03, x + s * 0.06, by + H * 0.9 - H * nt.drop * 0.35, 0, 'x', 16));
        if (d.frontDoor) { M.add('black', box(0.04, 1.95, 0.86, x + s * 0.02, by + 1.12, 0, 0.03)); M.add('frame', box(0.05, 1.85, 0.76, x + s * 0.035, by + 1.12, 0, 0.03)); M.add('glass', box(0.03, 0.6, 0.5, x + s * 0.06, by + 1.65, 0, 0.04)); }
        if (d.faceGlass) { const fg = d.faceGlass, gy0 = by + H * fg.y0, gy1 = by + H * fg.y1, gw = W * fg.w, n = fg.split || 1, gap = d.frontDoor ? 0.95 : 0.1; // 9.0: vlakke frontruit(en) op een (bijna) loodrechte kop
          const parts = n === 1 && !d.frontDoor ? [[-gw / 2, gw / 2]] : [[-gw / 2, -gap / 2], [gap / 2, gw / 2]];
          for (const [z0, z1] of parts) { M.add('black', box(0.03, gy1 - gy0 + 0.1, z1 - z0 + 0.1, x + s * 0.03, (gy0 + gy1) / 2, (z0 + z1) / 2, 0.04)); M.add('glass', box(0.03, gy1 - gy0, z1 - z0, x + s * 0.045, (gy0 + gy1) / 2, (z0 + z1) / 2, 0.06)); } }
        M.add('black', box(0.08, 0.5, 1.1, x + s * 0.03, by + 0.15, 0, 0.04)); if (loco || d.buffers) for (const z of [-0.88, 0.88]) M.add('steel', cyl(0.19, 0.19, 0.5, x + s * 0.25, by + 0.02, z, 'x', 18));
        else M.add('steel', cyl(0.16, 0.16, 0.2, x + s * 0.1, by + 0.05, 0, 'x', 16)); } };
    lampsGameAbs = { w: [[L / 2 + 0.09, ly + 0.02, lz - 0.12], [L / 2 + 0.09, ly + 0.02, -(lz - 0.12)]], r: [[L / 2 + 0.09, ty, lz + 0.16], [L / 2 + 0.09, ty, -(lz + 0.16)]] };
  }
  let cabEye = null; if (d.faceGlass) { windscreen = []; wipers = []; const bot = by + H * d.faceGlass.y0, top = by + H * d.faceGlass.y1; cabEye = [+(L / 2 - 0.95).toFixed(3), +Math.min(top - 0.35, bot + (top - bot) * 0.62).toFixed(3), 0.12, +bot.toFixed(3), +top.toFixed(3)]; }
  if (loco && nt && !nt.hs) windscreen = [...windscreen, ...windscreen.map(w => ({ ...w, x0: -w.x1, x1: -w.x0 }))];
  const doors = d.doors || []; const xEnd = nose ? xn - 0.3 : L / 2 - 0.6, xStart = xb + (loco ? 0.3 : 0.6);
  // ruiten uit de ruitrijen van het spel
  const windows = []; for (const r of d.win || []) { const pitch = r.pitch || (d.kind === 'coach' && !d.deck2 ? 1.96 : 1.8), w = r.single || pitch * 0.82;
    if (d.winStyle === 'band') { const cuts = [xStart + 0.4, ...doors.filter(x => x > xStart && x < xEnd).sort((a, b) => a - b).flatMap(x => [x - 1.0, x + 1.0]), xEnd - 0.4]; for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.8) windows.push({ x0: cuts[i], x1: cuts[i + 1], y0: by + r.y, y1: by + r.y + r.h, r: d.winR ?? 0.18 }); } // 9.0: doorlopende glasband
    else windows.push(...winRow(xStart + 0.4, xEnd - 0.4, by + r.y, by + r.y + r.h, w, pitch, doors, d.winR ?? 0.12)); }
  if (nose && (d.sideCabWin || loco || d.cab)) { windows.push({ x0: xn - 1.15, x1: xn - 0.35, y0: by + H * 0.52, y1: by + H * 0.78, r: 0.1 }); if (loco) windows.push({ x0: xb + 0.35, x1: xb + 1.15, y0: by + H * 0.52, y1: by + H * 0.78, r: 0.1 }); }
  const stripes = []; for (const s of d.stripes || []) stripes.push(...stripeSegs(xStart, xEnd, doors, by + s.y, by + s.y + s.h, hx(s.c)));
  for (const s of d.lstripe || []) if (!s.full) stripes.push({ x0: xb + 0.2, x1: xn - 0.2, y0: by + s.y, y1: by + s.y + s.h, c: hx(s.c) });
  const full = (d.lstripe || []).find(s => s.full); const wsBot = nose ? by + H * (nt.hs ? nt.tip + 0.15 : 0.5) : 0;
  const livery = (x, y) => { const ny = y - by; if (front && (x > xn + 0.1 || (loco && x < xb - 0.1)) && y < wsBot + 0.1) return front; if (full && ny < full.y + full.h) return hx(full.c); if (ny < 0.04) return '#4a4e56'; return body; };
  const roof0 = loco ? [{ kind: 'box', x: 0, len: L * 0.35, w: 1.5, h: 0.18, mat: 'roofgrey' }, { kind: 'insulator', x: -L / 4.2 + 1.6, z: 0.4, detail: 1 }, { kind: 'insulator', x: L / 4.2 - 1.6, z: -0.4, detail: 1 }, { kind: 'grille', x: 0, len: L * 0.2, w: 1.0, detail: 1 }]
    : [{ kind: 'box', x: nose ? -1.5 : 0, len: 3.0, w: 1.4, h: 0.22, mat: 'roofgrey' }, { kind: 'grille', x: nose ? -1.5 : 0, len: 2.2, w: 1.0, detail: 1 }, { kind: 'antenna', x: nose ? xn - 2 : L / 2 - 3, z: 0.4, detail: 1 }];
  const roof = d.roofKit ? d.roofKit.map(r => ({ ...r, x: (r.f ?? 0) * L })) : roof0; // 9.0: eigen dakuitrusting per trein
  const noseRegions = nose && d.mask ? [{ x0: xn + nl * 0.04, x1: xn + nl * (nt.hs ? 0.8 : 0.97), s: W / 2 * (nt.hs ? nt.ws[2] : nt.ws) + (d.maskPad ?? 0.22), c: hx(d.mask), r: 0.2 }] : [];
  const grilles = loco && d.grille !== false ? [{ x0: -L * 0.22, x1: L * 0.22, y0: by + H * 0.42, y1: by + H * 0.72, pitch: 0.16 }] : [];
  return { lite: true, nose, noseRear: loco && !!nose, r: d.rG ?? 0.24, tumble: d.tumble ?? 0.06, shoulder: d.shoulderG ?? (d.deck2 ? 0.82 : 0.74), skirtDrop: d.skirtDrop ?? (nt?.hs ? 0.45 : 0.1), noseRegions,
    windows, stripes, doorFrames: doors.map(x => ({ x, w: 1.3, y0: by + (d.doorY ?? 0.12), h: d.doorH || 2.0 })), livery, windscreen, wipers, lamps, extra, lampsGameAbs, grilles,
    skirt: d.skirtG ? { h: d.skirtG } : nt?.hs ? { h: 0.3 } : null, cabEye, bogie: { wb: d.bogieWb ?? (loco ? 2.6 : 2.5), skirt: nt?.hs ? 0.18 : 0 }, roof, coupler: null, lampsGame: null };
}

const fam = (codes, name) => ({ codes, fn: generic, name });
export const DESIGNS7 = {
  ice1: fam(['ice1pc', 'ice1a', 'ice1b', 'ice1r'], 'DB ICE 1'),
  ice4: fam(['ice4e', 'ice4m', 'ice4r'], 'DB ICE 4'),
  ice411: fam(['icete', 'icetm', 'icetb'], 'DB ICE T'),
  kiss: fam(['kisse', 'kissm'], 'Dubbeldeks-EMU (KISS-type)'),
  flirt: fam(['flre', 'flrm'], 'Regionale EMU (FLIRT-type)'),
  coradia: fam(['core', 'corm'], 'Regionale EMU (Coradia-type)'),
  desirohc: fam(['dhce', 'dhcm'], 'Dubbeldeks-EMU (Desiro HC-type)'),
  mireo: fam(['mire', 'mirm'], 'Regionale EMU (Mireo-type)'),
  talent2: fam(['tl2e', 'tl2m'], 'Regionale EMU (Talent 2-type)'),
  br423: fam(['sbe', 'sbm'], 'S-Bahn BR 423'),
  ic101: fam(['br101', 'ic_a', 'ic_b', 'ic_bistro', 'ic_ctrl'], 'DB BR 101 + IC-rijtuigen'),
  nmbs_hle18: fam(['hle18', 'dosto', 'dosto_ctrl'], 'NMBS HLE 18 + M6'),
  ec: fam(['br193', 'ec_a', 'ec_b', 'ec_bistro'], 'BR 193 + EC-rijtuigen'),
  obb_railjet: fam(['taurus', 'ec_a', 'ec_b', 'ec_bistro', 'ic_ctrl'], 'ÖBB Railjet (Taurus + rijtuigen)'),
};

// 7.x: extra treinen met eigen livery op dezelfde rijtuigcodes (kleuren zitten in het model, dus per trein gebouwd)
Object.assign(DESIGNS7, {
  ns_virm: fam(['kisse', 'kissm'], 'NS VIRM-type'), ns_icng: fam(['core', 'corm'], 'NS ICNG-type'), cfl_kiss: fam(['kisse', 'kissm'], 'CFL KISS-type'),
  nmbs_am96: fam(['core', 'corm'], 'NMBS AM96-type'), nmbs_am08: fam(['dhce', 'dhcm'], 'NMBS AM08-type'), obb_cityjet: fam(['dhce', 'dhcm'], 'ÖBB Cityjet-type'),
  dsb_ir4: fam(['core', 'corm'], 'DSB IR4-type'), sbb_re460: fam(['taurus', 'dosto', 'dosto_ctrl'], 'SBB Re 460 + dubbeldeksrijtuigen'),
  nmbs_i11: fam(['taurus', 'ec_a', 'ec_b', 'ic_ctrl'], 'NMBS I11-rijtuigen + loc'), nmbs_m6: fam(['taurus', 'dosto', 'dosto_ctrl'], 'NMBS M6 + loc'),
  ic2: fam(['br146', 'dosto_ic', 'dosto_ctrl'], 'DB IC 2 (BR 146 + Dosto)'), br185: fam(['br185'], 'BR 185 (goederenloc)'),
});
