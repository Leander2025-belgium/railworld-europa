// 8.1: Station Accessibility Engine – centrale afwerking van de loopgeometrie van elk station (StationView).
// 1. Maaiveld: een begaanbaar terrein rond het station (buiten de spoorbundel), zodat plein, ingang en straat
//    werkelijk betreedbaar zijn. Vroeger stonden plein/ingang-knopen op plekken zonder vloer: de speler kon niet lopen.
// 2. Trapgaten: een vlakke vloer die over een trap of helling ligt (zelfde niveau als de bovenkant) wordt daar
//    uitgespaard. Vroeger koos de vloerdetectie altijd het hoogste vlak, waardoor je nooit de trap af kon naar de
//    voetgangerstunnel (je bleef op de hal-/maaiveldvloer "zweven").
// 3. Ruimtelijke index (raster van 8 m) voor vloeren en botsblokken: alleen objecten rond de speler worden getest.
import { extent } from './landmarks.js';

export const GROUND_Y = -0.7, CELL = 8;
const ov = (a, b) => a.x0 < b.x1 && a.x1 > b.x0 && a.z0 < b.z1 && a.z1 > b.z0;
export const inRects = (R, x, z) => { if (!R) return false; for (const r of R) if (x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1) return true; return false; };

export function finalizeWalk(sv) {
  const st = sv.st, L = st.platLen || 200; let ex;
  try { ex = extent(st); } catch (e) { ex = { z0: -12, z1: 12 }; }
  // 1. maaiveld aan beide zijden van de spoorbundel (sporen zelf blijven onbetreedbaar: daar is geen vloer)
  if (!sv.floors.some(f => f.ground)) {
    const zs = Object.values(sv.nodes).map(n => n.z), farOut = Math.max(ex.z1 + 70, ...zs.filter(z => z > ex.z1).map(z => z + 20)), farIn = Math.min(ex.z0 - 50, ...zs.filter(z => z < ex.z0).map(z => z - 20));
    const xs = Object.values(sv.nodes).map(n => n.x), xa = Math.min(-L / 2 - 50, ...xs.map(x => x - 20)), xb = Math.max(L / 2 + 50, ...xs.map(x => x + 20));
    sv.floors.push({ x0: xa, x1: xb, z0: ex.z1 + 0.6, z1: farOut, y: GROUND_Y, ground: true });
    sv.floors.push({ x0: xa, x1: xb, z0: farIn, z1: ex.z0 - 0.6, y: GROUND_Y, ground: true });
  }
  // 2. trapgaten: vlakke vloeren op (ongeveer) het bovenniveau van een trap/helling worden boven die trap uitgespaard
  for (const r of sv.floors) { if (!r.ramp) continue; const top = Math.max(r.ramp.ya, r.ramp.yb), bot = Math.min(r.ramp.ya, r.ramp.yb);
    const cut = { x0: r.x0 + 0.02, x1: r.x1 - 0.02, z0: r.z0 + 0.02, z1: r.z1 - 0.02 };
    for (const f of sv.floors) { if (f === r || f.ramp || f.lift) continue; if (!ov(f, cut)) continue; if ((f.y > bot + 0.3 && f.y < top + 1.2) || (top - bot > 1 && Math.abs(f.y - bot) <= 0.3)) (f.cuts ||= []).push(cut); } } // 8.1: ook de vloer ónder een trap (niet onder de treden door lopen)
  // 2b. botsblokken die boven een trapgat zweven (meubilair, automaten, wanden op hal-niveau) blokkeren de doorgang naar
  //     beneden; leuningen ('rail') en blokken die tot onderaan de trap reiken blijven staan.
  const ramps = sv.floors.filter(f => f.ramp); sv.removedBlocks = [];
  sv.blocks = sv.blocks.filter(b => { if (b.tag === 'rail') return true; for (const r of ramps) { const bot = Math.min(r.ramp.ya, r.ramp.yb);
    if (b.x0 < r.x1 - 0.15 && b.x1 > r.x0 + 0.15 && b.z0 < r.z1 - 0.15 && b.z1 > r.z0 + 0.15 && b.y0 > bot + 0.5) { sv.removedBlocks.push(b); return false; } } return true; });
  // 3. ruimtelijke index
  indexWalk(sv);
  return sv;
}
export function indexWalk(sv) {
  const grid = (list, pad = 0) => { const G = new Map(); list.forEach((o) => { for (let gx = Math.floor((o.x0 - pad) / CELL); gx <= Math.floor((o.x1 + pad) / CELL); gx++) for (let gz = Math.floor((o.z0 - pad) / CELL); gz <= Math.floor((o.z1 + pad) / CELL); gz++) { const k = gx * 65536 + gz; let a = G.get(k); if (!a) G.set(k, a = []); a.push(o); } }); return G; };
  // grote vloeren (maaiveld, perrons) staan in veel cellen; dat is goedkoop (alleen verwijzingen)
  sv._fg = grid(sv.floors); sv._bg = grid(sv.blocks, 1.0); /* marge > spelersradius + stap */ sv._fn = sv.floors.length; sv._bn = sv.blocks.length;
}
const EMPTY = [];
// objecten rond (x,z); bij gewijzigde lijsten (liften, roltrappen, dynamische blokken) wordt de index vernieuwd
export function nearFloors(sv, x, z) { if (sv._fn !== sv.floors.length || sv._bn !== sv.blocks.length) indexWalk(sv); return sv._fg.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || EMPTY; }
export function nearBlocks(sv, x, z) { if (sv._fn !== sv.floors.length || sv._bn !== sv.blocks.length) indexWalk(sv); return sv._bg.get(Math.floor(x / CELL) * 65536 + Math.floor(z / CELL)) || EMPTY; }
