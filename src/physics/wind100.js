// 10.0 Railway Physics 5.0 – wind (zuivere functies, headless testbaar).
// Wereldstelsel van de game: +x = oost, +z = zuid (routeCore.project). Windrichting meteorologisch: de richting WAARVANDAAN het
// waait, in graden met de klok mee vanaf het noorden (zoals Open-Meteo `wind_direction_10m`).
//
// Luchtweerstand: de Davis-term C·v² geldt voor windstil weer. Met wind telt de luchtsnelheid t.o.v. de trein:
//   v_lucht,lang = v_trein + kop (kop > 0 = tegenwind), zijwindhoek β = atan2(zij, v_lucht,lang)
//   F_lucht = C · v_lucht,lang · |v_lucht,lang| · (1 + K_YAW · sin²β)
// AANNAME (gedocumenteerd, niet gemeten voor de treintypes in de game): windtunnelmetingen aan treinen tonen dat de langsweerstand
// toeneemt met de aanstroomhoek; K_YAW = 1,5 geeft bij β = 20° ≈ +18 % en bij β = 30° ≈ +38 %, binnen de orde van grootte uit
// de vakliteratuur (o.a. Baker, "The flow around high speed trains", 2010). Exacte coëfficiënten per treintype ontbreken.
export const K_YAW = 1.5;
// windsterkte uit de weertoestand (0..1) → m/s op 10 m hoogte, als er geen gemeten waarde is (simulatie): 0,25 ≈ 5 m/s (3–4 Bft),
// 0,7 ≈ 14 m/s (7 Bft), 0,9 ≈ 18 m/s (8 Bft)
export const windMsFromLevel = (w) => Math.max(0, w || 0) * 20;
// windvector (waar het naartoe waait) in het wereldstelsel, m/s
export function windVec(ms, fromDeg) { const t = (fromDeg || 0) * Math.PI / 180; return { x: -Math.sin(t) * ms, z: Math.cos(t) * ms }; }
// kop- en zijcomponent t.o.v. de rijrichting. heading = routeCore.heading(s) (yaw, +x langs +s), dir = ±1 (rijrichting op de route)
export function windComponents(ms, fromDeg, heading, dir = 1) {
  const w = windVec(ms, fromDeg), mx = Math.cos(heading) * dir, mz = -Math.sin(heading) * dir;
  const along = w.x * mx + w.z * mz; // > 0: wind waait mee
  return { head: -along, cross: Math.abs(w.x * mz - w.z * mx) };
}
// luchtweerstand in kN uit de Davis-C (kN/(km/h)²) met wind (km/h). Zonder wind exact C·v².
export function aeroKN(C, vKmh, headKmh = 0, crossKmh = 0) {
  const va = Math.abs(vKmh) + headKmh; if (Math.abs(va) < 1e-6 && crossKmh < 1e-6) return 0;
  const s2 = crossKmh > 0 ? (crossKmh * crossKmh) / (va * va + crossKmh * crossKmh) : 0;
  return C * va * Math.abs(va) * (1 + K_YAW * s2);
}
