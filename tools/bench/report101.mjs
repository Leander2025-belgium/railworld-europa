// 10.1 Hardware-benchmarkrapport: voegt prestatietest-JSON's (Instellingen → Prestatietest → "Rapport downloaden (JSON)")
// samen tot één Markdown-rapport. Elke meting wordt ingedeeld als echte GPU, virtuele GPU of softwarerendering
// (classifyGpu); alleen 'hardware' telt als hardwaremeting. Er wordt niets geschat of aangevuld: ontbrekende waarden blijven '–'.
// Gebruik: node tools/bench/report101.mjs <rapport1.json> [rapport2.json …] [--out docs/HARDWARE-BENCH-10.1.md]
import fs from 'node:fs';
import { classifyGpu, HW_LABEL } from '../../src/core/benchmark.js';

export function summarize(reps) {
  const rows = [];
  for (const { file, rep } of reps) for (const r of rep.results || []) {
    const hw = r.hwClass || rep.hwClass || classifyGpu(r.gpu || rep.gpu);
    rows.push({ file, gpu: r.gpu || rep.gpu || '?', hw, renderer: r.renderer, fallback: r.fallback || null, profile: r.profile, scene: rep.scene || 'route',
      screen: rep.screen ? `${rep.screen.w}×${rep.screen.h}@${rep.screen.dpr}x` : '–', avgFps: r.stats?.avgFps ?? null, low1Fps: r.stats?.low1Fps ?? null,
      p95: r.stats?.p95 ?? null, cpuP50: r.cpuMs?.p50 ?? null, drawCalls: r.drawCalls ?? null, heapMB: r.heapMB ?? null, heapGrowMB: r.heapGrowMB ?? null, frames: r.stats?.frames ?? 0 });
  }
  const order = { hardware: 0, virtual: 1, software: 2, unknown: 3 };
  rows.sort((a, b) => order[a.hw] - order[b.hw] || a.gpu.localeCompare(b.gpu) || String(a.renderer).localeCompare(String(b.renderer)) || String(a.profile).localeCompare(String(b.profile)));
  return rows;
}

export function toMarkdown(rows, version = '') {
  const v = (x) => (x == null ? '–' : String(x)), groups = ['hardware', 'virtual', 'software', 'unknown'];
  let md = `# Hardware-benchmarkrapport ${version}\n\nGegenereerd met \`tools/bench/report101.mjs\` uit ingebouwde prestatietests (JSON). Alleen de groep **echte GPU** bevat hardwaremetingen; virtuele GPU's en softwarerendering (SwiftShader, llvmpipe, WARP) worden apart getoond en zijn geen hardwaretest.\n\n`;
  const nHw = rows.filter(r => r.hw === 'hardware').length;
  if (!nHw) md += '> **Er zijn (nog) geen metingen op echte hardware in dit rapport.** Zie docs/HARDWARE-TEST-10.1.md voor de testprocedure.\n\n';
  for (const g of groups) {
    const R = rows.filter(r => r.hw === g); if (!R.length) continue;
    md += `## ${HW_LABEL[g]}\n\n| GPU | renderer | profiel | scenario | scherm | gem. FPS | 1%-low | p95 ms | CPU p50 ms | draw calls | heap MB | heapgroei MB | frames |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
    for (const r of R) md += `| ${r.gpu.replace(/\|/g, '/')} | ${r.renderer}${r.fallback ? ' ⚠ terugval' : ''} | ${r.profile} | ${r.scene} | ${r.screen} | ${v(r.avgFps)} | ${v(r.low1Fps)} | ${v(r.p95)} | ${v(r.cpuP50)} | ${v(r.drawCalls)} | ${v(r.heapMB)} | ${v(r.heapGrowMB)} | ${r.frames} |\n`;
    md += '\n';
  }
  return md;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2), oi = args.indexOf('--out'), out = oi >= 0 ? args[oi + 1] : null;
  const files = args.filter((a, i) => a !== '--out' && (oi < 0 || i !== oi + 1));
  if (!files.length) { console.error('gebruik: node tools/bench/report101.mjs <rapport.json …> [--out bestand.md]'); process.exit(2); }
  const reps = files.map(f => ({ file: f, rep: JSON.parse(fs.readFileSync(f, 'utf8')) }));
  const pkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
  const md = toMarkdown(summarize(reps), pkg.version);
  if (out) { fs.writeFileSync(out, md); console.log('rapport →', out); } else process.stdout.write(md);
}
