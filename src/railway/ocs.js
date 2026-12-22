// 9.7.1 Overhead line 4.0 (bovenleiding): steunpunten en rijdraadligging volgens de basisregels van een kettingbovenleiding.
// - De rijdraad is tussen twee steunpunten een RECHTE lijn (koorde), niet het gebogen spoor. In bogen wijkt het midden van een
//   veld daardoor af met de pijl f = a² / 8R. De veldlengte a wordt zo gekozen dat de rijdraad binnen ±0,40 m van de
//   spoormiddellijn blijft (pantograafbereik), dus korter in krappe bogen (bv. R 300 m → ~34 m, R 1000 m → ~63 m).
// - In bogen staat de rijdraad bij het steunpunt aan de buitenkant (−f/2) zodat hij in het veldmidden even ver binnen ligt.
// - Op rechte baan zigzag ±0,30 m afwisselend per steunpunt (gelijkmatige sleetbaan).
// Alle steunpunten worden één keer per route berekend (vanaf s = 0), zodat aansluitende stukken (chunks) precies passen.
export const OCS = { maxSpan: 63, minSpan: 10, maxOffset: 0.4, zig: 0.3, contactH: 5.55, messengerH: 6.85, sag: 0.55 };

// lateraal (signed) verschil tussen het koordemidden van [sa, sb] en het spoor in het midden; >0 = naar +lat
export function chordOffset(R, sa, sb, P = {}, Q = {}, M = {}) {
  R.pos(sa, 0, 0, P); const ax = P.x, az = P.z; R.pos(sb, 0, 0, Q); const mx = (ax + Q.x) / 2, mz = (az + Q.z) / 2; const sm = (sa + sb) / 2;
  R.pos(sm, 0, 0, M); const ox = M.x, oz = M.z; R.pos(sm, 1, 0, M); const lx = M.x - ox, lz = M.z - oz;
  return (mx - ox) * lx + (mz - oz) * lz;
}
// grootste afwijking koorde ↔ spoor op ¼, ½ en ¾ van het veld (vangt ook S-bochten en knikken)
export function chordSpread(R, sa, sb) { const P = {}, Q = {}, M = {}; R.pos(sa, 0, 0, P); R.pos(sb, 0, 0, Q); let w = 0;
  for (const t of [0.25, 0.5, 0.75]) { const x = P.x + (Q.x - P.x) * t, z = P.z + (Q.z - P.z) * t, ss = sa + (sb - sa) * t; R.pos(ss, 0, 0, M); const ox = M.x, oz = M.z; R.pos(ss, 1, 0, M);
    w = Math.max(w, Math.abs((x - ox) * (M.x - ox) + (z - oz) * (M.z - oz)) * (t === 0.5 ? 1 : 4 / 3)); } return w; }
// veldlengte vanaf s: de langste a ≤ maxSpan waarvoor |pijl| ≤ 2·maxOffset − marge
export function spanFrom(R, s, L = R.L) {
  const lim = 2 * OCS.maxOffset - 0.1; let a = OCS.maxSpan;
  while (a > OCS.minSpan && chordSpread(R, s, Math.min(L, s + a)) > lim) a -= 2;
  return Math.max(OCS.minSpan, a);
}
// alle steunpunten van de route met hun laterale rijdraadligging d (t.o.v. de spoorhartlijn)
export function ocsSupports(R) {
  if (R._ocs) return R._ocs; const L = R.L || 0, s = [], c = [];
  for (let x = 0; x < L; ) { s.push(x); const a = spanFrom(R, x, L); const nx = Math.min(L, x + a); c.push(chordOffset(R, x, nx)); if (nx >= L) { s.push(L); break; } x = nx; }
  // basisligging: −(c₍ᵢ₋₁₎ + cᵢ)/2 → het veldmidden ligt dan op (2cᵢ − cᵢ₋₁ − cᵢ₊₁)/4 ≈ 0 bij een gelijkmatige boog;
  // daarbovenop de afwisselende zigzag (heft zichzelf in het veldmidden op), begrensd tot ±maxOffset aan het steunpunt
  const base0 = s.map((_, i) => { const a = Number.isFinite(c[i - 1]) ? c[i - 1] : (c[i] || 0), b = Number.isFinite(c[i]) ? c[i] : a; return Math.max(-OCS.maxOffset, Math.min(OCS.maxOffset, -(a + b) / 2)); });
  // ontspanning (Gauss-Seidel): elk steunpunt zo dat beide aangrenzende veldmiddens zo dicht mogelijk bij de spoorhartlijn liggen
  for (let it = 0; it < 12; it++) for (let i = 0; i < s.length; i++) { const A = Number.isFinite(c[i - 1]) ? c[i - 1] : null, B = Number.isFinite(c[i]) && i + 1 < s.length ? c[i] : null; const o = [];
    if (A != null) o.push(-2 * A - base0[i - 1]); if (B != null) o.push(-2 * B - base0[i + 1]); if (o.length) base0[i] = Math.max(-OCS.maxOffset, Math.min(OCS.maxOffset, o.reduce((p, v) => p + v, 0) / o.length)); }
  const d = s.map((_, i) => { const a = Number.isFinite(c[i - 1]) ? c[i - 1] : (c[i] || 0), b = Number.isFinite(c[i]) ? c[i] : a; void a; void b; const base = base0[i];
    const z = (i % 2 ? 1 : -1) * Math.max(0, Math.min(OCS.zig, OCS.maxOffset - Math.abs(base))); return base + z; });
  return (R._ocs = { s, d, chord: c });
}
// steunpunten binnen [s0, s1) en het eerste erna (zodat het laatste veld van een stuk volledig getekend wordt)
export function supportsIn(R, s0, s1) { const O = ocsSupports(R), out = []; for (let i = 0; i < O.s.length; i++) { if (O.s[i] >= s1) { if (out.length) out.push(i); break; } if (O.s[i] >= s0) out.push(i); } return out; }
// grootste afwijking van de rijdraad t.o.v. de spoorhartlijn over een veld (controle / test)
export function maxWireDeviation(R, i, n = 8) { const O = ocsSupports(R); if (i + 1 >= O.s.length) return 0; const sa = O.s[i], sb = O.s[i + 1], P = {}, Q = {}, M = {}; let worst = 0;
  const A = R.pos(sa, O.d[i], 0, {}), B = R.pos(sb, O.d[i + 1], 0, {});
  for (let k = 0; k <= n; k++) { const t = k / n, wx = A.x + (B.x - A.x) * t, wz = A.z + (B.z - A.z) * t, ss = sa + (sb - sa) * t; R.pos(ss, 0, 0, P); R.pos(ss, 1, 0, Q); const lx = Q.x - P.x, lz = Q.z - P.z;
    worst = Math.max(worst, Math.abs((wx - P.x) * lx + (wz - P.z) * lz)); void M; }
  return worst; }
