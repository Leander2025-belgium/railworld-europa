// Ontwerpen van de drie GLB-treinen (6.0). Maten van carrosserie, deuren en draaistellen komen uit het spel (carDef),
// de vormgeving is een eigen reconstructie op basis van openbare foto's en maattekeningen (geen gekopieerde 3D-data).
// Geverifieerd: lengtes, breedtes, deur- en draaistelposities zoals in data/trains.json; dubbeldeks/enkeldeks; kleuren.
// Benaderd: exacte neuscurve, ruitmaten, lampclusters, dakuitrusting.
import { cyl, box, lathe, smooth, lerp, clamp, rrect, patch } from './lib.mjs';
import * as THREE from 'three';

const stripeSegs = (x0, x1, doors, y0, y1, c) => { const cuts = [x0, ...doors.filter(d => d > x0 && d < x1).sort((a, b) => a - b).flatMap(d => [d - 0.7, d + 0.7]), x1]; const out = []; for (let i = 0; i < cuts.length; i += 2) if (cuts[i + 1] - cuts[i] > 0.2) out.push({ x0: cuts[i], x1: cuts[i + 1], y0, y1, c }); return out; };
const winRow = (x0, x1, y0, y1, w, pitch, avoid = [], r = 0.12) => { const out = []; const n = Math.floor((x1 - x0) / pitch); const off = (x1 - x0 - n * pitch) / 2;
  for (let i = 0; i < n; i++) { const c = x0 + off + pitch * (i + 0.5); if (avoid.some(a => Math.abs(a - c) < 1.2)) continue; out.push({ x0: c - w / 2, x1: c + w / 2, y0, y1, r }); } return out; };

// ---------------- ICE 3 (BR 403/406) ----------------
function ice3(code, d, L, tr) {
  const { by, H, W } = d; const end = code === 'ice3e'; const red = tr.livery.stripe, white = tr.livery.body; const nl = 7.6;
  const xn = end ? L / 2 - nl : L / 2;
  const nose = end ? { len: nl, at: (t) => { const tipY = by - 0.12; const yt = by + H, yb = by - 0.5;
    return { w: Math.max(0.03, W / 2 * Math.pow(1 - Math.pow(t, 1.75), 0.52)), yt: tipY + (yt - tipY) * Math.pow(1 - Math.pow(t, 1.35), 0.62), yb: tipY - (tipY - yb) * Math.pow(1 - Math.pow(t, 3.2), 0.5), round: smooth(t * 1.2), e: 2.25, eb: 2.4 }; } } : null;
  const wy0 = by + 1.02, wy1 = by + 1.9; const doors = d.doors;
  const windows = winRow(-L / 2 + 1.0, xn - (end ? 0.9 : 1.0), wy0, wy1, code === 'ice3b' ? 2.4 : 1.72, code === 'ice3b' ? 2.75 : 1.96, doors, 0.1);
  if (end) windows.push({ x0: xn - 0.4, x1: xn + 1.25, y0: wy0 + 0.04, y1: wy1 - 0.02, r: 0.14 }); // lounge-ruit achter de cabine (benaderd)
  const sEnd = end ? xn - 0.1 : L / 2 - 0.3; const ws = { x0: xn + nl * 0.24, x1: xn + nl * 0.6, s: 1.08, r: 0.3, frame: 0.06, taper: (x) => lerp(1, 0.62, clamp((x - xn - nl * 0.24) / (nl * 0.36), 0, 1)), du: 0.1 };
  return { nose, r: 0.3, tumble: 0.08, shoulder: 0.7, skirtDrop: 0.5, windows, doorFrames: doors.map(x => ({ x, w: 1.3, y0: by + 0.12, h: 2.0 })),
    livery: (x, y) => { const ny = y - by; if (ny > 0.34 && ny < 0.48 && x > -L / 2 + 0.35 && x < sEnd - 0.05 && !(doors.some(dx => Math.abs(dx - x) < 0.7))) return red; return white; },
    stripes: stripeSegs(-L / 2 + 0.3, sEnd, doors, by + 0.3, by + 0.52, red),
        windscreen: end ? [ws] : [], wipers: end ? [{ x: ws.x0 + 0.25, du: 0.06, len: 0.9 }] : [],
    lamps: end ? [{ x0: xn + nl * 0.58, x1: xn + nl * 0.72, du: 0.2, w: 0.032, lens: 0.055, lenses: [0.22, 0.52, 0.82], tail: true }] : [],
    noseSeams: end ? [{ x0: xn + nl * 0.86, x1: L / 2 - 0.08, du: 0.47 }] : [],
    
    roof: [{ kind: 'fairing', x: end ? -2 : 0, len: end ? 6 : 8, w: 2.1, h: 0.32, mat: 'paint' }, { kind: 'antenna', x: end ? 4 : 6, z: 0.5, detail: 1 }, { kind: 'antenna', x: end ? 4.6 : 6.6, z: -0.5, detail: 1 }, { kind: 'grille', x: end ? -2 : 0, len: end ? 3 : 4, w: 1.4, detail: 1 }],
    lampsGame: end ? [0.25, 0.85] : null };
}

