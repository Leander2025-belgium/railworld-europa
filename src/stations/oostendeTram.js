// 10.0 Premium Oostende – Kusttramhalte 'Oostende Station' + overstapinformatie trein / tram / bus.
// BRONNEN / EERLIJKHEID:
//  - De perrons volgen de ECHTE perronlijnen 'Oostende Station' (OSM 'platform', lijnvorm) uit data/world/city/oostende.json; de
//    zijde van het spoor komt uit de echte tramsporen in dezelfde data. Perronhoogte (0,28 m), breedte (2,6 m), abri's, DRIS-palen
//    en verlichting zijn GESCHAT (typische Kusttramhalte), zonder merklogo's.
//  - De trams zelf (kusttram.js) rijden al over het echte net en halteren hier; hun frequentie is een BENADERING (geen De Lijn-GTFS).
//  - Busvertrekken volgen het benaderde patroon uit oostendeSquare.js (geen lijnnummers of bestemmingen: die zijn niet bekend).
import * as THREE from 'three';
import { colorMat, emissiveMat, mat } from '../rendering/materials.js';
import { lampMat100, addPools } from './light100.js';
import { ORIGIN } from '../world/origin.js';
import { busState, BUS_BAYS } from './oostendeSquare.js';

export const PLAT_W = 2.6, PLAT_H = 0.28;
export const TRANSFER_NOTE = 'Tram/bus: benadering – geen officiële dienstregeling';

function segDist(px, pz, ax, az, bx, bz) { const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L2)); const x = ax + dx * t, z = az + dz * t; return { d: Math.hypot(px - x, pz - z), x, z, t }; }
// echte perronlijnen + zijde van het dichtstbijzijnde tramspoor (wereld-xz van het routevlak)
export function tramPlatforms(city, name = /oostende station/i) {
  const trams = city.roads.filter(r => r.t === 'rail' && r.cls === 'tram'), out = [];
  for (const i of city.infra) { if (!i.line || i.poly || i.c !== 'platform' || !name.test(i.n) || i.line.length < 2) continue;
    const A = i.line[0], B = i.line[i.line.length - 1], L = Math.hypot(B[0] - A[0], B[1] - A[1]); if (L < 8) continue;
    const mx = (A[0] + B[0]) / 2, mz = (A[1] + B[1]) / 2; let best = null;
    for (const r of trams) for (let k = 1; k < r.P.length; k++) { const s = segDist(mx, mz, r.P[k - 1][0], r.P[k - 1][1], r.P[k][0], r.P[k][1]); if (!best || s.d < best.d) best = s; }
    if (!best || best.d > 12) continue;
    const tx = (B[0] - A[0]) / L, tz = (B[1] - A[1]) / L; let nx = -tz, nz = tx; if ((mx - best.x) * nx + (mz - best.z) * nz < 0) { nx = -nx; nz = -nz; } // normaal weg van het spoor
    const shift = Math.max(0, 1.45 + PLAT_W / 2 - best.d); // perronrand minstens 1,45 m uit de spooras (omgrenzingsprofiel tram)
    out.push({ A: [A[0] + nx * shift, A[1] + nz * shift], B: [B[0] + nx * shift, B[1] + nz * shift], L, n: [nx, nz], track: best.d + shift, name: i.n }); }
  return out;
}
// volgende busvertrekken uit het benaderde patroon: { time, bay }
export function busDepartures(t, n = 4) { const out = [];
  for (let k = 0; k < 5; k++) { for (let c = 0; c < 3; c++) { const P = 420, base = Math.floor((t + k * 84) / P) * P - k * 84 + c * P, D = 120 + (k * 37) % 90, dep = base + 45 + D; if (dep < t) continue; out.push({ time: dep, bay: [0, 2, 4, 6, 8][k] + 1 }); break; } }
  return out.sort((a, b) => a.time - b.time).slice(0, n); }
