// 8.0: geometriecontrole over alle routes: maximale verandering van hoogte, helling en koers per 10 m, en de krapste boogstraal.
// Gebruik: node --import ./tests/three-loader.mjs tools/geomcheck.mjs [ids]   -> JSON per route + markering van uitschieters
import fs from 'fs'; import { Route } from '../src/world/routeCore.js'; import { cantAt } from '../src/core/motion.js';
const ids = process.argv.slice(2).length ? process.argv.slice(2) : JSON.parse(fs.readFileSync('data/routes/index.json', 'utf8')).routes.map(r => r.id);
const ad = (a, b) => { let d = a - b; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
const out = [];
for (const id of ids) { const R = new Route(JSON.parse(fs.readFileSync(`data/routes/${id}.json`, 'utf8'))); const L = R.L; let mdY = 0, mdG = 0, mdH = 0, minR = 1e9, mdCant = 0, at = {};
  let pY = R.elev(0), pG = R.grade(10), pH = R.heading(0), pC = cantAt(R, 0);
  for (let s = 10; s < L - 10; s += 10) { const y = R.elev(s), g = R.grade(s), h = R.heading(s), c = cantAt(R, s);
    const dY = Math.abs(y - pY), dG = Math.abs(g - pG), dH = Math.abs(ad(h, pH)), dC = Math.abs(c - pC);
    if (dY > mdY) { mdY = dY; at.y = s; } if (dG > mdG) { mdG = dG; at.g = s; } if (dH > mdH) { mdH = dH; at.h = s; } if (dC > mdCant) { mdCant = dC; at.c = s; }
    if (dH > 1e-4) minR = Math.min(minR, 10 / dH); pY = y; pG = g; pH = h; pC = c; }
  const r = { id, km: +(L / 1000).toFixed(1), maxDyPer10m: +mdY.toFixed(2), maxDgradePer10m: +mdG.toFixed(4), maxDheadDegPer10m: +(mdH * 180 / Math.PI).toFixed(2), minRadius: Math.round(minR), maxDcantPer10m: +mdCant.toFixed(4), at };
  r.flag = (r.maxDyPer10m > 1.2 ? 'Y ' : '') + (r.maxDgradePer10m > 0.02 ? 'G ' : '') + (r.maxDheadDegPer10m > 12 ? 'H ' : ''); out.push(r); }
console.log(JSON.stringify(out));
