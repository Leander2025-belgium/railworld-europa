// 9.7.1 Railway Geometry 4.0: doorloop achter echte kopstations corrigeren.
//
// De routegenerator (routegen.mjs) liet elke route 2,2 km 'doorlopen' achter het eerste/laatste station langs de OSM-graaf.
// Bij een kopstation bestaat die doorloop niet: de generator volgde dan de S-Bahn-tunnel onder het station of een spoor
// door de stad. Gevolg in de game: de trein stopte in Frankfurt Hbf in de S-Bahn-tunnel en reed daarna naar een
// kunstmatig spooreinde.
//
// Dit script knipt de doorloop af tot vlak achter het stationspunt (stootjuk), verwijdert tunnels/bruggen/zijsporen/
// overloopwissels die alleen in het weggeknipte stuk lagen, en markeert het station als kopstation (`terminus`). De
// Route schuift het perron dan vóór het stootjuk (routeCore.js). Het script corrigeert ALLEEN als de rijrichting klopt met
// de echte perronopening; loopt het tracé dwars door het kopstation (bv. München–Salzburg door de S-Bahn-stamlijn), dan
// wordt niets gewijzigd en meldt het script dat herrouteren nodig is.
//
// Bron voor de kopstations en hun perronopening: de stations zijn kopstations (Frankfurt (Main) Hauptbahnhof, München
// Hauptbahnhof); de sporen openen naar het westen, het stationsgebouw en de stootjukken liggen aan de oostkant. De
// OSM-stationsknoop ligt bij de stootjukken (controleerbaar met de coördinaten in de routedata).
//
// Gebruik: node tools/routegen/terminus971.mjs [--write]
import fs from 'fs';
const KX = 111320, KZ = 110540, D2R = Math.PI / 180;
const TERMINI = {
  'frankfurt-main-hbf': { open: [-1, 0] }, 'frankfurt-main-hauptbahnhof': { open: [-1, 0] }, // open naar het westen
  'munchen-hauptbahnhof': { open: [-1, 0] }, 'munchen-hbf': { open: [-1, 0] },
};
const KEEP = 40; // m tracé achter het stationspunt (tot het stootjuk)
const write = process.argv.includes('--write');
const dist = (a, b) => Math.hypot((a.lon - b.lon) * Math.cos(a.lat * D2R) * KX, (a.lat - b.lat) * KZ);
const report = [];
for (const f of fs.readdirSync('data/routes')) {
  if (!f.endsWith('.json') || ['index.json', 'journeys.json', 'connections.json'].includes(f)) continue;
  const p = 'data/routes/' + f, d = JSON.parse(fs.readFileSync(p, 'utf8')); if (!d.waypoints) continue;
  const W = d.waypoints, sIdx = W.map((w, i) => w.station ? i : -1).filter(i => i >= 0); if (!sIdx.length) continue;
  for (const end of ['head', 'tail']) {
    const i = end === 'head' ? sIdx[0] : sIdx[sIdx.length - 1], sid = W[i].station, T = TERMINI[sid]; if (!T) continue;
    const st = d.stations.find(s => s.id === sid); if (st.terminus) { report.push({ route: d.id, station: sid, end, result: 'al gecorrigeerd' }); continue; }
    // rijrichting binnen het perron: tail = aankomst (punten vóór het station), head = vertrek (punten na het station)
    const pts = (end === 'tail' ? W.slice(0, i) : W.slice(i + 1)).filter(w => w.lat != null); const ref = end === 'tail' ? pts.slice(-40) : pts.slice(0, 40);
    const a = end === 'tail' ? ref[0] : st, b = end === 'tail' ? st : ref[ref.length - 1];
    const v = [(b.lon - a.lon) * Math.cos(st.lat * D2R) * KX, -(b.lat - a.lat) * KZ * -1]; const vl = Math.hypot(...v) || 1; // x oost, y noord
    const dot = (v[0] * T.open[0] + v[1] * T.open[1]) / vl; // > 0: rijdt in de richting van de perronopening
    const ok = end === 'tail' ? dot < -0.5 : dot > 0.5; // aankomst moet richting stootjuk (tegen de opening in), vertrek weg ervan
    if (!ok) { report.push({ route: d.id, station: sid, end, result: 'NIET gewijzigd: tracé loopt dwars door het kopstation (herrouteren nodig)', dot: +dot.toFixed(2) }); continue; }
    // afknippen
    let keepUntil, removed = 0;
    if (end === 'tail') { let acc = 0, k = i + 1, prev = st; for (; k < W.length; k++) { if (W[k].lat == null) continue; acc += dist(prev, W[k]); prev = W[k]; if (acc > KEEP) break; } keepUntil = k; for (let q = k; q < W.length; q++) if (W[q].lat != null && q > k) removed += dist(W[q - 1].lat != null ? W[q - 1] : st, W[q]); d.waypoints = W.slice(0, k); }
    else { let acc = 0, k = i - 1, prev = st; for (; k >= 0; k--) { if (W[k].lat == null) continue; acc += dist(prev, W[k]); prev = W[k]; if (acc > KEEP) break; } keepUntil = k; for (let q = 1; q <= k; q++) if (W[q].lat != null && W[q - 1].lat != null) removed += dist(W[q - 1], W[q]); d.waypoints = W.slice(Math.max(0, k)); }
    // objecten die alleen in het weggeknipte stuk lagen
    const kept = d.waypoints.filter(w => w.lat != null), near = (la, lo, m) => { const q = { lat: la, lon: lo }; for (let k = 0; k < kept.length; k += 2) if (dist(kept[k], q) < m) return true; return false; };
    const beyond = (q) => { // ligt het punt voorbij het stationspunt (aan de stootjukzijde)?
      const ox = (q.lon - st.lon) * Math.cos(st.lat * D2R) * KX, oy = (q.lat - st.lat) * KZ; if (Math.hypot(ox, oy) > 3000) return false; // alleen rond het station
      return ox * T.open[0] + oy * T.open[1] < -KEEP - 20 && !near(q.lat, q.lon, 30); }; // aan de stootjukzijde én niet langs het behouden tracé
    const dropped = { tunnels: 0, bridges: 0, sidings: 0, crossovers: 0 };
    // tunnels: een tunnel met een portaal achter het stootjuk is de S-Bahn-tunnel onder het station, niet de hoofdlijn
    for (const key of ['tunnels', 'bridges']) { const before = (d[key] || []).length; d[key] = (d[key] || []).filter(t => !(beyond(t.a) || beyond(t.b))); dropped[key] = before - d[key].length; }
    { const before = (d.sidings || []).length; d.sidings = (d.sidings || []).filter(sd => { const g = sd.g || []; let a = 0, b = 0, keep = true; for (let k = 0; k + 1 < g.length; k += 2) { a += g[k]; b += g[k + 1]; if (beyond({ lat: a / 1e6, lon: b / 1e6 })) { keep = false; break; } } return keep; }); dropped.sidings = before - d.sidings.length; }
    { const before = (d.crossovers || []).length; d.crossovers = (d.crossovers || []).filter(x => !beyond({ lat: x.a[0] / 1e6, lon: x.a[1] / 1e6 }) && !beyond({ lat: x.b[0] / 1e6, lon: x.b[1] / 1e6 })); dropped.crossovers = before - d.crossovers.length; }
    // s-hints (booglengte in de bron) verschuiven bij een afgeknipte kop; Route zoekt tunnels/bruggen/grenzen binnen ±300 m van de hint
    if (end === 'head' && removed > 0) for (const key of ['tunnels', 'bridges', 'countries']) for (const t of d[key] || []) { for (const h of ['sa', 'sb', 's']) if (typeof t[h] === 'number') t[h] = Math.max(0, Math.round(t[h] - removed)); }
    st.terminus = end; // 'head' | 'tail'
    d.provenance = { ...(d.provenance || {}), terminusFix971: [...(d.provenance?.terminusFix971 || []), { station: sid, end, removedM: Math.round(removed), keptBeyondM: KEEP, dropped }] };
    report.push({ route: d.id, station: sid, end, result: 'gecorrigeerd', removedM: Math.round(removed), dropped, dot: +dot.toFixed(2) });
  }
  if (write && report.some(r => r.route === d.id && r.result === 'gecorrigeerd')) fs.writeFileSync(p, JSON.stringify(d));
}
console.log(JSON.stringify(report, null, 1));
