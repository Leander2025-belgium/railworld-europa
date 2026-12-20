// 9.7 (P1, Cab 7.0): waarom vertrekt de trein niet? Bepaalt uit de echte cabine- en remtoestand de eerste oorzaak (op volgorde
// waarin een machinist ze zou oplossen) met een concrete actie. Wordt getoond als de machinist tractie vraagt maar de trein stilstaat.
export const BP_OK = 4.8;
export function departureBlockers(st) {
  const out = [];
  if (st.emergency) out.push({ k: 'emergency' });
  if (!st.powered) out.push({ k: 'control' });
  if (st.electric && !st.panto) out.push({ k: 'panto' });
  if (st.mainSwitch === false) out.push({ k: 'main' });
  if (st.powered && st.bp < BP_OK) out.push({ k: 'bp', bp: (st.bp ?? 0).toFixed(1) });
  if (st.brakeTestPending) out.push({ k: 'brakeTest' });
  if (st.doorsOpen) out.push({ k: 'doors' });
  if (st.reverser === 0) out.push({ k: 'reverser' });
  if (st.brake > 0.05) out.push({ k: 'brake', p: Math.round(st.brake * 100) });
  if (!out.length && st.power > 0.3) out.push({ k: 'grade' }); // alles in orde, toch geen beweging: trekkracht/hellingsprobleem
  return out;
}
// wachter: meldt pas na 1,5 s tractie zonder beweging, daarna hoogstens om de 8 s (geen meldingenregen)
export class DepartureWatch {
  constructor() { this.t = 0; this.last = -1e9; this.shown = null; }
  step(dt, now, wantPower, v, st) {
    if (wantPower > 0.02 && Math.abs(v) < 0.05) this.t += dt; else { this.t = 0; this.shown = null; return null; }
    if (this.t < 1.5 || now - this.last < 8) return null; const b = departureBlockers({ ...st, power: wantPower }); if (!b.length) return null;
    this.last = now; this.shown = b; return b;
  }
}
