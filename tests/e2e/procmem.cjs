// 10.1: procesgeheugen van de browser meten (som van PSS over alle nakomelingen van dit Node-proces: browser-, renderer- en
// GPU-proces). Vangt ook typed arrays en GPU-buffers (bij SwiftShader in het GPU-proces) die usedJSHeapSize niet ziet.
// PSS deelt gedeelde pagina's eerlijk op, zodat processen niet dubbel geteld worden. Per procestype apart (renderer = het spel
// zelf: JS-heap + buffers; gpu = bij softwarerendering ook alle GPU-buffers en gecompileerde shaders). Alleen Linux (/proc).
const fs = require('fs');
function tree(root) { const kids = new Map(); for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = +st.slice(st.lastIndexOf(')') + 2).split(' ')[1]; if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(+d); } catch { } }
  const out = [], q = [root]; while (q.length) { const p = q.pop(); for (const c of kids.get(p) || []) { out.push(c); q.push(c); } } return out; }
const typeOf = (pid) => { try { const c = fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8'); const m = /--type=([a-z-]+)/.exec(c); if (m) return m[1]; return /chrom|headless/i.test(c) ? 'browser' : 'other'; } catch { return 'other'; } };
function pssByType(root = process.pid) { const T = {}; for (const pid of tree(root)) { try { const m = /^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8')); if (!m) continue; const t = typeOf(pid); T[t] = (T[t] || 0) + +m[1] / 1024; } catch { } } for (const k in T) T[k] = Math.round(T[k]); return T; }
function pssMB(root = process.pid) { return Object.values(pssByType(root)).reduce((a, b) => a + b, 0); }
function sampler(ms = 1000) { const S = { peak: 0, n: 0, last: 0, peakBy: {}, lastBy: {}, series: [] }; const t0 = Date.now();
  const tick = () => { const T = pssByType(); const v = Object.values(T).reduce((a, b) => a + b, 0); S.last = v; S.lastBy = T; S.n++; S.series.push([Math.round((Date.now() - t0) / 1000), T.renderer || 0, T['gpu-process'] || 0]); if (v > S.peak) S.peak = v; for (const k in T) if (T[k] > (S.peakBy[k] || 0)) S.peakBy[k] = T[k]; };
  const t = setInterval(tick, ms); S.stop = () => { clearInterval(t); tick(); return S; }; return S; }
module.exports = { pssMB, pssByType, sampler };