// ---------------- TGV Duplex ----------------
function tgv(code, d, L, tr) {
  const { by, H, W } = d; const pc = code === 'tgvpc'; const lv = tr.livery; const nl = 8.6; const xn = pc ? L / 2 - nl : L / 2;
  if (pc) {
    const nose = { len: nl, at: (t) => { const tipY = by - 0.02; const yt = by + H, yb = by - 0.45; return { w: Math.max(0.03, W / 2 * Math.pow(1 - Math.pow(t, 1.9), 0.55)), yt: tipY + (yt - tipY) * Math.pow(1 - Math.pow(t, 1.2), 0.75), yb: tipY - (tipY - yb) * Math.pow(1 - Math.pow(t, 3.5), 0.5), round: smooth(t * 1.15), e: 2.5, eb: 2.4 }; } };
    const ws = { x0: xn + nl * 0.1, x1: xn + nl * 0.34, s: 0.95, r: 0.22, frame: 0.07, taper: (x) => lerp(1, 0.72, clamp((x - xn - nl * 0.1) / (nl * 0.24), 0, 1)), du: 0.085 };
    return { nose, r: 0.28, tumble: 0.07, shoulder: 0.74, skirtDrop: 0.45,
      windows: [{ x0: xn - 1.35, x1: xn - 0.3, y0: by + 1.72, y1: by + 2.6, r: 0.12 }], stripes: [{ x0: -L / 2 + 0.3, x1: xn - 0.1, y0: by + 0.55, y1: by + 0.73, c: lv.stripe }], doorFrames: [{ x: xn - 2.1, w: 0.7, y0: by + 0.15, h: 2.2 }],
      grilles: [{ x0: -L / 2 + 2.4, x1: xn - 3.2, y0: by + 1.35, y1: by + 2.45, pitch: 0.16 }],
            livery: (x, y, z, u) => { const ny = y - by; const k = (x - xn) / nl; if (k > 0.47 && Math.abs(u - 0.5) > 0.3) return lv.front; if (ny > 0.58 && ny < 0.7 && x < xn - 0.15) return lv.stripe; if (ny < 0.2) return '#4a4e56'; return lv.body; },
      windscreen: [ws], wipers: [{ x: ws.x0 + 0.2, du: 0.055, len: 0.8 }],
      lamps: [{ x0: xn + nl * 0.66, x1: xn + nl * 0.8, du: 0.27, w: 0.028, lens: 0.05, lenses: [0.3, 0.75], tail: true }],
      noseSeams: [{ x0: xn + nl * 0.88, x1: L / 2 - 0.08, du: 0.46 }],
      skirt: { h: 0.32 }, bogie: { skirt: 0.2, wb: 3.0 },
      roof: [{ kind: 'fairing', x: -1.5, len: 9, w: 2.3, h: 0.22, mat: 'paint' }, { kind: 'box', x: -2.2, len: 3.4, w: 1.3, h: 0.16, mat: 'roofgrey' }, { kind: 'insulator', x: -0.4, z: 0.35, detail: 1 }, { kind: 'insulator', x: -0.4, z: -0.35, detail: 1 }, { kind: 'insulator', x: -4, z: 0, detail: 1 }],
      lampsGame: [0.3, 0.75] };
  }
  // dubbeldeksrijtuig (Jacobs-draaistellen op de rijtuigovergangen)
  const lw = winRow(-L / 2 + 1.0, L / 2 - 1.0, by + 0.95, by + 1.7, 1.25, 1.9, d.doors, 0.14), uw = winRow(-L / 2 + 1.0, L / 2 - 1.0, by + 2.55, by + 3.33, 1.25, 1.9, [], 0.14);
  return { nose: null, r: 0.3, tumble: 0.16, shoulder: 0.8, skirtDrop: 0.12, windows: [...lw, ...uw], doorFrames: d.doors.map(x => ({ x, w: 1.3, y0: by + 0.35, h: 1.95 })),
    livery: (x, y) => { const ny = y - by; if (ny > 0.08 && ny < 0.3) return lv.stripe; if (ny < 0.02) return '#4a4e56'; if (ny > 1.95 && ny < 2.0) return '#9aa0a8'; return lv.body; },
    roof: [{ kind: 'box', x: 0, len: 2.6, w: 1.2, h: 0.1, mat: 'roofgrey', detail: 1 }], bogie: { wb: 3.0 } };
}

