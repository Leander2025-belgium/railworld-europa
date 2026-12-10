#!/usr/bin/env node
// Diagnose: kortste spoorroute tussen stations (zonder rijrichtingsvergrendeling), om omwegen/gaten te vinden.
// Gebruik: RW_CC=IT node tools/routegen/segcheck.mjs "Station A" "Station B" [maxTurnDeg]
import fs from 'node:fs'; import { RailNetwork, llDist } from '../../src/world/network.js';
const J = p => JSON.parse(fs.readFileSync(new URL('../../' + p, import.meta.url), 'utf8'));
const ccs = (process.env.RW_CC || 'DE').split(','); const net = new RailNetwork(ccs.map(cc => J('data/world/network/' + cc + '.json')));
const S = J('data/world/stations.json').stations; const f = n => S.filter(s => s.n === n).sort((a, b) => a.d - b.d)[0];
const [A, B] = [f(process.argv[2]), f(process.argv[3])]; const cls = ['standard_gauge', 'unknown'];
const c = s => net.candidates(s.lon, s.lat, s.d + 160, cls);
for (const t of [Number(process.argv[4] || 65), 120, 179]) { const r = net.route(c(A), c(B), { classes: cls, startDirs: [1, -1], maxTurnDeg: t });
  console.log(`turn≤${t}°:`, r ? (r.cost / 1000).toFixed(1) + ' km' : 'geen route', ' hemelsbreed', (llDist([A.lon, A.lat], [B.lon, B.lat]) / 1000).toFixed(1), 'km'); }
