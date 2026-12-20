// 9.7 Public Transport 3.0 – multimodale reisplanner: trein (echte dienstregeling van de simulatie) → te voet → tram/metro
// (echte OSM-lijnen, frequenties benaderd) met hoogstens één overstap. Puur rekenwerk op bestaande systemen; geen verzonnen lijnen.
const WALK = 1.3, DETOUR = 1.3; // m/s, omwegfactor straat t.o.v. hemelsbreed
export const networks = (g) => { const L = g.world?.city; if (!L?.trams) return []; return L.trams.map(k => ({ k, city: L.cities.find(c => c.tram === k) })).filter(n => n.city); };
export function playerPos(g) { const P = g.player; if (P?.space?.kind === 'city') return { x: P.p.x, z: P.p.z, where: 'city' }; if (P?.space?.kind === 'station') { const w = P.space.sv.toWorld(P.p.x, P.p.y, P.p.z); return { x: w.x, z: w.z, where: 'station', st: P.space.sv.st }; } const c = g.cameraWorld?.(); return c ? { x: c.x, z: c.z, where: 'world' } : null; }
const stPos = (g, st) => { const p = g.route.pos(st.s, 0, 0, {}); return { x: p.x, z: p.z }; };
export function cityStation(g, city) { // spoorwegstation van de huidige route binnen de stad, het dichtst bij het stadscentrum
  const [a, b, c, d] = city.bounds, cx = (a + c) / 2, cz = (b + d) / 2; let best = null;
  for (const st of g.infra.stations) { if (!st.passenger) continue; const p = stPos(g, st); if (!city.contains(p.x, p.z)) continue; const dd = Math.hypot(p.x - cx, p.z - cz); if (!best || dd < best.d) best = { st, d: dd, ...p }; }
  return best; }
function nearestStation(g, pos) { let best = null; for (const st of g.infra.stations) { if (!st.passenger) continue; const p = stPos(g, st), d = Math.hypot(p.x - pos.x, p.z - pos.z); if (!best || d < best.d) best = { st, d }; } return best?.st || null; }
// plan(g, ui, netIndex, doelhalte) → { legs:[{kind:'train'|'walk'|'tram', ...}], dep, arr } of { error }
export function plan(g, ui, ni, toStop, t0 = g.time) {
  const N = networks(g)[ni]; if (!N) return { error: 'Geen tram-/metronet geladen in deze stad.' }; const { k, city } = N; const pos = playerPos(g); if (!pos) return { error: 'Positie onbekend.' };
  const legs = []; let t = t0, sx = pos.x, sz = pos.z;
  if (!city.contains(pos.x, pos.z)) { // eerst met de trein naar het station in die stad
    const dst = cityStation(g, city); if (!dst) return { error: `Geen station van deze route in ${city.name || city.id}.` };
    const from = pos.st || nearestStation(g, pos); if (!from) return { error: 'Geen vertrekstation gevonden.' };
    if (from.id !== dst.st.id) { const r = ui.plan(from.id, dst.st.id)[0]; if (!r) return { error: `Geen treinverbinding ${from.name} → ${dst.st.name} meer vandaag.` };
      legs.push({ kind: 'train', from: from.name, to: dst.st.name, dep: r.dep, arr: r.arr, trains: r.legs.map(l => l.train), track: r.legs[0]?.track, fromId: from.id, toId: dst.st.id }); t = r.arr + 120; }
    sx = dst.x; sz = dst.z; }
  // te voet naar de beste opstaphalte (binnen 1,2 km), daarna tram/metro
  let best = null; for (const s of k.stopNames()) { const dw = Math.hypot(s.x - sx, s.z - sz) * DETOUR; if (dw > 1200) continue; const tw = dw / WALK;
    if (s.name === toStop) { const arr = t + tw; if (!best || arr < best.arr) best = { walk: { kind: 'walk', to: s.name, m: Math.round(dw), dep: t, arr }, trip: { legs: [], arr } }; continue; }
    const tr = k.trip(s.name, toStop, t + tw + 30); if (tr && (!best || tr.arr < best.trip.arr)) best = { walk: { kind: 'walk', to: s.name, m: Math.round(dw), dep: t, arr: t + tw }, trip: tr }; }
  if (!best) return { error: 'Geen halte binnen 1,2 km te voet met een verbinding naar ' + toStop + ' (of buiten de dienstregeling 05:30–24:00).' };
  legs.push(best.walk); for (const l of best.trip.legs) legs.push({ kind: 'tram', ref: l.ref, mode: l.mode, dest: l.dest, colour: l.colour, from: l.from, to: l.to, dep: l.dep, arr: l.arr, n: l.n });
  return { legs, dep: legs[0].dep, arr: legs[legs.length - 1].arr, net: k.label, note: k.note }; }
