#!/usr/bin/env node
// Routegenerator: maakt speelbare routes uit de echte spoorweggraaf (OSM via Overture) + echte hoogtegegevens (Terrarium-DEM).
// Gebruik:  node tools/routegen/routegen.mjs [route-id ...]      (zonder id: alle routes in tools/routegen/routes.json)
// Uitvoer:  data/routes/<id>.json, data/timetables/<id>.json (tenzij keepTimetable), bijgewerkte data/routes/index.json
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
import { RailNetwork, llDist } from '../../src/world/network.js';
import { DEM } from './dem.mjs';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const J = (p) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const specs = J('tools/routegen/routes.json').routes;
const want = process.argv.slice(2); const todo = want.length ? specs.filter(s => want.includes(s.id)) : specs;
const stationsAll = J('data/world/stations.json').stations; const borders = J('data/world/borders.json');
const slug = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const log = (...a) => console.log(...a);

function inPoly(r, x, y) { let ins = false; for (let i = 0, j = r.length - 1; i < r.length; j = i++) { const [xi, yi] = r[i], [xj, yj] = r[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi + 1e-15) + xi) ins = !ins; } return ins; }
const bbs = Object.entries(borders).flatMap(([cc, rings]) => rings.map(r => ({ cc, r, bb: [Math.min(...r.map(p => p[0])), Math.min(...r.map(p => p[1])), Math.max(...r.map(p => p[0])), Math.max(...r.map(p => p[1]))] })));
const countryAt = (lon, lat) => { for (const b of bbs) if (lon >= b.bb[0] && lon <= b.bb[2] && lat >= b.bb[1] && lat <= b.bb[3] && inPoly(b.r, lon, lat)) return b.cc; return null; };
const b64 = (i16) => Buffer.from(i16.buffer, i16.byteOffset, i16.byteLength).toString('base64');

