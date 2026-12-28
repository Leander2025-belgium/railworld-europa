// 10.1: procesgeheugen van de browser meten (som van PSS over alle nakomelingen van dit Node-proces: browser-, renderer- en
// GPU-proces). Vangt ook typed arrays en GPU-buffers (bij SwiftShader in het GPU-proces) die usedJSHeapSize niet ziet.
// PSS deelt gedeelde pagina's eerlijk op, zodat processen niet dubbel geteld worden. Alleen Linux (/proc).
const fs = require('fs');
function descendants(root) { const kids = new Map(); for (const d of fs.readdirSync('/proc')) { if (!/^\d+$/.test(d)) continue; try { const st = fs.readFileSync(`/proc/${d}/stat`, 'utf8'); const pp = +st.slice(st.lastIndexOf(')') + 2).split(' ')[1]; if (!kids.has(pp)) kids.set(pp, []); kids.get(pp).push(+d); } catch { } }
  const out = [], q = [root]; while (q.length) { const p = q.pop(); for (const c of kids.get(p) || []) { out.push(c); q.push(c); } } return out; }
function pssMB(root = process.pid) { let kb = 0; for (const pid of descendants(root)) { try { const m = /^Pss:\s+(\d+)/m.exec(fs.readFileSync(`/proc/${pid}/smaps_rollup`, 'utf8')); if (m) kb += +m[1]; } catch { } } return Math.round(kb / 1024); }
function sampler(ms = 1000) { const S = { peak: 0, n: 0, last: 0 }; const t = setInterval(() => { const v = pssMB(); S.last = v; S.n++; if (v > S.peak) S.peak = v; }, ms); S.stop = () => { clearInterval(t); const v = pssMB(); S.last = v; if (v > S.peak) S.peak = v; return S; }; return S; }
module.exports = { pssMB, sampler };
