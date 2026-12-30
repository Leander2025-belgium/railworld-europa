// 10.2 Instant Loading: rekent de procedurele texturen (texgen.js) buiten de hoofdthread en stuurt de bytes terug (overdracht, geen kopie).
import { PIX } from './texgen.js';
self.onmessage = (e) => { for (const { name, S } of e.data.jobs || []) { try { const d = PIX[name](S); self.postMessage({ name, S, w: d.w, h: d.h, a: d.a, r: d.r, n: d.n }, [d.a.buffer, d.r.buffer, d.n.buffer]); } catch (err) { /* hoofdthread rekent zelf */ } } self.postMessage({ done: true }); };
