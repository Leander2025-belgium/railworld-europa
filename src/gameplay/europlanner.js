// 10.0 RailPhone 3.0 – offline Europese reisplanner (Connection Scan Algorithm) over alle 175 speelbare routes.
// Netwerk: data/network/europlan100.json (tools/routegen/netplan100.mjs): dezelfde ritten als het spel rijdt; echte bron
// (GTFS/iRail) of gegenereerd (gen=1, zo getoond). Overstappen kan op stations die in connections.json één overstapgroep vormen.
// Puur rekenwerk, geen netwerkverbinding nodig.
export const MIN_CHANGE = 240; // s, minimale overstaptijd (zelfde station/overstapgroep)

export function buildPlanner(net) {
  const C = []; // [dep, arr, from, to, trip, stopIdx]
  net.trips.forEach((t, ti) => { const st = t[4]; for (let i = 0; i + 1 < st.length; i++) if (st[i][2] != null && st[i + 1][1] != null && st[i + 1][1] >= st[i][2]) C.push([st[i][2], st[i + 1][1], st[i][0], st[i + 1][0], ti, i]); });
  C.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const byName = new Map(); net.nodes.forEach((n, i) => { for (const nm of [n[1], ...(n[6] || [])]) { const k = norm(nm); if (!byName.has(k)) byName.set(k, i); } });
  const F = net.nodes.map(() => []); for (const [a, b, d] of net.foot || []) { F[a].push([b, d]); F[b].push([a, d]); } // looppaden (multimodaal: te voet overstappen)
  return { net, C, byName, nodes: net.nodes, F, journeys: net.journeys || [] };
}
// 10.1 International Journey Engine: aard van elke overgang tussen twee ritdelen. 'journey' = routegrens die in het spel als één
// doorgaande rit (Seamless, zonder laadscherm) te berijden is volgens journeys.json; 'transfer' = echte overstap (andere trein,
// eventueel te voet). Een deel met through=true is dezelfde trein over een routegrens (al samengevoegd door earliest). Pure functie.
export function classifyChanges(P, j) {
  const out = [], rides = j.legs.map((l, i) => [l, i]).filter(([l]) => !l.walk);
  for (let k = 0; k + 1 < rides.length; k++) {
    const [a, ia] = rides[k], [b, ib] = rides[k + 1], walk = ib - ia > 1;
    const hit = !walk && (P.journeys || []).find(([, , rs]) => rs.some((r, i) => r === a.route && rs[i + 1] === b.route));
    out.push(hit ? { at: a.toName, kind: 'journey', id: hit[0], name: hit[1], wait: b.dep - a.arr } : { at: a.toName, kind: 'transfer', walk, wait: b.dep - a.arr });
  }
  return out;
}
export const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
export function findNode(P, q) { const k = norm(q); if (P.byName.has(k)) return P.byName.get(k); let best = -1, bl = 1e9; for (const [m, i] of P.byName) if (m.startsWith(k) && m.length < bl) { best = i; bl = m.length; } return best >= 0 ? best : null; }
function lowerBound(C, t) { let lo = 0, hi = C.length; while (lo < hi) { const m = (lo + hi) >> 1; if (C[m][0] < t) lo = m + 1; else hi = m; } return lo; }

