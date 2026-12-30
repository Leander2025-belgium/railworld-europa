// RailWorld Europe 10.2 – tijdelijke, beveiligde testversie voor je eigen toestellen (MacBook, iPhone, iPad).
// Draait NAAST een bestaande installatie en verandert er niets aan:
//  - eigen poort, dus een eigen origin: instellingen, opgeslagen ritten, carrière en de service worker van de productie-installatie
//    worden niet gelezen of overschreven (browsers scheiden die per schema + host + poort);
//  - elke start maakt een nieuwe, willekeurige toegangssleutel (128 bit). Zonder sleutel antwoordt de server met 401.
//    Na de eerste keer staat de sleutel in een HttpOnly-cookie (SameSite=Strict), niet in de adresbalk;
//  - Control Center, importtaken en serverstatus zijn hier dicht (alleen het spel en de alleen-lezen API Hub /api/v1);
//  - stopt vanzelf na --hours uur (standaard 8).
//
// MacBook alleen:          node tools/testbuild/serve-test.mjs                 → http://localhost:8102/?k=…
// iPhone/iPad via wifi:    node tools/testbuild/serve-test.mjs --lan --cert <cert.pem> --key <key.pem>
//                          → https://<ip-van-de-mac>:8102/?k=…   (HTTPS is nodig: Safari geeft service worker, PWA en WebGPU
//                          alleen aan beveiligde pagina's). Certificaat maken: zie docs/TESTVERSIE-10.2.md (mkcert, lokaal op de Mac).
// Op een server naast productie: node tools/testbuild/serve-test.mjs --port 8102          (alleen 127.0.0.1; bereik via SSH-tunnel)
//                          of: --bind <tailscale-ip> --cert … --key …   (alleen dat ene privé-adres, nooit een publiek adres)
// --bind weigert publieke IP-adressen: de testversie hoort nooit open op internet te staan.
// Geen hardcoded wachtwoorden of sleutels: de sleutel bestaat alleen in het geheugen van dit proces en in jouw cookie.
import http from 'node:http'; import https from 'node:https'; import fs from 'node:fs'; import os from 'node:os'; import crypto from 'node:crypto'; import path from 'node:path'; import { pathToFileURL } from 'node:url';

const COOKIE = 'rw_test_k';
export const BLOCKED = [/^\/control(\/|$)/, /^\/tools\/control(\/|$)/, /^\/api\/(jobs|status|assets|regions)(\/|$)/];
const eq = (a, b) => { const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || '')); return x.length === y.length && crypto.timingSafeEqual(x, y); };
const cookieOf = (req) => { for (const c of String(req.headers.cookie || '').split(';')) { const i = c.indexOf('='); if (i > 0 && c.slice(0, i).trim() === COOKIE) return c.slice(i + 1).trim(); } return null; };

export function makeHandler({ token, handle, secure = false, maxAgeS = 8 * 3600 }) {
  if (!token || token.length < 16) throw new Error('toegangssleutel ontbreekt of is te kort');
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff'); res.setHeader('Referrer-Policy', 'no-referrer'); res.setHeader('X-Frame-Options', 'DENY');
    const u = new URL(req.url, 'http://x'), k = u.searchParams.get('k');
    if (k != null) { // eerste bezoek: sleutel uit de link → cookie, en de sleutel meteen uit de adresbalk halen
      if (!eq(k, token)) { res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Ongeldige toegangssleutel.'); }
      u.searchParams.delete('k'); const to = u.pathname + (u.searchParams.size ? '?' + u.searchParams : '');
      res.writeHead(302, { Location: to, 'Set-Cookie': `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAgeS}${secure ? '; Secure' : ''}`, 'Cache-Control': 'no-store' }); return res.end();
    }
    // app-manifest en iconen: de browser haalt ze zonder cookies op (installeren op het beginscherm); geen inhoud van het spel, net als in productie
    const pub = req.method === 'GET' && (u.pathname === '/manifest.webmanifest' || /^\/icons\/[\w.-]+\.png$/.test(u.pathname));
    if (!pub && !eq(cookieOf(req), token)) { res.writeHead(401, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end('Testversie: open de link met de toegangssleutel die de server bij het starten toonde.'); }
    let p = u.pathname; try { p = decodeURIComponent(p); } catch (e) { /* ongeldige codering: zoals ze is */ }
    if (BLOCKED.some(re => re.test(p))) { res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' }); return res.end('Niet beschikbaar in de testversie.'); }
    if (p.startsWith('/api/v1/') && req.method !== 'GET' && req.method !== 'HEAD' && req.method !== 'OPTIONS') { res.writeHead(405); return res.end(); }
    return handle(req, res);
  };
}

// privé-adressen waarop --bind mag luisteren: loopback, RFC 1918, CGNAT/Tailscale (100.64.0.0/10), link-local, IPv6 ULA/Tailscale
export function privateAddr(ip) { const v = String(ip || '').trim(); const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(v);
  if (m) { const [a, b] = [+m[1], +m[2]]; if ([m[1], m[2], m[3], m[4]].some(x => +x > 255)) return false; return a === 127 || a === 10 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254); }
  return v === '::1' || /^f[cd][0-9a-f]{2}:/i.test(v); }
export function lanAddresses() { const out = []; for (const list of Object.values(os.networkInterfaces())) for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a.address); return out; }

