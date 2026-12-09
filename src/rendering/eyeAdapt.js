// 9.0 Automatische oogaanpassing (auto-exposure).
// Meet elke 0,5 s de helderheid van het werkelijk getoonde beeld in een centrumgewogen venster (64×36 px, één readPixels)
// en past een belichtingsfactor traag aan: donker → licht snel (≈0,6 s), licht → donker trager (≈2,5 s), zoals het menselijk oog.
// De factor is begrensd (0,7–1,7) zodat de bestaande dag/nacht- en tunnelbelichting leidend blijft (geen 'flitsende' beelden).
export class EyeAdapt {
  constructor() { this.k = 1; this.target = 1; this.t = 0; this.last = performance.now(); this.lum = null; this.buf = new Uint8Array(64 * 36 * 4); }
  meter(renderer) {
    const now = performance.now(), dt = Math.min(0.2, (now - this.last) / 1000); this.last = now;
    // traag naar het doel
    const up = this.target > this.k; this.k += (this.target - this.k) * Math.min(1, dt / (up ? 2.5 : 0.6) * 1.0);
    this.t += dt; if (this.t < 0.5) return; this.t = 0;
    try {
      const gl = renderer.getContext(), c = gl.canvas, w = 64, h = 36, x = Math.max(0, (c.width >> 1) - 32), y = Math.max(0, Math.round(c.height * 0.55) - 18);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.readPixels(x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, this.buf);
      let sum = 0, n = 0; for (let i = 0; i < this.buf.length; i += 16) { const l = (0.2126 * this.buf[i] + 0.7152 * this.buf[i + 1] + 0.0722 * this.buf[i + 2]) / 255; sum += Math.log(0.02 + l); n++; }
      const L = Math.exp(sum / n) - 0.02; this.lum = L; // log-gemiddelde helderheid na tonemapping
      // gewenste weergavehelderheid ≈ 0,42; factor t.o.v. de huidige factor (feedback op het getoonde beeld)
      const want = this.k * Math.pow(0.42 / Math.max(0.03, L), 0.5); this.target = Math.min(1.7, Math.max(0.7, want));
    } catch (e) { this.target = 1; }
  }
}
