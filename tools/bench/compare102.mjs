// 10.2 versievergelijking op hetzelfde toestel: zet prestatietest-JSON's van 10.1 en 10.2 naast elkaar, per GPU, renderer,
// profiel, scenario en schermgrootte. Alleen metingen met dezelfde sleutel worden vergeleken; ontbreekt een kant, dan '–'.
// Software-/virtuele GPU's worden gemarkeerd en tellen niet als hardwaremeting. Er wordt niets geschat.
// Gebruik: node tools/bench/compare102.mjs 10.1=a.json 10.1=b.json 10.2=c.json … [--out rapport.md]
//   (het label vóór '=' is de versie; zonder label wordt appVersion uit het bestand gebruikt, anders 'onbekend')
import fs from 'node:fs';
import { classifyGpu, HW_LABEL } from '../../src/core/benchmark.js';

export function rowsOf(label, rep) {
  const out = [];
  for (const r of rep.results || []) {
    const gpu = r.gpu || rep.gpu || '?';
    out.push({ ver: label || rep.appVersion || 'onbekend', key: [gpu, r.renderer, r.profile, rep.scene || 'route', rep.screen ? `${rep.screen.w}×${rep.screen.h}@${rep.screen.dpr}x` : '–'].join(' | '),
      gpu, hw: r.hwClass || classifyGpu(gpu), fallback: !!r.fallback, avg: r.stats?.avgFps ?? null, low: r.stats?.low1Fps ?? null, p95: r.stats?.p95 ?? null, p99: r.stats?.p99 ?? null,
      cpu: r.cpuMs?.p50 ?? null, calls: r.drawCalls ?? null, heap: r.heapMB ?? null, cam: r.camSwitch || null });
  }
  return out;
}
const pct = (a, b, lowerBetter) => (a == null || b == null || !a) ? '–' : ((lowerBetter ? (a - b) / a : (b - a) / a) * 100 >= 0 ? '+' : '') + ((lowerBetter ? (a - b) / a : (b - a) / a) * 100).toFixed(0) + ' %';
const mean = (a) => { const v = a.filter(x => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length * 10) / 10 : null; };

export function compare(rows, base = '10.1', next = '10.2') {
  const keys = [...new Set(rows.map(r => r.key))].sort(); const out = [];
  for (const k of keys) {
    const A = rows.filter(r => r.key === k && r.ver === base && !r.fallback), B = rows.filter(r => r.key === k && r.ver === next && !r.fallback);
    const m = (R, f) => mean(R.map(f)); const s = (R) => ({ n: R.length, avg: m(R, r => r.avg), low: m(R, r => r.low), p95: m(R, r => r.p95), p99: m(R, r => r.p99), cpu: m(R, r => r.cpu), calls: m(R, r => r.calls), heap: m(R, r => r.heap), camMax: m(R, r => r.cam?.max), camP95: m(R, r => r.cam?.p95) });
    out.push({ key: k, hw: (A[0] || B[0]).hw, a: s(A), b: s(B) });
  }
  return out;
}

export function toMarkdown(cmp, base = '10.1', next = '10.2') {
  const v = (x) => (x == null ? '–' : String(x));
  let md = `# Versievergelijking ${base} ↔ ${next} op hetzelfde toestel\n\nGegenereerd met \`tools/bench/compare102.mjs\` uit prestatietest-JSON's. Gemiddelde over herhalingen per sleutel (n). Positief = beter in ${next}.\n\n`;
  if (!cmp.some(c => c.hw === 'hardware')) md += '> **Geen metingen op echte hardware in dit rapport.** Softwarerendering (SwiftShader, llvmpipe, WARP) en virtuele GPU\'s zeggen niets over echte toestellen.\n\n';
  for (const g of ['hardware', 'virtual', 'software', 'unknown']) {
    const C = cmp.filter(c => c.hw === g); if (!C.length) continue;
    md += `## ${HW_LABEL[g]}\n\n| GPU · renderer · profiel · scenario · scherm | n ${base}/${next} | gem. FPS ${base} → ${next} | Δ | 1%-low ${base} → ${next} | Δ | p95 ms ${base} → ${next} | Δ | p99 ms ${base} → ${next} | draw calls ${base} → ${next} | camerawissel max ms (${next}) |\n|---|---|---|---|---|---|---|---|---|---|---|\n`;
    for (const c of C) md += `| ${c.key.replace(/\|/g, '·')} | ${c.a.n}/${c.b.n} | ${v(c.a.avg)} → ${v(c.b.avg)} | ${pct(c.a.avg, c.b.avg)} | ${v(c.a.low)} → ${v(c.b.low)} | ${pct(c.a.low, c.b.low)} | ${v(c.a.p95)} → ${v(c.b.p95)} | ${pct(c.a.p95, c.b.p95, true)} | ${v(c.a.p99)} → ${v(c.b.p99)} | ${v(c.a.calls)} → ${v(c.b.calls)} | ${v(c.b.camMax)} |\n`;
    md += '\n';
  }
  return md;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2); const oi = args.indexOf('--out'); const outFile = oi >= 0 ? args.splice(oi, 2)[1] : null;
  const rows = []; for (const a of args) { const m = /^([^=]+)=(.+)$/.exec(a); const file = m ? m[2] : a; const rep = JSON.parse(fs.readFileSync(file, 'utf8')); rows.push(...rowsOf(m ? m[1] : null, rep)); }
  const vers = [...new Set(rows.map(r => r.ver))].sort(); const base = vers[0], next = vers[vers.length - 1];
  const md = toMarkdown(compare(rows, base, next), base, next); if (outFile) fs.writeFileSync(outFile, md); else process.stdout.write(md);
}
