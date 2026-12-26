import { _t } from '../core/i18n.js';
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
  const N = networks(g)[ni]; if (!N) return { error: _t('Geen tram-/metronet geladen in deze stad.') }; const { k, city } = N; const pos = playerPos(g); if (!pos) return { error: _t('Positie onbekend.') };
  const legs = []; let t = t0, sx = pos.x, sz = pos.z;
  if (!city.contains(pos.x, pos.z)) { // eerst met de trein naar het station in die stad
    const dst = cityStation(g, city); if (!dst) return { error: `${_t('Geen station van deze route in')} ${city.name || city.id}.` };
    const from = pos.st || nearestStation(g, pos); if (!from) return { error: _t('Geen vertrekstation gevonden.') };
    if (from.id !== dst.st.id) { const r = ui.plan(from.id, dst.st.id)[0]; if (!r) return { error: _t('Geen treinverbinding {a} → {b} meer vandaag.', { a: from.name, b: dst.st.name }) };
      legs.push({ kind: 'train', from: from.name, to: dst.st.name, dep: r.dep, arr: r.arr, trains: r.legs.map(l => l.train), track: r.legs[0]?.track, fromId: from.id, toId: dst.st.id }); t = r.arr + 120; }
    sx = dst.x; sz = dst.z; }
  // te voet naar de beste opstaphalte (binnen 1,2 km), daarna tram/metro
  let best = null; for (const s of k.stopNames()) { const dw = Math.hypot(s.x - sx, s.z - sz) * DETOUR; if (dw > 1200) continue; const tw = dw / WALK;
    if (s.name === toStop) { const arr = t + tw; if (!best || arr < best.arr) best = { walk: { kind: 'walk', to: s.name, m: Math.round(dw), dep: t, arr }, trip: { legs: [], arr } }; continue; }
    const tr = k.trip(s.name, toStop, t + tw + 30); if (tr && (!best || tr.arr < best.trip.arr)) best = { walk: { kind: 'walk', to: s.name, m: Math.round(dw), dep: t, arr: t + tw }, trip: tr }; }
  if (!best) return { error: _t('Geen halte binnen 1,2 km te voet met een verbinding naar ') + toStop + _t(' (of buiten de dienstregeling 05:30–24:00).') };
  legs.push(best.walk); for (const l of best.trip.legs) legs.push({ kind: 'tram', ref: l.ref, mode: l.mode, dest: l.dest, colour: l.colour, from: l.from, to: l.to, dep: l.dep, arr: l.arr, n: l.n });
  return { legs, dep: legs[0].dep, arr: legs[legs.length - 1].arr, net: k.label, note: k.note }; }