export function args(argv) { const o = { port: 8102, hours: 8, lan: false, bind: null, cert: null, key: null }; for (let i = 0; i < argv.length; i++) { const a = argv[i];
  if (a === '--lan') o.lan = true; else if (a === '--port') o.port = +argv[++i]; else if (a === '--hours') o.hours = +argv[++i]; else if (a === '--bind') o.bind = argv[++i]; else if (a === '--cert') o.cert = argv[++i]; else if (a === '--key') o.key = argv[++i]; else if (a === '--help' || a === '-h') o.help = true; else throw new Error('onbekende optie: ' + a); }
  if (!(o.port > 0 && o.port < 65536)) throw new Error('ongeldige poort'); if (!(o.hours > 0 && o.hours <= 72)) throw new Error('--hours moet tussen 0 en 72 liggen');
  if (o.bind != null) { if (o.lan) throw new Error('--bind en --lan samen gaat niet: kies één'); if (!privateAddr(o.bind)) throw new Error('--bind ' + o.bind + ': alleen een privé- of Tailscale-adres (bv. 100.x.y.z of 192.168.x.y), nooit een publiek adres');
    if (!/^(127\.|::1$)/.test(o.bind) && !(o.cert && o.key)) throw new Error('--bind vraagt een certificaat (--cert en --key): zonder HTTPS werken service worker, installatie als app en WebGPU niet op de iPhone'); }
  return o; }

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) {
  let o; try { o = args(process.argv.slice(2)); } catch (e) { console.error(e.message); process.exit(2); }
  if (o.help) { console.log(fs.readFileSync(new URL(import.meta.url), 'utf8').split('\n').filter(l => l.startsWith('//')).map(l => l.slice(3)).join('\n')); process.exit(0); }
  if (o.lan && !(o.cert && o.key)) { console.error('--lan vraagt een certificaat (--cert en --key). Zonder HTTPS werken service worker, installatie als app en WebGPU niet op de iPhone. Zie docs/TESTVERSIE-10.2.md.'); process.exit(2); }
  const { handle } = await import('../../server.mjs');
  const token = crypto.randomBytes(16).toString('base64url'), secure = !!(o.cert && o.key);
  const h = makeHandler({ token, handle, secure, maxAgeS: Math.round(o.hours * 3600) });
  const srv = secure ? https.createServer({ cert: fs.readFileSync(o.cert), key: fs.readFileSync(o.key) }, h) : http.createServer(h); srv.requestTimeout = 30000;
  const host = o.bind || (o.lan ? '0.0.0.0' : '127.0.0.1'), scheme = secure ? 'https' : 'http';
  srv.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `Poort ${o.port} is al in gebruik – kies een andere met --port` : e.message); process.exit(1); });
  srv.listen(o.port, host, () => {
    console.log(`RailWorld Europe – TESTVERSIE (los van je bestaande installatie), stopt automatisch na ${o.hours} uur.`);
    console.log(`  Dit toestel (of via SSH-tunnel): ${scheme}://localhost:${o.port}/?k=${token}`);
    if (o.bind) console.log(`  Alleen op ${o.bind}: ${scheme}://${o.bind.includes(':') ? '[' + o.bind + ']' : o.bind}:${o.port}/?k=${token}`);
    if (o.lan) for (const ip of lanAddresses()) console.log(`  iPhone/iPad (zelfde wifi): ${scheme}://${ip}:${o.port}/?k=${token}`);
    console.log('  Deel deze link met niemand. Ctrl+C stopt de testversie meteen.');
  });
  setTimeout(() => { console.log('Testtijd voorbij – testversie gestopt.'); srv.close(); process.exit(0); }, o.hours * 3600 * 1000).unref?.();
}
