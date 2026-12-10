#!/usr/bin/env node
// Zelfde controle als tests/p80 (geen knikken/keerlussen, hoogte- en hellingsprongen) voor gekozen routes.
// Gebruik: node --import ./tests/three-loader.mjs tools/routegen/kinkcheck.mjs id1 id2 ...
import fs from 'node:fs'; import { Route } from '../../src/world/routeCore.js';
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
for (const id of process.argv.slice(2)) { const R = new Route(JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8'))); const bad = [];
  let pY = R.elev(0), pH = R.heading(0), pG = R.grade(10);
  for (let s = 10; s < R.L - 10; s += 10) { const y = R.elev(s), h = R.heading(s), g = R.grade(s); const dH = Math.abs(ad(h, pH)) * 180 / Math.PI, lim = R.gauge < 1.4 || R.data.rack ? 25 : 15;
    if (dH > lim || Math.abs(y - pY) > 1.0 || Math.abs(g - pG) > 0.03) bad.push(`@${s}: dH ${dH.toFixed(1)} dy ${(y - pY).toFixed(2)}`); pY = y; pH = h; pG = g; }
  console.log(id, bad.length ? 'FOUT ' + bad.slice(0, 6).join(' ') : 'ok'); }
