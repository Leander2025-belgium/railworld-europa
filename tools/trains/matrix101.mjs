// 10.1 Train Experience 7.0 – functiematrix van de prioriteitstreinen, rechtstreeks uit de treinopbouw van het spel
// (src/trains/builder.js carTemplate, src/trains/interior.js buildInterior, src/trains/cabVariants.js, src/audio/soundEngine3.js).
// Geen beoordeling van de visuele kwaliteit: alleen wat in de gebouwde trein aanwezig is. Uitvoer: docs/trains-101-matrix.json + .md
// Gebruik: node --import ./tests/three-loader.mjs tools/trains/matrix101.mjs [--check]
import fs from 'node:fs';
const ROOT = new URL('../../', import.meta.url);
globalThis.document ??= { createElement: () => ({ getContext: () => new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 10 }) : (typeof k === 'string' && /^(fill|stroke|font|text|line|global|shadow|image)/.test(k) && !/Rect|Text$|^fill$|^stroke$/.test(k)) ? undefined : () => ({ addColorStop() {} })), set: () => true }), width: 0, height: 0 }) };
export const PRIORITY = ['nmbs_m7', 'nmbs_m6', 'nmbs_am08', 'nmbs_am96', 'nmbs_hle18', 'nmbs_hle19', 'ice3', 'ice408', 'ice4', 'ns_icng', 'ns_virm', 'eurostar', 'eurostar_e300', 'tgv_duplex', 'obb_railjet', 'flirt'];
export async function build() {
  const TR = JSON.parse(fs.readFileSync(new URL('data/trains.json', ROOT), 'utf8')); for (const t of TR.trains) t.carLengths = TR.carLengths;
  const { carTemplate } = await import(new URL('src/trains/builder.js', ROOT)); const { buildInterior } = await import(new URL('src/trains/interior.js', ROOT));
  const { CAB_VARIANTS, deriveCab } = await import(new URL('src/trains/cabVariants.js', ROOT)); const { trainSound } = await import(new URL('src/audio/soundEngine3.js', ROOT));
  const out = [];
  for (const id of PRIORITY) { const t = TR.trains.find((x) => x.id === id); if (!t) { out.push({ id, missing: true }); continue; }
    const cars = [], agg = { seats: 0, seatNos: new Set(), dupSeatNo: 0, first: false, second: false, toilet: false, restaurant: false, bistro: false, stairs: false, screens: 0, doors: 0, pantos: 0, wheels: 0, headLights: 0, tailLights: 0, interiorCars: 0, paxCars: 0, glb: false };
    for (const [i, code] of (t.formation || []).entries()) { let T; try { T = carTemplate(code, t); } catch (e) { cars.push({ code, error: e.message }); continue; }
      agg.doors += T.doors.length; agg.pantos += T.pantos.length + ((t.pantoCars || {})[i] || []).length; agg.wheels += T.wheels.length; agg.headLights += T.lights.f.w.length + T.lights.r.w.length; agg.tailLights += T.lights.f.r.length + T.lights.r.r.length; if (T.glb) agg.glb = true;
      const c = { code, kind: T.kind, interior: T.interior || null, doors: T.doors.length, pantos: T.pantos.length, deck2: T.deck2 };
      if (T.interior) { agg.paxCars++; try { const I = buildInterior(T, t, i); if (I) { agg.interiorCars++; c.seats = I.seats.length; agg.seats += I.seats.length; for (const s of I.seats) { const k = i + ':' + s.no; if (agg.seatNos.has(k)) agg.dupSeatNo++; agg.seatNos.add(k); }
        const z = new Set(I.zones.map((x) => x.kind)), ik = new Set(I.inter.map((x) => x.kind)); c.zones = [...z]; c.inter = [...ik];
        if (z.has('first') || I.seats.some((s) => s.cls === 1)) agg.first = true; if (z.has('second') || I.seats.some((s) => s.cls === 2)) agg.second = true;
        if (z.has('toilet') || ik.has('toilet')) agg.toilet = true; if (z.has('restaurant') || ik.has('restaurant')) agg.restaurant = true; if (z.has('bistro')) agg.bistro = true;
        if ((I.decks || []).length > 1 || I.floors?.some((f) => f.stair)) agg.stairs = true; if (I.screen) agg.screens++; } } catch (e) { c.interiorError = e.message.slice(0, 120); } }
      cars.push(c); }
    const cabV = CAB_VARIANTS[id] || deriveCab(t); const snd = trainSound(t);
    out.push({ id, name: t.name, cab: t.cab, built: t.built, cars: cars.length, glbExterior: agg.glb,
      interior: { paxCars: agg.paxCars, withInterior: agg.interiorCars, seats: agg.seats, seatNumbers: agg.seatNos.size === agg.seats && agg.seats > 0, duplicateSeatNumbers: agg.dupSeatNo, first: agg.first, second: agg.second, toilet: agg.toilet, restaurant: agg.restaurant, bistro: agg.bistro, stairs: agg.stairs, infoScreens: agg.screens },
      anim: { doors: agg.doors, pantographs: agg.pantos, wheelsets: agg.wheels, headLights: agg.headLights, tailLights: agg.tailLights },
      cabin: { variant: cabV ? (CAB_VARIANTS[id] ? 'handgemaakt' : 'afgeleid') : null, name: cabV?.name || null, screens: (cabV?.consoles || []).flatMap((c) => c.screens || []), switches: cabV?.switches || null },
      sound: { specific: snd.specific, converter: snd.conv, operator: snd.op, horn: snd.horn, source: 'synthese (geen opname)' }, carsDetail: cars });
  }
  return out;
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const M = await build(); const md = ['| Trein | Rijtuigen | GLB | Zitpl. | Stoelnrs | 1e | 2e | WC | Rest./bistro | Trap | Infoscherm | Deuren | Panto | Cabine | Schermen | Geluid |', '|' + '---|'.repeat(16)];
  for (const r of M) { if (r.missing) { md.push(`| ${r.id} | ontbreekt |`); continue; } const I = r.interior, y = (b) => (b ? 'ja' : '—');
    md.push(`| ${r.id} (${r.name}) | ${r.cars} | ${y(r.glbExterior)} | ${I.seats} | ${y(I.seatNumbers)} | ${y(I.first)} | ${y(I.second)} | ${y(I.toilet)} | ${I.restaurant ? 'restaurant' : I.bistro ? 'bistro' : '—'} | ${y(I.stairs)} | ${I.infoScreens} | ${r.anim.doors} | ${r.anim.pantographs} | ${r.cabin.variant} | ${r.cabin.screens.join(', ')} | ${r.sound.converter}${r.sound.specific ? '' : ' (familie)'} |`); }
  fs.writeFileSync(new URL('docs/trains-101-matrix.json', ROOT), JSON.stringify(M, null, 1)); fs.writeFileSync(new URL('docs/trains-101-matrix.md', ROOT), md.join('\n') + '\n'); console.log(md.join('\n'));
}
