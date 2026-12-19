// 9.6.2: meervoudige tractie / opdrukloc voor zware goederentreinen op steile hellingen.
// Op Brussel–Keulen (helling Ronheide/Hergenrath, ~26–30 ‰) kon een 517 t goederentrein met één HLE 13 (≈100 kN) de helling
// niet op (hellingskracht ≈150 kN) en blokkeerde hij alle treinen erachter. In werkelijkheid rijden deze treinen met
// dubbeltractie of een opdrukloc; hier wordt het aantal locs zo gekozen dat de trein de steilste helling van zijn rit
// met 20 % reserve haalt (max. 3). Alleen AI-goederentreinen; spelers- en reizigerstreinen blijven ongewijzigd.
const G = 9.81;
export function maxUphill(route, dir, sA, sB, step = 50) {
  if (!route?.grade) return 0; const lo = Math.max(0, Math.min(sA, sB)), hi = Math.min(route.L ?? Infinity, Math.max(sA, sB)); let m = 0;
  for (let s = lo; s <= hi; s += step) { const g = route.grade(s) * dir; if (g > m) m = g; } return m;
}
export function locosNeeded(spec, mass, grade, max = 3) {
  const p = spec?.phys; if (!p || !(grade > 0)) return 1; const drv = p.massT * 1000 * (p.adhesionRatio ?? 1); const one = Math.min(p.tractiveKN * 1000, 0.2 * drv * G); // adhesiegrens bij nat spoor (µ≈0,2 met zand)
  const davis = p.davis ? (p.davis[0] + p.davis[1] * 20 + p.davis[2] * 400) * 1000 : 0;
  const need = (mass * G * grade + davis) * 1.2; return Math.max(1, Math.min(max, Math.ceil(need / Math.max(1, one))));
}
// kopie van de specificatie met n locs (trekkracht, vermogen en adhesiegewicht × n; extra locmassa meegeteld)
export function multiLocoSpec(spec, n, locoT = 86) {
  if (n <= 1) return spec; const p = spec.phys, massT = p.massT + (n - 1) * locoT;
  const adh = Math.min(1, ((p.adhesionRatio ?? 1) * p.massT + (n - 1) * locoT) / massT);
  return { ...spec, multiLoco: n, phys: { ...p, tractiveKN: p.tractiveKN * n, powerKW: p.powerKW * n, massT, adhesionRatio: adh } };
}
