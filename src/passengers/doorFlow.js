// 9.8 Passenger Engine 3.0 – in- en uitstappen per deur (puur, headless testbaar).
// Model: eerst uitstappen, dan instappen; per deur een bedieningstijd per reiziger die afhangt van de deurbreedte
// (enkel/dubbel), de instaphoogte (gelijkvloers of met treden), bagage/rolstoel/kinderwagen/fiets en de drukte in de wagen.
// Reizigers kiezen niet gelijkmatig een deur: rond de perrontoegang (trap/onderdoorgang) is het drukker.
// EERLIJK: de tijden (≈ 1,0–2,0 s per reiziger per deur) zijn ordes van grootte uit de vakliteratuur over halteertijden,
// niet gemeten op de treintypes uit de game.

// deurbreedte en instap per deurtype (doors.js) en treincategorie
export function doorGeometry(spec = {}, prof = {}) {
  const cat = spec.cat || '', built = +spec.built || 2000;
  const wide = prof.type === 'plug' && (cat === 'sbahn' || /regional|emu|local/.test(cat) || built >= 2005) ? 1.3 : prof.type === 'swing' ? 0.7 : 0.9;
  const level = cat === 'sbahn' || (built >= 2008 && cat !== 'hst' && cat !== 'loco') ? 1 : 0; // gelijkvloerse instap (lagevloer/hoge perrons)
  return { width: wide, channels: wide >= 1.2 ? 2 : 1, level, steps: level ? 0 : cat === 'hst' ? 3 : 2 };
}
// bedieningstijd (s) voor één reiziger door één deur
export function paxTime(p = {}, geo = { channels: 1, steps: 2 }, crowd = 0, boarding = true) {
  let t = 1.0 + geo.steps * 0.18; // basis + treden
  const lug = p.lug || 'none';
  t += lug === 'suitcase' ? 0.8 : lug === 'bike' ? 4 : lug === 'stroller' ? 3 : lug === 'wheelchair' ? (geo.level ? 6 : 45) /* rolstoel: zonder gelijkvloerse instap is een helper/oprijplaat nodig */ : lug === 'bag' || lug === 'backpack' ? 0.2 : 0;
  if (p.age === 2) t += 0.6; if (p.age === 0) t += 0.3;
  if (boarding) t *= 1 + Math.max(0, crowd - 0.6) * 1.5; // in een volle wagen gaat instappen trager
  return t / geo.channels;
}
// verdeling van reizigers over de deuren: gewicht daalt met de afstand tot de perrontoegang (accessS, m langs de trein)
export function doorWeights(doorS, accessS = null, spread = 60) {
  if (accessS == null || !doorS.length) return doorS.map(() => 1 / Math.max(1, doorS.length));
  const w = doorS.map(s => 0.35 + Math.exp(-Math.abs(s - accessS) / spread)), W = w.reduce((a, b) => a + b, 0); return w.map(x => x / W);
}
// deterministische toewijzing van reizigers aan deuren (grootste-rest-methode)
export function assign(n, weights) {
  const raw = weights.map(w => w * n), out = raw.map(Math.floor); let left = n - out.reduce((a, b) => a + b, 0);
  const order = raw.map((x, i) => [x - Math.floor(x), i]).sort((a, b) => b[0] - a[0]); for (let k = 0; k < left; k++) out[order[k % order.length][1]]++; return out;
}
// volledige halte: per deur eerst uitstappers, dan instappers. Geeft per deur de tijden en de halteertijd terug.
// alight/board: lijsten van reizigers (met lug/age); doors: aantal deuren aan de perronzijde; prof: deurprofiel (open/close/warn)
export function dwellPlan({ alight = [], board = [], doors = 2, doorS = null, accessS = null, geo = { channels: 1, steps: 2, level: 0 }, prof = { open: 3, close: 3.5, warn: 2.5 }, crowd = 0, minDwell = 20 } = {}) {
  const nD = Math.max(1, doorS ? doorS.length : doors), w = doorWeights(doorS || Array.from({ length: nD }, (_, i) => i * 25), accessS);
  const aN = assign(alight.length, w), bN = assign(board.length, w); let ai = 0, bi = 0; const per = [];
  for (let d = 0; d < nD; d++) {
    let ta = 0, tb = 0; for (let k = 0; k < aN[d]; k++) ta += paxTime(alight[ai++], geo, 0, false);
    for (let k = 0; k < bN[d]; k++) tb += paxTime(board[bi++], geo, crowd, true);
    per.push({ alight: aN[d], board: bN[d], tAlight: +ta.toFixed(1), tBoard: +tb.toFixed(1), busy: +(ta + tb).toFixed(1) });
  }
  const busiest = per.reduce((m, x) => Math.max(m, x.busy), 0);
  const dwell = Math.max(minDwell, prof.open + 1.5 + busiest + prof.warn + prof.close);
  return { doors: per, busiest: +busiest.toFixed(1), dwell: Math.round(dwell), alightFirstUntil: Math.max(...per.map(x => x.tAlight)) };
}
// wachtrij aan een deur: reizigers staan in twee rijen opzij van de deur (midden vrij voor uitstappers)
export function queueSlot(k, door, inward = 1) {
  const side = k % 2 === 0 ? 1 : -1, row = Math.floor(k / 2);
  return { x: door.x + side * (0.75 + 0.15 * (row % 2)), z: door.z + inward * (0.6 + row * 0.55) };
}