// rijen voor het overstapbord: treinen (dienstregeling van de simulatie), Kusttram (benadering), bus (benadering)
export function transferRows(t, deps = [], tram = [], n = 4) {
  const tr = deps.filter(d => (d.time ?? d.dep) >= t - 30).slice(0, n).map(d => ({ mode: 'trein', time: d.time ?? d.dep, line: d.train || d.type || '', dest: d.dest || d.to || '', where: d.track ? 'spoor ' + d.track : '', delay: d.delay || 0, sim: false }));
  const tm = tram.filter(d => d.time >= t - 30).slice(0, n).map(d => ({ mode: 'tram', time: d.time, line: 'Kusttram', dest: d.dest, where: 'tramhalte', delay: 0, sim: true }));
  const bu = busDepartures(t, n).map(d => ({ mode: 'bus', time: d.time, line: 'Bus', dest: 'zie haltebord', where: 'busperron ' + d.bay, delay: 0, sim: true }));
  return { trein: tr, tram: tm, bus: bu };
}
const hm = (s) => { s = Math.floor(((s % 86400) + 86400) % 86400); return String(Math.floor(s / 3600)).padStart(2, '0') + ':' + String(Math.floor(s / 60) % 60).padStart(2, '0'); };
export function drawTransfer(c, W, H, t, rows) {
  c.fillStyle = '#0d1b3d'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffffff'; c.font = 'bold 38px sans-serif'; c.fillText('Overstappen · Correspondances', 24, 50); c.font = '28px sans-serif'; c.fillText(hm(t), W - 110, 50);
  const cols = [['🚆 Trein', rows.trein], ['🚋 Kusttram', rows.tram], ['🚌 Bus', rows.bus]]; let y = 100;
  for (const [title, R] of cols) { c.fillStyle = '#f2c94c'; c.font = 'bold 28px sans-serif'; c.fillText(title, 24, y); y += 34; c.font = '26px sans-serif';
    if (!R.length) { c.fillStyle = '#9fb0d0'; c.fillText('geen vertrekken', 40, y); y += 32; }
    for (const r of R.slice(0, 3)) { c.fillStyle = '#ffffff'; c.fillText(hm(r.time), 40, y); c.fillText((r.line + ' ' + r.dest).slice(0, 34), 140, y); c.fillStyle = r.delay > 60 ? '#ff6b5b' : '#9fd09f'; c.fillText(r.delay > 60 ? '+' + Math.round(r.delay / 60) + "'" : r.where, 700, y); y += 30; }
    y += 6; }
  c.fillStyle = '#9fb0d0'; c.font = '20px sans-serif'; c.fillText(TRANSFER_NOTE, 24, H - 14);
}
function drawDris(c, W, H, t, deps) {
  c.fillStyle = '#05070a'; c.fillRect(0, 0, W, H); c.fillStyle = '#ffb000'; c.font = 'bold 30px monospace'; c.fillText('Oostende Station', 14, 36); c.font = '26px monospace';
  deps.slice(0, 3).forEach((d, i) => { const m = Math.max(0, Math.round((d.time - t) / 60)); c.fillText(('→ ' + d.dest).padEnd(16).slice(0, 16), 14, 80 + i * 40); c.fillText(m === 0 ? 'nu' : m + "'", W - 80, 80 + i * 40); });
  c.fillStyle = '#7a6a40'; c.font = '16px monospace'; c.fillText('benadering', 14, H - 10);
}

