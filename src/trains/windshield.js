// 9.0 Real World Quality: regen en sneeuw op de voorruit, met werkende ruitenwisser.
// Druppels leven in meters op het ruitvlak (niet in canvaspixels), zodat grootte, rijwind en wisserbereik kloppen voor elke cabine.
// - inslag: aantal per seconde ∝ neerslag × (1 + snelheid), schuilen (tunnel) = geen nieuwe druppels
// - stilstand: grote druppels zakken langzaam naar beneden; rijdend (> ~30 km/h): de rijwind duwt druppels omhoog en naar de rand,
//   met een kort spoor; kleine druppels blijven plakken
// - sneeuw: vlokken blijven liggen en smelten langzaam (verwarmde ruit)
// - wisser: het werkelijke veegvlak (cirkelsector rond het scharnier, tussen vorige en huidige hoek) wordt schoongeveegd
// Het tekenen gebeurt met twee vooraf getekende sprites (druppel met lichtbreking-look, vlok), dus goedkoop per frame.
import * as THREE from 'three';

function sprite(kind) {
  const S = 64, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d'), r = S / 2;
  if (kind === 'snow') { const g = x.createRadialGradient(r, r, 0, r, r, r); g.addColorStop(0, 'rgba(255,255,255,0.95)'); g.addColorStop(0.55, 'rgba(240,245,255,0.75)'); g.addColorStop(1, 'rgba(230,238,250,0)'); x.fillStyle = g; x.fillRect(0, 0, S, S); return c; }
  // waterdruppel: lichte lens met donkere onderrand (lichtbreking keert het beeld om) en een heldere glinstering boven
  let g = x.createRadialGradient(r, r * 0.9, r * 0.2, r, r, r); g.addColorStop(0, 'rgba(215,228,240,0.22)'); g.addColorStop(0.7, 'rgba(165,185,205,0.38)'); g.addColorStop(0.92, 'rgba(35,45,55,0.75)'); g.addColorStop(1, 'rgba(40,50,60,0)');
  x.fillStyle = g; x.beginPath(); x.arc(r, r, r, 0, 7); x.fill();
  g = x.createLinearGradient(0, r, 0, S); g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(1, 'rgba(255,255,255,0.35)'); x.fillStyle = g; x.beginPath(); x.arc(r, r * 1.15, r * 0.7, 0, Math.PI); x.fill();
  x.fillStyle = 'rgba(255,255,255,0.85)'; x.beginPath(); x.arc(r * 0.68, r * 0.62, r * 0.16, 0, 7); x.fill();
  return c;
}
let SPR = null;

