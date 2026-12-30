// 10.2 Memory Engine 4.0: rapport uit de geheugen-A/B (tools/bench/memab102.sh → <scen>_<renderer>_<101|102>_r<n>.json).
// Per scenario × renderer: mediaan en spreiding (min–max) van piek-RSS, piek-PSS (gedeeld geheugen één keer geteld),
// eind-RSS, JS-heap-piek en JS-heap aan het eind, met het verschil 10.1 → 10.2 op de mediaan. Alleen gemeten cijfers.
// Gebruik: node tools/bench/memab102report.mjs <map> [--out RESULTS.md]
import fs from 'node:fs'; import path from 'node:path';
const args = process.argv.slice(2); const dir = args.find(a => !a.startsWith('--')); const oi = args.indexOf('--out'); const out = oi >= 0 ? args[oi + 1] : null;
if (!dir) { console.error('gebruik: node tools/bench/memab102report.mjs <map> [--out RESULTS.md]'); process.exit(2); }
export const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const G = new Map(); let n = 0, errors = [];
for (const f of fs.readdirSync(dir).filter(f => /^[a-z0-9_]+_(webgl2|webgpu)_(101|102)_r\d+\.json$/.test(f)).sort()) {
  const m = /^(.+)_(webgl2|webgpu)_(101|102)_r(\d+)\.json$/.exec(f); const j = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8')); const r = j.runs?.[0]; if (!r) continue; n++;
  if (r.errors?.length) errors.push(`${f}: ${r.errors.slice(0, 2).join(' | ')}`);
  const k = `${m[1]}|${m[2]}`; if (!G.has(k)) G.set(k, { 101: [], 102: [] });
  G.get(k)[m[3]].push({ peak: r.rss?.peakMB, pss: r.rss?.pssPeakMB, end: r.rss?.endMB, heapPeak: r.rss?.heapPeakMB, heapEnd: r.end?.heapMB, gpu: r.rss?.peakBy?.['gpu-process'], rend: r.rss?.peakBy?.renderer });
}
const cell = (a) => { const v = a.filter(Number.isFinite); if (!v.length) return '–'; const m = med(v); return v.length > 1 ? `${Math.round(m)} (${Math.min(...v)}–${Math.max(...v)})` : `${Math.round(m)}`; };
const pct = (a, b) => (a == null || b == null || !a) ? '–' : `${b < a ? '−' : '+'}${Math.abs(Math.round((b - a) / a * 100))} %`;
let md = `# Geheugen-A/B 10.1 tegen 10.2 – gemeten resultaten\n\nBron: \`${dir}\` (${n} metingen, \`tools/bench/memab102.sh\` → \`tests/e2e/mem102.cjs\`).\n\n`;
md += '**Let op:** container zonder GPU (Chromium + SwiftShader). Het GPU-proces houdt hier de *softwarematige* GPU-buffers in gewoon RAM; op echte hardware staan die in videogeheugen (of gedeeld geheugen op Apple Silicon/iPhone). RSS telt gedeeld geheugen per proces dubbel; PSS telt het één keer. Waarden in MB: mediaan (min–max) over de herhalingen.\n\n';
const sum = [];
for (const [k, g] of [...G.entries()].sort()) { const [scen, rnd] = k.split('|'); const a = g[101], b = g[102];
  md += `## ${scen} · ${rnd}\n\n| | 10.1 (n=${a.length}) | 10.2 (n=${b.length}) | verschil (mediaan) |\n|---|---|---|---|\n`;
  for (const [lab, key] of [['Piek-RSS alle processen', 'peak'], ['**Piek-PSS (zonder dubbeltelling)**', 'pss'], ['RSS aan het eind', 'end'], ['GPU-proces bij de piek', 'gpu'], ['Rendererproces bij de piek', 'rend'], ['JS-heap piek', 'heapPeak'], ['JS-heap aan het eind (na gc)', 'heapEnd']]) {
    const A = a.map(x => x[key]), B = b.map(x => x[key]); md += `| ${lab} | ${cell(A)} | ${cell(B)} | ${pct(med(A), med(B))} |\n`; if (key === 'pss' || key === 'heapEnd' || key === 'peak') sum.push({ scen, rnd, key, a: med(A), b: med(B) }); }
  md += '\n'; }
md += '## Samenvatting tegen het doel (−25 % piekgeheugen)\n\n| Scenario | Renderer | Maat | 10.1 | 10.2 | verschil | doel −25 % |\n|---|---|---|---|---|---|---|\n';
for (const s of sum) { const d = s.a && s.b != null ? (s.b - s.a) / s.a : null; md += `| ${s.scen} | ${s.rnd} | ${{ pss: 'piek-PSS', heapEnd: 'JS-heap eind', peak: 'piek-RSS' }[s.key]} | ${s.a == null ? '–' : Math.round(s.a)} | ${s.b == null ? '–' : Math.round(s.b)} | ${pct(s.a, s.b)} | ${d == null || !Number.isFinite(d) ? '–' : d <= -0.25 ? 'gehaald' : 'niet gehaald'} |\n`; }
if (errors.length) md += `\n## Paginafouten tijdens de metingen\n\n${errors.map(e => '- ' + e).join('\n')}\n`;
if (out) fs.writeFileSync(out, md); else process.stdout.write(md);