// opbouw in het stationsstelsel; sv = StationView, city = CityData, kusttram = Kusttram-net (optioneel, voor DRIS)
export function buildTramStop(sv, city, state, getTram) {
  sv.group.updateMatrixWorld(true); const V = THREE.Vector3, inv = new THREE.Matrix4().copy(sv.group.matrixWorld).invert();
  const loc = (x, z) => new V(x - ORIGIN.x, 0, z - ORIGIN.z).applyMatrix4(inv), yW = (x, z) => city.ctx?.H ? city.ctx.H(x, z) : (sv.W?.terrain?.height?.(x, z) ?? 0);
  const yL = (y) => new V(0, y, 0).applyMatrix4(inv).y;
  const plats = tramPlatforms(city); const g = new THREE.Group(); g.name = 'oostendeTram'; sv.group.add(g);
  const conc = mat('concrete'), kerbM = colorMat(0xd8d4ca, 0.7), tactile = colorMat(0xe7e2d6, 0.8), steel = colorMat(0x6f777d, 0.45, 0.6), roofM = colorMat(0x2b2f33, 0.5, 0.4), glass = mat('glass'), white = colorMat(0xffffff, 0.5);
  const box = (m, sx, sy, sz, x, y, z, yaw = 0, par = g) => { const me = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m); me.position.set(x, y, z); me.rotation.y = yaw; me.castShadow = me.receiveShadow = true; par.add(me); return me; };
  let lampM = null; const LAMP = () => lampM ||= lampMat100(emissiveMat(0xffe6bf, 1.2).clone());
  const pools = [], dris = []; (city.platforms100 ||= []);
  for (const p of plats) {
    const [ax, az] = p.A, [bx, bz] = p.B, mx = (ax + bx) / 2, mz = (az + bz) / 2, y0 = yW(mx, mz), top = y0 + PLAT_H;
    city.platforms100.push({ ax, az, bx, bz, hw: PLAT_W / 2, top }); // beloopbaar in de stad (cityWalk.cityFloor)
    const a = loc(ax, az), b = loc(bx, bz), L = a.distanceTo(b), cx = (a.x + b.x) / 2, cz = (a.z + b.z) / 2, yaw = Math.atan2(-(b.z - a.z), b.x - a.x);
    const ny = yL(y0); const nl = new V(p.n[0], 0, p.n[1]).transformDirection(inv); // weg van het spoor (lokaal)
    const grp = new THREE.Group(); grp.position.set(cx, ny, cz); grp.rotation.y = yaw; g.add(grp);
    const sideZ = (new V(0, 0, 1).applyAxisAngle(new V(0, 1, 0), yaw)).dot(nl) > 0 ? 1 : -1; // lokale z van de perrongroep die weg van het spoor wijst
    box(conc, L, PLAT_H, PLAT_W, 0, PLAT_H / 2, 0, 0, grp); box(mat('paving'), L + 4, 0.06, 4, 0, 0.03, sideZ * (PLAT_W / 2 + 2), 0, grp); // stoep achter het perron box(kerbM, L, 0.02, 0.3, 0, PLAT_H + 0.005, -sideZ * (PLAT_W / 2 - 0.15), 0, grp); box(tactile, L, 0.02, 0.6, 0, PLAT_H + 0.008, -sideZ * (PLAT_W / 2 - 0.8), 0, grp);
    // abri in het midden, aan de kant weg van het spoor
    const sz = sideZ * (PLAT_W / 2 - 0.35); box(roofM, 6, 0.12, 1.9, 0, PLAT_H + 2.6, sz - sideZ * 0.6, 0, grp); box(glass, 6, 2.2, 0.04, 0, PLAT_H + 1.3, sz, 0, grp);
    for (const e of [-1, 1]) { box(steel, 0.08, 2.6, 0.08, e * 2.9, PLAT_H + 1.3, sz, 0, grp); box(glass, 0.04, 2.2, 1.2, e * 2.95, PLAT_H + 1.3, sz - sideZ * 0.6, 0, grp); }
    box(colorMat(0x7a5a3a, 0.7), 3.2, 0.06, 0.4, 0, PLAT_H + 0.48, sz - sideZ * 0.3, 0, grp);
    // halte-zuil met naam en DRIS
    const pole = box(steel, 0.12, 3.1, 0.12, L / 2 - 4, PLAT_H + 1.55, 0, 0, grp); const nameB = box(white, 1.2, 0.36, 0.06, L / 2 - 4, PLAT_H + 3.0, 0, 0, grp);
    if (typeof document !== 'undefined') { const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256; const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; sv.textures?.push(tex);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })); scr.position.set(L / 2 - 4, PLAT_H + 2.25, 0.07); grp.add(scr); box(colorMat(0x1a1a1a, 0.5), 1.5, 0.8, 0.1, L / 2 - 4, PLAT_H + 2.25, 0, 0, grp);
      const scr2 = scr.clone(); scr2.rotation.y = Math.PI; scr2.position.z = -0.07; grp.add(scr2); dris.push({ cv, ctx: cv.getContext('2d'), tex });
      const nc = document.createElement('canvas'); nc.width = 256; nc.height = 80; const nx = nc.getContext('2d'); nx.fillStyle = '#ffffff'; nx.fillRect(0, 0, 256, 80); nx.strokeStyle = '#1b3d8f'; nx.lineWidth = 6; nx.strokeRect(3, 3, 250, 74); nx.fillStyle = '#1b3d8f'; nx.font = 'bold 30px sans-serif'; nx.textAlign = 'center'; nx.fillText('Oostende Station', 128, 52);
      const nt = new THREE.CanvasTexture(nc); nt.colorSpace = THREE.SRGBColorSpace; sv.textures?.push(nt); const nm = new THREE.MeshBasicMaterial({ map: nt }); for (const e of [1, -1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.15, 0.34), nm); pl.position.set(L / 2 - 4, PLAT_H + 3.0, e * 0.035); if (e < 0) pl.rotation.y = Math.PI; grp.add(pl); } }
    void nameB; void pole;
    // lantaarns aan beide einden (lichtplassen 's avonds)
    grp.updateMatrix(); for (const e of [-1, 1]) { const lx = e * (L / 2 - 1.2), lz = sideZ * (PLAT_W / 2 - 0.25); box(steel, 0.1, 5, 0.1, lx, PLAT_H + 2.5, lz, 0, grp); box(LAMP(), 0.5, 0.12, 0.25, lx, PLAT_H + 5, lz - sideZ * 0.2, 0, grp);
      const w = new V(lx, PLAT_H, lz).applyMatrix4(grp.matrix); pools.push({ x: w.x, y: w.y, z: w.z, r: 6 }); }
  }
  if (pools.length) addPools(g, pools);
  state.tramStops = plats.length; state.tramPlatforms = plats;
  { let last = -99; sv.updaters.push((dt, game) => { const t = game.time ?? 0; if (Math.abs(t - last) < 5) return; last = t; const k = getTram?.(game); const deps = k?.departures ? k.departures('Oostende Station', t, 4) : []; state.tramDeps = deps;
    for (const d of dris) { d.ctx.save(); drawDris(d.ctx, 512, 256, t, deps); d.ctx.restore(); d.tex.needsUpdate = true; } }); }
  return plats.length;
}

// overstapborden (hal + plein); tekenfunctie via StationView.updateDisplays (d.draw)
export function addTransferBoard(sv, state, x, y, z, rot, w = 4, groundY = null) {
  if (typeof document === 'undefined' || !sv.board) return false; sv.board(x, y, z, rot, w, 'transfer', false); const d = sv.displays[sv.displays.length - 1];
  if (groundY != null) { const pm = colorMat(0x2b2f33, 0.5, 0.5), h = y - w / 4 - groundY; for (const e of [-1, 1]) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, h, 8), pm); p.position.set(x + Math.cos(rot) * e * w * 0.4, groundY + h / 2, z - Math.sin(rot) * e * w * 0.4); p.translateZ?.(0); sv.group.add(p); } }
  d.draw = (c, W, H, now, deps) => drawTransfer(c, W, H, now, transferRows(now, deps || [], state.tramDeps || []));
  return true;
}
