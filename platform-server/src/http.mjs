// Minimale HTTP-laag zonder framework: router, cookies, JSON-body met groottelimiet, beveiligingsheaders,
// gzip/brotli voor tekst, tegendruk (maximaal aantal gelijktijdige verzoeken) en responstijdmeting.
import zlib from 'node:zlib';
import crypto from 'node:crypto';

export class HttpError extends Error { constructor(status, code, msg, extra) { super(msg || code); this.status = status; this.code = code; this.extra = extra; } }
export const bad = (code, msg, extra) => new HttpError(400, code, msg, extra);
export const unauthorized = (code = 'unauthorized', msg) => new HttpError(401, code, msg);
export const forbidden = (code = 'forbidden', msg) => new HttpError(403, code, msg);
export const notFound = (code = 'not_found', msg) => new HttpError(404, code, msg);

export class Router {
  constructor() { this.routes = []; }
  add(method, pattern, handler, opts = {}) {
    const keys = []; const re = new RegExp('^' + pattern.replace(/\/:([a-zA-Z_]+)(\*)?/g, (_, k, star) => { keys.push(k); return star ? '/(.*)' : '/([^/]+)'; }) + '/?$');
    this.routes.push({ method, re, keys, handler, opts }); return this;
  }
  get(p, h, o) { return this.add('GET', p, h, o); } post(p, h, o) { return this.add('POST', p, h, o); }
  put(p, h, o) { return this.add('PUT', p, h, o); } patch(p, h, o) { return this.add('PATCH', p, h, o); } del(p, h, o) { return this.add('DELETE', p, h, o); }
  match(method, path) {
    let allow = null;
    for (const r of this.routes) { const m = r.re.exec(path); if (!m) continue; if (r.method !== method && !(method === 'HEAD' && r.method === 'GET')) { allow = (allow || []).concat(r.method); continue; }
      const params = {}; r.keys.forEach((k, i) => { try { params[k] = decodeURIComponent(m[i + 1]); } catch { params[k] = m[i + 1]; } }); return { route: r, params }; }
    return allow ? { allow } : null;
  }
}

export function parseCookies(h) { const out = {}; if (!h) return out; for (const p of h.split(';')) { const i = p.indexOf('='); if (i < 0) continue; const k = p.slice(0, i).trim(); if (!k) continue; let v = p.slice(i + 1).trim(); try { v = decodeURIComponent(v); } catch { } out[k] = v; } return out; }
export function cookie(name, value, o = {}) {
  let s = `${name}=${encodeURIComponent(value)}; Path=${o.path || '/'}; SameSite=${o.sameSite || 'Lax'}`;
  if (o.httpOnly !== false) s += '; HttpOnly'; if (o.secure) s += '; Secure'; if (o.maxAge != null) s += `; Max-Age=${Math.floor(o.maxAge)}`; return s;
}

export function readBody(req, limitBytes) {
  return new Promise((resolve, reject) => {
    const len = +req.headers['content-length'] || 0; if (len > limitBytes) { req.resume(); return reject(new HttpError(413, 'too_large', 'verzoek te groot')); }
    const chunks = []; let n = 0;
    req.on('data', c => { n += c.length; if (n > limitBytes) { reject(new HttpError(413, 'too_large', 'verzoek te groot')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks))); req.on('error', reject);
  });
}
export async function readJson(req, limitBytes) {
  if (!req.headers['transfer-encoding'] && !(+req.headers['content-length'] > 0)) return {}; // geen body (bv. DELETE)
  const ct = String(req.headers['content-type'] || ''); if (!/^application\/json\b/i.test(ct)) throw new HttpError(415, 'json_required', 'Content-Type moet application/json zijn');
  const b = await readBody(req, limitBytes); if (!b.length) return {};
  try { const v = JSON.parse(b.toString('utf8')); if (v === null || typeof v !== 'object' || Array.isArray(v)) throw 0; return v; } catch { throw bad('invalid_json', 'ongeldige JSON'); }
}

// Beveiligingsheaders voor API-antwoorden (de website/game krijgt eigen headers via nginx of serveStatic)
export const API_HEADERS = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Cross-Origin-Resource-Policy': 'same-site', 'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'", 'Cache-Control': 'no-store',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

export function send(req, res, status, body, headers = {}) {
  if (res.headersSent) return;
  let buf, type = headers['Content-Type'];
  if (Buffer.isBuffer(body)) buf = body; else if (typeof body === 'string') { buf = Buffer.from(body); type = type || 'text/plain; charset=utf-8'; } else { buf = Buffer.from(JSON.stringify(body ?? {})); type = type || 'application/json; charset=utf-8'; }
  const h = { ...API_HEADERS, ...headers, 'Content-Type': type };
  const ae = String(req.headers['accept-encoding'] || '');
  if (buf.length > 1024 && /json|text|javascript|svg/.test(type)) {
    if (/\bbr\b/.test(ae)) { buf = zlib.brotliCompressSync(buf, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } }); h['Content-Encoding'] = 'br'; h.Vary = 'Accept-Encoding'; }
    else if (/\bgzip\b/.test(ae)) { buf = zlib.gzipSync(buf, { level: 5 }); h['Content-Encoding'] = 'gzip'; h.Vary = 'Accept-Encoding'; }
  }
  h['Content-Length'] = buf.length; res.writeHead(status, h); res.end(req.method === 'HEAD' ? undefined : buf);
}

