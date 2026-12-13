// 9.1 Live-integratietest: spreekt elke databron ECHT aan via de API Hub en drukt per bron het resultaat af
// (bereikbaarheid, aantallen, versheid, ontbrekende sleutels). Geschikt om op de thuisserver te draaien:
//   node tools/live/hubcheck.mjs                 → test een hub in dit proces (zonder server)
//   node tools/live/hubcheck.mjs http://host:8080 → test een draaiende hub (bv. de Docker-container)
// Exitcode 0 als alle bronnen zonder sleutel werken; bronnen die een ontbrekende sleutel nodig hebben worden gemeld, niet als fout geteld.
import { createHub } from '../../server/hub/hub.mjs';
const remote = process.argv[2]; const hub = remote ? null : createHub();
async function call(path) { const u = new URL('http://x' + path); const t0 = Date.now();
  if (remote) { const r = await fetch(remote.replace(/\/$/, '') + path); return { code: r.status, body: await r.json(), ms: Date.now() - t0 }; }
  const r = await hub.handle(u.pathname, u); return { ...r, ms: Date.now() - t0 }; }
const checks = [
  ['open-meteo', 'weer Brussel', '/api/v1/weather?lat=50.85&lon=4.35', (b) => b.type && Number.isFinite(b.temp) && `${b.type}, ${b.temp} °C, wind ${b.wind} km/h, waarneming ${b.observed}`],
  ['irail', 'vertrekbord Brussel-Zuid (BE, realtime)', '/api/v1/board?cc=BE&uic=8814001', (b) => b.items?.length > 0 && `${b.items.length} vertrekken, ${b.items.filter(d => d.delay >= 60).length} met vertraging, ${b.items.filter(d => d.canceled).length} afgeschaft, ${b.items.filter(d => d.platformChanged).length} perronwijzigingen`],
  ['ovapi-gtfs-rt', 'vertrekbord Utrecht Centraal (NL, realtime)', '/api/v1/board?cc=NL&lat=52.0894&lon=5.1101', (b) => b.items?.length > 0 && `${b.station}: ${b.items.length} vertrekken, ${b.items.filter(d => d.delay >= 60).length} met vertraging, ${b.items.filter(d => d.platformChanged).length} perronwijzigingen`],
  ['gtfs-de', 'vertrekbord Köln Hbf (DE, gepland)', '/api/v1/board?cc=DE&lat=50.9430&lon=6.9589', (b) => b.items?.length > 0 && b.kind === 'scheduled' && `${b.station}: ${b.items.length} geplande vertrekken (geen realtime)`],
  ['ovapi-gtfs-rt', 'voertuigen Nederland', '/api/v1/vehicles?bbox=3.3,50.7,7.3,53.6&cc=NL', (b) => b.items?.length > 0 && Object.entries(b.items.reduce((a, v) => (a[v.kind + '/' + v.mode] = (a[v.kind + '/' + v.mode] || 0) + 1, a), {})).map(([k, n]) => `${k} ${n}`).join(', ')],
  ['gtfs-de', 'treinen Duitsland (gepland)', '/api/v1/vehicles?bbox=5.9,47.3,15,55&cc=DE', (b) => b.items?.length > 0 && `${b.items.length} geplande posities`],
  ['irail', 'treinen België (geschat)', '/api/v1/vehicles?bbox=2.5,49.5,6.4,51.5&cc=BE', (b) => b.items?.length > 0 && `${b.items.length} geschatte posities`],
  ['ovapi-gtfs-rt', 'meldingen rond Utrecht', '/api/v1/alerts?lat=52.09&lon=5.11', (b) => Array.isArray(b.items) && `${b.items.length} actieve meldingen`],
  ['*', 'netstatistiek', '/api/v1/stats', (b) => b.countries?.length > 0 && b.countries.map(c => `${c.cc}: ${c.trains} treinen, gem. ${Math.round(c.avgDelay)} s, ${(c.lateShare * 100).toFixed(1)} % ≥ 5 min`).join(' · ')],
];
let fails = 0; console.log(`RailWorld API Hub – live-integratietest ${new Date().toISOString()}${remote ? ' tegen ' + remote : ''}\n`);
for (const [src, name, path, ok] of checks) {
  try { const r = await call(path); const msg = r.code === 200 && ok(r.body); if (!msg) fails++;
    console.log(`${msg ? '✔' : '✘'} ${name.padEnd(42)} ${String(r.ms).padStart(6)} ms  ${msg || 'HTTP ' + r.code + ' ' + JSON.stringify(r.body).slice(0, 200)}${r.body?.meta?.stale ? '  (verouderd)' : ''}`); }
  catch (e) { fails++; console.log(`✘ ${name.padEnd(42)} fout: ${e.message}`); }
}
const s = (await call('/api/v1/sources')).body;
console.log('\nSleutels:'); for (const x of s.sources) if (x.key?.env) console.log(`  ${x.name.padEnd(30)} ${x.key.env}: ${x.key.present ? 'ingesteld' : 'ontbreekt'}${x.key.needsKey ? ' (vereist)' : x.key.requiredForCommercial ? ' (nodig voor commercieel gebruik)' : ''}`);
console.log('\nCommercieel gebruik:'); for (const x of s.sources) console.log(`  ${x.name.padEnd(30)} ${x.commercial.padEnd(22)} ${x.commercialNote}`);
console.log(`\n${fails ? fails + ' controle(s) mislukt' : 'alle controles geslaagd'}`); process.exit(fails ? 1 : 0);
