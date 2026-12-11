// Laat Node 'three' en 'three/addons/' oplossen naar de meegeleverde vendor-map (voor tests).
import { register } from 'node:module';
register('data:text/javascript,' + encodeURIComponent(`
const base = ${JSON.stringify(new URL('../vendor/three/', import.meta.url).href)};
export async function resolve(s, c, n) { if (s === 'three') return n(base + 'three.module.js', c); if (s === 'three/webgpu') return n(base + 'three.webgpu.js', c); if (s === 'three/tsl') return n(base + 'three.tsl.js', c); if (s.startsWith('three/addons/')) return n(base + 'addons/' + s.slice(13), c); return n(s, c); }`));