// IP van de client: achter een vertrouwde proxy (nginx/Cloudflare) uit de headers, anders van de socket.
// Voor opslag gebruiken we alleen een ingekort prefix (gegevensminimalisatie): /24 voor IPv4, /48 voor IPv6.
export function clientIp(req, trustProxy) {
  if (trustProxy) { const cf = req.headers['cf-connecting-ip']; if (cf) return String(cf).trim(); const xf = req.headers['x-forwarded-for']; if (xf) return String(xf).split(',')[0].trim(); const xr = req.headers['x-real-ip']; if (xr) return String(xr).trim(); }
  return (req.socket.remoteAddress || '').replace(/^::ffff:/, '');
}
export function ipPrefix(ip) { if (!ip) return null; if (ip.includes('.')) return ip.split('.').slice(0, 3).join('.') + '.0/24'; return ip.split(':').slice(0, 3).join(':') + '::/48'; }

export const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => crypto.randomBytes(bytes).toString('base64url');
export function safeEqual(a, b) { const A = Buffer.from(String(a)), B = Buffer.from(String(b)); return A.length === B.length && crypto.timingSafeEqual(A, B); }

// responstijden en fouten (ringbuffer) voor het dashboard
export class Metrics {
  constructor() { this.t0 = Date.now(); this.n = 0; this.err = 0; this.e4 = 0; this.inflight = 0; this.rejected = 0; this.lat = new Float64Array(2048); this.li = 0; this.bytesOut = 0; this.recentErrors = []; this.perMin = []; }
  record(ms, status, bytes) { this.n++; if (status >= 500) this.err++; else if (status >= 400) this.e4++; this.lat[this.li++ % this.lat.length] = ms; this.bytesOut += bytes || 0;
    const m = Math.floor(Date.now() / 60000); const last = this.perMin[this.perMin.length - 1]; if (last && last.m === m) { last.n++; if (status >= 500) last.e++; } else { this.perMin.push({ m, n: 1, e: status >= 500 ? 1 : 0 }); if (this.perMin.length > 120) this.perMin.shift(); } }
  error(e, where) { this.recentErrors.push({ at: new Date().toISOString(), where, msg: String(e?.message || e).slice(0, 300) }); if (this.recentErrors.length > 50) this.recentErrors.shift(); }
  summary() { const k = Math.min(this.li, this.lat.length); const a = Array.from(this.lat.subarray(0, k)).sort((x, y) => x - y); const q = p => a.length ? +a[Math.min(a.length - 1, Math.floor(p * a.length))].toFixed(1) : null;
    return { requests: this.n, errors5xx: this.err, errors4xx: this.e4, inflight: this.inflight, rejected: this.rejected, bytesOut: this.bytesOut, latencyMs: { p50: q(0.5), p90: q(0.9), p99: q(0.99) }, perMinute: this.perMin.slice(-60), recentErrors: this.recentErrors.slice(-10), uptimeS: Math.round((Date.now() - this.t0) / 1000) }; }
}

// Token-bucket per sleutel (IP, account, route). In het geheugen: één API-proces per server; bij meerdere processen
// vangt de database-gebaseerde accountvergrendeling (users.locked_until) brute force alsnog af.
export class RateLimiter {
  constructor() { this.b = new Map(); setInterval(() => { const t = Date.now(); for (const [k, v] of this.b) if (t - v.t > 600000) this.b.delete(k); }, 60000).unref(); }
  take(key, rate, burst, cost = 1) { const t = Date.now(); let v = this.b.get(key); if (!v) { v = { tok: burst, t }; this.b.set(key, v); }
    v.tok = Math.min(burst, v.tok + (t - v.t) / 1000 * rate); v.t = t; if (v.tok < cost) return Math.ceil((cost - v.tok) / rate); v.tok -= cost; return 0; }
}
