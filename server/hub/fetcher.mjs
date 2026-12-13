// HTTP-ophaler voor de API Hub: time-out, herhaalpogingen met exponentiële wachttijd (respecteert Retry-After),
// een minimale tijd tussen verzoeken per host (fair use), ETag/If-Modified-Since en Range.
// Er wordt een generieke User-Agent gebruikt; een contactadres kan de beheerder zelf instellen (RW_HUB_CONTACT).
const UA = `RailWorldEurope-Hub/9.2${process.env.RW_HUB_CONTACT ? ' (+' + process.env.RW_HUB_CONTACT + ')' : ''}`;
const lastAt = new Map(); // host → tijdstip van het laatste verzoek
const gaps = new Map();   // host → minimale tussenpoos (ms)
export function setHostGap(host, ms) { gaps.set(host, ms); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
export class HttpError extends Error { constructor(status, url, retryAfter) { super(`HTTP ${status} voor ${new URL(url).host}`); this.status = status; this.retryAfter = retryAfter; } }

async function pace(host) { const g = gaps.get(host) || 0; if (!g) return; const now = Date.now(), next = (lastAt.get(host) || 0) + g; lastAt.set(host, Math.max(now, next)); if (next > now) await sleep(next - now); }

// opts: { timeout, retries, headers, etag, lastModified, range:[a,b), accept, fetchImpl }
export async function httpGet(url, opts = {}) {
  const host = new URL(url).host, retries = opts.retries ?? 2; let attempt = 0, lastErr;
  const f = opts.fetchImpl || globalThis.fetch;
  for (;;) {
    await pace(host);
    const ac = new AbortController(), to = setTimeout(() => ac.abort(), opts.timeout ?? 15000);
    const headers = { 'User-Agent': UA, Accept: opts.accept || '*/*', ...(opts.headers || {}) };
    if (opts.etag) headers['If-None-Match'] = opts.etag; if (opts.lastModified) headers['If-Modified-Since'] = opts.lastModified;
    if (opts.range) headers.Range = `bytes=${opts.range[0]}-${opts.range[1] - 1}`;
    try {
      const r = await f(url, { headers, signal: ac.signal, redirect: 'follow' });
      if (r.status === 304) return { notModified: true, status: 304, etag: opts.etag, lastModified: opts.lastModified };
      if (!r.ok) { const ra = r.headers.get('retry-after'); throw new HttpError(r.status, url, ra ? (isNaN(+ra) ? Math.max(0, Date.parse(ra) - Date.now()) : +ra * 1000) : null); }
      if (opts.range && r.status !== 206) throw new Error('server ondersteunt geen bytebereik: ' + host);
      const body = Buffer.from(await r.arrayBuffer());
      return { status: r.status, body, etag: r.headers.get('etag'), lastModified: r.headers.get('last-modified'), size: +(r.headers.get('content-length') || body.length), contentRange: r.headers.get('content-range') };
    } catch (e) {
      lastErr = e.name === 'AbortError' ? new Error('time-out na ' + (opts.timeout ?? 15000) + ' ms: ' + host) : e;
      const st = e.status, retryable = !st || st === 429 || st >= 500; // 4xx behalve 429 is definitief
      if (!retryable || attempt >= retries) throw lastErr;
      const wait = Math.min(60000, e.retryAfter ?? 1000 * 2 ** attempt + Math.random() * 300); attempt++; await sleep(wait);
    } finally { clearTimeout(to); }
  }
}
export async function getJson(url, opts = {}) { const r = await httpGet(url, { accept: 'application/json', ...opts }); if (r.notModified) return r; return { ...r, json: JSON.parse(r.body.toString('utf8')) }; }
export const userAgent = () => UA;
