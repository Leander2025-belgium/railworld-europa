#!/usr/bin/env node
// 10.0 Belgian Railway Experience 5.0: ontbrekende echte haltes op L50A Brugge–Gent toevoegen aan oostende-brussel.
// Bron coördinaten: iRail stations (https://github.com/iRail/stations, CC0), opgehaald 2026-12-25 via api.irail.be/v1/stations.
// Bediening gecontroleerd met de iRail-liveboards/vehicle-API (L Zeebrugge-Strand – Mechelen stopt in al deze haltes).
// Het stationspunt wordt op het bestaande tracé geprojecteerd (geen knik in de geometrie): een station-waypoint komt tussen
// de twee omliggende tracépunten, met lat/lon/hoogte van het geprojecteerde punt.
// Gebruik: node --import ./tests/three-loader.mjs tools/routegen/addStations100.mjs [--dry]
import fs from 'node:fs';

const NEW = [ // naam, iRail-lat, iRail-lon, UIC (uit de iRail-URI BE.NMBS.00xxxxxxx)
  { id: 'maria-aalter', name: 'Maria-Aalter', lat: 51.107612, lon: 3.38673, uic: '8891132' },
  { id: 'hansbeke', name: 'Hansbeke', lat: 51.073202, lon: 3.536212, uic: '8891165' },
  { id: 'landegem', name: 'Landegem', lat: 51.064311, lon: 3.576852, uic: '8892056' },
  { id: 'drongen', name: 'Drongen', lat: 51.047295, lon: 3.655202, uic: '8892031' },
];
const DRY = process.argv.includes('--dry'); const path = 'data/routes/oostende-brussel.json';
const raw = fs.readFileSync(path, 'utf8'), data = JSON.parse(raw);
const cos = Math.cos(data.refLat * Math.PI / 180), P = (la, lo) => [(lo - data.refLon) * cos * 111320, -(la - data.refLat) * 110540];
const stById = Object.fromEntries(data.stations.map(s => [s.id, s]));
const pt = (w) => w.station ? stById[w.station] : w;
for (const n of NEW) {
  if (stById[n.id]) { console.log(n.id, 'bestaat al'); continue; }
  const [x, z] = P(n.lat, n.lon); let best = null;
  for (let i = 0; i + 1 < data.waypoints.length; i++) { const a = pt(data.waypoints[i]), b = pt(data.waypoints[i + 1]); const [ax, az] = P(a.lat, a.lon), [bx, bz] = P(b.lat, b.lon);
    const dx = bx - ax, dz = bz - az, L2 = dx * dx + dz * dz || 1, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / L2)); const d = Math.hypot(ax + dx * t - x, az + dz * t - z);
    if (!best || d < best.d) best = { d, i, t, a, b }; }
  if (!best || best.d > 120) throw new Error(n.id + ': te ver van het tracé (' + (best && best.d.toFixed(0)) + ' m)');
  const { i, t, a, b } = best; const lat = a.lat + (b.lat - a.lat) * t, lon = a.lon + (b.lon - a.lon) * t, elev = Math.round(((a.elev ?? 0) + ((b.elev ?? 0) - (a.elev ?? 0)) * t) * 10) / 10;
  const st = { id: n.id, name: n.name, short: n.name, lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6, elev, cat: 1, layout: 'simple', style: 'halt', platformLen: 250, town: 'small', trackNumbers: null, buildingSide: 1, osm: n.name, wikidata: null, uic: n.uic, cc: 'BE', source: 'iRail stations (CC0), geprojecteerd op het OSM-tracé (' + best.d.toFixed(0) + ' m)' };
  // stations-array in tracévolgorde houden: na het laatste station vóór waypoint i
  const prevSt = data.waypoints.slice(0, i + 1).reverse().find(w => w.station)?.station; const k = data.stations.findIndex(s => s.id === prevSt);
  data.stations.splice(k + 1, 0, st); stById[st.id] = st; data.waypoints.splice(i + 1, 0, { station: st.id });
  console.log(n.id.padEnd(14), 'na waypoint', i, 'afstand tot tracé', best.d.toFixed(1), 'm, na station', prevSt);
}
if (!DRY) fs.writeFileSync(path, JSON.stringify(data) + (raw.endsWith('\n') ? '\n' : ''));
