// 9.7.1 Railway Geometry 4.0 – automatische controle van routegeometrie (puur: draait in de browser en in Node).
//
// Werkt op de routedata (waypoints lat/lon/elev + stations), niet op de gerenderde wereld. Elk gevonden punt krijgt een
// soort, ernst en booglengte. Echte spoorbogen, hellingen en keerbewegingen worden NIET automatisch als fout gezien:
//  - een boog is pas verdacht als de straal kleiner is dan wat op normaalspoor/smalspoor fysiek berijdbaar is;
//  - een helling pas boven de grens voor adhesie (tandradlijnen uitgezonderd);
//  - een overlap pas als twee delen van het tracé op < 4 m van elkaar liggen op (bijna) dezelfde hoogte en > 400 m
//    booglengte uit elkaar (spiraaltunnels liggen op een andere hoogte).
// De score is 100 min gewogen bevindingen per 100 km; alleen 'fout' en 'waarschuwing' tellen.
const KX = 111320, KZ = 110540, D2R = Math.PI / 180;
const wrap = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export const GEO_RULES = {
  dupM: 0.3,            // opeenvolgende punten dichter dan dit = dubbel waypoint
  hairpinDeg: 120,      // richtingsverandering over 60 m: keerlus / heen-en-terug
  minRadius: { standard: 140, narrow: 45 }, // m, kleiner = onmogelijke boogstraal (buiten keerlussen)
  kinkDeg: 14,          // richtingssprong tussen twee opeenvolgende stukken van 10 m
  maxGrade: { adhesion: 0.075, rack: 0.5 }, // hellingsgrens
  gradeJump: 0.03,      // hellingsverandering tussen twee aansluitende stukken van 100 m
  elevJumpM: 3,         // hoogtesprong tussen punten < 25 m uit elkaar
  stationOffM: 90,      // stationspunt verder dan dit van het spoor
  overlapM: 4, overlapGapS: 400, overlapDh: 5,
  runoutTunnelM: 300,   // doorloop achter een eindstation die binnen dit stuk een tunnel ingaat (bv. S-Bahn-tunnel)
};
const WEIGHT = { fout: 3, waarschuwing: 1, info: 0 };

// polylijn in meters met booglengte en hoogte; stationspunten krijgen de stationscoördinaat
export function polyline(data) {
  const cos = Math.cos((data.refLat ?? data.stations?.[0]?.lat ?? 50) * D2R), lat0 = data.refLat ?? 0, lon0 = data.refLon ?? 0;
  const sById = Object.fromEntries((data.stations || []).map(s => [s.id, s]));
  const P = []; let s = 0;
  for (let i = 0; i < data.waypoints.length; i++) {
    const w = data.waypoints[i], st = w.station ? sById[w.station] : null, lat = st ? st.lat : w.lat, lon = st ? st.lon : w.lon; if (lat == null) continue;
    const x = (lon - lon0) * cos * KX, z = -(lat - lat0) * KZ, e = st ? st.elev : w.elev;
    if (P.length) s += Math.hypot(x - P[P.length - 1].x, z - P[P.length - 1].z);
    P.push({ i, x, z, s, e: e ?? null, station: w.station || null, lat, lon });
  }
  return P;
}
// gelijkmatig herbemonsterd (step meter)
function resample(P, step) {
  const L = P[P.length - 1].s, out = []; let j = 0;
  for (let s = 0; s <= L; s += step) { while (j < P.length - 2 && P[j + 1].s < s) j++; const a = P[j], b = P[j + 1] || a, f = b.s > a.s ? (s - a.s) / (b.s - a.s) : 0; out.push({ s, x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, e: a.e != null && b.e != null ? a.e + (b.e - a.e) * f : (a.e ?? b.e) }); }
  return out;
}
const head = (a, b) => Math.atan2(b.z - a.z, b.x - a.x);

