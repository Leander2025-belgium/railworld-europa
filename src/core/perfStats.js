// 10.2 Performance Control Center – meetkern (pure logica, getest in tests/freeze102.test.mjs).
// Ringbuffer met de echte frame-intervallen (rAF tot rAF) en de CPU-tijd van het spel per frame. Na een actie (camerawissel,
// RailPhone, venstergrootte, ...) wordt het traagste frame binnen de volgende `window` frames bewaard als "wisseltijd"
// van die actie. Alleen gemeten waarden; GPU-tijd wordt niet geschat (de browser geeft die niet betrouwbaar).

// frametijdstatistiek (ms per frame): gemiddelde FPS, 1%-low, percentielen (was core/benchmark.js, ongewijzigd)
export function frameStats(ms) {
  const a = [...ms].filter(x => Number.isFinite(x) && x > 0).sort((x, y) => x - y), n = a.length;
  if (!n) return { frames: 0 };
  const q = (p) => a[Math.min(n - 1, Math.floor(n * p))], sum = a.reduce((s, x) => s + x, 0);
  const worst = a.slice(Math.floor(n * 0.99)), lowMs = worst.reduce((s, x) => s + x, 0) / worst.length;
  const r1 = (x) => Math.round(x * 10) / 10;
  return { frames: n, avgFps: r1(1000 * n / sum), p50: r1(q(0.5)), p95: r1(q(0.95)), p99: r1(q(0.99)), max: r1(a[n - 1]),
    low1Fps: r1(1000 / lowMs), over33: +(a.filter(x => x > 33.4).length / n).toFixed(3), over50: +(a.filter(x => x > 50).length / n).toFixed(3) };
}

export function createPerfStats(opt = {}) {
  const N = opt.size || 1800, WIN = opt.window || 20, KEEP = opt.keep || 60;
  const iv = new Float32Array(N), cpu = new Float32Array(N); let n = 0, head = 0, pending = null;
  const actions = []; let frames = 0;
  const P = {
    frame(intervalMs, cpuMs = 0) {
      if (!(intervalMs > 0) || !Number.isFinite(intervalMs)) return;
      iv[head] = intervalMs; cpu[head] = cpuMs; head = (head + 1) % N; if (n < N) n++; frames++;
      if (pending) { pending.left--; if (intervalMs > pending.max) pending.max = intervalMs; if (pending.left <= 0) { actions.push({ label: pending.label, at: pending.at, worstMs: Math.round(pending.max * 10) / 10 }); if (actions.length > KEEP) actions.shift(); pending = null; } }
    },
    // een nieuwe actie sluit een lopende meting af (die telt dan met de frames die ze al zag)
    action(label, at = 0) { if (pending) { actions.push({ label: pending.label, at: pending.at, worstMs: Math.round(pending.max * 10) / 10, cut: true }); if (actions.length > KEEP) actions.shift(); } pending = { label: String(label), at: Math.round(at), left: WIN, max: 0 }; },
    // laatste `last` frames (standaard alles in de buffer), oudste eerst
    series(last = n) { const k = Math.min(last, n), a = new Float32Array(k), c = new Float32Array(k); for (let i = 0; i < k; i++) { const j = (head - k + i + N) % N; a[i] = iv[j]; c[i] = cpu[j]; } return { interval: a, cpu: c }; },
    summary(last = n) { const s = P.series(last); const st = frameStats(Array.from(s.interval)); let cs = 0; for (const x of s.cpu) cs += x; return { ...st, cpuAvgMs: s.cpu.length ? Math.round(cs / s.cpu.length * 10) / 10 : null }; },
    get actions() { return actions.slice(); },
    get frames() { return frames; },
    reset() { n = 0; head = 0; pending = null; actions.length = 0; frames = 0; },
  };
  return P;
}
export const PERF = createPerfStats();
