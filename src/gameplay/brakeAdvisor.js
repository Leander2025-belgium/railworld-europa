// 9.6.1 Intelligent Brake Advisor – optionele rijassistent. Leest uitsluitend de Speed Authority (zelfde gegevens als de HUD)
// en de fysica van de trein (remweg met remopbouw, adhesie bij regen/sneeuw, helling, massa). Grijpt nooit in en vervangt of
// omzeilt de beveiliging niet: hij geeft alleen advies en waarschuwingen.
// Toestanden: 'ok' (niets te doen), 'prepare' (remmoment binnen ~10 s), 'brake' (nu remmen), 'low' (er wordt onvoldoende geremd),
// 'over' (boven de toegestane snelheid), 'hold' (stilstand voor een doel met 0 km/h).
export function adviseBrake(auth, t, { decelNow = 0 } = {}) {
  if (!auth) return null; const ph = t.phys, v = Math.abs(ph.v), vk = v * 3.6, cap = auth.bTrain || 0.5, B = auth.brake;
  const out = { state: 'ok', vk, cap, target: null, inM: null, inS: null, reqDecel: 0, stopDist: ph.stopDistance ? ph.stopDistance(0, t.gradeNow || 0) : 0, adh: ph.adhFactor ?? 1 };
  if (vk > auth.v + 2) { out.state = 'over'; out.target = { v: auth.v, dist: 0, kind: auth.governing?.key }; out.reqDecel = cap; return out; }
  if (!B) return out;
  out.target = { v: B.v, dist: B.dist, kind: B.kind }; out.inM = Math.round(B.inM); out.inS = v > 0.5 ? B.inM / v : null;
  const d = Math.max(1, B.dist - (B.v > 0 ? 40 : 15)); out.reqDecel = Math.max(0, (v * v - (B.v / 3.6) ** 2) / (2 * d));
  if (v < 0.3 && B.v === 0 && B.dist < 60) { out.state = 'hold'; return out; }
  if (B.inM <= 0) out.state = decelNow >= out.reqDecel * 0.9 || out.reqDecel < 0.05 ? 'brake' : 'low';
  else if (out.inS != null && out.inS < 10) out.state = 'prepare';
  if (out.reqDecel > cap * 0.95 && B.inM <= 0) out.state = 'low'; // zelfs volle bedrijfsrem volstaat nauwelijks nog
  return out;
}
