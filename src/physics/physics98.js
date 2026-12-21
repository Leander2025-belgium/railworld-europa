// 9.8 Railway Physics 3.0 – zuivere hulpfuncties (headless testbaar).
// EERLIJK: dit zijn fysische MODELLEN met waarden uit de orde van grootte van de vakliteratuur (kruipcurve, voortplanting
// van de remleidingsdruk, karakteristiek van seriemotoren), niet gekalibreerd op metingen van de treintypes in de game.

// ---------- adhesie en wielslip (kruipmodel) ----------
// Benuttingscurve f(x) = 2x/(1+x²) met x = kruip / kruip bij het adhesiemaximum. f(1) = 1 (piek), daarboven daalt de
// overdraagbare kracht (doorslippen), bv. f(3) = 0,6. Moderne aandrijvingen met kruipregeling houden x ≈ 0,9–1.
export const adhCurve = x => { x = Math.max(0, x); return 2 * x / (1 + x * x); };
// slipsnelheid (m/s) bij het adhesiemaximum: groeit licht met de rijsnelheid
export const creepPeak = v => 0.25 + 0.01 * Math.abs(v);
// één stap van de kruiptoestand x (dimensieloos). demand/Fadh = gevraagde kracht t.o.v. het adhesiemaximum.
// Zonder kruipregeling (antiSlip=false) spint de as door zolang de vraag groter is dan wat de curve kan overdragen; pas
// wanneer de machinist de tractie terugneemt, valt de kruip terug. Met kruipregeling wordt de tractie begrensd op x≈0,95.
export function creepStep(x, ratio, dt, antiSlip, rate = 8, util = 0.99) {
  if (ratio <= 0) return { x: Math.max(0, x - dt * rate), used: 0, ctrl: false };
  if (antiSlip) { if (ratio <= util) return { x: solveBelowPeak(ratio), used: ratio, ctrl: false }; return { x: solveBelowPeak(util), used: util, ctrl: true }; }
  if (x <= 1 && ratio <= 1) return { x: solveBelowPeak(ratio), used: ratio, ctrl: false }; // micro-kruip: kracht volledig overgedragen
  // macro-slip: doorslippen of herstellen. Het motorkoppel daalt met het overtoerental van de as (seriemotor: tegen-EMK),
  // daardoor blijft de slip begrensd en herstelt de as zodra de machinist de tractie terugneemt.
  const xs = Math.max(x, 1), drive = ratio / (1 + 0.5 * (xs - 1));
  const xn = Math.max(0, x + (drive - adhCurve(xs)) * rate * dt);
  if (xn <= 1 && ratio <= 1) return { x: solveBelowPeak(ratio), used: ratio, ctrl: false };
  const xc = Math.min(20, Math.max(1.0001, xn)); return { x: xc, used: adhCurve(xc), ctrl: false };
}
// inverse van f op [0,1]: x = (1 - √(1-r²)) / r
export function solveBelowPeak(r) { r = Math.min(1, Math.max(0, r)); return r < 1e-9 ? 0 : (1 - Math.sqrt(1 - r * r)) / r; }

// ---------- tractiekarakteristiek per aandrijving ----------
// IGBT/GTO-draaistroom: constante kracht tot het knikpunt, daarna constant vermogen (= bestaande formule).
// Gelijkstroom-seriemotor (weerstands-/chopperregeling): boven ≈ 1,5× het knikpunt kan veldverzwakking het vermogen niet
// meer vasthouden – de kracht valt sneller dan P/v. Diesel-hydraulisch: rendement van de koppelomvormer (≈ 0,80–0,85)
// tussen motor- en wielvermogen; diesel-elektrisch ≈ 0,84. Alleen toegepast als de treindata geen eigen powerEff hebben.
// 9.8 toegepast (gemeten verschil tussen aandrijfgeneraties): moderne draaistroomaandrijvingen met kruipregeling benutten
// het adhesiemaximum vrijwel volledig; GTO-generatie iets minder; klassieke gelijkstroomlocs met relais-slipbeveiliging
// regelen ruim onder het maximum af. Daarnaast valt de trekkracht boven de ontwerpsnelheid weg (tractiebegrenzing).
export const ADH_UTIL = { igbt: 0.99, gto: 0.95, dc: 0.88, diesel_el: 0.92, diesel_hyd: 0.9, steam: 0.85 };
export function adhesionUtil(drive) { return ADH_UTIL[drive] ?? 0.95; }
// trekkracht-afbouw rond vmax: 100 % tot vmax, lineair naar 0 bij vmax + 8 km/h (overschrijden alleen bergaf)
export function vmaxTaper(v, vmaxKmh) { if (!vmaxKmh) return 1; const vk = Math.abs(v) * 3.6; return vk <= vmaxKmh ? 1 : Math.max(0, 1 - (vk - vmaxKmh) / 8); }

// ---------- remleiding ----------
// Een drukverlaging in de hoofdleiding plant zich voort met ≈ 250 m/s (P/R) en trager bij goederenstand G (≈ 200 m/s
// met remversnellers); elektropneumatisch (ep) en directe rem werken vrijwel gelijktijdig over de hele trein.
export function pipeDelay(brakeSystem = 'P', lengthM = 200) { if (brakeSystem === 'ep') return 0.15; const c = brakeSystem === 'G' ? 200 : 250; return Math.max(0, lengthM) / c; }
// vertraagd signaal: lineaire buffer van (t, waarde)
export class Delay {
  constructor(d, init = 0) { this.d = d; this.buf = []; this.t = 0; this.init = init; }
  push(dt, v) { this.t += dt; this.buf.push([this.t, v]); const tt = this.t - this.d;
    while (this.buf.length > 1 && this.buf[1][0] <= tt) this.buf.shift();
    return this.buf[0][0] <= tt ? this.buf[0][1] : this.init; }
}

// ---------- adhesiegewicht ----------
// EMU/treinstel: reizigers staan ook op de aangedreven assen → adhesiegewicht groeit met de bezetting (aandeel = adhesionRatio).
// Locomotief + rijtuigen: alleen de locomotief draagt het adhesiegewicht; reizigers veranderen dat niet.
export function adhesiveMass(spec, mass) {
  const p = spec.phys || {}, r = p.adhesionRatio ?? 1, empty = p.massT * 1000;
  return isLocoHauled(spec) ? r * empty : r * Math.max(empty, mass);
}
// locomotief/kopmotorwagens (loco, stoom, TGV- en ICE1/2-motorkoppen) dragen geen reizigers op de aangedreven assen
export function isLocoHauled(spec = {}) { return spec.cab === 'loco' || spec.cab === 'steam' || spec.cab === 'tgv' || (spec.cab === 'ice' && (spec.phys?.adhesionRatio ?? 1) < 0.4); }
