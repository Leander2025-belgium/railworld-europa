// Beoordeelt een soak-JSONL (tests/e2e/soak4h_rc2.cjs), ook als de run onderbroken is (containerherstart).
// Zelfde criteria als de soak zelf: RC2 (≤ +10 % heap, geometrieën/texturen) en het strengere 10.1-doel (< 5 %). Fouten komen uit de
// "error"-regels; een run zonder "end"-regel heet onderbroken en telt nooit als geslaagd.
// Gebruik: node tools/soak/eval.mjs <soak.jsonl> [minuten=240]
import fs from 'node:fs';
const [file, minArg] = process.argv.slice(2); const MIN = +(minArg || 240);
const lines = fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
const rows = lines.filter((l) => !l.type && l.min != null), errors = lines.filter((l) => l.type === 'error'), end = lines.find((l) => l.type === 'end'), start = lines.find((l) => l.type === 'start');
const med = (a) => { const x = a.filter((v) => v != null).sort((p, q) => p - q); return x.length ? x[Math.floor(x.length / 2)] : null; };
const mx = (a) => { const x = a.filter((v) => v != null); return x.length ? Math.max(...x) : null; };
const span = rows.length ? rows[rows.length - 1].min : 0;
const first = rows.filter((r) => r.min >= 10 && r.min <= 60), last = rows.filter((r) => r.min > span - 60);
const heap = { firstHourMedianMB: med(first.map((r) => r.heapMB)), lastHourMedianMB: med(last.map((r) => r.heapMB)), maxMB: mx(rows.map((r) => r.heapMB)) };
heap.growthPct = heap.firstHourMedianMB ? Math.round((heap.lastHourMedianMB / heap.firstHourMedianMB - 1) * 1000) / 10 : null;
const gpu = { geoFirstMax: mx(first.map((r) => r.geo)), geoLastMax: mx(last.map((r) => r.geo)), texFirstMax: mx(first.map((r) => r.tex)), texLastMax: mx(last.map((r) => r.tex)), callsMedian: med(rows.map((r) => r.calls)) };
const checks = { complete: !!end && rows.length >= MIN - 2, heapNoGrowth: heap.lastHourMedianMB <= 1.10 * heap.firstHourMedianMB, geoNoGrowth: gpu.geoLastMax <= 1.10 * gpu.geoFirstMax,
  texNoGrowth: gpu.texLastMax <= 1.10 * gpu.texFirstMax, noErrors: errors.length === 0, rendered: (gpu.callsMedian ?? 0) > 0 };
const out = { file, renderer: start?.renderer ?? null, commit: start?.commit ?? null, samples: rows.length, spanMin: span, interrupted: !end, starts: mx(rows.map((r) => r.starts)), heap, gpu,
  errors: errors.length, firstErrors: errors.slice(0, 5).map((e) => `${e.min} min ${e.kind}: ${e.msg}`), checks, pass: Object.values(checks).every(Boolean), target101HeapUnder5pct: heap.growthPct !== null && heap.growthPct < 5 };
console.log(JSON.stringify(out, null, 1));
