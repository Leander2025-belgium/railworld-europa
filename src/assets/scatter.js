// Landschapsassets per chunk (5.0): plaatsing volgens het echte landgebruik (OSM-landcover) rond het spoor.
// Koeien + omheining in weides, vossen (geanimeerd) aan bosranden, houtstapels/stronken in bos, rotsen in rotsgebied,
// struiken/veldbloemen langs akkers. Deterministisch per chunk, instanced + LOD via de AssetManager.
import { LC } from '../world/landcover.js';
import { mulberry } from '../core/util.js';

export function scatterChunkAssets(W, ch, blocked, density = 1) {
  const A = W.assets; if (!A || !W.lc || ch.lod !== 0 || density <= 0) return null;
  const rnd = mulberry(ch.i * 7919 + 13), lc = W.lc, slots = new Map(), add = (id, q, yaw, s = 1) => { if (!slots.has(id)) slots.set(id, []); slots.get(id).push({ x: q.x, y: q.y, z: q.z, yaw, s }); };
  const tries = Math.round(70 * density);
  for (let k = 0; k < tries; k++) {
    const s = ch.s0 + rnd() * (ch.s1 - ch.s0), side = rnd() < 0.5 ? -1 : 1, lat = side * (30 + rnd() * 230); const q = ch.sample(s, lat); if (!q || !lc.has(q.wx, q.wz)) continue;
    if (blocked(q.wx, q.wz, s, lat, false)) continue; const c = lc.at(q.wx, q.wz), yaw = rnd() * Math.PI * 2;
    if (c === LC.meadow && rnd() < 0.5) { const n = 2 + Math.floor(rnd() * 4); for (let j = 0; j < n; j++) { const q2 = ch.sample(s + (rnd() - 0.5) * 30, lat + (rnd() - 0.5) * 24); if (q2 && lc.at(q2.wx, q2.wz) === LC.meadow) add('cow', q2, rnd() * 6.28, 0.9 + rnd() * 0.2); }
      for (let j = -2; j <= 2; j++) { const q3 = ch.sample(s + j * 4.2, lat - side * 16); if (q3) add('fence_wood', q3, q.yaw, 1); } }
    else if (c === LC.forest) { if (rnd() < 0.35) add('log_pile', q, yaw); else if (rnd() < 0.5) add('stump', q, yaw); else add('fallen_log', q, yaw); }
    else if (c === LC.rock || c === LC.scrub) add(rnd() < 0.6 ? 'rocks' : 'shrubs', q, yaw, 0.8 + rnd() * 1.5);
    else if (c === LC.farmland || c === LC.orchard) add(rnd() < 0.5 ? 'shrubs' : 'wildflowers', q, yaw, 0.8 + rnd() * 0.6);
    else if (c === LC.park || c === LC.garden) add(rnd() < 0.5 ? 'tall_grass' : 'wildflowers', q, yaw);
  }
  const jobs = []; for (const [id, items] of slots) if (A.has(id)) jobs.push(A.instanced(id, items, { lodDist: 120, shadow: id === 'cow' }).then(l => { if (ch.dead || !ch.group) return; ch.group.add(l); }));
  // vossen: enkele geanimeerde dieren op weides naast bos
  if (rnd() < 0.25 * density && A.has('fox')) { for (let k = 0; k < 8; k++) { const s = ch.s0 + rnd() * (ch.s1 - ch.s0), lat = (rnd() < 0.5 ? -1 : 1) * (45 + rnd() * 120), q = ch.sample(s, lat); if (!q || !lc.has(q.wx, q.wz) || blocked(q.wx, q.wz, s, lat, false)) continue; const c = lc.at(q.wx, q.wz); if (c !== LC.meadow && c !== LC.forest && c !== LC.scrub) continue;
    jobs.push(A.animated('fox', 'Survey').then(inst => { if (ch.dead || !ch.group) { A.release(inst); return; } inst.object.position.set(q.x, q.y, q.z); inst.object.rotation.y = rnd() * 6.28; ch.group.add(inst.object); (ch.anim ||= []).push(inst); })); break; } }
  let n = 0; for (const v of slots.values()) n += v.length; ch.assetCount = n; return Promise.allSettled(jobs);
}
