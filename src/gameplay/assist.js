// 8.1 Reizigershulp: 'Speler herstellen' (noodknop), navigatie naar je perron en de ontwikkelaarsweergave van botsingen.
import * as THREE from 'three';
import { pathToPlatform, pathTo } from '../stations/nav.js';
import { settings } from '../core/settings.js';
import { bus } from '../core/util.js';

export function installAssist(game) {
  const P = game.player; const toast = (msg, kind) => bus.emit('toast', { text: msg, kind });
  // ---- noodknop: laatst geldige plek, anders stationsplein / middenpad van het rijtuig ----
  game.recoverPlayer = () => {
    const s = P.space; if (!s) return false; let how = 'last';
    if (!P.recover()) {
      if (s.kind === 'station') { game.enterStationPlaza(s.sv.st); how = 'plaza'; }
      else if (s.kind === 'city') { const st = game.startStation || game.infra.stations.find(x => x.passenger); if (st) game.enterStationPlaza(st); how = 'plaza'; }
      else { const I = s.I, d = I.decks[0]; P.p.x = (I.x0 + I.x1) / 2; P.p.z = 0; P.p.y = d.y; how = 'aisle'; }
    }
    game.nav = null; toast(how === 'last' ? 'Speler hersteld op de laatste geldige plek' : how === 'plaza' ? 'Speler teruggezet op het stationsplein' : 'Speler teruggezet in het middenpad', 'good'); return how;
  };
  // ---- navigatie naar het perron van de eerstvolgende trein (of een gekozen perron) ----
  game.targetPlatform = (sv) => {
    let best = null, bt = 1e12;
    for (const [, v] of game.views) { const sim = v.sim, tr = sim.assign?.[sv.st.id]; if (!tr?.platform) continue; const stop = sim.run?.stops?.find(s => s.station === sv.st.id); const tt = stop?.dep ?? stop?.arr ?? 1e11; if (tt >= game.time - 60 && tt < bt) { bt = tt; best = { pl: tr.platform, train: sim }; } }
    return best || (sv.st.platforms[0] ? { pl: sv.st.platforms[0], train: null } : null);
  };
  game.pathTo = (goal, o) => P.space?.kind === 'station' ? pathTo(P.space.sv, { ...P.p }, goal, o) : null;
  game.navToPlatform = (pl) => {
    const s = P.space; if (s?.kind !== 'station') { toast('Navigatie werkt in een station', 'bad'); return null; }
    const sv = s.sv, tgt = pl ? { pl, train: null } : game.targetPlatform(sv); if (!tgt) return null;
    const path = pathToPlatform(sv, { ...P.p }, tgt.pl);
    if (!path) { game.nav = null; toast('Geen looproute gevonden', 'bad'); return null; }
    const idx = sv.st.platforms.indexOf(tgt.pl) + 1;
    game.nav = { sv, pl: tgt.pl, path, i: 1, done: (p) => { const zc = (tgt.pl.lat0 + tgt.pl.lat1) / 2; return Math.abs(p.z - zc) < Math.abs(tgt.pl.lat1 - tgt.pl.lat0) / 2 && Math.abs(p.y - 0.76) < 0.3; }, label: `Perron ${idx}` + (tgt.train ? ` (${tgt.train.run?.line || tgt.train.id} → ${tgt.train.run?.dest || ''})` : '') };
    navMarkers(); return game.nav;
  };
  // 9.0: navigatie naar een gekozen doel: elk perron, winkel/kiosk, ticketautomaat of uitgang (stationsplein)
  game.navTargets = () => { const s = P.space; if (s?.kind !== 'station') return []; const sv = s.sv, out = [];
    sv.st.platforms.forEach((pl, i) => out.push({ id: 'pl:' + i, kind: 'platform', label: `Perron ${i + 1}`, pl }));
    // 9.0: navigatie naar een specifieke trein: de eerstvolgende vertrekken (ook treinen die nog niet getekend worden)
    const hm = (t) => { const m = Math.floor(((t % 86400) + 86400) % 86400 / 60); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
    const deps = []; for (const sim of game.traffic?.trains || []) { const tr = sim.assign?.[sv.st.id]; if (!tr?.platform) continue; const stop = sim.run?.stops?.find(x => x.station === sv.st.id); const tt = stop?.dep ?? stop?.arr; if (tt == null || tt < game.time - 60 || tt > game.time + 3 * 3600) continue; deps.push({ tt, pl: tr.platform, sim }); }
    deps.sort((x, y) => x.tt - y.tt).slice(0, 5).forEach((d, k) => { const n = sv.st.platforms.indexOf(d.pl) + 1; out.push({ id: 'tr:' + k, kind: 'train', label: `🚆 ${d.sim.run?.line || d.sim.id} → ${d.sim.run?.dest || '?'} ${hm(d.tt)} · perron ${n}`, pl: d.pl, train: d.sim }); });
    const seen = new Set(); for (const it of sv.inter || []) { if (it.kind !== 'shop' && it.kind !== 'ticket') continue; const key = it.kind + (it.name || '') + Math.round(it.x / 20); if (seen.has(key)) continue; seen.add(key);
      out.push({ id: 'it:' + out.length, kind: it.kind, label: it.kind === 'ticket' ? 'Ticketautomaat' : `Winkel: ${it.name || 'kiosk'}`, pt: it.door ? { x: it.door.x, y: it.y, z: it.door.z } : it }); }
    const ex = sv.nodes?.plaza || sv.nodes?.plazaFront || sv.nodes?.entrance; if (ex) out.push({ id: 'exit', kind: 'exit', label: 'Uitgang / stationsplein', pt: ex });
    return out; };
  game.navTo = (id) => { const T = game.navTargets().find(t => t.id === id); if (!T) return null; if (T.kind === 'platform') return game.navToPlatform(T.pl); if (T.kind === 'train') { const N = game.navToPlatform(T.pl); if (N) N.label = T.label.replace(/^🚆 /, ''); return N; }
    const sv = P.space.sv, q = T.pt, R = T.kind === 'exit' ? 4 : 2.6, near = (n) => Math.hypot(n.x - q.x, n.z - q.z) < R && Math.abs(n.y - q.y) < 0.7;
    const path = pathTo(sv, { ...P.p }, near); if (!path) { game.nav = null; navMarkers(); toast('Geen looproute gevonden naar ' + T.label, 'bad'); return null; }
    game.nav = { sv, path, i: 1, label: T.label, done: (p) => Math.hypot(p.x - q.x, p.z - q.z) < R + 0.8 && Math.abs(p.y - q.y) < 0.8 }; navMarkers(); return game.nav; };
  let markers = null;
  function navMarkers() { if (markers) { markers.parent?.remove(markers); markers = null; } const N = game.nav; if (!N) return;
    markers = new THREE.Group(); const m = new THREE.MeshBasicMaterial({ color: 0x29d36a, transparent: true, opacity: 0.85, depthWrite: false }); const g = new THREE.ConeGeometry(0.22, 0.5, 8); g.rotateX(Math.PI / 2);
    for (let i = 1; i < N.path.length; i++) { const a = N.path[i - 1], b = N.path[i], L = Math.hypot(b.x - a.x, b.z - a.z, b.y - a.y); const n = Math.max(1, Math.floor(L / 3));
      for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, c = new THREE.Mesh(g, m); c.position.set(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t + 0.08, a.z + (b.z - a.z) * t); c.lookAt(c.position.x + (b.x - a.x), c.position.y + (b.y - a.y), c.position.z + (b.z - a.z)); c.renderOrder = 5; markers.add(c); } }
    N.sv.group.add(markers); }
  game.navUpdate = () => {
    const N = game.nav; if (!N) return null; const s = P.space; if (s?.kind !== 'station' || s.sv !== N.sv) { game.nav = null; navMarkers(); return null; }
    while (N.i < N.path.length - 1 && Math.hypot(N.path[N.i].x - P.p.x, N.path[N.i].z - P.p.z) < 1.5) N.i++;
    const w = N.path[N.i]; const on = N.done(P.p);
    if (on) { game.nav = null; navMarkers(); toast(`${N.label}: aangekomen`, 'good'); return null; }
    let rest = Math.hypot(w.x - P.p.x, w.z - P.p.z); for (let i = N.i + 1; i < N.path.length; i++) rest += Math.hypot(N.path[i].x - N.path[i - 1].x, N.path[i].z - N.path[i - 1].z);
    const ang = Math.atan2(w.z - P.p.z, w.x - P.p.x) - P.yaw; const rel = Math.atan2(Math.sin(ang), Math.cos(ang)); const arrows = ['⬆', '↗', '➡', '↘', '⬇', '↙', '⬅', '↖'];
    const arrow = arrows[((Math.round(rel / (Math.PI / 4)) % 8) + 8) % 8]; const vert = w.y > P.p.y + 0.4 ? ' · trap op' : w.y < P.p.y - 0.4 ? ' · trap af' : '';
    return `🧭 ${N.label}: ${arrow} ${Math.round(rest)} m${vert}`;
  };
  // ---- ontwikkelaarsmodus: botsingsvolumes en vloeren tonen ----
  let dbg = null, dbgFor = null;
  game.collisionDebug = (on = !dbg) => {
    if (dbg) { dbg.parent?.remove(dbg); dbg.traverse(o => { o.geometry?.dispose?.(); }); dbg = null; dbgFor = null; }
    if (!on) return false; const s = P.space; if (!s) return false; dbg = new THREE.Group(); dbg.name = 'collisionDebug';
    const mat = (c, o) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, wireframe: o > 0.5 });
    const mB = mat(0xff3030, 0.9), mO = mat(0xffd000, 0.9), mF = mat(0x20c060, 0.18), mR = mat(0x3090ff, 0.3), mC = mat(0xff00ff, 0.35);
    const box = (x0, x1, y0, y1, z0, z1, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(Math.max(0.02, x1 - x0), Math.max(0.02, y1 - y0), Math.max(0.02, z1 - z0)), m); b.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); dbg.add(b); };
    const floors = s.kind === 'station' ? s.sv.floors : s.I.floors || [], blocks = s.kind === 'station' ? s.sv.blocks : s.I.col || [];
    for (const f of floors) { if (f.ramp) { const r = f.ramp; box(f.x0, f.x1, Math.min(r.ya, r.yb), Math.max(r.ya, r.yb), f.z0, f.z1, mR); } else box(f.x0, f.x1, f.y - 0.02, f.y, f.z0, f.z1, mF); for (const c of f.cuts || []) box(c.x0, c.x1, f.y, f.y + 0.05, c.z0, c.z1, mC); }
    for (const b of blocks) box(b.x0, b.x1, b.y0, b.y1, b.z0, b.z1, b.open ? mO : mB);
    (s.kind === 'station' ? s.sv.group : s.car.body).add(dbg); dbgFor = s.kind === 'station' ? s.sv : s.car; return dbg.children.length;
  };
  game.assistFrame = () => {
    if (dbg || settings.devCollision) { const s = P.space, ref = s && (s.kind === 'station' ? s.sv : s.kind === 'city' ? null : s.car); if (ref !== dbgFor) game.collisionDebug(!!ref); }
  };
}
