// 9.7: koplampbundel met een echte lichtverdeling (lichtsjabloon / "light cookie") in plaats van een egale spotkegel.
// Een gewone spot op 1,6 m hoogte verlicht de grond vlak voor de neus ~100× sterker dan op 70 m (afstand^decay en
// invalshoek): dat gaf de witte vlek vóór de trein. Echte koplampen richten hun lichtsterkte op de horizon en sturen
// weinig licht steil naar beneden. Dit profiel doet hetzelfde: de verlichtingssterkte op de grond is tot de reikwijdte
// ongeveer gelijk; boven de horizon blijft licht voor seinen, bovenleiding en bomen. Werkt in WebGL2 en WebGPU (SpotLight.map).

// u, v ∈ [-1, 1]: positie in de bundel (v > 0 = omhoog). halfAngle = SpotLight.angle; h = hoogte van de lamp;
// reach = afstand waarop de bundel de grond raakt (richtpunt); decay = SpotLight.decay.
// surf = hoogte van het verlichte oppervlak onder de lamp waarvoor de bundel gelijkmatig is: 0,8 m dekt ook een perron
// (≈ 0,76 m boven de sporen), dat anders vlak naast de neus fel overbelicht werd; de lagere spoorbedding wordt dan vlakbij iets donkerder.
export function beamProfile(u, v, { halfAngle = 0.36, h = 1.6, surf = 0.8, reach = 70, decay = 1.6, floor = 0.0015, up = 0.55 } = {}) {
  const tanH = Math.tan(halfAngle), alpha = Math.atan(h / reach);
  const theta = alpha - Math.atan(v * tanH); // neerwaartse hoek t.o.v. de horizon
  let g;
  if (theta <= 0.002) g = up;
  else {
    const d = surf / Math.tan(theta), dR = surf / Math.tan(alpha); // waar deze straal (en het richtpunt) het oppervlak raakt
    // gelijke verlichting van het oppervlak: E ∝ I·sinθ / r^decay → I ∝ r^decay / sinθ, genormaliseerd op het richtpunt
    const r = Math.hypot(d, surf), rR = Math.hypot(dR, surf);
    g = Math.min(1, Math.pow(r / rR, decay) * Math.sin(alpha) / Math.sin(theta));
    if (d > dR) g = Math.max(g, up); // tussen richtpunt en horizon: vol licht, overgaand in het bovenste deel
  }
  const psi = Math.atan(u * tanH); const fx = 0.25 + 0.75 * Math.exp(-((psi / (halfAngle * 0.8)) ** 2)); // breder dan hoog, zachte rand
  return Math.max(floor, g) * fx;
}

// half-float datatextuur: ook de zeer lage waarden steil naar beneden blijven nauwkeurig (8-bit canvas was te grof)
export function makeBeamTexture(THREE, opts, size = 64) {
  const data = new Uint16Array(size * size * 4); const H = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x + 0.5) / size * 2 - 1, v = (y + 0.5) / size * 2 - 1; // DataTexture: rij 0 = onderaan (v = -1)
    const h = H(Math.min(1, beamProfile(u, v, opts))); const i = (y * size + x) * 4; data[i] = data[i + 1] = data[i + 2] = h; data[i + 3] = H(1);
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.HalfFloatType); t.minFilter = THREE.LinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; return t;
}
