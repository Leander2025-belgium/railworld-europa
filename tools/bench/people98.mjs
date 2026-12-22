// 9.8 Performance 4.0 – CPU-benchmark van de mensen-renderer (900 personen, 5–205 m van de camera).
// Gebruik: node --import ./tests/three-loader.mjs tools/bench/people98.mjs new   (of 'old' met OLD_PEOPLE=<pad naar oude people.js-kopie>)
import * as THREE from 'three';
const which = process.argv[2];
const mod = which === 'old' ? await import(process.env.OLD_PEOPLE) : await import('../../src/passengers/people.js');
const scene = new THREE.Scene(); const C = new mod.Crowd(scene, 900);
let seed = 1; const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
for (let i = 0; i < 900; i++) { const p = C.spawn({ pose: r() < 0.5 ? 'walk' : 'stand', speed: 1.3, acc: r() < 0.3 ? 'bag' : null }); const a = r() * 6.28, d = 5 + r() * 200; p.rx = Math.cos(a) * d; p.ry = 0; p.rz = Math.sin(a) * d; }
const cam = { x: 0, z: 0 };
for (let f = 0; f < 120; f++) C.update(1 / 60, cam);
const N = 1200, t0 = performance.now();
for (let f = 0; f < N; f++) { for (const p of C.people) if (p.pose === 'walk') { p.rx += 0.02; } C.update(1 / 60, cam); }
const ms = (performance.now() - t0) / N;
console.log(JSON.stringify({ which, people: C.people.length, visible: C.visible, msPerFrame: +ms.toFixed(3), stats: C.stats || null }));
