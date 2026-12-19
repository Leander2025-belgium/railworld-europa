// 8.1: tunnelbelichting. Donkere, licht warme mist en omgevingslicht in tunnels; vloeiende overgang bij in- en uitrijden.
import * as THREE from 'three';
export const TUNNEL_FOG = new THREE.Color(0.035, 0.034, 0.032);
export const TUNNEL_AMB = new THREE.Color(0.55, 0.5, 0.42);
// eerste-orde benadering naar het doel (~0,4 s tijdconstante); grote sprongen (teleport/cameraswitch) direct volgen
export function tunnelBlend(cur, target, dt) { if (!(dt > 0)) return target; if (Math.abs(target - cur) > 0.95) return target; return cur + (target - cur) * Math.min(1, dt * 2.5); }
// 9.6.2 Tunnel 3.0: oogadaptatie. De belichting volgt de tunneldiepte met vertraging (inrijden: eerst donker, daarna went het oog
// in ~2 s; uitrijden: kort iets lichter, ~1,2 s). Begrensd tot 0,25 voorsprong op de werkelijke diepte, zodat er nooit een witte flits ontstaat.
export function eyeAdapt(o, td, dt) {
  let a = o._eye ?? td; if (!(dt > 0) || Math.abs(td - a) > 0.95) a = td; else a += (td - a) * Math.min(1, dt / (td > a ? 2.0 : 1.2));
  o._eye = a; return Math.max(0, Math.min(1, Math.min(a, td + 0.25)));
}
