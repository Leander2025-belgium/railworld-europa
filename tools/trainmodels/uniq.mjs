#!/usr/bin/env node
// 9.0: telt ECHT unieke treinmodellen op basis van geometrie (alleen vertexposities, geen kleuren).
// Kleurvarianten van dezelfde vorm krijgen dezelfde hash en tellen dus NIET als uniek.
// Gebruik: node --import ./tests/three-loader.mjs tools/trainmodels/uniq.mjs [--json]
// Per trein: hash van het kopvoertuig (eerste rijtuig van de formatie) en van de hele samenstelling.
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const CAT = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/trains.json'), 'utf8'));
const MAN = JSON.parse(fs.readFileSync(path.join(ROOT, 'assets/trains/manifest.json'), 'utf8'));
const { carTemplate } = await import('../../src/trains/builder.js');

// GLB: posities van alle meshes onder knoop LOD0 (afgerond op mm)
function glbPositions(file, lodName = 'LOD0') {
  const b = fs.readFileSync(file); const jl = b.readUInt32LE(12); const J = JSON.parse(b.slice(20, 20 + jl).toString('utf8')); const binOff = 20 + jl + 8;
  const lod0 = J.nodes.findIndex(n => n.name === lodName); const out = [];
  const visit = (ni) => { const n = J.nodes[ni]; if (n.mesh != null) for (const p of J.meshes[n.mesh].primitives) { const a = J.accessors[p.attributes.POSITION]; const bv = J.bufferViews[a.bufferView];
      const f = new Float32Array(b.buffer.slice(b.byteOffset + binOff + (bv.byteOffset || 0) + (a.byteOffset || 0), b.byteOffset + binOff + (bv.byteOffset || 0) + (a.byteOffset || 0) + a.count * 12)); out.push(f); }
    for (const c of n.children || []) visit(c); };
  if (lod0 >= 0) visit(lod0); return out;
}
// vormdescriptor: neusprofiel (eerste 9 m vanaf de kop, per 0,25 m: max breedte, max/min hoogte boven 1 m) + doorsnede + lengte-onafhankelijk.
// Twee voertuigen zijn 'dezelfde vorm' als alle profielwaarden minder dan TOL verschillen (ongevoelig voor LOD/tessellatie en kleur).
const TOL = 0.06, NX = 18; // eerste 7 m: daar zit het vormverschil (neus, voorruit, kopuitrusting)
function profile(arrs) { let xmax = -1e9; for (const f of arrs) for (let i = 0; i < f.length; i += 3) if (f[i + 1] > 1.0 && f[i] > xmax) xmax = f[i];
  const w = new Array(NX).fill(0), yt = new Array(NX).fill(0), yb = new Array(NX).fill(9); let W = 0, H = 0;
  for (const f of arrs) for (let i = 0; i < f.length; i += 3) { const x = f[i], y = f[i + 1], z = Math.abs(f[i + 2]); if (y < 1.0) continue; W = Math.max(W, z); H = Math.max(H, y); const k = Math.floor((xmax - x) / 0.25); if (k < 0 || k >= NX) continue; w[k] = Math.max(w[k], z); yt[k] = Math.max(yt[k], y); yb[k] = Math.min(yb[k], y); }
  // lege vakken (grovere LOD heeft minder doorsneden) lineair invullen vanuit de buren
  const fill = (k) => { let a = k - 1; while (a >= 0 && w[a] === 0) a--; let b = k + 1; while (b < NX && w[b] === 0) b++; const A = a >= 0 ? a : b, B = b < NX ? b : a; if (A < 0 || B >= NX || A == null) return; const t = A === B ? 0 : (k - A) / (B - A); for (const c of [w, yt, yb]) c[k] = c[A] + (c[B] - c[A]) * t; };
  const empty = []; for (let k = 0; k < NX; k++) if (w[k] === 0) empty.push(k); for (const k of empty) fill(k); return [...w, ...yt, W, H]; }