// 10.0 Passenger Experience 3.0: deur → station → trein. Vanaf de speler in een stad met tram/metro: te voet of te voet + tram
// naar het spoorwegstation van die stad, overstaptijd 3 min, daarna een trein (dienstregeling van de simulatie, met vertraging
// zoals die nu bekend is) naar het doelstation. Geeft tot 3 alternatieven (verschillende treinen) terug.
export const CHANGE_TRAIN = 180;
export function stationAccess(k, pos, stx, stz, t0) { // snelste manier om van pos naar het station te komen: { legs, arr }
  const dWalk = Math.hypot(stx - pos.x, stz - pos.z) * DETOUR, walkOnly = { legs: [{ kind: 'walk', to: 'station', m: Math.round(dWalk), dep: t0, arr: t0 + dWalk / WALK }], arr: t0 + dWalk / WALK };
  if (!k) return walkOnly; let best = walkOnly; const names = k.stopNames(); const near = names.map(s => ({ s, d: Math.hypot(s.x - stx, s.z - stz) })).filter(a => a.d < 600).sort((a, b) => a.d - b.d)[0];
  if (!near) return best;
  for (const s of names) { const dw = Math.hypot(s.x - pos.x, s.z - pos.z) * DETOUR; if (dw > 1200 || s.name === near.s.name) continue; const tr = k.trip(s.name, near.s.name, t0 + dw / WALK + 30); if (!tr) continue;
    const arr = tr.arr + near.d * DETOUR / WALK; if (arr < best.arr) best = { legs: [{ kind: 'walk', to: s.name, m: Math.round(dw), dep: t0, arr: t0 + dw / WALK }, ...tr.legs.map(l => ({ kind: 'tram', ref: l.ref, mode: l.mode, dest: l.dest, colour: l.colour, from: l.from, to: l.to, dep: l.dep, arr: l.arr, n: l.n })), { kind: 'walk', to: 'station', m: Math.round(near.d * DETOUR), dep: tr.arr, arr }], arr }; }
  return best;
}
export function planOut(g, ui, toId, t0 = g.time) {
  const pos = playerPos(g); if (!pos) return { error: _t('Positie onbekend.') }; const to = g.infra.stationById?.[toId]; if (!to) return { error: _t('Onbekend doelstation.') };
  let from = null, access = { legs: [], arr: t0 }, net = null;
  if (pos.where === 'city') { const N = networks(g).find(n => n.city.contains(pos.x, pos.z)); const city = N?.city || g.world?.city?.cities?.find(c => c.contains(pos.x, pos.z)); if (!city) return { error: _t('Niet in een geladen stad.') };
    const cs = cityStation(g, city); if (!cs) return { error: _t('Geen station van deze route in deze stad.') }; from = cs.st; access = stationAccess(N?.k, pos, cs.x, cs.z, t0); net = N?.k || null;
    access.legs = access.legs.map(l => l.to === 'station' ? { ...l, to: from.name } : l); }
  else from = pos.st || nearestStation(g, pos);
  if (!from) return { error: _t('Geen vertrekstation gevonden.') }; if (from.id === toId) return { legs: access.legs, dep: t0, arr: access.arr, alternatives: [] };
  const ready = access.arr + (access.legs.length ? CHANGE_TRAIN : 0);
  const opts = ui.plan(from.id, toId).filter(r => r.dep >= ready).map(r => { const sim = g.traffic?.byId?.get(r.legs[0]?.train); const delay = Math.max(0, sim?.delay || 0);
    return { kind: 'train', from: from.name, to: to.name, dep: r.dep, arr: r.arr, delay, trains: r.legs.map(l => l.train), track: r.legs[0]?.track, fromId: from.id, toId, changes: r.legs.length - 1 }; });
  if (!opts.length) return { error: _t('Geen trein {a} → {b} meer bereikbaar (klaar op het perron om {t}).', { a: from.name, b: to.name, t: `${Math.floor(ready / 3600) % 24}:${String(Math.floor(ready / 60) % 60).padStart(2, '0')}` }), legs: access.legs };
  const [best, ...alt] = opts; return { legs: [...access.legs, best], dep: t0, arr: best.arr + best.delay, alternatives: alt.slice(0, 3), net: net?.label, note: net?.note };
}
// meldingen voor een gevolgde reis: vertraging (≥ 2 min verschil), spoorwijziging, afschaffing. watch = { train, track, delay }; deps = game.departures(...)
export function journeyAlerts(watch, deps) {
  const d = deps.find(x => x.train === watch.train); const out = []; if (!d) return out;
  if (d.cancelled && !watch.cancelled) { watch.cancelled = true; out.push({ kind: 'cancel', text: _t('Trein {t} is afgeschaft – kies een alternatief in de RailPhone.', { t: watch.train }) }); }
  if (d.track != null && watch.track != null && String(d.track) !== String(watch.track)) { out.push({ kind: 'track', text: _t('Spoorwijziging: trein {t} vertrekt van spoor {n} (was {o}).', { t: watch.train, n: d.track, o: watch.track }) }); watch.track = d.track; }
  const dl = Math.round((d.delay || 0) / 60); if (Math.abs(dl - Math.round((watch.delay || 0) / 60)) >= 2) { out.push({ kind: 'delay', text: dl > 0 ? _t('Trein {t} heeft nu {m} min vertraging.', { t: watch.train, m: dl }) : _t('Trein {t} rijdt weer op tijd.', { t: watch.train }) }); watch.delay = d.delay || 0; }
  return out;
}