export function auditRoute(data, rules = GEO_RULES) {
  const P = polyline(data); const issues = [];
  const add = (type, sev, s, detail) => issues.push({ type, sev, s: Math.round(s), km: +(s / 1000).toFixed(2), detail });
  if (P.length < 3) return { id: data.id, lengthKm: 0, score: 0, issues: [{ type: 'leeg', sev: 'fout', s: 0, km: 0, detail: 'minder dan 3 punten' }] };
  const L = P[P.length - 1].s, narrow = (data.gauge || 1.435) < 1.2, rack = !!data.rack;
  const stS = P.filter(p => p.station).map(p => ({ id: p.station, s: p.s })); const firstSt = stS[0]?.s ?? 0, lastSt = stS[stS.length - 1]?.s ?? L;
  const inStation = (s, pad = 350) => stS.some(t => Math.abs(t.s - s) < pad);
  // 1. dubbele waypoints
  let dups = 0, dupS = 0; for (let k = 1; k < P.length; k++) if (P[k].s - P[k - 1].s < rules.dupM && !P[k].station && !P[k - 1].station) { if (!dups) dupS = P[k].s; dups++; }
  if (dups) add('dubbelWaypoint', dups > 20 ? 'waarschuwing' : 'info', dupS, `${dups} opeenvolgende punten < ${rules.dupM} m`);
  // 2. richting: keerlussen, knikken, boogstraal (op 10 m herbemonsterd)
  const R = resample(P, 10), H = []; for (let k = 0; k < R.length - 1; k++) H.push(head(R[k], R[k + 1]));
  let lastHair = -1e9, lastKink = -1e9, lastRad = -1e9; const minR = narrow ? rules.minRadius.narrow : rules.minRadius.standard;
  for (let k = 3; k < H.length - 3; k++) {
    const s = R[k].s, turn60 = Math.abs(wrap(H[k + 3] - H[k - 3])) / D2R;
    if (turn60 > rules.hairpinDeg && s - lastHair > 300) { lastHair = s; const where = s < firstSt ? 'voor het eerste station' : s > lastSt ? 'achter het laatste station' : 'op de lijn'; add('keerlus', 'fout', s, `richting keert ${turn60.toFixed(0)}° om binnen 60 m (${where})`); continue; }
    const jump = Math.abs(wrap(H[k] - H[k - 1])) / D2R; if (jump > rules.kinkDeg && s - lastKink > 200 && s - lastHair > 300) { lastKink = s; add('knik', inStation(s) ? 'info' : 'waarschuwing', s, `richtingssprong ${jump.toFixed(0)}° tussen stukken van 10 m`); }
    const t4 = Math.abs(wrap(H[k + 2] - H[k - 2])); const rad = t4 > 1e-4 ? 40 / t4 : 1e9;
    if (rad < minR && turn60 <= rules.hairpinDeg && s - lastRad > 400 && s - lastHair > 300) { lastRad = s; add('boogstraal', inStation(s, 500) ? 'info' : 'waarschuwing', s, `straal ≈ ${Math.round(rad)} m (< ${minR} m)`); }
  }
  // 3. hoogte: sprongen en hellingen
  const E = P.filter(p => p.e != null); let lastE = -1e9;
  for (let k = 1; k < E.length; k++) { const d = E[k].s - E[k - 1].s, dh = Math.abs(E[k].e - E[k - 1].e); if (d < 25 && dh > rules.elevJumpM && E[k].s - lastE > 200) { lastE = E[k].s; add('hoogtesprong', 'fout', E[k].s, `${dh.toFixed(1)} m over ${d.toFixed(0)} m`); } }
  const G = []; for (let s = 0; s + 100 <= L; s += 100) { const a = R[Math.round(s / 10)], b = R[Math.min(R.length - 1, Math.round((s + 100) / 10))]; if (a?.e != null && b?.e != null) G.push({ s, g: (b.e - a.e) / 100 }); }
  const gmax = rack ? rules.maxGrade.rack : rules.maxGrade.adhesion; let lastG = -1e9, lastGJ = -1e9;
  for (let k = 0; k < G.length; k++) { if (Math.abs(G[k].g) > gmax && G[k].s - lastG > 500) { lastG = G[k].s; add('helling', 'waarschuwing', G[k].s, `${(G[k].g * 100).toFixed(1)} % (grens ${(gmax * 100).toFixed(1)} %)`); }
    if (k && !rack && Math.abs(G[k].g - G[k - 1].g) > rules.gradeJump && G[k].s - lastGJ > 500) { lastGJ = G[k].s; add('hellingsprong', 'waarschuwing', G[k].s, `${(G[k - 1].g * 100).toFixed(1)} % → ${(G[k].g * 100).toFixed(1)} %`); } }
  // 4. stations naast het spoor (stationspunt t.o.v. de naburige tracépunten)
  for (const p of P) if (p.station) { let best = 1e9; for (const q of R) { if (Math.abs(q.s - p.s) > 1500) continue; const d = Math.hypot(q.x - p.x, q.z - p.z); if (d < best) best = d; }
    const nb = P.filter(q => !q.station && Math.abs(q.s - p.s) < 400); const dn = nb.length ? Math.min(...nb.map(q => Math.hypot(q.x - p.x, q.z - p.z))) : 0;
    if (dn > rules.stationOffM) add('stationNaastSpoor', 'waarschuwing', p.s, `${p.station}: ${Math.round(dn)} m van het dichtstbijzijnde tracépunt`); }
  // 5. overlappende sporen (rooster van 8 m)
  const grid = new Map(), cell = 8; R.forEach((q, k) => { const key = Math.floor(q.x / cell) + ',' + Math.floor(q.z / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k); });
  let lastO = -1e9;
  for (let k = 0; k < R.length; k += 2) { const q = R[k]; if (q.s - lastO < 600) continue; const cx = Math.floor(q.x / cell), cz = Math.floor(q.z / cell); let hit = null;
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const m of grid.get((cx + a) + ',' + (cz + b)) || []) { const o = R[m]; if (Math.abs(o.s - q.s) < rules.overlapGapS) continue; if (Math.hypot(o.x - q.x, o.z - q.z) > rules.overlapM) continue; if (q.e != null && o.e != null && Math.abs(q.e - o.e) > rules.overlapDh) continue; hit = o; break; }
    if (hit) { lastO = q.s; const lo = Math.min(q.s, hit.s); add('overlap', lo < firstSt || Math.max(q.s, hit.s) > lastSt ? 'fout' : 'waarschuwing', q.s, `tracé ligt opnieuw op km ${(hit.s / 1000).toFixed(2)} (≤ ${rules.overlapM} m)`); } }
  // 6. tunnels: portaal in een station, doorloop achter een eindstation die een tunnel ingaat
  const tunS = (data.tunnels || []).map(t => { const near = (pt) => { let b = null, bd = 1e9; for (const q of R) { const d = Math.hypot(q.x - ((pt.lon - (data.refLon ?? 0)) * Math.cos((data.refLat ?? 50) * D2R) * KX), q.z + (pt.lat - (data.refLat ?? 0)) * KZ); if (d < bd) { bd = d; b = q.s; } } return b; }; const a = near(t.a), b = near(t.b); return { s0: Math.min(a, b), s1: Math.max(a, b), len: t.len }; });
  for (const t of tunS) for (const st of stS) { const pf = 200; for (const ps of [t.s0, t.s1]) if (Math.abs(ps - st.s) < pf && ps > 50 && ps < L - 50) add('portaalInStation', 'info', ps, `tunnelportaal ${Math.round(Math.abs(ps - st.s))} m van ${st.id} (ondergronds station of fout)`); }
  const runTail = L - lastSt, runHead = firstSt;
  for (const t of tunS) { if (t.s0 > lastSt && t.s0 - lastSt < rules.runoutTunnelM && runTail > 500) add('doorloopTunnel', 'fout', t.s0, `doorloop achter het eindstation gaat na ${Math.round(t.s0 - lastSt)} m een tunnel in (${Math.round(runTail)} m doorloop)`);
    if (t.s1 < firstSt && firstSt - t.s1 < rules.runoutTunnelM && runHead > 500) add('doorloopTunnel', 'fout', t.s1, `aanloop vóór het eerste station komt ${Math.round(firstSt - t.s1)} m ervoor uit een tunnel (${Math.round(runHead)} m aanloop)`); }
  if ((data.provenance?.runoutProceduralM || 0) > 0) add('kunstmatigEinde', 'info', L, `${data.provenance.runoutProceduralM} m procedurele verlenging aan een eindpunt`);
  // 7. overloopwissels: onrealistisch korte of lange verbinding
  for (const c of (data.crossovers || [])) { const len = c.len ?? c.L; if (len != null && (len < 15 || len > 400)) add('wissel', 'waarschuwing', c.s ?? 0, `overloopwissel met lengte ${Math.round(len)} m`); }
  issues.sort((a, b) => a.s - b.s);
  const pen = issues.reduce((a, x) => a + WEIGHT[x.sev], 0), per100 = pen / Math.max(1, L / 100000);
  const score = Math.max(0, Math.min(100, Math.round(100 - per100 * 2)));
  return { id: data.id, lengthKm: +(L / 1000).toFixed(1), runHeadM: Math.round(runHead), runTailM: Math.round(runTail), score, counts: issues.reduce((o, x) => (o[x.sev] = (o[x.sev] || 0) + 1, o), {}), issues };
}

