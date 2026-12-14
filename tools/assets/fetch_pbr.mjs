#!/usr/bin/env node
// 9.0 fase 3: gescande PBR-texturen (CC0) van Poly Haven ophalen.
// Per materiaal: albedo (diff, sRGB), normal (OpenGL) en ARM (R = ambient occlusion, G = ruwheid, B = metaal).
// Gebruik: node tools/assets/fetch_pbr.mjs [--res 1k,2k] [naam ...]
// Schrijft assets/pbr/<res>/<naam>_{diff,nor,arm}.jpg en assets/pbr/manifest.json (bron, auteur, licentie, SHA-256).
// 4k wordt niet in git opgenomen (.gitignore); haal het op met --res 4k (pakket "Ultra HD-texturen").
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
// spelmateriaal → Poly Haven-asset (allemaal CC0 1.0). Keuze: zo dicht mogelijk bij het echte Europese spoor- en stadsbeeld.
export const SET = {
  ballast: 'gravel', concrete: 'concrete_floor_02', paving: 'rectangular_paving', asphalt: 'asphalt_02', brick: 'red_brick_03',
  plaster: 'painted_plaster_wall', roofTiles: 'clay_roof_tiles_02', roofSlate: 'grey_roof_tiles', metal: 'corrugated_iron', wood: 'brown_planks_03',
  grass: 'sparse_grass', meadow: 'leafy_grass', forest: 'forest_ground_04', rock: 'rock_face', snow: 'snow_02', sand: 'coast_sand_01',
  farmland: 'farm_soil', rust: 'rust_coarse_01', cobble: 'cobblestone_floor_01', platform: 'brushed_concrete',
  // 9.0 Real World Quality: ribbeltegels langs de perronrand, staal, gegalvaniseerd staal, groen gelakt staal
  tactile: 'anti_skid_tiles', steel: 'metal_plate_02', galv: 'metal_plate', steelGreen: 'green_metal_rust',
  // 9.6 treininterieurs (alleen geladen in een treininterieur, niet bij de wereldtexturen): zitstof, vloerbedekking, leder
  seatFabric: 'poly_wool_herringbone', floorLino: 'linoleum_brown', leather: 'leather_white',
};
export const INTERIOR = new Set(['seatFabric', 'floorLino', 'leather']);
const MAPS = { diff: 'Diffuse', nor: 'nor_gl', arm: 'arm' };
const args = process.argv.slice(2); let res = ['1k', '2k']; const ri = args.indexOf('--res'); if (ri >= 0) { res = args[ri + 1].split(','); args.splice(ri, 2); }
const names = args.length ? args : Object.keys(SET);
const curl = (url, out) => execFileSync('curl', ['-sfL', '--retry', '4', '-A', 'railworld-asset-fetch/1.0', ...(out ? ['-o', out] : []), url], { maxBuffer: 1 << 26 });
const MF = path.join(ROOT, 'assets/pbr/manifest.json'); const man = fs.existsSync(MF) ? JSON.parse(fs.readFileSync(MF, 'utf8')) : { license: 'CC0 1.0 Universal (Poly Haven)', materials: {} };
for (const n of names) { const id = SET[n]; if (!id) throw new Error('onbekend materiaal ' + n);
  const info = JSON.parse(curl(`https://api.polyhaven.com/info/${id}`).toString()); const files = JSON.parse(curl(`https://api.polyhaven.com/files/${id}`).toString());
  const e = man.materials[n] ||= {}; Object.assign(e, { ...(INTERIOR.has(n) ? { use: 'interior' } : {}), asset: id, title: info.name, authors: Object.keys(info.authors || {}), source: `https://polyhaven.com/a/${id}`, license: 'CC0 1.0', dimensionsMM: info.dimensions || null, files: e.files || {} });
  for (const r of res) for (const [k, key] of Object.entries(MAPS)) {
    const f = files[key]?.[r]?.jpg; if (!f) { console.warn('  ontbreekt', n, k, r); continue; }
    const rel = `assets/pbr/${r}/${n}_${k}.jpg`; const out = path.join(ROOT, rel); fs.mkdirSync(path.dirname(out), { recursive: true });
    if (!fs.existsSync(out) || crypto.createHash('md5').update(fs.readFileSync(out)).digest('hex') !== f.md5) curl(f.url, out);
    const buf = fs.readFileSync(out); if (crypto.createHash('md5').update(buf).digest('hex') !== f.md5) throw new Error('md5 klopt niet: ' + rel);
    e.files[`${r}/${k}`] = { path: rel, url: f.url, bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex') };
  }
  console.log(n, '←', id, res.join(','), info.dimensions ? `(${info.dimensions.map(x => x / 1000).join(' × ')} m)` : '');
}
fs.writeFileSync(MF, JSON.stringify(man, null, 1));
