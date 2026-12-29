// 9.0 Automatische oogaanpassing (auto-exposure).
// Meet elke 0,5 s de helderheid van het werkelijk getoonde beeld in een centrumgewogen venster (64×36 px, één readPixels)
// en past een belichtingsfactor traag aan: donker → licht snel (≈0,6 s), licht → donker trager (≈2,5 s), zoals het menselijk oog.
// De factor is begrensd (0,7–1,7) zodat de bestaande dag/nacht- en tunnelbelichting leidend blijft (geen 'flitsende' beelden).
const aces = (x) => Math.max(0, (x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14));
let fromHalf = null; // DataUtils.fromHalfFloat (lazy, alleen nodig voor WebGPU)
export class EyeAdapt {
  constructor() { this.k = 1; this.target = 1; this.t = 0; this.last = performance.now(); this.lum = null; this.buf = new Uint8Array(64 * 36 * 4); }
  meter(renderer) {
    const now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now;
    // traag naar het doel (10.1: behalve bij de eerste meting van een rit: dan meteen, het oog was al aangepast)
    const up = this.target > this.k; this.k += (this.target - this.k) * Math.min(1, dt / (up ? 2.5 : 0.6) * 1.0);
    this.t += dt; if (this.t < 0.5 && this.lum0 != null) return; this.t = 0; // 10.1: zonder meting (start van een rit) meteen meten
    try {
      const gl = renderer.getContext(), c = gl.canvas, w = 64, h = 36, x = Math.max(0, (c.width >> 1) - 32), y = Math.max(0, Math.round(c.height * 0.55) - 18);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
      let sum = 0, n = 0; for (let i = 0; i < this.buf.length; i += 16) { const l = (0.2126 * this.buf[i] + 0.7152 * this.buf[i + 1] + 0.0722 * this.buf[i + 2]) / 255; sum += Math.log(0.02 + l); n++; }
      const L = Math.exp(sum / n) - 0.02; this.lum = L; // log-gemiddelde helderheid na tonemapping
      // gewenste weergavehelderheid ≈ 0,42; factor t.o.v. de huidige factor (feedback op het getoonde beeld)
      const want = this.k * Math.pow(0.42 / Math.max(0.03, L), 0.5); this.target = Math.min(1.7, Math.max(0.7, want)); if (this.lum0 == null) { this.lum0 = L; this.k = this.target; } /* 10.1: eerste meting = startwaarde (geen trage aanpassing vanaf 1 bij een start in een tunnel) */
    } catch (e) { this.target = 1; }
  }
  // gemeten weergavehelderheid → nieuw doel (zelfde regel als hierboven)
  setLum(L) { this.lum = L; const want = this.k * Math.pow(0.42 / Math.max(0.03, L), 0.5); this.target = Math.min(1.7, Math.max(0.7, want)); if (this.lum0 == null) { this.lum0 = L; this.k = this.target; } }
  // 9.0 WebGPU: zelfde meting, maar asynchroon op de HDR-scènepass (lineair, vóór tonemapping). ACES + sRGB-benadering
  // geeft de weergavehelderheid; de uitlezing blokkeert de GPU niet (hooguit één tegelijk).
  meterGPU(renderer, rt, exposure, DataUtils) {
    const now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now;
    const up = this.target > this.k; this.k += (this.target - this.k) * Math.min(1, dt / (up ? 2.5 : 0.6));
    this.t += dt; if ((this.t < 0.5 && this.lum0 != null) || this.busy || !rt) return; this.t = 0; this.busy = true; /* 10.1 eindvalidatie: zonder meting meteen meten – bij lage beeldsnelheid (softwarerendering, offscreen) kwam de eerste meting pas na 8–15 s en bleef een tunnelstart bij nacht bijna zwart */ fromHalf = fromHalf || DataUtils?.fromHalfFloat;
    const w = Math.min(64, rt.width), h = Math.min(36, rt.height), x = Math.max(0, (rt.width >> 1) - (w >> 1)), y = Math.max(0, Math.round(rt.height * 0.45) - (h >> 1)); // WebGPU: y van boven
    renderer.readRenderTargetPixelsAsync(rt, x, y, w, h).then((px) => {
      const row = px.length / h, half = px instanceof Uint16Array, byte = px instanceof Uint8Array; let sum = 0, n = 0;
      for (let yy = 0; yy < h; yy += 2) for (let xx = 0; xx < w; xx += 2) { const i = yy * row + xx * 4; let r = px[i], g = px[i + 1], b = px[i + 2];
        if (half && fromHalf) { r = fromHalf(r); g = fromHalf(g); b = fromHalf(b); } else if (byte) { r /= 255; g /= 255; b /= 255; }
        const lin = (0.2126 * r + 0.7152 * g + 0.0722 * b) * (byte ? 1 : exposure), l = byte ? lin : Math.pow(Math.min(1, aces(lin)), 1 / 2.2); sum += Math.log(0.02 + l); n++; }
      if (n) this.setLum(Math.exp(sum / n) - 0.02);
    }).catch(() => { this.target = 1; }).finally(() => { this.busy = false; });
  }
}
