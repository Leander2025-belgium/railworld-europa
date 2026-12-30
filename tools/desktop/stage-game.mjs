#!/usr/bin/env node
// Zet de basisgame klaar voor het installatieprogramma: alles wat de game nodig heeft BEHALVE de betaalde pakketten
// (landen en treinen uit data/packs/manifest.json). Die haalt de desktopapp na het inloggen van de server (licentiecontrole daar).
// Gebruik: node tools/desktop/stage-game.mjs <doelmap>   → schrijft ook <doelmap>/../stage-report.json
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..', '..'); const OUT = path.resolve(process.argv[2] || 'game-core');
const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/packs/manifest.json'), 'utf8'));
const paid = new Set(); for (const p of man.packs) if (p.id !== 'core') for (const f of p.files) paid.add(f.p);
const TOP = ['index.html', 'sw.js', 'manifest.webmanifest', 'icons', 'src', 'vendor', 'assets', 'data', 'LICENSES.md'];
const SKIP = /(^|\/)(\.|node_modules\/)|\.(py|sh|mjs|map)$|^data\/.*\.(md|txt)$/;
fs.rmSync(OUT, { recursive: true, force: true }); let n = 0, bytes = 0, skippedPaid = 0, paidBytes = 0;
function walk(rel) { const full = path.join(ROOT, rel); if (!fs.existsSync(full)) return; const st = fs.statSync(full);
  if (st.isDirectory()) { for (const e of fs.readdirSync(full)) walk(rel ? rel + '/' + e : e); return; }
  if (SKIP.test(rel)) return; if (paid.has(rel)) { skippedPaid++; paidBytes += st.size; return; }
  const dst = path.join(OUT, rel); fs.mkdirSync(path.dirname(dst), { recursive: true }); fs.copyFileSync(full, dst); n++; bytes += st.size; }
for (const t of TOP) walk(t);
const report = { files: n, bytes, mb: +(bytes / 1e6).toFixed(1), streamedFiles: skippedPaid, streamedMb: +(paidBytes / 1e6).toFixed(1) };
fs.writeFileSync(path.join(path.dirname(OUT), 'stage-report.json'), JSON.stringify(report, null, 1)); console.log(report);