// één snelste verbinding vanaf t0 (vroegste aankomst); legs = [{ trip, from, to, dep, arr, train, route, gen, track, dest }]
export function earliest(P, from, to, t0, { maxChanges = 10 } = {}) { // 10.0: lange internationale reizen (bv. Amsterdam–München via Brussel–Köln) vragen meer dan 6 overstappen in het speelbare net
  if (from == null || to == null || from === to) return null;
  const n = P.nodes.length, S = new Float64Array(n).fill(Infinity), J = new Array(n), T = new Int32Array(P.net.trips.length).fill(-1), K = new Int8Array(n).fill(99), Wk = new Uint8Array(n);
  const walk = (v) => { for (const [w, d] of P.F[v]) if (S[v] + d < S[w] && !Wk[v]) { S[w] = S[v] + d; J[w] = ['walk', v, d]; K[w] = K[v]; Wk[w] = 1; } };
  S[from] = t0; K[from] = -1; walk(from); const C = P.C;
  for (let ci = lowerBound(C, t0); ci < C.length; ci++) { const c = C[ci]; if (c[0] > S[to]) break; const tr = c[4];
    if (T[tr] < 0) { const ready = c[2] === from || Wk[c[2]] ? S[c[2]] : S[c[2]] + MIN_CHANGE; if (ready <= c[0] && K[c[2]] < maxChanges) T[tr] = ci; else continue; }
    const e = C[T[tr]], nk = e[2] === from ? 0 : K[e[2]] + 1;
    if (c[1] < S[c[3]] || (c[1] === S[c[3]] && nk < K[c[3]])) { S[c[3]] = c[1]; J[c[3]] = [T[tr], ci]; K[c[3]] = nk; Wk[c[3]] = 0; walk(c[3]); }
  }
  if (!isFinite(S[to])) return null;
  const legs = []; let v = to, guard = 0;
  while (v !== from && guard++ < 30) { const j = J[v];
    if (j[0] === 'walk') { legs.unshift({ walk: true, from: j[1], to: v, dep: S[j[1]], arr: S[j[1]] + j[2], fromName: P.nodes[j[1]][1], toName: P.nodes[v][1] }); v = j[1]; continue; }
    const [ei, xi] = j; const e = C[ei], x = C[xi], t = P.net.trips[e[4]], st = t[4];
    legs.unshift({ trip: e[4], from: e[2], to: x[3], dep: e[0], arr: x[1], train: t[0], route: P.net.routes[t[1]][0], gen: !!t[2], dest: t[3], track: st[e[5]][3] || '', fromName: P.nodes[e[2]][1], toName: P.nodes[x[3]][1] }); v = e[2]; }
  // 10.0: dezelfde trein (zelfde nummer) die over een routegrens doorrijdt is geen overstap: delen samenvoegen
  for (let i = legs.length - 1; i > 0; i--) { const a = legs[i - 1], b = legs[i]; if (!a.walk && !b.walk && a.train === b.train && a.to === b.from && b.dep - a.arr <= 900) { a.to = b.to; a.arr = b.arr; a.toName = b.toName; a.gen = a.gen || b.gen; a.through = true; legs.splice(i, 1); } }
  const rides = legs.filter(l => !l.walk); if (!rides.length) return null;
  // vertrek zo laat mogelijk voor dezelfde aankomst: looppad aan het begin start pas wanneer nodig
  if (legs[0].walk) { legs[0].arr = rides[0].dep; legs[0].dep = legs[0].arr - (P.F[legs[0].from].find(f => f[0] === legs[0].to)?.[1] || 0); }
  return { from, to, dep: legs[0].dep, arr: legs[legs.length - 1].arr, changes: rides.length - 1, legs, estimated: rides.some(l => l.gen) };
}
// meerdere opeenvolgende verbindingen (volgende vertrekmogelijkheden)
export function journeys(P, from, to, t0, count = 4) {
  const out = []; let t = t0; const add = (j) => { if (j && !out.some(o => o.dep === j.dep && o.arr === j.arr && o.changes === j.changes)) out.push(j); };
  for (let i = 0; i < count * 3 && out.length < count; i++) { const j = earliest(P, from, to, t); if (!j) break; add(j);
    // ook verbindingen met minder overstappen tonen wanneer ze hoogstens 90 min later aankomen (zoals een echte reisplanner)
    for (let k = Math.min(j.changes - 1, 3); k >= 0; k--) { const jk = earliest(P, from, to, t, { maxChanges: k }); if (jk && jk.arr - j.arr <= 5400 && jk.changes < j.changes) add(jk); }
    t = j.dep + 60; }
  return out.sort((a, b) => a.dep - b.dep || a.arr - b.arr).slice(0, count + 2);
}
let _P = null;
export async function loadPlanner(fetchJSON = async (u) => (await fetch(u)).json()) { if (_P) return _P; _P = buildPlanner(await fetchJSON('data/network/europlan100.json')); return _P; }