async function gen(spec, net, dem) {
  log(`\n== ${spec.id}: ${spec.name}`);
  const find = (n, cc) => { const c = stationsAll.filter(s => (s.n === n || s.n === n.replace(/ Hbf$/, ' Hauptbahnhof')) && (!cc || s.cc === cc)); if (!c.length) throw new Error('station niet gevonden: ' + n); return c.sort((a, b) => (a.k === 'station' ? 0 : 1) - (b.k === 'station' ? 0 : 1) || a.d - b.d)[0]; };
  const via = spec.via.map(v => typeof v === 'string' ? find(v) : v.wp ? { id: 'wp:' + v.wp.join(','), n: v.label || 'tussenpunt', lon: v.wp[0], lat: v.wp[1], d: v.r || 60, wp: true, strict: !!v.strict } : find(v.n, v.cc)); // wp = tussenpunt op het spoor (geen station), om de juiste lijn af te dwingen
  // 1. routeren langs de via-stations, met doorlopende rijrichting
  // 9.0: bij 'surface'-stations stedelijke tunnelranden (S-Bahn/RER) binnen 3 km uitsluiten, zodat IC/ICE bovengronds rijden
  let exclude = null; if ((spec.surface || []).length) { exclude = new Set(); const sv = spec.surface.map(n => find(n));
    const tl = (e) => (e.tun || []).reduce((t, [x, y]) => { for (let i = x; i < y; i++) t += llDist(e.g[i], e.g[i + 1]); return t; }, 0); /* overkapte stationshallen (<400 m) niet uitsluiten */
    for (const e of net.edges) if (tl(e) > 400 && e.g.some(p => sv.some(s => llDist(p, [s.lon, s.lat]) < 3000))) exclude.add(e.i); log(`  ${exclude.size} stedelijke tunnelranden uitgesloten`); }
  const legsAll = []; let lastDir = null;
  for (let i = 0; i < via.length - 1; i++) {
    const a = via[i], b = via[i + 1]; const cand = (s) => { let c = net.candidates(s.lon, s.lat, s.strict ? s.d : s.d + 160, /* 10.1: strict = alleen het spoor binnen r (bv. HS1-tunnel naast de North London Line) */ spec.preferClasses || spec.classes); if ((spec.surface || []).includes(s.n)) c = c.filter(k => !(net.edges[k.edge].tun || []).some(([x, y]) => k.pi >= x && k.pi <= y)); /* bovengronds station: ondergrondse perrons (RER, S-Bahn) uitsluiten */ if (!c.length) { const e = net.edgeOf(s.e[0], s.e[1]); return [{ edge: e.i, pi: s.e[2] }]; } return c; };
    let from = cand(a), startDirs = [1, -1];
    if (legsAll.length) { const L = legsAll[legsAll.length - 1]; from = [{ edge: L.e, pi: L.to }]; startDirs = [L.dir]; legsAll.pop(); }
    const r = net.route(from, cand(b), { classes: spec.classes, startDirs, maxTurnDeg: spec.maxTurnDeg || 65, exclude });
    if (!r) throw new Error(`geen route ${a.n} -> ${b.n}`); log(`  ${a.n} -> ${b.n}: ${(r.cost / 1000).toFixed(1)} km-kosten, ${r.legs.length} delen`);
    if (process.env.RW_DEBUG) { const nm = []; for (const L of r.legs) { const e = net.edges[L.e], k = e.n || '?'; if (!nm.length || nm[nm.length - 1][0] !== k) nm.push([k, 0]); nm[nm.length - 1][1] += e.len; } log('    ' + nm.map(([n, l]) => n + ':' + (l / 1000).toFixed(1)).join(' | ').slice(0, 900)); }
    legsAll.push(...r.legs);
  }
  // doorloop na het eindstation / vóór het beginstation langs het echte spoor (rechtste vervolg), anders recht doorgetrokken
  const walk = (edge, dir, meters, maxTurn = 30) => { const out = []; let e = net.edges[edge], d = dir, acc = 0; const cosM = Math.cos(maxTurn * Math.PI / 180);
    for (let guard = 0; guard < 60 && acc < meters; guard++) { const node = d > 0 ? e.b : e.a, inDir = d > 0 ? e.hb : e.ha; let best = null, bd = cosM;
      for (const nj of net.nodeEdges.get(node) || []) { if (nj === e.i) continue; const n = net.edges[nj]; if (spec.classes && !spec.classes.includes(n.c)) continue; const nd = n.a === node ? 1 : -1, od = nd > 0 ? n.ha : n.hb; const dot = -(inDir[0] * od[0] + inDir[1] * od[1]); if (dot > bd) { bd = dot; best = [nj, nd]; } }
      if (!best) break; const n = net.edges[best[0]]; const L = { e: n.i, dir: best[1], from: best[1] > 0 ? 0 : n.g.length - 1, to: best[1] > 0 ? n.g.length - 1 : 0 };
      if (acc + n.len > meters) { const st = best[1] > 0 ? 1 : -1; let i = L.from, a = acc; while (i !== L.to && a < meters) { a += llDist(n.g[i], n.g[i + st]); i += st; } if (Math.abs(i - L.from) >= 1) { L.to = i; out.push(L); } acc = a; break; } // 6.0: lange rand afknippen
      out.push(L); acc += n.len; e = n; d = best[1]; }
    return { legs: out, acc }; };
  const RUN = 2200;
  const last = legsAll[legsAll.length - 1]; const le = net.edges[last.e];
  const tailRest = last.dir > 0 ? llDist(le.g[last.to], le.g[le.g.length - 1]) : llDist(le.g[last.to], le.g[0]);
  // 6.0: doorloop binnen een lange rand afknippen op RUN meter (anders telde een rand van 7 km volledig mee, bv. Gouvy -> grens LU)
  const clip = (g, i, step, m) => { let acc = 0; while (i + step >= 0 && i + step < g.length && acc < m) { acc += llDist(g[i], g[i + step]); i += step; } return { i, acc, end: i === 0 || i === g.length - 1 }; };
  const ct = clip(le.g, last.to, last.dir > 0 ? 1 : -1, RUN); last.to = ct.i; const tail = ct.end && ct.acc < RUN && !spec.straightTail ? walk(last.e, last.dir, RUN - tailRest) : { legs: [], acc: 0 }; legsAll.push(...tail.legs);
  const first = legsAll[0]; const fe = net.edges[first.e];
  const headRest = first.dir > 0 ? llDist(fe.g[0], fe.g[first.from]) : llDist(fe.g[fe.g.length - 1], fe.g[first.from]);
  const ch = clip(fe.g, first.from, first.dir > 0 ? -1 : 1, RUN); if (process.env.RG_DEBUG) log("  kop:", first, fe.g.length, fe.len, ch, legsAll.length); first.from = ch.i; const head = spec.headTo || spec.straightHead || !(ch.end && ch.acc < RUN) ? /* 10.1 straightHead: geen doorloop langs de graaf (keert anders via een overloopwissel terug, bv. Strasbourg) */ { legs: [], acc: 0 } : walk(first.e, -first.dir, RUN - headRest); // headTo: kopstation ontbreekt in de graaf -> procedureel naar het echte stationspunt
  const headLegs = head.legs.reverse().map(L => ({ e: L.e, dir: -L.dir, from: L.to, to: L.from })); legsAll.unshift(...headLegs);
  const A = net.assemble(legsAll); let pts = A.pts, cum = A.cum;
  // 9.0: uitstapjes heen-en-terug (keerlus op een zijtak/stationsspoor in de graaf) wegknippen: komt het pad binnen 25 m
  // terug op een eerder punt na >150 m omweg, dan worden de punten ertussen verwijderd; tunnels/bruggen worden herberekend.
  if (!spec.keepLoops) { let cuts = 0; for (let i = 0; i < pts.length - 2; i++) { let best = -1;
      for (let j = i + 2; j < pts.length && cum[j] - cum[i] < 12000; j++) { const dp = cum[j] - cum[i], dd = llDist(pts[i], pts[j]); if ((dp > 150 && dd < 25 && dd < dp / 20) || (dp > 12 && dd < 15 && dd < dp / 3)) best = j; }
      if (best > 0) { const cut = cum[best] - cum[i], s0 = cum[i], s1 = cum[best]; const m = (x) => x <= s0 ? x : x >= s1 ? x - cut : s0;
        A.tunnels = A.tunnels.map(([a, b]) => [m(a), m(b)]).filter(([a, b]) => b - a > 5); A.bridges = A.bridges.map(([a, b]) => [m(a), m(b)]).filter(([a, b]) => b - a > 5);
        pts = pts.slice(0, i + 1).concat(pts.slice(best)); cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + llDist(pts[k - 1], pts[k])); cuts++; } }
    if (cuts) log(`  ${cuts} heen-en-terug-uitstap(pen) weggeknipt`); }
  // 9.0: Z-vormige overloop tussen parallelle sporen (pad keert >120° om over <150 m en gaat dan verder): vervangen door de koorde.
  if (!spec.noSmooth) { const cosl = Math.cos(pts[0][1] * Math.PI / 180), XY = (p) => [p[0] * 111320 * cosl, p[1] * 110540]; let zc = 0;
    for (let k = 1; k < pts.length - 1; k++) { let u = k - 1, v = k + 1; while (u > 0 && llDist(pts[u], pts[k]) < 12) u--; while (v < pts.length - 1 && llDist(pts[v], pts[k]) < 12) v++;
      const [ax, ay] = XY(pts[u]), [kx, ky] = XY(pts[k]), [bx, by] = XY(pts[v]); const d1 = [kx - ax, ky - ay], d2 = [bx - kx, by - ky]; const c = (d1[0] * d2[0] + d1[1] * d2[1]) / (Math.hypot(...d1) * Math.hypot(...d2) || 1); if (c > -0.5) continue;
      let a = k; while (a > 0 && cum[k] - cum[a] < 60) a--; const [px, py] = XY(pts[a]); const h = [kx - px, ky - py], hl = Math.hypot(...h) || 1; const pr = (q) => { const [x, y] = XY(q); return ((x - px) * h[0] + (y - py) * h[1]) / hl; };
      const pk = pr(pts[k]); let b = -1; for (let j = k + 1; j < pts.length && cum[j] - cum[k] < 400; j++) if (pr(pts[j]) > pk + 40) { b = j; break; } if (b < 0) continue;
      const cut = (cum[b] - cum[a]) - llDist(pts[a], pts[b]), s0 = cum[a], s1 = cum[b]; const m = (x) => x <= s0 ? x : x >= s1 ? x - cut : s0 + (x - s0) * (s1 - s0 - cut) / (s1 - s0);
      A.tunnels = A.tunnels.map(([x, y]) => [m(x), m(y)]); A.bridges = A.bridges.map(([x, y]) => [m(x), m(y)]);
      pts = pts.slice(0, a + 1).concat(pts.slice(b)); cum = [0]; for (let q = 1; q < pts.length; q++) cum.push(cum[q - 1] + llDist(pts[q - 1], pts[q])); k = a; zc++; }
    if (zc) log(`  ${zc} Z-overloop/overlopen rechtgetrokken`); }
  // 9.0: scherpe hoeken (V-vormige aansluiting in de graaf, bv. driehoeksaansluiting) afronden met Chaikin binnen ±90 m.
  if (!spec.noSmooth) { const turn = (a, b, c) => { const h1 = Math.atan2(b[1] - a[1], (b[0] - a[0]) * Math.cos(b[1] * Math.PI / 180)), h2 = Math.atan2(c[1] - b[1], (c[0] - b[0]) * Math.cos(b[1] * Math.PI / 180)); let d = Math.abs(h2 - h1); if (d > Math.PI) d = 2 * Math.PI - d; return d * 180 / Math.PI; };
    let sm = 0; for (let i = 1; i < pts.length - 1; i++) { let u = i - 1, v = i + 1; while (u > 0 && llDist(pts[u], pts[i]) < 15) u--; while (v < pts.length - 1 && llDist(pts[v], pts[i]) < 15) v++; if (llDist(pts[u], pts[i]) < 1 || llDist(pts[i], pts[v]) < 1 || turn(pts[u], pts[i], pts[v]) < 12) continue;
      let a = i, b = i; while (a > 0 && llDist(pts[a], pts[i]) < 90) a--; while (b < pts.length - 1 && llDist(pts[b], pts[i]) < 90) b++;
      let w = pts.slice(a, b + 1); for (let it = 0; it < 4; it++) { const o = [w[0]]; for (let k = 0; k < w.length - 1; k++) { const p = w[k], q = w[k + 1]; o.push([p[0] * 0.75 + q[0] * 0.25, p[1] * 0.75 + q[1] * 0.25], [p[0] * 0.25 + q[0] * 0.75, p[1] * 0.25 + q[1] * 0.75]); } o.push(w[w.length - 1]); w = o; }
      pts = pts.slice(0, a).concat(w, pts.slice(b + 1)); i = a + w.length; sm++; }
    if (sm) { const L0 = cum[cum.length - 1]; cum = [0]; for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + llDist(pts[k - 1], pts[k])); const f = cum[cum.length - 1] / L0; A.tunnels = A.tunnels.map(([x, y]) => [x * f, y * f]); A.bridges = A.bridges.map(([x, y]) => [x * f, y * f]); log(`  ${sm} scherpe hoek(en) afgerond`); } }
  if (process.env.RG_PT) { const [x, y] = process.env.RG_PT.split(',').map(Number); pts.forEach((p, i) => { if (llDist(p, [x, y]) < 60) log('  pt', i, p[0].toFixed(6), p[1].toFixed(6), cum[i]?.toFixed(1)); }); }
  // verlengen indien doodlopend (kopstation): recht doorgetrokken, gemarkeerd als procedureel
  const extend = (atEnd, meters) => { if (meters <= 50) return 0; const p = atEnd ? pts[pts.length - 1] : pts[0]; let q = atEnd ? pts[pts.length - 2] : pts[1]; /* 9.0: richting over >=40 m meten (bijna samenvallende eindpunten gaven een knik) */ for (let k = 1; k < 40 && k < pts.length && llDist(p, q) < 40; k++) q = atEnd ? pts[pts.length - 1 - k] : pts[k]; const dx = p[0] - q[0], dy = p[1] - q[1], l = llDist(p, q) || 1; const n = Math.ceil(meters / 50), add = [];
    for (let k = 1; k <= n; k++) add.push([p[0] + dx / l * 50 * k, p[1] + dy / l * 50 * k]); if (atEnd) pts = pts.concat(add); else pts = add.reverse().concat(pts); return n * 50; };
  const extendTo = (to, past) => { if (llDist(pts[0], to) < 5) { const q = pts[1], dd = llDist(pts[0], q) || 1; to = [pts[0][0] + (pts[0][0] - q[0]) / dd * 1e-9, pts[0][1] + (pts[0][1] - q[1]) / dd * 1e-9]; /* 10.1: spoor eindigt al op het doel (kopstation): richting van het laatste stuk volgen */ } const p = pts[0], d = Math.max(llDist(p, to), 1e-6), n = Math.ceil((d + past) / 50), dx = (to[0] - p[0]) / d, dy = (to[1] - p[1]) / d, add = []; for (let k = 1; k <= n; k++) add.push([p[0] + dx * 50 * k, p[1] + dy * 50 * k]); pts = add.reverse().concat(pts); return n * 50; };
  const extHead = spec.headTo ? extendTo(spec.headTo, spec.headPast ?? 250) : extend(false, RUN - headRest - head.acc), extTail = extend(true, RUN - tailRest - tail.acc);
  cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + llDist(pts[i - 1], pts[i])); const L = cum[cum.length - 1];
  const shift = extHead; const tunnels = A.tunnels.map(([a, b]) => [a + shift, b + shift]), bridges = A.bridges.map(([a, b]) => [a + shift, b + shift]);
  log(`  lengte ${(L / 1000).toFixed(1)} km (incl. doorloop), tunnels ${tunnels.length}, bruggen ${bridges.length}, procedurele verlenging ${extHead}+${extTail} m`);
  // 2. gelijkmatig herbemonsteren (20 m) en licht gladmaken (verwijdert vereenvoudigingsknikken)
  const STEP = 20, N = Math.floor(L / STEP) + 1; const P = []; let j = 0;
  for (let i = 0; i < N; i++) { const s = i * STEP; while (j < cum.length - 2 && cum[j + 1] < s) j++; const f = (s - cum[j]) / ((cum[j + 1] - cum[j]) || 1); P.push([pts[j][0] + (pts[j + 1][0] - pts[j][0]) * f, pts[j][1] + (pts[j + 1][1] - pts[j][1]) * f]); }
  const SM = 2; const PS = P.map((p, i) => { let x = 0, y = 0, n = 0; for (let k = -SM; k <= SM; k++) { const q = P[Math.min(N - 1, Math.max(0, i + k))]; x += q[0]; y += q[1]; n++; } return [x / n, y / n]; });
  // 3. hoogteprofiel uit DEM; tunnels en bruggen lineair tussen de portalen/landhoofden
  await dem.prefetch(PS.filter((_, i) => i % 5 === 0));
  const raw = PS.map(p => dem.at(p[0], p[1]) ?? 0);
  const fix = (a, b) => { const i0 = Math.max(0, Math.floor(a / STEP) - 2), i1 = Math.min(N - 1, Math.ceil(b / STEP) + 2); const h0 = raw[i0], h1 = raw[i1]; for (let i = i0; i <= i1; i++) raw[i] = h0 + (h1 - h0) * (i - i0) / Math.max(1, i1 - i0); };
  const med = raw.map((_, i) => { const w = []; for (let k = -5; k <= 5; k++) w.push(raw[Math.min(N - 1, Math.max(0, i + k))]); return w.sort((a, b) => a - b)[5]; });
  for (let i = 0; i < N; i++) raw[i] = med[i];
  for (const [a, b] of tunnels) fix(a, b); for (const [a, b] of bridges) if (b - a > 25) fix(a, b);
  const W = spec.elevSmooth || 8; let Hs = raw.map((_, i) => { let s = 0, n = 0; for (let k = -W; k <= W; k++) { s += raw[Math.min(N - 1, Math.max(0, i + k))]; n++; } return s / n; });
  // 4. stations langs de route
  const refLat = PS[Math.floor(N / 2)][1], refLon = PS[Math.floor(N / 2)][0]; const cosLat = Math.cos(refLat * Math.PI / 180);
  const proj = ([lon, lat]) => [(lon - refLon) * cosLat * 111320, -(lat - refLat) * 110540];
  const XY = PS.map(proj); const grid = new Map(); XY.forEach((p, i) => { const k = Math.floor(p[0] / 300) + ',' + Math.floor(p[1] / 300); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const nearestI = (x, y, R = 1) => { let best = -1, bd = 1e18; const cx = Math.floor(x / 300), cy = Math.floor(y / 300); for (let a = -R; a <= R; a++) for (let b = -R; b <= R; b++) for (const i of grid.get((cx + a) + ',' + (cy + b)) || []) { const d = (XY[i][0] - x) ** 2 + (XY[i][1] - y) ** 2; if (d < bd) { bd = d; best = i; } } return best < 0 ? null : { i: best, d: Math.sqrt(bd) }; };
  const required = new Set(via.filter(v => !v.wp).map(v => v.id)); if (spec.headStation) required.add(find(spec.headStation).id); const defs = spec.stations || null; let list = [];
  if (defs) { for (const d of defs) { let s; try { s = find(d.osm || d.name, d.cc); } catch (e) { if (d.lat == null) throw e; s = { n: null, lat: d.lat, lon: d.lon }; log('  ' + d.name + ': niet als OSM-station gevonden, coördinaat uit v2 gebruikt'); } const n = nearestI(...proj([s.lon, s.lat]), 2); if (!n) throw new Error('station buiten route ' + d.name); list.push({ ...d, osm: s.n || d.name, lat: s.lat, lon: s.lon, i: n.i, req: true, wd: s.wd, uic: s.uic }); } }
  else for (const s of stationsAll) { const p = proj([s.lon, s.lat]); const n = nearestI(p[0], p[1], 2); if (!n) continue; const isReq = required.has(s.id); if (!isReq && n.d > (s.k === 'station' ? 90 : 60)) continue; if (spec.skipStations && spec.skipStations.includes(s.n)) continue; list.push({ osm: s.n, lat: s.lat, lon: s.lon, i: n.i, req: isReq, k: s.k, wd: s.wd, uic: s.uic, cc: s.cc }); }
  list.sort((a, b) => a.i - b.i);
  { const iA = spec.headTo ? 0 : nearestI(...proj([via[0].lon, via[0].lat]), 3)?.i ?? 0, iB = nearestI(...proj([via[via.length - 1].lon, via[via.length - 1].lat]), 3)?.i ?? N - 1; list = list.filter(s => s.req || (s.i >= iA - 5 && s.i <= iB + 5)); }
  // eindstations: perron volledig op het spoor (kopstation: midden van het perron een halve perronlengte vóór het eind)
  const minSp = spec.minSpacing || 1800; const out = []; const MJ = new Set(spec.majors || []); const rank = s => s.req ? 2 : MJ.has(s.osm) ? 1 : 0; // via > hoofdstation (majors) > overige halte
  for (const s of list) { const prev = out[out.length - 1]; if (prev && (s.i - prev.i) * STEP < minSp) { if (rank(s) > rank(prev)) out[out.length - 1] = s; continue; } out.push(s); }
  const majors = new Set(spec.majors || []);
  const stations = out.map((s, k) => {
    const name = (spec.rename && spec.rename[s.osm]) || s.name || s.osm; const major = majors.has(s.osm) || s.layout === 'hbf';
    const plat = s.platformLen || (spec.narrow ? (major ? 200 : 140) : major ? 400 : s.k === 'halt' ? 220 : 320);
    let i = s.i; const minI = Math.ceil((RUN * 0.55 + plat / 2) / STEP), maxI = N - 1 - minI; if (k === 0 && i < minI) i = minI; if (k === out.length - 1 && i > maxI) i = maxI;
    const p = PS[i];
    return { id: s.id || slug(name), name, short: s.short || name.replace(/ (Hauptbahnhof|Hbf|Centraal|Central)$/, '').replace(/^Bruxelles-\w+ - /, ''), lat: +p[1].toFixed(6), lon: +p[0].toFixed(6), elev: Math.round(Hs[i] * 10) / 10,
      cat: s.cat || (major ? 3 : s.k === 'halt' ? 1 : 2), layout: s.layout || (major ? 'hbf' : s.k === 'halt' ? 'simple' : 'loop'), style: s.style || (major ? 'city' : s.k === 'halt' ? 'halt' : 'town'), platformLen: plat,
      town: s.town || (major ? 'city' : s.k === 'halt' ? 'small' : 'town'), trackNumbers: s.trackNumbers || null, buildingSide: s.buildingSide || (k % 2 ? 1 : -1), osm: s.osm, wikidata: s.wd || null, uic: s.uic || null, cc: countryAt(p[0], p[1]) || s.cc, _i: i };
  });
  // stations vlak (perronlengte + overgang) in het profiel
  for (const st of stations) { const half = st.platformLen / 2 + 150; for (let i = 0; i < N; i++) { const d = Math.abs(i - st._i) * STEP; if (d < half + 400) { const w = d < half ? 1 : 1 - (d - half) / 400; Hs[i] = Hs[i] * (1 - w) + st.elev * w; } } }
  // hellingsbegrenzing (max. ‰ per specificatie), voorwaarts en achterwaarts
  const gmax = (spec.maxGrade || 0.04) * STEP; for (let pass = 0; pass < 3; pass++) { for (let i = 1; i < N; i++) Hs[i] = Math.min(Math.max(Hs[i], Hs[i - 1] - gmax), Hs[i - 1] + gmax); for (let i = N - 2; i >= 0; i--) Hs[i] = Math.min(Math.max(Hs[i], Hs[i + 1] - gmax), Hs[i + 1] + gmax); }
  for (const st of stations) st.elev = Math.round(Hs[st._i] * 10) / 10; // na hellingsbegrenzing
  // 5. waypoints (elke 40 m) met stationsmarkeringen
  const wps = []; const stAt = new Map(stations.map(s => [s._i, s]));
  for (let i = 0; i < N; i++) { const st = stAt.get(i); if (st) { wps.push({ station: st.id }); continue; } if (i % 2 === 0 || i === N - 1) wps.push({ lat: +PS[i][1].toFixed(6), lon: +PS[i][0].toFixed(6), elev: Math.round(Hs[i] * 10) / 10 }); }
  const llAt = (s) => { const i = Math.min(N - 1, Math.max(0, Math.round(s / STEP))); return { lat: +PS[i][1].toFixed(6), lon: +PS[i][0].toFixed(6) }; };
  const named = (a, b, kind) => { for (const lm of spec.landmarks || []) { if (lm.kind && lm.kind !== kind) continue; const n = nearestI(...proj([lm.lon, lm.lat]), 3); if (n && n.i * STEP >= a - 150 && n.i * STEP <= b + 150) return lm.name; } return null; };
  const tunOut = tunnels.filter(([a, b]) => b - a > 30).map(([a, b]) => ({ a: llAt(a), b: llAt(b), sa: Math.round(a), sb: Math.round(b), len: Math.round(b - a), name: named(a, b, 'tunnel') }));
  const briOut = bridges.filter(([a, b]) => b - a > 12).map(([a, b]) => { const i0 = Math.round(a / STEP), i1 = Math.round(b / STEP); let low = 1e9; for (let i = i0; i <= i1; i++) low = Math.min(low, dem.at(PS[Math.min(N - 1, i)][0], PS[Math.min(N - 1, i)][1]) ?? low); return { a: llAt(a), b: llAt(b), sa: Math.round(a), sb: Math.round(b), len: Math.round(b - a), ground: Math.round(low * 10) / 10, deck: Math.round(Hs[Math.round((i0 + i1) / 2)] * 10) / 10, name: named(a, b, 'bridge') }; });
  // landen langs de route
  // 7.x: alleen tussen eerste en laatste station (de doorloop achter een grensstation telt niet als bereden land)
  const nearI = (st) => { let bi = 0, bd = 1e18; for (let i = 0; i < N; i += 2) { const d = (PS[i][0] - st.lon) ** 2 + (PS[i][1] - st.lat) ** 2; if (d < bd) { bd = d; bi = i; } } return bi * STEP; };
  const sSt = [nearI(stations[0]), nearI(stations[stations.length - 1])], sLo = Math.min(...sSt) - 300, sHi = Math.max(...sSt) + 300;
  const countries = []; for (let i = 0; i < N; i += 10) { if (i * STEP < sLo || i * STEP > sHi) continue; const cc = countryAt(PS[i][0], PS[i][1]); if (cc && (!countries.length || countries[countries.length - 1].cc !== cc)) countries.push({ cc, lat: +PS[i][1].toFixed(6), lon: +PS[i][0].toFixed(6), s: i * STEP }); }
  // 6. DEM-raster in lokale coördinaten (1-km-tegels, 50 m) binnen 3,5 km van het spoor + grof raster (400 m) voor de horizon
  const TILE = 1000, TN = 21, R = 3500; const tiles = new Set();
  for (let i = 0; i < N; i += 10) { const [x, y] = XY[i]; for (let a = -4; a <= 4; a++) for (let b = -4; b <= 4; b++) { const tx = Math.floor(x / TILE) + a, tz = Math.floor(y / TILE) + b; const cx = Math.max(tx * TILE, Math.min(x, (tx + 1) * TILE)), cz = Math.max(tz * TILE, Math.min(y, (tz + 1) * TILE)); if (Math.hypot(cx - x, cz - y) < R) tiles.add(tx + ',' + tz); } }
  const unproj = (x, z) => [refLon + x / (cosLat * 111320), refLat - z / 110540];
  const allLL = []; for (const k of tiles) { const [tx, tz] = k.split(',').map(Number); allLL.push(unproj(tx * TILE, tz * TILE), unproj((tx + 1) * TILE, (tz + 1) * TILE), unproj((tx + 0.5) * TILE, (tz + 0.5) * TILE)); }
  await dem.prefetch(allLL);
  const demTiles = {}; for (const k of tiles) { const [tx, tz] = k.split(',').map(Number); const a = new Int16Array(TN * TN); for (let r = 0; r < TN; r++) for (let c = 0; c < TN; c++) { const [lo, la] = unproj(tx * TILE + c * TILE / (TN - 1), tz * TILE + r * TILE / (TN - 1)); a[r * TN + c] = Math.round((dem.at(lo, la) ?? 0) * 4); } demTiles[k] = b64(a); }
  let minx = 1e9, minz = 1e9, maxx = -1e9, maxz = -1e9; for (const [x, z] of XY) { minx = Math.min(minx, x); maxx = Math.max(maxx, x); minz = Math.min(minz, z); maxz = Math.max(maxz, z); }
  const FS = 400, M = 16000; const fx0 = Math.floor((minx - M) / FS) * FS, fz0 = Math.floor((minz - M) / FS) * FS, fnx = Math.ceil((maxx - minx + 2 * M) / FS) + 1, fnz = Math.ceil((maxz - minz + 2 * M) / FS) + 1;
  const farDem = new DEM(dem.dir, 9); const farLL = []; for (let r = 0; r < fnz; r += 4) for (let c = 0; c < fnx; c += 4) farLL.push(unproj(fx0 + c * FS, fz0 + r * FS)); await farDem.prefetch(farLL);
  const far = new Int16Array(fnx * fnz); for (let r = 0; r < fnz; r++) for (let c = 0; c < fnx; c++) { const [lo, la] = unproj(fx0 + c * FS, fz0 + r * FS); far[r * fnx + c] = Math.round((farDem.at(lo, la) ?? dem.at(lo, la) ?? 0) * 4); }
  log(`  DEM: ${tiles.size} tegels, ver-raster ${fnx}x${fnz}, ${dem.fetched + farDem.fetched} gedownload / ${dem.cached + farDem.cached} uit cache`);
  // 7. snelheden
  const idx = (n) => { const st = stations.find(s => s.osm === n || s.name === n || s.id === n); if (!st) throw new Error('sectie-station onbekend ' + n); return st.id; };
  const speedProfile = []; for (let k = 0; k < stations.length - 1; k++) { const a = stations[k], b = stations[k + 1]; let kmh = spec.vmax, lzb = 0; for (const sc of spec.sections || []) { const ia = stations.findIndex(s => s.id === idx(sc.from)), ib = stations.findIndex(s => s.id === idx(sc.to)); if (k >= Math.min(ia, ib) && k < Math.max(ia, ib)) { kmh = sc.kmh; lzb = sc.lzb || 0; } } speedProfile.push({ from: a.id, to: b.id, kmh, lzb }); }
  const route = { id: spec.id, name: spec.name, kbs: spec.line || '', country: spec.country, countries, exact: true, gauge: spec.narrow ? 1.0 : 1.435, rack: spec.rack || null, electrification: spec.electrification, protection: spec.protection, refLat, refLon,
    note: 'Tracé, stations, bruggen en tunnels uit OpenStreetMap (© OSM-bijdragers, ODbL, via Overture Maps ' + (spec.release || '2026-11-18.0') + '). Hoogtes uit Terrarium-DEM (zoom 12). Sporenindeling, seinen, perrons, gebouwen en snelheden zijn procedureel/benaderd.',
    provenance: { geometry: 'osm', elevation: 'dem-z12', stations: 'osm', speeds: spec.speedSource || 'benaderd', layout: 'procedureel', runoutProceduralM: extHead + extTail },
    waypoints: wps, stations: stations.map(({ _i, ...s }) => s), speedOverrides: spec.speedOverrides, /* 10.1: gedocumenteerde vaste limieten (bron in 'why') */ speedProfile, rivers: [], yards: spec.yards || [], levelCrossings: [], villages: [], tunnels: tunOut, bridges: briOut,
    dem: { tile: TILE, n: TN, scale: 4, tiles: demTiles, far: { x0: fx0, z0: fz0, step: FS, nx: fnx, nz: fnz, data: b64(far) } } };
  fs.writeFileSync(path.join(ROOT, 'data/routes', spec.id + '.json'), JSON.stringify(route));
  // 8. dienstregeling
  if (!spec.keepTimetable) {
    const ids = stations.map(s => s.id); const sel = (p) => p === 'all' ? ids : p === 'major' ? stations.filter(s => s.cat >= 2).map(s => s.id) : p.map(idx);
    const tt = { routeId: spec.id, note: 'Gegenereerde dienstregeling naar het patroon van het werkelijke aanbod (geen officiële dienstregeling).', lines: spec.lines.map(l => { const st = sel(l.stops); return { id: l.id, product: l.product, label: l.label, trains: l.trains, every: l.every, dwell: l.dwell || 60, freight: !!l.freight,
      dirs: [{ dir: 1, first: l.first, last: l.last, stops: st, origin: l.origin || stations[0].name, dest: l.dest || stations[stations.length - 1].name, num: l.num }, { dir: -1, first: l.first2 || l.first, last: l.last2 || l.last, stops: [...st].reverse(), origin: l.dest || stations[stations.length - 1].name, dest: l.origin || stations[0].name, num: l.num + 1 }] }; }) };
    fs.writeFileSync(path.join(ROOT, 'data/timetables', spec.id + '.json'), JSON.stringify(tt, null, 1));
  }
  const kb = Math.round(fs.statSync(path.join(ROOT, 'data/routes', spec.id + '.json')).size / 1024);
  log(`  ${stations.length} stations, ${tunOut.length} tunnels (${tunOut.reduce((a, t) => a + t.len, 0)} m), ${briOut.length} bruggen, hoogte ${Math.round(Math.min(...Hs))}–${Math.round(Math.max(...Hs))} m, ${kb} kB`);
  return { id: spec.id, name: spec.name, country: spec.country, electrification: spec.electrification, minPlatform: Math.min(...stations.filter(x => (x.cat || 0) >= 2 && x.platformLen).map(x => x.platformLen).concat([9999])),  countries: countries.map(c => c.cc), km: Math.round((L - extHead - extTail - 2 * RUN + headRest + tailRest) / 100) / 10, stations: stations.length, tunnels: tunOut.length, bridges: briOut.length, minElev: Math.round(Math.min(...Hs)), maxElev: Math.round(Math.max(...Hs)), from: stations[0].name, to: stations[stations.length - 1].name, narrow: !!spec.narrow, protection: spec.protection, sizeKB: kb, tutorial: spec.tutorial || null, defaultTrain: spec.defaultTrain, start: stations.map(s => ({ id: s.id, name: s.name, lat: s.lat, lon: s.lon, cat: s.cat })) };
}

const ccs = (process.env.RW_CC || 'DE,BE,NL,LU,DK,FR,CH,AT').split(','); // 9.0: landen te laden (bv. RW_CC=GB of RW_CC=IT,CH,AT)
log('netwerk laden…'); const net = new RailNetwork(ccs.map(cc => J('data/world/network/' + cc + '.json')));
if (process.env.RW_SNAP) log(`10.1: ${net.snapGaps(+process.env.RW_SNAP)} losse eindpunten samengevoegd (≤ ${process.env.RW_SNAP} m, geen nieuw spoor)`); // 10.1: o.a. HS1 (Overture splitst daar zonder gedeeld knooppunt)
log(`${net.edges.length} randen, ${net.nodeEdges.size} knooppunten`);
const dem = new DEM(path.join(ROOT, 'tools/cache/dem'), 12);
const idxFile = path.join(ROOT, 'data/routes/index.json'); const index = fs.existsSync(idxFile) ? JSON.parse(fs.readFileSync(idxFile, 'utf8')) : { routes: [] };
for (const spec of todo) { try { const r = await gen(spec, net, dem); index.routes = index.routes.filter(x => x.id !== r.id).concat([r]); } catch (e) { console.error('MISLUKT', spec.id, e.message, process.env.RW_DEBUG ? e.stack : '', process.env.RG_STACK ? e.stack : ''); process.exitCode = 1; } }
index.routes.sort((a, b) => specs.findIndex(s => s.id === a.id) - specs.findIndex(s => s.id === b.id));
fs.writeFileSync(idxFile, JSON.stringify(index, null, 1));