export class WindshieldRain {
  // mesh: het regenvlak (PlaneGeometry of vierhoek met uv zoals cab.quadGeo); canvas + texture: de canvastextuur van dat vlak
  // wiper: { group, arm, armHalf } – scharnier = group, top van de arm = arm-lokaal (0, armHalf, 0)
  constructor(mesh, canvas, texture, wiper) {
    this.mesh = mesh; this.cv = canvas; this.ctx = canvas.getContext('2d'); this.tex = texture; this.wiper = wiper;
    this.drops = []; this.max = 900; this.tDraw = 0; this.prevAng = null; this.light = 1; this.wipes = 0;
    const p = mesh.geometry.attributes.position, v = (i) => new THREE.Vector3().fromBufferAttribute(p, i);
    this.A = v(0); this.B = v(1); this.C = v(2); this.eu = this.B.clone().sub(this.A); this.ev = this.A.clone().sub(this.C);
    this.wM = this.eu.length(); this.hM = this.ev.length();
    const uu = this.eu.dot(this.eu), uv = this.eu.dot(this.ev), vv = this.ev.dot(this.ev); this.det = uu * vv - uv * uv; this.g = [uu, uv, vv];
    SPR ||= { rain: sprite('rain'), snow: sprite('snow') };
  }
  // punt in wereldruimte → meters op de ruit (x langs de breedte, y van onder naar boven)
  toGlass(world) { const l = this.mesh.worldToLocal(world.clone()).sub(this.C), a = l.dot(this.eu), b = l.dot(this.ev), [uu, uv, vv] = this.g;
    const u = (vv * a - uv * b) / this.det, v = (uu * b - uv * a) / this.det; return { x: u * this.wM, y: v * this.hM }; }
  bladeAngle() { const W = this.wiper; if (!W) return null; W.group.updateWorldMatrix(true, true);
    const p = this.toGlass(W.group.getWorldPosition(new THREE.Vector3())), t = this.toGlass(W.arm.localToWorld(new THREE.Vector3(0, W.armHalf, 0)));
    return { p, ang: Math.atan2(t.y - p.y, t.x - p.x), len: Math.hypot(t.x - p.x, t.y - p.y) }; }
  // dt in s; env: { rain, snow, speed (m/s), shelter 0..1, light 0..1, wiping }
  update(dt, env) {
    const rain = (env.rain || 0) * (1 - (env.shelter || 0)), snow = (env.snow || 0) * (1 - (env.shelter || 0)), v = Math.abs(env.speed || 0); this.light = env.light ?? 1;
    // inslag: meer druppels bij hogere snelheid (je rijdt de regen in)
    const rate = (rain * 70 + snow * 45) * (1 + v / 25) * this.wM * this.hM; this.acc = (this.acc || 0) + rate * dt;
    while (this.acc >= 1 && this.drops.length < this.max) { this.acc -= 1; const isSnow = snow > rain;
      this.drops.push({ x: Math.random() * this.wM, y: Math.random() * this.hM, r: isSnow ? 0.004 + Math.random() * 0.006 : 0.0025 + Math.random() ** 2 * 0.009, snow: isSnow, life: 1, px: null, py: null }); }
    if (this.acc > 1) this.acc = 1;
    const air = Math.max(0, v - 8), cx = this.wM / 2;
    for (const d of this.drops) { d.px = d.x; d.py = d.y;
      if (d.snow) { d.life -= dt * 0.025; if (air > 12) { d.y += air * 0.0012 * dt * 60 * 0.05; } continue; }
      const big = d.r > 0.0045; // kleine druppels blijven plakken
      if (air > 0 && big) { const k = air * air * 0.00004 * (d.r / 0.005); d.y += k * dt * 60 * 0.4; d.x += Math.sign(d.x - cx) * k * dt * 60 * 0.15; }
      else if (big && v < 3) d.y -= d.r * 1.2 * dt * 60 * 0.08;
    }
    // wisser: veegvlak tussen vorige en huidige bladhoek
    this.mesh.updateWorldMatrix(true, false);
    const B = env.wiping || this.prevAng !== null ? this.bladeAngle() : null;
    if (B && this.prevAng !== null) { let a0 = this.prevAng, a1 = B.ang; if (Math.abs(a1 - a0) > 1e-4) { if (a0 > a1) [a0, a1] = [a1, a0]; a0 -= 0.03; a1 += 0.03;
      const before = this.drops.length; this.drops = this.drops.filter(d => { const dx = d.x - B.p.x, dy = d.y - B.p.y, r = Math.hypot(dx, dy); if (r < B.len * 0.18 || r > B.len * 1.02) return true; const a = Math.atan2(dy, dx); return a < a0 || a > a1; });
      this.wipes += before - this.drops.length; } }
    this.prevAng = B ? B.ang : null;
    this.drops = this.drops.filter(d => d.life > 0 && d.y > -0.02 && d.y < this.hM + 0.02 && d.x > -0.02 && d.x < this.wM + 0.02);
    this.tDraw += dt; if (this.tDraw >= 0.05) { this.tDraw = 0; this.draw(); }
  }
  draw() {
    const c = this.ctx, W = this.cv.width, H = this.cv.height, sx = W / this.wM, sy = H / this.hM; c.clearRect(0, 0, W, H);
    const L = Math.max(0.25, Math.min(1, this.light));
    for (const d of this.drops) { const x = d.x * sx, y = (this.hM - d.y) * sy, rw = d.r * sx, rh = d.r * sy;
      if (!d.snow && d.px !== null && (Math.abs(d.x - d.px) + Math.abs(d.y - d.py)) > d.r * 0.2) { // spoor van een bewegende druppel
        c.strokeStyle = `rgba(190,205,220,${0.22 * L})`; c.lineWidth = Math.max(1, rw * 0.9); c.beginPath(); c.moveTo(x, y); c.lineTo(x - (d.x - d.px) * sx * 6, y + (d.y - d.py) * sy * 6); c.stroke(); }
      c.globalAlpha = (d.snow ? Math.min(1, d.life * 1.5) : 1) * (0.55 + 0.45 * L); c.drawImage(d.snow ? SPR.snow : SPR.rain, x - rw, y - rh, rw * 2, rh * 2); c.globalAlpha = 1; }
    this.tex.needsUpdate = true;
  }
  stats() { return { drops: this.drops.length, wiped: this.wipes, glass: [+this.wM.toFixed(2), +this.hM.toFixed(2)] }; }
}
