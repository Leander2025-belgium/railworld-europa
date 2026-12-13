#!/usr/bin/env node
// 9.0 Real World Quality: gescande PBR-materialen van ambientCG (alle assets CC0 1.0 – https://docs.ambientcg.com/license/).
// Vult dezelfde set als fetch_pbr.mjs (Poly Haven) aan, in hetzelfde formaat: albedo (sRGB), normal (OpenGL) en ARM
// (R = ambient occlusion, G = ruwheid, B = metaal). ambientCG levert die kaarten los; ARM wordt hier samengesteld
// (ontbrekende AO → wit, ontbrekend metaal → zwart, tenzij 'metal' in de set staat).
// Gebruik: node tools/assets/fetch_ambientcg.mjs [--res 1k,2k] [naam ...]
// Schrijft assets/pbr/<res>/<naam>_{diff,nor,arm}.jpg en vult assets/pbr/manifest.json aan (bron, licentie, SHA-256 van het zip).
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import os from 'node:os'; import { execFileSync } from 'node:child_process';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
// spelmateriaal → ambientCG-asset. metal: volledig metalen oppervlak als er geen metaalkaart is.
export const SET_ACG = {
  tactile: { id: 'TactilePaving004', use: 'geleidetegels (blindengeleiding) langs de perronrand' },
  steel: { id: 'Metal038', use: 'staal (bovenleidingsmasten, constructies)', metal: true },
  galv: { id: 'Metal009', use: 'gegalvaniseerd/geborsteld staal (portalen, leuningen)', metal: true },
  steelGreen: { id: 'PaintedMetal006', use: 'groen gelakt staal (Belgische en Nederlandse masten, hekken)' },
  railRust: { id: 'Rust009', use: 'roestige zijkant van de spoorstaven' },
};
const args = process.argv.slice(2); let res = ['1k', '2k']; const ri = args.indexOf('--res'); if (ri >= 0) { res = args[ri + 1].split(','); args.splice(ri, 2); }
const names = args.length ? args : Object.keys(SET_ACG);
const UA = 'railworld-asset-fetch/1.0';
const curl = (url, out) => execFileSync('curl', ['-sfL', '--retry', '4', '-A', UA, ...(out ? ['-o', out] : []), url], { maxBuffer: 1 << 26 });
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');
const MF = path.join(ROOT, 'assets/pbr/manifest.json'); const man = JSON.parse(fs.readFileSync(MF, 'utf8'));
// ARM samenstellen + albedo/normal als JPG (kwaliteit 92) – met Python/Pillow (zelfde gereedschap als de andere assetscripts)
const PACK = `
import sys
from PIL import Image
d, out, res, metal = sys.argv[1], sys.argv[2], int(sys.argv[3]), sys.argv[4] == '1'
import glob, os
def find(key):
    f = [x for x in glob.glob(os.path.join(d, '*')) if key in os.path.basename(x)]
    return f[0] if f else None
col, nor, rough, ao, met = find('_Color'), find('_NormalGL'), find('_Roughness'), find('_AmbientOcclusion'), find('_Metalness')
if not (col and nor and rough): raise SystemExit('kaart ontbreekt in ' + d)
def L(p, mode): return Image.open(p).convert(mode).resize((res, res), Image.LANCZOS)
L(col, 'RGB').save(out + '_diff.jpg', quality=92)
L(nor, 'RGB').save(out + '_nor.jpg', quality=95)
r = L(rough, 'L'); a = L(ao, 'L') if ao else Image.new('L', (res, res), 255); m = L(met, 'L') if met else Image.new('L', (res, res), 255 if metal else 0)
Image.merge('RGB', (a, r, m)).save(out + '_arm.jpg', quality=95)
`;
for (const n of names) { const S = SET_ACG[n]; if (!S) throw new Error('onbekend materiaal ' + n);
  const info = JSON.parse(curl(`https://ambientcg.com/api/v2/full_json?id=${S.id}&include=downloadData,dimensionsData`).toString()).foundAssets?.[0];
  if (!info) throw new Error('niet gevonden: ' + S.id);
  const dl = info.downloadFolders.default.downloadFiletypeCategories.zip.downloads;
  const e = man.materials[n] = { asset: S.id, title: info.displayName, authors: ['ambientCG (Lennart Demes)'], source: `https://ambientcg.com/view?id=${S.id}`, license: 'CC0 1.0', licenseSource: 'https://docs.ambientcg.com/license/', provider: 'ambientCG', use: S.use,
    dimensionsMM: info.dimensionX ? [info.dimensionX * 10, info.dimensionY * 10] : null, files: {} };
  for (const r of res) { const want = r.toUpperCase() + '-JPG', z = dl.find(d => d.attribute === want); if (!z) { console.warn('  ontbreekt', n, want); continue; }
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'acg-')), zip = path.join(tmp, 'a.zip'); curl(z.downloadLink, zip); const zb = fs.readFileSync(zip);
    execFileSync('unzip', ['-q', '-o', zip, '-d', tmp]); const outBase = path.join(ROOT, `assets/pbr/${r}/${n}`); fs.mkdirSync(path.dirname(outBase), { recursive: true });
    execFileSync('python3', ['-c', PACK, tmp, outBase, String(r === '1k' ? 1024 : r === '2k' ? 2048 : 4096), S.metal ? '1' : '0']);
    for (const k of ['diff', 'nor', 'arm']) { const rel = `assets/pbr/${r}/${n}_${k}.jpg`, buf = fs.readFileSync(path.join(ROOT, rel)); e.files[`${r}/${k}`] = { path: rel, url: z.downloadLink, zipSha256: sha(zb), bytes: buf.length, sha256: sha(buf) }; }
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  console.log(n, '←', S.id, res.join(','), e.dimensionsMM ? `(${e.dimensionsMM.map(x => x / 1000).join(' × ')} m)` : '');
}
fs.writeFileSync(MF, JSON.stringify(man, null, 1));
