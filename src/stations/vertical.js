// 8.0 (P1): generiek verticaal transport in stations - liften met rijdende kooi en schuifdeuren per niveau, roltrappen met
// bewegende treden die de speler meenemen. Werkt op de loopruimte van StationView (floors/blocks/inter) en is puur
// genoeg om in node te testen (zonder renderer: meshes zijn optioneel).
import * as THREE from 'three';

const LIFT_V = 1.0, DOOR_T = 1.2, DWELL = 4;
export class Vertical {
  constructor(sv) { this.sv = sv; this.lifts = []; this.escalators = []; sv.holes = sv.holes || []; }
  // lift: footprint x0..x1 / z0..z1, niveaus (y), deurzijde langs +x of -x ('x+' / 'x-')
  addLift({ x0, x1, z0, z1, levels, door = 'x+', group = null, mats = null }) {
    const sv = this.sv, L = { x0, x1, z0, z1, levels: levels.slice().sort((a, b) => a - b), door, y: levels[0], target: null, state: 'idle', doorOpen: 0, t: 0, queue: [] };
    L.cx = (x0 + x1) / 2; L.cz = (z0 + z1) / 2; L.at = 0;
    sv.holes.push({ x0, x1, z0, z1 });
    L.floor = { x0, x1, z0, z1, y: L.y, lift: L }; sv.floors.push(L.floor);
    const yTop = L.levels[L.levels.length - 1] + 2.7, yBot = L.levels[0];
    const dx = door === 'x+' ? x1 : x0, back = door === 'x+' ? x0 : x1;
    sv.block(back - 0.05, back + 0.05, z0, z1, yBot, yTop, 'liftwall'); sv.block(x0, x1, z0 - 0.05, z0 + 0.05, yBot, yTop, 'liftwall'); sv.block(x0, x1, z1 - 0.05, z1 + 0.05, yBot, yTop, 'liftwall');
    L.doors = L.levels.map((y, i) => { const b = { x0: dx - 0.06, x1: dx + 0.06, z0, z1, y0: y, y1: y + 2.3, tag: 'liftdoor', open: false }; sv.blocks.push(b); return { b, y, i }; });
    const out = door === 'x+' ? 1 : -1;
    L.levels.forEach((y, i) => sv.inter.push({ kind: 'liftcall', lift: L, level: i, x: dx + out * 0.9, z: L.cz, y, label: 'lift' }));
    L.inside = { kind: 'liftgo', lift: L, x: L.cx, z: L.cz, y: L.y, label: 'lift' }; sv.inter.push(L.inside);
    if (group) this._liftMeshes(L, group, mats);
    this.lifts.push(L); return L;
  }
  // roltrap langs x (x0..x1, z0..z1) of langs z (axis 'z': a0..a1 langs z, c0..c1 dwars in x); ya bij het begin (x0/a0),
  // yb bij het einde; dir +1 = vervoert richting einde
  addEscalator(o) {
    const sv = this.sv, axis = o.axis || 'x', speed = o.speed ?? 0.55, dir = o.dir ?? 1;
    const a0 = axis === 'x' ? o.x0 : o.a0, a1 = axis === 'x' ? o.x1 : o.a1, c0 = axis === 'x' ? o.z0 : o.c0, c1 = axis === 'x' ? o.z1 : o.c1;
    if (axis === 'x') sv.ramp(a0, a1, c0, c1, o.ya, o.yb, 'x'); else sv.ramp(c0, c1, a0, a1, o.ya, o.yb, 'z');
    const f = sv.floors[sv.floors.length - 1];
    const E = { axis, a: [Math.min(a0, a1), Math.max(a0, a1)], c: [Math.min(c0, c1), Math.max(c0, c1)], aa: a0, ab: a1, ya: o.ya, yb: o.yb, dir, speed, floor: f, phase: 0 };
    // compatibele velden (x-as)
    if (axis === 'x') Object.assign(E, { x0: E.a[0], x1: E.a[1], z0: E.c[0], z1: E.c[1], xa: a0, xb: a1 }); f.escalator = E;
    if (o.group) this._escMeshes(E, o.group, o.mats);
    this.escalators.push(E); return E;
  }
  call(L, level) { if (!L.queue.includes(level)) L.queue.push(level); }
  // binnen de kooi: naar het volgende niveau (bij twee niveaus: het andere)
  go(L) { const n = L.levels.length; const next = L.at + 1 < n ? L.at + 1 : 0; this.call(L, next); }
  insideLift(p) { for (const L of this.lifts) if (p.x > L.x0 && p.x < L.x1 && p.z > L.z0 && p.z < L.z1 && Math.abs(p.y - L.y) < 1.2) return L; return null; }
  update(dt, player) {
    const P = player && player.space?.sv === this.sv ? player : null;
    for (const L of this.lifts) {
      const riding = P && P.p.x > L.x0 && P.p.x < L.x1 && P.p.z > L.z0 && P.p.z < L.z1 && Math.abs(P.p.y - L.y) < 1.2;
      if (L.state === 'idle') { if (L.queue.length) { const lv = L.queue[0]; if (lv === L.at) { L.queue.shift(); L.state = 'opening'; } else L.state = 'closing'; } }
      else if (L.state === 'opening') { L.doorOpen = Math.min(1, L.doorOpen + dt / DOOR_T); if (L.doorOpen >= 1) { L.state = 'open'; L.t = DWELL; } }
      else if (L.state === 'open') { L.t -= dt; if (L.t <= 0 || L.queue.length) { L.state = 'closing'; } }
      else if (L.state === 'closing') { L.doorOpen = Math.max(0, L.doorOpen - dt / DOOR_T); if (L.doorOpen <= 0) { const lv = L.queue[0]; if (lv == null) L.state = 'idle'; else if (lv === L.at) { L.queue.shift(); L.state = 'opening'; } else { L.target = lv; L.state = 'moving'; } } }
      else if (L.state === 'moving') { const ty = L.levels[L.target], d = ty - L.y, st = Math.sign(d) * Math.min(Math.abs(d), LIFT_V * dt * Math.min(1, 0.4 + Math.abs(d))); L.y += st; if (Math.abs(ty - L.y) < 1e-3) { L.y = ty; L.at = L.target; L.target = null; L.queue.shift(); L.state = 'opening'; } }
      L.floor.y = L.y; L.inside.y = L.y; for (const d of L.doors) d.b.open = d.i === L.at && L.doorOpen > 0.85 && L.state !== 'moving';
      if (riding && L.state === 'moving') P.p.y = L.y;
      if (L.mesh) this._liftAnim(L);
    }
    for (const E of this.escalators) { E.phase = (E.phase + E.speed * dt) % 0.4;
      if (P) { const p = P.p, pa = E.axis === 'x' ? p.x : p.z, pc = E.axis === 'x' ? p.z : p.x;
        if (pa >= E.a[0] && pa <= E.a[1] && pc >= E.c[0] && pc <= E.c[1]) { const t = (pa - E.aa) / (E.ab - E.aa), fy = E.ya + (E.yb - E.ya) * Math.min(1, Math.max(0, t)); if (Math.abs(p.y - fy) < 0.5) { const d = E.dir * Math.sign(E.ab - E.aa) * E.speed * dt; if (E.axis === 'x') P.tryMove(d, 0, null); else P.tryMove(0, d, null); } } }
      if (E.steps) this._escAnim(E); }
  }
  // ---- weergave ----
  _liftMeshes(L, group, M) {
    const glass = M?.glass || new THREE.MeshStandardMaterial({ color: 0x9fb7c6, transparent: true, opacity: 0.28, roughness: 0.05, metalness: 0.1, depthWrite: false });
    const steel = M?.steel || new THREE.MeshStandardMaterial({ color: 0x8d959c, roughness: 0.35, metalness: 0.8 });
    const W = L.x1 - L.x0, D = L.z1 - L.z0, yb = L.levels[0], yt = L.levels[L.levels.length - 1] + 2.7, H = yt - yb;
    const shaft = new THREE.Group(); const add = (g, m, x, y, z, p) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; };
    const back = L.door === 'x+' ? L.x0 : L.x1, dx = L.door === 'x+' ? L.x1 : L.x0;
    add(new THREE.BoxGeometry(0.04, H, D), glass, back, yb + H / 2, L.cz, shaft); add(new THREE.BoxGeometry(W, H, 0.04), glass, L.cx, yb + H / 2, L.z0, shaft); add(new THREE.BoxGeometry(W, H, 0.04), glass, L.cx, yb + H / 2, L.z1, shaft);
    for (const [x, z] of [[L.x0, L.z0], [L.x1, L.z0], [L.x0, L.z1], [L.x1, L.z1]]) add(new THREE.BoxGeometry(0.08, H, 0.08), steel, x, yb + H / 2, z, shaft);
    add(new THREE.BoxGeometry(W + 0.1, 0.12, D + 0.1), steel, L.cx, yt, L.cz, shaft);
    const cab = new THREE.Group(); add(new THREE.BoxGeometry(W - 0.1, 0.08, D - 0.1), M?.floor || new THREE.MeshStandardMaterial({ color: 0x3b3f45, roughness: 0.8 }), 0, -0.04, 0, cab);
    add(new THREE.BoxGeometry(W - 0.1, 0.06, D - 0.1), steel, 0, 2.35, 0, cab); add(new THREE.BoxGeometry(0.04, 0.04, D - 0.3), steel, (back - L.cx) * 0.85, 0.95, 0, cab);
    const lamp = add(new THREE.BoxGeometry(W * 0.5, 0.02, D * 0.5), new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff4d8, emissiveIntensity: 1.2 }), 0, 2.31, 0, cab); void lamp;
    cab.position.set(L.cx, L.y, L.cz); shaft.add(cab);
    L.doorMesh = L.levels.map(y => { const pair = [-1, 1].map(s => add(new THREE.BoxGeometry(0.05, 2.25, D / 2), steel, dx, y + 1.125, L.cz + s * D / 4, shaft)); return pair; });
    group.add(shaft); L.mesh = shaft; L.cab = cab;
  }
  _liftAnim(L) { L.cab.position.y = L.y; const D = L.z1 - L.z0; L.doorMesh.forEach((pair, i) => { const o = i === L.at ? L.doorOpen : 0; pair.forEach((m, k) => { m.position.z = L.cz + (k ? 1 : -1) * (D / 4 + o * D * 0.45); }); }); }
  _escMeshes(E, group, M) {
    const steel = M?.steel || new THREE.MeshStandardMaterial({ color: 0x8d959c, roughness: 0.35, metalness: 0.8 }), dark = new THREE.MeshStandardMaterial({ color: 0x2a2d31, roughness: 0.6, metalness: 0.5 });
    const glass = M?.glass || new THREE.MeshStandardMaterial({ color: 0x9fb7c6, transparent: true, opacity: 0.3, roughness: 0.05, depthWrite: false });
    // lokaal stelsel: u langs de roltrap (aa -> ab), w dwars; daarna gedraaid naar de x- of z-as
    const run = E.ab - E.aa, len = Math.abs(run), rise = E.yb - E.ya, slope = Math.hypot(len, rise), ang = Math.atan2(rise, len), W = E.c[1] - E.c[0], cc = (E.c[0] + E.c[1]) / 2;
    const g = new THREE.Group(); const N = Math.ceil(slope / 0.4) + 1; const sgn = Math.sign(run) || 1;
    E.steps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.4, 0.06, W - 0.16), dark, N); E.steps.frustumCulled = false; E.N = N; g.add(E.steps);
    const truss = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.35, W + 0.1), steel); truss.position.set(len / 2, (E.ya + E.yb) / 2 - 0.25, 0); truss.rotation.z = ang; g.add(truss);
    for (const s of [-1, 1]) { const bal = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.9, 0.03), glass); bal.position.set(len / 2, (E.ya + E.yb) / 2 + 0.5, s * (W / 2 - 0.03)); bal.rotation.z = ang; g.add(bal);
      const rail = new THREE.Mesh(new THREE.BoxGeometry(slope, 0.06, 0.08), dark); rail.position.set(len / 2, (E.ya + E.yb) / 2 + 0.98, s * (W / 2 - 0.03)); rail.rotation.z = ang; g.add(rail); }
    // u-as -> wereldas: x-as: positie aa, richting sgn; z-as: draai zodat lokale +x langs sgn*z wijst
    if (E.axis === 'x') { g.position.set(E.aa, 0, cc); if (sgn < 0) g.rotation.y = Math.PI; } else { g.position.set(cc, 0, E.aa); g.rotation.y = sgn > 0 ? -Math.PI / 2 : Math.PI / 2; }
    group.add(g); E.mesh = g; E._m = new THREE.Matrix4(); E._len = len; E._slope = slope;
  }
  _escAnim(E) { const len = E._len, rise = E.yb - E.ya, sl = E._slope, q = new THREE.Quaternion(), v = new THREE.Vector3(), one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < E.N; i++) { let d = i * 0.4 + (E.dir > 0 ? E.phase : 0.4 - E.phase); if (d > sl) d -= sl; const k = d / sl; v.set(len * k, E.ya + rise * k - 0.02, 0); E._m.compose(v, q, one); E.steps.setMatrixAt(i, E._m); }
    E.steps.instanceMatrix.needsUpdate = true; }
}
// helper voor Player.floorAt: vloeren in een liftschacht tellen niet (alleen de kooi)
// gat zonder levelMin (liftschacht): alle vloeren behalve de kooi; met levelMin (vide boven een roltrap): alleen vlakke vloeren vanaf die hoogte
export const inHole = (holes, x, z, f) => { if (!holes) return false; for (const h of holes) if (x > h.x0 && x < h.x1 && z > h.z0 && z < h.z1) { if (h.levelMin == null) { if (!f || !f.lift) return true; } else if (f && !f.ramp && f.y >= h.levelMin) return true; } return false; };
