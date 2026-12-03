#!/usr/bin/env node
// Assetpipeline RailWorld 5.0
//   node tools/assets/fetch_assets.mjs            (eenmalig: cd tools/assets && npm install)
// Per asset uit sources.json:
//   1. licentie controleren aan de bron (Khronos: metadata.json 'legal'; Kenney/kayquer: LICENSE-bestand van de repository)
//      -> een asset waarvan de licentie niet bevestigd kan worden, wordt NIET opgenomen (en gemeld)
//   2. downloaden, SHA-256 van het bronbestand
//   3. optimaliseren met glTF-Transform: dedup, prune, weld, texturen verkleinen (maxTex) en naar WebP
//   4. LOD1 maken met meshoptimizer-simplify (niet voor geskinde/geanimeerde modellen)
//   5. assets/models/<id>.glb (+ .lod1.glb), assets/manifest.json en assets/LICENSES.md schrijven
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { fileURLToPath } from 'node:url';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, weld, resample, quantize, textureCompress, simplify, getBounds } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';

const HERE = path.dirname(fileURLToPath(import.meta.url)), ROOT = path.resolve(HERE, '../..');
const OUT = path.join(ROOT, 'assets/models'), CACHE = path.join(HERE, 'cache'); fs.mkdirSync(OUT, { recursive: true }); fs.mkdirSync(CACHE, { recursive: true });
const ALLOWED = new Set(['CC0-1.0', 'CC-BY-4.0', 'MIT']);
const src = JSON.parse(fs.readFileSync(path.join(HERE, 'sources.json'), 'utf8')).assets;
const only = process.argv.slice(2); const todo = only.length ? src.filter(s => only.includes(s.id)) : src;
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
async function get(url, tries = 4) { for (let i = 0; ; i++) { try { const r = await fetch(url); if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url); return Buffer.from(await r.arrayBuffer()); } catch (e) { if (i >= tries - 1) throw e; await new Promise(r => setTimeout(r, 1000 * 2 ** i)); } } }
const licCache = new Map();
async function checkLicence(s) {
  if (s.src === 'khronos') {
    const m = JSON.parse((await get(s.meta)).toString('utf8')); const legal = m.legal || [];
    const lic = [...new Set(legal.map(l => l.license).filter(l => !/^LicenseRef-LegalMark/.test(l)))]; const marks = legal.filter(l => /^LicenseRef-LegalMark/.test(l.license)).map(l => l.artist);
    if (!lic.length || lic.some(l => !ALLOWED.has(l))) throw new Error('licentie niet toegestaan: ' + lic.join(', '));
    return { licence: lic.join(' + '), author: [...new Set(legal.filter(l => !/^LicenseRef/.test(l.license)).map(l => `${l.artist} (${l.license}${l.text ? ', ' + l.text : ''})`))].join('; '), marks, licSource: s.meta };
  }
  if (!licCache.has(s.licUrl)) licCache.set(s.licUrl, (await get(s.licUrl)).toString('utf8'));
  if (!licCache.get(s.licUrl).includes(s.licExpect)) throw new Error('licentietekst niet gevonden in ' + s.licUrl);
  if (!ALLOWED.has(s.licence)) throw new Error('licentie niet toegestaan: ' + s.licence);
  return { licence: s.licence, author: s.author, marks: [], licSource: s.licUrl };
}
function stats(doc) {
  let tris = 0, skinned = false; for (const m of doc.getRoot().listMeshes()) for (const p of m.listPrimitives()) { const idx = p.getIndices(), pos = p.getAttribute('POSITION'); tris += (idx ? idx.getCount() : pos ? pos.getCount() : 0) / 3; if (p.getAttribute('JOINTS_0')) skinned = true; }
  const scene = doc.getRoot().getDefaultScene() || doc.getRoot().listScenes()[0]; const b = getBounds(scene);
  return { tris: Math.round(tris), skinned, anims: doc.getRoot().listAnimations().map(a => a.getName() || 'anim'), size: b.max.map((v, i) => +(v - b.min[i]).toFixed(3)) };
}
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': null });
await MeshoptSimplifier.ready;
const manPath = path.join(ROOT, 'assets/manifest.json'); const prev = fs.existsSync(manPath) ? JSON.parse(fs.readFileSync(manPath, 'utf8')).assets : [];
const result = new Map(prev.map(a => [a.id, a])); const rejected = [];
for (const s of todo) {
  try {
    const L = await checkLicence(s);
    const dir = path.join(CACHE, s.id); fs.mkdirSync(dir, { recursive: true }); const cf = path.join(dir, 'src.glb'); const raw = fs.existsSync(cf) ? fs.readFileSync(cf) : await get(s.url); fs.writeFileSync(cf, raw);
    // externe texturen (bv. Kenney 'Textures/colormap.png') naast het bronbestand ophalen, relatief t.o.v. de bron-URL
    const jlen = raw.readUInt32LE(12), gj = JSON.parse(raw.subarray(20, 20 + jlen).toString('utf8'));
    for (const im of gj.images || []) if (im.uri && !im.uri.startsWith('data:')) { const f = path.join(dir, decodeURIComponent(im.uri)); if (!f.startsWith(dir)) throw new Error('ongeldig textuurpad'); if (!fs.existsSync(f)) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, await get(new URL(im.uri, s.url).href)); } }
    const doc = await io.read(cf); const st0 = stats(doc);
    if (s.lod0Ratio) await doc.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: s.lod0Ratio, error: 0.004 })); // zware PBR-modellen: LOD0 al vereenvoudigd (game-budget)
    await doc.transform(dedup(), prune(), weld(), resample(), quantize(), textureCompress({ encoder: sharp, targetFormat: 'webp', resize: [s.maxTex || 1024, s.maxTex || 1024], quality: 82 }));
    const out = path.join(OUT, s.id + '.glb'); const bin = await io.writeBinary(doc); fs.writeFileSync(out, bin); const st = stats(doc);
    let lod1 = null, lodTris = null;
    if (!st.skinned && st.tris > 600) { const d2 = await io.readBinary(bin); await d2.transform(weld(), simplify({ simplifier: MeshoptSimplifier, ratio: s.lod1Ratio || 0.3, error: 0.01 }), prune()); const b2 = await io.writeBinary(d2); lodTris = stats(d2).tris; if (lodTris < st.tris * 0.85) { lod1 = s.id + '.lod1.glb'; fs.writeFileSync(path.join(OUT, lod1), b2); } }
    result.set(s.id, { id: s.id, file: s.id + '.glb', lod1, cat: s.cat, use: s.use, h: s.h, animated: !!s.animated && st.anims.length > 0, anims: st.anims, skinned: st.skinned,
      tris: st.tris, lod1Tris: lod1 ? lodTris : null, bytes: bin.byteLength, sourceBytes: raw.byteLength, sourceTris: st0.tris, nativeSize: st.size,
      licence: L.licence, author: L.author, legalMarks: L.marks, licenceCheckedAt: new Date().toISOString().slice(0, 10), licenceSource: L.licSource, source: s.url, sha256Source: sha(raw), sha256: sha(bin) });
    console.log(`ok  ${s.id.padEnd(18)} ${L.licence.padEnd(22)} ${(raw.byteLength / 1024).toFixed(0).padStart(6)} kB -> ${(bin.byteLength / 1024).toFixed(0).padStart(5)} kB, ${st.tris} tris${lod1 ? ', LOD1 ' + lodTris : ''}${st.anims.length ? ', anim: ' + st.anims.join('/') : ''}`);
  } catch (e) { rejected.push({ id: s.id, reason: e.message }); result.delete(s.id); console.log(`NIET OPGENOMEN ${s.id}: ${e.message}`); }
}
const assets = src.map(s => result.get(s.id)).filter(Boolean);
fs.writeFileSync(manPath, JSON.stringify({ generated: new Date().toISOString(), count: assets.length, rejected, assets }, null, 1));
const md = ['# Licenties van de 3D-assets', '', `Automatisch gegenereerd door \`tools/assets/fetch_assets.mjs\` (${assets.length} assets). Elke licentie is bij het downloaden aan de bron gecontroleerd (kolom *gecontroleerd via*).`, '',
  'De bestanden zijn geoptimaliseerd (texturen verkleind en naar WebP, ongebruikte data verwijderd, LOD1 vereenvoudigd); dat zijn toegestane bewerkingen onder CC0, CC-BY 4.0 en MIT. Voor CC-BY 4.0: "Changes were made" (optimalisatie, schaal).', '',
  '| id | gebruik | licentie | maker / naamsvermelding | bron | gecontroleerd via | SHA-256 (bron) |', '|---|---|---|---|---|---|---|',
  ...assets.map(a => `| ${a.id} | ${a.use} | ${a.licence} | ${a.author.replace(/\|/g, '/')}${a.legalMarks.length ? ' — logo/merk: ' + a.legalMarks.join(', ') + ' (niet auteursrechtelijk beschermd)' : ''} | ${a.source} | ${a.licenceSource} | \`${a.sha256Source.slice(0, 16)}…\` |`),
  '', '## MIT-licentie (Kenney Starter Kits)', '', '```', (licCache.get([...licCache.keys()].find(k => /Kenney/.test(k))) || '').trim(), '```', '',
  '## CC0 1.0 (kayquer kits)', '', 'Public domain dedication: https://creativecommons.org/publicdomain/zero/1.0/', '', '## CC BY 4.0', '', 'https://creativecommons.org/licenses/by/4.0/', ''];
fs.writeFileSync(path.join(ROOT, 'assets/LICENSES.md'), md.join('\n'));
console.log(`\n${assets.length} assets opgenomen, ${rejected.length} geweigerd.`);
