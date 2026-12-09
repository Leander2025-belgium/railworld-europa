// 8.1: tunnelbelichting. Donkere, licht warme mist en omgevingslicht in tunnels; vloeiende overgang bij in- en uitrijden.
import * as THREE from 'three';
export const TUNNEL_FOG = new THREE.Color(0.035, 0.034, 0.032);
export const TUNNEL_AMB = new THREE.Color(0.55, 0.5, 0.42);
// eerste-orde benadering naar het doel (~0,4 s tijdconstante); grote sprongen (teleport/cameraswitch) direct volgen
export function tunnelBlend(cur, target, dt) { if (!(dt > 0)) return target; if (Math.abs(target - cur) > 0.95) return target; return cur + (target - cur) * Math.min(1, dt * 2.5); }