// Audit van het tracé zoals de game het opbouwt (routeCore.Route: PX/PZ/PY, na het verwijderen van keerpunten en het
// gladmaken). Dit is wat de speler ziet; auditRoute() hierboven kijkt naar de brondata.
export function auditCenterline(R, rules = GEO_RULES, step = 10) {
  const issues = [], add = (type, sev, s, detail) => issues.push({ type, sev, s: Math.round(s), km: +(s / 1000).toFixed(2), detail });
  const DSr = R.L / Math.max(1, R.N - 1), at = (s) => { const i = Math.max(0, Math.min(R.N - 1, Math.round(s / DSr))); return { x: R.PX[i], z: R.PZ[i], e: R.PY ? R.PY[i] : null }; };
  const Q = []; for (let s = 0; s <= R.L; s += step) Q.push({ s, ...at(s) });
  const H = []; for (let k = 0; k < Q.length - 1; k++) H.push(head(Q[k], Q[k + 1]));
  const st = R.stations.map(x => x.s).filter(x => x != null), first = Math.min(...st), last = Math.max(...st), inSt = (s, p = 350) => st.some(x => Math.abs(x - s) < p);
  const narrow = (R.gauge || 1.435) < 1.2, minR = narrow ? rules.minRadius.narrow : rules.minRadius.standard; let lh = -1e9, lk = -1e9, lr = -1e9;
  const w = Math.max(1, Math.round(30 / step));
  for (let k = w; k < H.length - w; k++) { const s = Q[k].s, t60 = Math.abs(wrap(H[k + w] - H[k - w])) / D2R;
    if (t60 > rules.hairpinDeg && s - lh > 300) { lh = s; add('keerlus', 'fout', s, `${t60.toFixed(0)}° binnen 60 m${s < first ? ' (aanloop)' : s > last ? ' (doorloop)' : ''}`); continue; }
    const j = Math.abs(wrap(H[k] - H[k - 1])) / D2R; if (j > rules.kinkDeg && s - lk > 200 && s - lh > 300) { lk = s; add('knik', inSt(s) ? 'info' : 'waarschuwing', s, `${j.toFixed(0)}° tussen stukken van ${step} m`); }
    const t4 = Math.abs(wrap(H[Math.min(H.length - 1, k + 2)] - H[Math.max(0, k - 2)])), rad = t4 > 1e-4 ? 4 * step / t4 : 1e9;
    if (rad < minR && s - lr > 400 && s - lh > 300) { lr = s; add('boogstraal', inSt(s, 500) ? 'info' : 'waarschuwing', s, `straal ≈ ${Math.round(rad)} m`); } }
  if (R.PY) { const G = []; for (let s = 0; s + 100 <= R.L; s += 100) G.push({ s, g: (at(s + 100).e - at(s).e) / 100 }); const rack = !!R.data?.rack, gmax = rack ? rules.maxGrade.rack : rules.maxGrade.adhesion; let lg = -1e9, lj = -1e9;
    for (let k = 0; k < G.length; k++) { if (Math.abs(G[k].g) > gmax && G[k].s - lg > 500) { lg = G[k].s; add('helling', 'waarschuwing', G[k].s, `${(G[k].g * 100).toFixed(1)} %`); }
      if (k && !rack && Math.abs(G[k].g - G[k - 1].g) > rules.gradeJump && G[k].s - lj > 500) { lj = G[k].s; add('hellingsprong', 'waarschuwing', G[k].s, `${(G[k - 1].g * 100).toFixed(1)} % → ${(G[k].g * 100).toFixed(1)} %`); } } }
  const grid = new Map(), cell = 8; Q.forEach((q, k) => { const key = Math.floor(q.x / cell) + ',' + Math.floor(q.z / cell); if (!grid.has(key)) grid.set(key, []); grid.get(key).push(k); }); let lo = -1e9;
  for (let k = 0; k < Q.length; k += 2) { const q = Q[k]; if (q.s - lo < 600) continue; const cx = Math.floor(q.x / cell), cz = Math.floor(q.z / cell); let hit = null;
    for (let a = -1; a <= 1 && !hit; a++) for (let b = -1; b <= 1 && !hit; b++) for (const m of grid.get((cx + a) + ',' + (cz + b)) || []) { const o = Q[m]; if (Math.abs(o.s - q.s) < rules.overlapGapS || Math.hypot(o.x - q.x, o.z - q.z) > rules.overlapM) continue; if (q.e != null && o.e != null && Math.abs(q.e - o.e) > rules.overlapDh) continue; hit = o; break; }
    if (hit) { lo = q.s; add('overlap', 'fout', q.s, `ligt opnieuw op km ${(hit.s / 1000).toFixed(2)}`); } }
  for (const t of R.tunnels || []) { if (t.s0 > last && t.s0 - last < rules.runoutTunnelM && R.L - last > 500) add('doorloopTunnel', 'fout', t.s0, `doorloop achter het eindstation gaat ${Math.round(t.s0 - last)} m verder een tunnel in`);
    if (t.s1 < first && first - t.s1 < rules.runoutTunnelM && first > 500) add('doorloopTunnel', 'fout', t.s1, `aanloop komt ${Math.round(first - t.s1)} m vóór het eerste station uit een tunnel`); }
  issues.sort((a, b) => a.s - b.s); const pen = issues.reduce((a, x) => a + WEIGHT[x.sev], 0), score = Math.max(0, Math.min(100, Math.round(100 - pen / Math.max(1, R.L / 100000) * 2)));
  return { id: R.id, lengthKm: +(R.L / 1000).toFixed(1), runHeadM: Math.round(first), runTailM: Math.round(R.L - last), hairpinsRemovedAtLoad: R.hairpinsRemoved || 0, score, counts: issues.reduce((o, x) => (o[x.sev] = (o[x.sev] || 0) + 1, o), {}), issues };
}
