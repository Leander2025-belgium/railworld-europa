// 9.8 Station Experience 2.0 – werkende stationsklokken, verwachte tijden gesynchroniseerd met het verkeer,
// automatische omroepen (binnenrijdend, doorrijdend, vertraging, afgeschaft, vertrek) als zuivere planning → testbaar.

// ---------- klokken ----------
// Stationsklokken in BE/NL/DE/AT zijn meestal nevenklokken: de minutenwijzer verspringt elke minuut, de secondewijzer
// loopt gelijkmatig. Zwitserse stationsklokken (SBB) gebruiken 'stop-to-go': de secondewijzer draait in ≈ 58,5 s rond,
// wacht bovenaan tot het minuutsignaal en dan verspringt de minutenwijzer.
export function clockStyle(cc) { return cc === 'CH' ? 'sbb' : 'slave'; }
export function clockAngles(T, style = 'slave') {
  const t = ((T % 86400) + 86400) % 86400, sec = t % 60, minAbs = Math.floor(t / 60); // minuut verspringt (nevenklok)
  const secA = style === 'sbb' ? Math.min(1, sec / 58.5) * 360 % 360 : sec * 6;
  const minA = (minAbs % 60) * 6, hourA = ((minAbs / 60) % 12) * 30;
  return { h: hourA, m: minA, s: secA };
}
// tekenen op een 2D-canvascontext (w×w): wijzerplaat met 60 streepjes, wijzers volgens clockAngles
export function drawClock(g, w, a, style = 'slave') {
  const c = w / 2, R = w / 2 - 2, rad = d => d * Math.PI / 180;
  g.clearRect(0, 0, w, w); g.fillStyle = '#f6f4ee'; g.beginPath(); g.arc(c, c, R, 0, Math.PI * 2); g.fill(); g.strokeStyle = '#1e1e1e'; g.lineWidth = w * 0.03; g.stroke();
  g.fillStyle = '#111';
  for (let i = 0; i < 60; i++) { const big = i % 5 === 0, an = rad(i * 6), r0 = R * (big ? 0.72 : 0.84), r1 = R * 0.93; g.save(); g.translate(c, c); g.rotate(an); g.fillRect(-(big ? w * 0.022 : w * 0.008), -r1, big ? w * 0.044 : w * 0.016, r1 - r0); g.restore(); }
  const hand = (deg, len, wid, col, tail = 0.18) => { g.save(); g.translate(c, c); g.rotate(rad(deg)); g.fillStyle = col; g.fillRect(-wid / 2, -R * len, wid, R * (len + tail)); g.restore(); };
  hand(a.h, 0.55, w * 0.06, '#111'); hand(a.m, 0.82, w * 0.045, '#111');
  if (a.s != null) { const red = style === 'sbb' ? '#d40000' : '#b01010'; hand(a.s, 0.62, w * 0.014, red, 0.25); if (style === 'sbb') { g.fillStyle = red; g.beginPath(); g.arc(c + Math.sin(rad(a.s)) * R * 0.6, c - Math.cos(rad(a.s)) * R * 0.6, w * 0.06, 0, Math.PI * 2); g.fill(); } }
  g.fillStyle = '#111'; g.beginPath(); g.arc(c, c, w * 0.025, 0, Math.PI * 2); g.fill();
}

// ---------- verwachte tijden ----------
// De vertrektijd op het bord volgt het gesimuleerde verkeer: geplande tijd + huidige vertraging, maar nooit vóór het
// moment dat de trein werkelijk kan vertrekken (staat hij nog aan het perron, dan ten vroegste bij het einde van de
// halteertijd; is de geplande tijd voorbij en is hij nog niet vertrokken, dan ten vroegste 'nu').
export function expectedDeparture(dp, now, sim = null) {
  if (dp.cancelled) return null;
  let t = dp.time + Math.max(0, dp.delay || 0);
  if (sim && sim.state === 'dwell' && dp.boarding) t = Math.max(t, sim.dwellUntil ?? t);
  if (!dp.departed) t = Math.max(t, now);
  return t;
}
export function syncDeparture(dp, now, sim = null) {
  const exp = expectedDeparture(dp, now, sim); if (exp == null) return { ...dp };
  const delay = Math.max(0, Math.round(exp - dp.time)); return { ...dp, delay, expected: exp };
}

// ---------- doorrijdende treinen ----------
// Treinen die in de komende `ahead` m het station passeren zonder er te stoppen (goederentreinen, sneltreinen).
export function passingTrains(trains, st, { ahead = 2500, minV = 8 } = {}) {
  const out = []; if (!st) return out;
  for (const t of trains || []) { if (t.inactive || !t.run) continue; const v = Math.abs(t.phys?.v ?? t.v ?? 0); if (v < minV) continue;
    const d = (st.s - t.sFront) * t.dir; if (d < 0 || d > ahead) continue;
    const rest = (t.run.stops || []).slice(t.stopIdx || 0); if (rest.some(x => x.station === st.id)) continue;
    out.push({ trainId: t.id, eta: d / v, dist: d, freight: !!t.run.freight, track: t.assign?.[st.id]?.no ?? null }); }
  return out.sort((a, b) => a.eta - b.eta);
}

// ---------- omroepplanning ----------
// PRIO: 3 veiligheid, 2 dienst, 1 info (zie announcer.js). Geeft een lijst omroepen die de game in de wachtrij zet;
// de Announcer voorkomt dubbels (sleutel + afkoeltijd) en overlapping.
export function planStationAnnouncements({ deps = [], now, passing = [], stId = '' }) {
  const out = [], add = (kind, key, prio, maxAge, d) => out.push({ kind, key: key + '|' + stId + '|' + (d?.trainId ?? ''), prio, maxAge, d });
  for (const d of deps.slice(0, 8)) {
    if (d.cancelled) { if (d.time - now < 1200) add('stCancelled', 'cx', 2, 120, d); continue; }
    if (d.boarding && d.time - now < 240 && d.time - now > 20) add('stDepart', 'dp', 2, 90, d);
    if (d.arriving) add('stArriving', 'in', 3, 40, d);
    else if (d.delay >= 300 && d.time - now < 900 && d.time - now > -60) add('stDelay', 'dl' + Math.round(d.delay / 300), 2, 90, d);
  }
  for (const p of passing) if (p.eta < 75) out.push({ kind: p.track ? 'stPassingTrack' : 'stPassing', key: 'ps|' + stId + '|' + p.trainId, prio: 3, maxAge: 30, d: p });
  return out;
}
