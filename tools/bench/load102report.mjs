// 10.2 Instant Loading: rapport uit de laadketenmetingen (tests/e2e/load102.cjs → JSONL).
// Gebruik: node tools/bench/load102report.mjs docs/tests-10.2/load/load102.jsonl [--out docs/tests-10.2/load/RESULTS.md]
// Per scenario × renderer × koud/gecacht/warm: mediaan en spreiding (min–max) over de herhalingen, per fase van de laadtijdlijn,
// tijd tot speelbaar beeld, gedecodeerd downloadvolume per bestandssoort en JS-heap. Geen cijfers die niet in de JSONL staan.
import fs from 'node:fs';

const args = process.argv.slice(2); const file = args.find(a => !a.startsWith('--')); const outIx = args.indexOf('--out'); const out = outIx >= 0 ? args[outIx + 1] : null;
if (!file) { console.error('gebruik: node tools/bench/load102report.mjs <load102.jsonl> [--out RESULTS.md]'); process.exit(2); }
const rows = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map(l => JSON.parse(l));
export const med = (a) => { const s = a.filter(Number.isFinite).sort((x, y) => x - y); if (!s.length) return null; const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const rng = (a) => { const s = a.filter(Number.isFinite); return s.length ? [Math.min(...s), Math.max(...s)] : null; };
const sec = (ms) => ms == null ? '–' : (ms / 1000).toFixed(1).replace('.', ',');
const cell = (a) => { const m = med(a), r = rng(a); return m == null ? '–' : `${sec(m)}${r && a.length > 1 ? ` (${sec(r[0])}–${sec(r[1])})` : ''}`; };
const pct = (a, b) => a == null || b == null || !a ? '–' : `${b < a ? '−' : '+'}${Math.abs(Math.round((b - a) / a * 100))} %`;
// fasen: tijd tussen opeenvolgende markeringen (zonder 'parts'-items)
const phases = (tl) => { const o = {}; let prev = 0; for (const e of tl || []) { if (e.parts) continue; o[e.k] = e.ms - prev; prev = e.ms; } return o; };
const at = (tl, k) => (tl || []).find(e => e.k === k && !e.parts)?.ms ?? null;
const MB = (res) => { let s = 0; for (const v of Object.values(res || {})) s += v.dec || 0; return s / 1024; };

const groups = new Map();
for (const r of rows) for (const kind of ['cold', 'cached', 'warm']) { const R = r[kind]; if (!R) continue; const k = `${r.id}|${r.renderer}|${kind}`; if (!groups.has(k)) groups.set(k, {}); const G = groups.get(k); (G[r.label] ||= []).push(R); }
const labels = [...new Set(rows.map(r => r.label))].sort(); /* oudste versie eerst (v101 → v102) */ const [A, B] = labels;
let md = `# Laadketen ${labels.join(' tegen ')} – gemeten resultaten\n\nBron: \`${file}\` (${rows.length} metingen, gemaakt met \`tests/e2e/load102.cjs\`).\n\n`;
md += `**Let op:** gemeten in een container zonder GPU (Chromium met SwiftShader, softwarerendering op ${rows[0]?.host?.cpus ?? '?'} CPU-kernen). De CPU-fasen (route, dienstregeling, wereldopbouw) zijn vergelijkbaar tussen de versies. De eerste beeldopbouw (shadercompilatie, \`firstExposure\`) is hier veel trager dan op een echte GPU. Dit is **geen hardwaremeting** en zegt niets over de absolute laadtijd op een iPhone of MacBook.\n\n`;
md += `Waarden: mediaan, met tussen haakjes de kleinste en grootste waarde over de herhalingen (s). "Speelbaar" = van de klik op Start tot het eerste belichte beeld (\`firstExposure\`). "Spel klaar" = tot \`running\` (alles opgebouwd, vóór de eerste beeldopbouw).\n\n`;
const PH = ['route', 'kits', 'timetable', 'trainModels', 'trafficWarm', 'renderer', 'materials', 'worldInit', 'assets', 'worldAround', 'stations', 'views', 'prewarm', 'running', 'firstExposure'];
const summary = [];
for (const [k, G] of [...groups.entries()].sort()) {
  const [id, rend, kind] = k.split('|'); const a = G[A] || [], b = G[B] || [];
  const f = (L, fn) => L.map(fn);
  const ready = (L) => f(L, R => at(R.timeline, 'running')), play = (L) => f(L, R => R.firstPlayableMs), menu = (L) => f(L, R => R.menuMs);
  md += `## ${id} · ${rend} · ${kind === 'cold' ? 'koude start (leeg profiel)' : kind === 'warm' ? 'warme start (tweede rit in dezelfde sessie, zonder herladen)' : 'gecachte route (zelfde profiel, pagina opnieuw geladen)'}\n\n`;
  md += `| | ${A} (n=${a.length}) | ${B ?? '–'} (n=${b.length}) | verschil (mediaan) |\n|---|---|---|---|\n`;
  const line = (name, fa, fb) => { md += `| ${name} | ${cell(fa)} | ${cell(fb)} | ${pct(med(fa), med(fb))} |\n`; };
  line('Menu klaar', menu(a), menu(b)); line('Spel klaar (`running`)', ready(a), ready(b)); line('**Speelbaar (eerste beeld)**', play(a), play(b));
  for (const p of PH) { const fa = f(a, R => phases(R.timeline)[p]), fb = f(b, R => phases(R.timeline)[p]); if (fa.every(x => x == null) && fb.every(x => x == null)) continue; line('fase ' + p, fa, fb); }
  const mbA = med(f(a, R => MB(R.res))), mbB = med(f(b, R => MB(R.res))); md += `| Gedecodeerd volume (MB) | ${mbA?.toFixed(0) ?? '–'} | ${mbB?.toFixed(0) ?? '–'} | ${pct(mbA, mbB)} |\n`;
  const hA = med(f(a, R => R.heapMB)), hB = med(f(b, R => R.heapMB)); md += `| JS-heap bij speelbaar (MB) | ${hA ?? '–'} | ${hB ?? '–'} | ${pct(hA, hB)} |\n\n`;
  summary.push({ id, rend, kind, readyA: med(ready(a)), readyB: med(ready(b)), playA: med(play(a)), playB: med(play(b)), mbA, mbB });
}
md += `## Overzicht\n\n| Scenario | Renderer | Start | Spel klaar ${A} → ${B} | Speelbaar ${A} → ${B} | Volume MB |\n|---|---|---|---|---|---|\n`;
for (const s of summary) md += `| ${s.id} | ${s.rend} | ${({ cold: 'koud', cached: 'gecacht', warm: 'warm' })[s.kind]} | ${sec(s.readyA)} → ${sec(s.readyB)} s (${pct(s.readyA, s.readyB)}) | ${sec(s.playA)} → ${sec(s.playB)} s (${pct(s.playA, s.playB)}) | ${s.mbA?.toFixed(0) ?? '–'} → ${s.mbB?.toFixed(0) ?? '–'} |\n`;
if (out) { fs.writeFileSync(out, md); console.log('geschreven: ' + out); } else process.stdout.write(md);
