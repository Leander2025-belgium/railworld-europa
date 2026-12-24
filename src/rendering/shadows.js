// 10.0 Betere dynamische schaduwen zonder extra draw calls (de prestatiewinst blijft): één zonneschaduwkaart, maar
//  1) vooruit geschoven in de horizontale kijkrichting: het schaduwvak bedekt wat de speler ziet i.p.v. half achter hem;
//  2) texel-stabiel: het middelpunt wordt in lichtruimte op hele schaduwtexels afgerond, zodat schaduwranden niet meer
//     kruipen/flikkeren wanneer de camera beweegt (alleen nog bij de trage zonnebeweging).
// Lichtbasis zoals Object3D.lookAt voor camera's: z = lichtrichting (van doel naar licht), x = up × z, y = z × x.
export const SHADOW_AHEAD = 0.5; // fractie van de halve vakbreedte die het vak naar voren schuift
export function lightBasis(p) {
  const n = Math.hypot(p.x, p.y, p.z) || 1, z = [p.x / n, p.y / n, p.z / n];
  let x = [z[2], 0, -z[0]]; let l = Math.hypot(x[0], x[2]); if (l < 1e-6) { x = [1, 0, 0]; l = 1; } x = x.map(v => v / l); // up (0,1,0) × z
  const y = [z[1] * x[2] - z[2] * x[1], z[2] * x[0] - z[0] * x[2], z[0] * x[1] - z[1] * x[0]];
  return { x, y, z };
}
// cam: camerapositie (scène), dir: kijkrichting, p: lichtrichting, ext: halve vakbreedte (m), size: kaartresolutie (texels)
export function shadowCenter(cam, dir, p, ext, size, ahead = SHADOW_AHEAD) {
  const h = Math.hypot(dir.x, dir.z), k = h > 1e-4 ? ext * ahead / h : 0;
  const c = [cam.x + dir.x * k, cam.y, cam.z + dir.z * k];
  const B = lightBasis(p), texel = 2 * ext / Math.max(1, size), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const u = Math.round(dot(c, B.x) / texel) * texel, v = Math.round(dot(c, B.y) / texel) * texel, w = dot(c, B.z);
  return { x: B.x[0] * u + B.y[0] * v + B.z[0] * w, y: B.x[1] * u + B.y[1] * v + B.z[1] * w, z: B.x[2] * u + B.y[2] * v + B.z[2] * w, texel };
}
