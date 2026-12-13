#!/usr/bin/env node
// 9.0 Real World Quality: KTX2 (Basis Universal UASTC + Zstandard, met mipmaps) naast elke gescande PBR-textuur.
// Waarom: een 2k-textuur als JPG wordt in de GPU 16 MB (RGBA8 + mips); als UASTC → BC7/ASTC is dat 4 MB, zonder zichtbaar
// kwaliteitsverlies (UASTC is bijna verliesvrij; geen ETC1S omdat dat de scans zichtbaar zou verslechteren).
// De JPG's blijven staan als terugval (browser zonder transcoder, oude installaties).
// Gereedschap: KTX-Software (Khronos, Apache-2.0), vastgepinde versie + SHA-256, wordt in tools/assets/cache/ gezet.
// Gebruik: node tools/assets/build_ktx2.mjs [--res 1k,2k] [--force | --adopt] [materiaal ...]
// Schrijft assets/pbr/<res>/<naam>_<kaart>.ktx2 en vult in assets/pbr/manifest.json per bestand een 'ktx2'-sleutel aan.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { execFileSync } from 'node:child_process'; import os from 'node:os';
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const KTX_VER = '4.4.2', KTX_SHA = 'a8781bad05f9624edbf910b7f258cd0a4ba7d3e63b49ecc0a0ab440bf6a0a245';
const KTX_URL = `https://github.com/KhronosGroup/KTX-Software/releases/download/v${KTX_VER}/KTX-Software-${KTX_VER}-Linux-x86_64.tar.bz2`;
const CACHE = path.join(ROOT, 'tools/assets/cache'), KDIR = path.join(CACHE, `KTX-Software-${KTX_VER}-Linux-x86_64`);
// instellingen per kaart: albedo in sRGB, normal en ARM lineair; UASTC-kwaliteit 2 met lichte RDO (lambda 1) voor betere zstd-compressie
export const KTX_OPTS = {
  diff: ['--format', 'R8G8B8_SRGB', '--assign-tf', 'srgb'],
  nor: ['--format', 'R8G8B8_UNORM', '--assign-tf', 'linear'],
  arm: ['--format', 'R8G8B8_UNORM', '--assign-tf', 'linear'],
};
const COMMON = ['--encode', 'uastc', '--uastc-quality', '2', '--uastc-rdo', '--uastc-rdo-l', '1.0', '--zstd', '19', '--generate-mipmap'];
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex');

function ensureKtx() {
  const bin = path.join(KDIR, 'bin/ktx'); if (fs.existsSync(bin)) return bin;
  if (os.platform() !== 'linux') throw new Error('build_ktx2 draait op Linux (of zet KTX_BIN naar een eigen ktx-programma)');
  fs.mkdirSync(CACHE, { recursive: true }); const tar = path.join(CACHE, 'ktx.tar.bz2');
  execFileSync('curl', ['-sfL', '--retry', '4', '-o', tar, KTX_URL]);
  if (sha(fs.readFileSync(tar)) !== KTX_SHA) throw new Error('SHA-256 van KTX-Software klopt niet');
  execFileSync('tar', ['xjf', tar, '-C', CACHE]); return bin;
}

const args = process.argv.slice(2); let res = ['1k', '2k']; const ri = args.indexOf('--res'); if (ri >= 0) { res = args[ri + 1].split(','); args.splice(ri, 2); }
// --adopt: bestaand .ktx2 dat nieuwer is dan de bron overnemen (manifest herstellen zonder opnieuw te coderen)
const force = args.includes('--force'), adopt = args.includes('--adopt'); const names = args.filter(a => !a.startsWith('--'));
const bin = process.env.KTX_BIN || ensureKtx(); const env = { ...process.env, LD_LIBRARY_PATH: path.join(path.dirname(path.dirname(bin)), 'lib') };
const MF = path.join(ROOT, 'assets/pbr/manifest.json'); const man = JSON.parse(fs.readFileSync(MF, 'utf8'));
let n = 0, inB = 0, outB = 0; const t0 = Date.now();
for (const [mat, e] of Object.entries(man.materials)) { if (names.length && !names.includes(mat)) continue;
  for (const r of res) for (const k of Object.keys(KTX_OPTS)) {
    const f = e.files?.[`${r}/${k}`]; if (!f) continue; const src = path.join(ROOT, f.path), out = src.replace(/\.jpg$/, '.ktx2');
    if (!fs.existsSync(src)) { console.warn('  ontbreekt', f.path); continue; }
    const srcSha = sha(fs.readFileSync(src));
    const fresh = fs.existsSync(out) && (f.ktx2?.fromSha256 === srcSha || (adopt && fs.statSync(out).mtimeMs > fs.statSync(src).mtimeMs));
    if (force || !fresh) execFileSync(bin, ['create', ...KTX_OPTS[k], ...COMMON, src, out], { env, stdio: ['ignore', 'ignore', 'inherit'] });
    const buf = fs.readFileSync(out); f.ktx2 = { path: path.relative(ROOT, out), bytes: buf.length, sha256: sha(buf), fromSha256: srcSha, codec: 'UASTC+zstd', tool: `KTX-Software ${KTX_VER}` };
    n++; inB += f.bytes; outB += buf.length; process.stdout.write(`\r${n} ${mat} ${r}/${k}          `);
  }
}
fs.writeFileSync(MF, JSON.stringify(man, null, 1));
console.log(`\n${n} KTX2-bestanden, ${(inB / 1e6).toFixed(1)} MB JPG → ${(outB / 1e6).toFixed(1)} MB KTX2 (schijf), ${((Date.now() - t0) / 1000).toFixed(0)} s`);
