#!/usr/bin/env node
// 9.8 Graphics: maten per rijtuig uit het spel (carDef/carLen, data/trains.json) als JSON voor de Blender-modelbouw
// (tools/blender/train98.py). Zo sluiten de Blender-modellen exact aan op deuren, draaistellen, pantografen en lampen
// die het spel zelf animeert.  node --import ./tests/three-loader.mjs tools/blender/spec98.mjs <uit.json> [trein-id ...]
import fs from 'node:fs';
import { carDef, carLen } from '../../src/trains/builder.js';
const CAT = JSON.parse(fs.readFileSync(new URL('../../data/trains.json', import.meta.url), 'utf8'));
const ids = process.argv.slice(3).length ? process.argv.slice(3) : ['nmbs_m7', 'nmbs_am08', 'ice408'];
const hex = (n) => n == null ? null : '#' + (typeof n === 'number' ? n.toString(16).padStart(6, '0') : String(n).replace('#', ''));
const out = { generated: new Date().toISOString(), trains: {} };
for (const id of ids) {
  const t = { ...CAT.trains.find(x => x.id === id), carLengths: CAT.carLengths }; if (!t.id) throw new Error('onbekende trein ' + id);
  const cars = {};
  for (const c of [...new Set(t.formation.map(f => f.replace(/R$/, '')))]) {
    const cc = carLen(t, c) ? c : c + 'R'; const d = carDef(cc, t); if (!d || (d.kind === 'loco' && !ids.includes(id))) continue; // 10.0: locomotieven alleen wanneer de trein expliciet gevraagd is
    cars[c] = { code: c, L: carLen(t, cc), W: d.W, H: d.H, by: d.by, r: d.r, tumble: d.tumble, doors: d.doors || [], doorH: d.doorH || 2, doorY: d.doorY ?? 0.12,
      bogies: d.bogies || [], axleR: d.axleR || 0.46, gangway: !!d.gangway, deck2: !!d.deck2, nose: d.noseF || null, noseP: d.noseP || null, cab: d.cab || null,
      winInsetF: d.winInsetF || 0, win: d.win || [], stripes: (d.stripes || []).map(s => ({ ...s, c: hex(s.c) })), panto: d.panto || [], interior: d.interior,
      color: hex(d.color), front: hex(d.front), accent: hex(d.accent), lounge: !!d.lounge,
      kind: d.kind, wag: d.wag || null, noseR: d.noseR || null, lstripe: (d.lstripe || []).map(s => ({ ...s, c: hex(s.c) })), buffers: !!d.buffers };
  }
  out.trains[id] = { id, name: t.name, livery: t.livery, formation: t.formation, cars };
}
fs.writeFileSync(process.argv[2], JSON.stringify(out, null, 1)); console.log(Object.entries(out.trains).map(([k, v]) => k + ': ' + Object.keys(v.cars).join(',')).join(' · '));