const same = (a, b) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < TOL);
const own = new Map(MAN.models.filter(m => !m.aliasOf).map(m => [m.key, m])); const also = new Map(); for (const m of MAN.models) for (const a of m.alsoFor || []) also.set(a + ':' + m.key.split(':')[1], m);
function carProf(t, code) {
  const base = code.replace(/R$/, ''); const m = own.get(t.id + ':' + base) || MAN.models.find(x => x.key === t.id + ':' + base) || also.get(t.id + ':' + base);
  if (m) { const src = m.aliasOf ? MAN.models.find(x => x.key === m.aliasOf) : m; return { src: 'glb', p: profile(glbPositions(path.join(ROOT, 'assets/trains', src.file), src.lite === false ? 'LOD1' : 'LOD0')) }; } // zelfde neusresolutie (36 doorsneden) voor volledige en lichte modellen
  const T = carTemplate(code, { ...t, carLengths: CAT.carLengths }); return { src: 'proc', p: profile(T.parts.map(p => p.geo.attributes.position.array)) };
}
const rows = []; for (const t of CAT.trains) { const head = carProf(t, t.formation[0]); rows.push({ id: t.id, name: t.name, src: head.src, p: head.p }); }
// 1) zelfde invoer = zelfde vorm: zelfde kopcode + identieke shape (of geen shape = standaardvorm van die code)
const keyOf = (t) => { const hc = t.formation[0].replace(/R$/, ''); return t.shape ? hc + '|' + JSON.stringify({ n: t.shape.nose, h: t.shape.head }) : hc + '|default|' + (t.variant || '') + '|' + JSON.stringify(t.body || {}); }; // variant (S-Bahn-koppen) en body (meterspoor) veranderen de standaardvorm
const KEY = Object.fromEntries(CAT.trains.map(t => [t.id, keyOf(t)]));
// 2) daarna samenvoegen op geometrie (profiel binnen TOL)
const groups = []; for (const r of rows) { const g = groups.find(g => g.some(x => KEY[x.id] === KEY[r.id]) || same(g[0].p, r.p)); if (g) g.push(r); else groups.push([r]); }
const res = { trains: rows.length, tolerance: TOL, uniqueHeadShapes: groups.length, sharedHead: groups.filter(g => g.length > 1).map(g => g.map(r => r.id)), rows: rows.map(({ p, ...r }) => r) };
if (process.argv.includes('--json')) console.log(JSON.stringify(res, null, 1));
else { console.log(`treinen ${res.trains} · unieke kopvormen (geometrie, tolerantie ${TOL} m) ${res.uniqueHeadShapes}`); for (const g of res.sharedHead) console.log('  zelfde kopvorm:', g.join(' ')); }
if (process.argv.includes('--near')) { const R = Object.fromEntries(rows.map(r => [r.id, r.p])); for (const [a, b] of [['cd_380', 'cd_railjet'], ['ns_flirt', 'flirt'], ['cfl_4000', 'lineas_hle13'], ['sncf_regiolis', 'cfl_coradia'], ['mav_kiss', 'kiss']]) { const d = R[a].map((v, i) => Math.abs(v - R[b][i])); const top = d.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]).slice(0, 6).map(([v, i]) => (i < 18 ? "w" : i < 36 ? "yt" : "WH") + (i % 18) + ":" + R[a][i].toFixed(2) + "/" + R[b][i].toFixed(2)); console.log(a, b, top.join(" ")); } }
// ---- 9.0: cabines. Een cabine = cabineschil (uit de voorruit van het eigen model, afgerond op 10 cm) + indeling (bedieningselementen,
// schermen, schakelaars, lessenaar) + basistype. Zelfde invoer = zelfde cabine; kleuraccent telt NIET mee.
{ const { CAB_VARIANTS, deriveCab, cabSignature } = await import('../../src/trains/cabVariants.js');
  const eyeOf = (t) => { const hc = t.formation[0].replace(/R$/, ''); const m = own.get(t.id + ':' + hc) || also.get(t.id + ':' + hc); if (!m) return null; const src = m.aliasOf ? MAN.models.find(x => x.key === m.aliasOf) : m;
    const b = fs.readFileSync(path.join(ROOT, 'assets/trains', src.file)); const jl = b.readUInt32LE(12); const J = JSON.parse(b.slice(20, 20 + jl).toString('utf8')); const n = J.nodes.find(n => n.extras && 'cabEye' in n.extras); return n?.extras?.cabEye || null; };
  const cabs = new Map(); for (const t of CAT.trains) { if (t.traction === 'steam') continue; const V = CAB_VARIANTS[t.id] || deriveCab(t); const { accent, ...lay } = V || {}; const e = eyeOf(t);
    const phys = { ...lay, consoles: (lay.consoles || []).map(c => ({ z: c.z, n: c.screens.length })), panel: undefined }; /* conservatief: schermteksten en kleuren tellen niet */
    const k = (t.cab || 'loco') + '|' + cabSignature(phys) + '|' + (e ? e.map(v => Math.round(v * 10)).join(',') : 'generiek'); (cabs.get(k) || cabs.set(k, []).get(k)).push(t.id); }
  res.cabs = { withCab: [...cabs.values()].flat().length, uniqueCabs: cabs.size, shared: [...cabs.values()].filter(v => v.length > 1) };
  if (process.argv.includes('--json')) { /* al uitgegeven hierboven: opnieuw met cabines */ } else console.log(`cabines: ${res.cabs.withCab} treinen met cabine · unieke cabines ${res.cabs.uniqueCabs}`); }
if (process.argv.includes('--json')) console.log(JSON.stringify({ cabs: res.cabs }));