// ---------------- NMBS M7 ----------------
function m7(code, d, L, tr) {
  const { by, H, W } = d; const ctrl = code === 'm7ctrl'; const lv = tr.livery; const nl = 2.9; const xn = ctrl ? L / 2 - nl : L / 2;
  const nose = ctrl ? { len: nl, at: (t) => { const yt = by + H, yb = by - 0.05; const k = smooth(t / 0.92); return { w: W / 2 * (1 - 0.07 * t * t), yt: lerp(yt, by + 2.05, Math.pow(k, 0.85)) - 0.15 * Math.sin(Math.PI * k) * 0.0, yb, round: 0.12 * t, ys: lerp(0.8, 0.88, t) }; } } : null;
  const avoid = d.doors; const zone = 8.7; // boven de draaistellen: tussenverdieping
  const low = winRow(-zone + 0.2, zone - 0.2, by + 0.78, by + 1.62, 1.55, 2.1, avoid, 0.16), up = winRow(-zone + 0.2, zone - 0.2, by + 2.45, by + 3.3, 1.55, 2.1, [], 0.16);
  const mid = [...winRow(-L / 2 + 0.9, -zone - 0.3, by + 1.62, by + 2.42, 1.5, 2.1, [], 0.16), ...winRow(zone + 0.3, xn - (ctrl ? 0.6 : 0.9), by + 1.62, by + 2.42, 1.5, 2.1, [], 0.16)];
  const ws = { x0: xn + 0.25, x1: xn + nl * 0.9, s: 1.22, r: 0.18, frame: 0.06, du: 0.11 };
  return { nose, r: 0.22, tumble: 0.05, shoulder: 0.8, skirtDrop: 0.1, windows: [...low, ...up, ...mid], doorFrames: d.doors.map(x => ({ x, w: 1.3, y0: by + 0.2, h: 1.95 })), breaks: [-zone, zone],
    livery: (x, y, z, u) => { const ny = y - by; if (ctrl && x > xn + 0.15) return ny < 2.2 ? lv.front : '#1a1c20'; if (ny > 0.05 && ny < 0.43) return lv.stripe; if (ny < 0.05) return '#5c6066'; if (ny > 3.62 && ny < 3.68) return '#b9bec4'; return lv.body; },
     windscreen: ctrl ? [ws] : [], wipers: ctrl ? [{ x: ws.x0 + 0.2, du: 0.07, len: 1.1 }, { x: ws.x0 + 0.2, du: -0.07, len: 1.1 }] : [],
    buffers: ctrl ? [{ x: L / 2 }] : [], bogie: { wb: 2.5 },
    roof: [{ kind: 'box', x: ctrl ? -3 : 0, len: 3.2, w: 1.4, h: 0.22, mat: 'roofgrey' }, { kind: 'grille', x: ctrl ? -3 : 0, len: 2.4, w: 1.0, detail: 1 }, { kind: 'antenna', x: ctrl ? 6 : 5, z: 0.4, detail: 1 }],
    extra: ctrl ? (M, c) => { // kopfront: lampbehuizingen, koppeling, kopplaat
      for (const sd of [1, -1]) { M.add('black', box(0.08, 0.34, 0.62, c.xf + 0.03, by + 0.95, sd * 0.86, 0.04)); for (const k of [-0.16, 0.06]) M.add('lampHead', cyl(0.07, 0.07, 0.03, c.xf + 0.075, by + 0.98, sd * 0.86 + k, 'x', 20)); M.add('lampTail', cyl(0.045, 0.045, 0.03, c.xf + 0.075, by + 0.98, sd * 0.86 + 0.22, 'x', 16)); }
 M.add('black', box(0.08, 0.6, 1.0, c.xf + 0.03, by + 0.15, 0, 0.04)); M.add('steel', box(0.5, 0.12, 0.12, c.xf + 0.3, by + 0.05, 0, 0.02));
      } : null,
    lampsGameAbs: ctrl ? { w: [[L / 2 + 0.08, by + 0.98, 0.76], [L / 2 + 0.08, by + 0.98, -0.76]], r: [[L / 2 + 0.08, by + 0.98, 1.08], [L / 2 + 0.08, by + 0.98, -1.08]] } : null };
}

