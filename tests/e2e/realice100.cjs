// 10.0: gedeelde start voor de Köln–Frankfurt-doorgaande ICE-tests (cj971, seamless100, mem971) op de echte dienstregeling
// (gtfs.de). Op de dienstdag rijden de ICE's naar Frankfurt via Köln Messe/Deutz (niet op deze route) en komen bij
// Siegburg/Bonn de route op. Kiest de eerste echte ICE 3/3neo die in Frankfurt (Main) Hbf kopmaakt en naar München doorrijdt,
// en start met precies het materieel van die rit (de lijn heeft ['ice3','ice408'], willekeurig per rit).
const fs = require('fs'), path = require('path');
function pickRealIce() {
  const TT = JSON.parse(fs.readFileSync(path.join(__dirname, '../../data/timetables/koeln-frankfurt.json'), 'utf8')); let pick = null;
  for (const l of TT.lines) if ((l.trains || []).some(t => t === 'ice3' || t === 'ice408')) for (const D of l.dirs) if (D.dir === 1 && D.stops.at(-1) === 'frankfurt-main-hbf')
    for (const t of D.trips || []) if (/M(ü|u)nchen/.test(t.dest) && t.t[0][1] != null && (!pick || t.t[0][1] < pick.dep)) pick = { from: D.stops[0], dep: t.t[0][1] };
  if (!pick) throw new Error('geen echte ICE via Frankfurt Hbf naar München in de dienstregeling'); return pick;
}
// start 61 s voor vertrek: het spel kiest de eerste rit van dit materieel die op zijn vroegst 60 s later vertrekt
async function startRealIce(p, extra = {}) {
  const pk = pickRealIce(); pk.trainId = 'ice3';
  const go = () => p.evaluate(([pk, ex]) => window.__app.start({ mode: 'driver', route: 'koeln-frankfurt', from: pk.from, dir: 1, trainId: pk.trainId, time: pk.dep - 61, season: 'summer', weather: 'clear', difficulty: 'beginner', traffic: true, events: false, ...ex }), [pk, extra]);
  const ready = () => p.waitForFunction(() => window.__game && window.__game.running, null, { timeout: 300000, polling: 1000 });
  await go(); await ready();
  const ty = await p.evaluate((pk) => { const r = window.__game.runs.find(r => r.dir === 1 && r.stops?.some(s => s.station === pk.from && s.dep === pk.dep)); return r ? (r.baseTypeId || r.typeId) : null; }, pk);
  if (ty && ty !== pk.trainId) { pk.trainId = ty; await p.evaluate(() => { window.__game.dispose(); window.__game.running = false; }); await go(); await ready(); }
  return pk;
}
module.exports = { pickRealIce, startRealIce };