export const DESIGNS = { ice3: { codes: ['ice3e', 'ice3m', 'ice3b'], also: ['ice406'], fn: ice3, name: 'DB ICE 3 (BR 403/406)' }, tgv_duplex: { codes: ['tgvpc', 'tgvdd', 'tgvddb'], alias: { tgvdd1: 'tgvdd' }, fn: tgv, name: 'SNCF TGV Duplex' }, nmbs_m7: { codes: ['m7ctrl', 'm7'], alias: { m7a: 'm7' }, fn: m7, name: 'NMBS/SNCB M7' } };

export const MATS = {
  paint: { color: [1, 1, 1, 1], metal: 0.05, rough: 0.32, clearcoat: 0.8, clearcoatRough: 0.06 }, paintSkirt: { color: [0.6, 0.62, 0.64, 1], metal: 0.1, rough: 0.5 },
  glass: { color: [0.02, 0.03, 0.04, 1], metal: 0.3, rough: 0.04 }, rubber: { color: [0.02, 0.02, 0.022, 1], rough: 0.85 }, black: { color: [0.015, 0.015, 0.017, 1], rough: 0.5, metal: 0.1 },
  chrome: { color: [0.75, 0.76, 0.78, 1], metal: 1, rough: 0.18 }, steel: { color: [0.42, 0.43, 0.45, 1], metal: 0.9, rough: 0.35 }, frame: { color: [0.08, 0.085, 0.09, 1], metal: 0.4, rough: 0.55 },
  under: { color: [0.05, 0.055, 0.06, 1], metal: 0.3, rough: 0.7 }, bogie: { color: [0.045, 0.047, 0.05, 1], metal: 0.4, rough: 0.6 }, spring: { color: [0.06, 0.06, 0.065, 1], metal: 0.6, rough: 0.45 },
  brake: { color: [0.12, 0.1, 0.08, 1], metal: 0.5, rough: 0.7 }, brakeDisc: { color: [0.3, 0.28, 0.27, 1], metal: 0.9, rough: 0.45 }, wheel: { color: [0.38, 0.38, 0.4, 1], metal: 0.95, rough: 0.3 },
  grille: { color: [0.1, 0.105, 0.11, 1], metal: 0.6, rough: 0.5 }, roofgrey: { color: [0.32, 0.33, 0.35, 1], metal: 0.4, rough: 0.55 }, ceramic: { color: [0.55, 0.2, 0.12, 1], rough: 0.25 },
  lampHead: { color: [0.9, 0.9, 0.88, 1], emissive: [1, 0.97, 0.9], rough: 0.1 }, lampTail: { color: [0.5, 0.02, 0.02, 1], emissive: [0.6, 0.0, 0.0], rough: 0.2 },
};
