// 9.3: naadloze overgang station ↔ stad (geen teleport). De speler loopt van het stationsplein de echte straat op
// (rand van de stationsvloer → stadsbodem op dezelfde wereldpositie en hoogte) en omgekeerd (stadspositie die op een
// stationsvloer valt → stationsruimte). Werkt voor elk station binnen een geladen showcasestad.
import { Player } from '../passengers/player.js';
import { cityFloor } from '../city/cityWalk.js';
import { nearFloors, inRects } from '../stations/walk.js';

const stFloor = (sv, x, z, y) => Player.prototype.floorAt.call({ space: { kind: 'station', sv } }, x, z, y);
// open vloer = stationsplein / maaiveld (gedeeld met de stad); kern = hal, perron, trap, lift (alleen stationsruimte)
const isOpen = f => !!(f.plaza || f.ground);
function floorObj(sv, x, z, y) { let best = null, bf = null; for (const f of nearFloors(sv, x, z)) { if (x < f.x0 || x > f.x1 || z < f.z0 || z > f.z1 || f.ramp || f.lift) continue; if (f.cuts && inRects(f.cuts, x, z)) continue; if (f.y <= y + 0.45 && (best === null || f.y > best)) { best = f.y; bf = f; } } return bf; }
// afstand tot de dichtstbijzijnde kernvloer (hal/perron/trap) op ongeveer dezelfde hoogte
export function coreDist(sv, x, z, y, max) { let d = Infinity; for (const f of sv.floors) { if (isOpen(f) || Math.abs(f.y - y) > 4) continue; const dx = Math.max(f.x0 - x, 0, x - f.x1), dz = Math.max(f.z0 - z, 0, z - f.z1); const e = Math.hypot(dx, dz); if (e < d) { d = e; if (d <= 0) return 0; } } return d > max ? Infinity : d; }
const ENTER = 3, LEAVE = 6; // hysterese (m): stad → station dichter dan 3 m bij de kern, station → stad verder dan 6 m
export function installCityPortal(game) {
  const layer = () => game.world?.city || null;
  // aangeroepen door Player.tryMove als de volgende stap buiten de huidige vloer valt
  game.leaveSpace = (P, x, z) => {
    const L = layer(), sp = P.space; if (!L || !sp) return false;
    if (sp.kind === 'station') { const sv = sp.sv, w = sv.toWorld(x, P.p.y, z); const fy = cityFloor(L, w.x, w.z); if (fy == null || Math.abs(fy - w.y) > 1.3) return false;
      const c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), dx = Math.cos(P.yaw), dz = Math.sin(P.yaw); const yaw = Math.atan2(-dx * s + dz * c, dx * c + dz * s);
      P.enterCity(L, w.x, fy, w.z, yaw); game.cam.yaw = yaw; game.spaceLog?.push({ t: game.time, to: 'city', x: w.x, z: w.z }); return true; }
    return false;
  };
  // per frame: op het open stationsplein, ver genoeg van hal/perron, met een stadsbodem op dezelfde hoogte → stad;
  // in de stad op een kernvloer (of open vloer vlak bij de kern) → stationsruimte (stationsmuren gelden dan weer)
  game.cityStationSwitch = (P) => {
    const sp = P.space; if (!sp) return false;
    if (sp.kind === 'station') { const L = layer(); if (!L || P.sitting) return false; const sv = sp.sv, f = floorObj(sv, P.p.x, P.p.z, P.p.y); if (!f || !isOpen(f) || Math.abs(f.y - P.p.y) > 0.1) return false;
      if (coreDist(sv, P.p.x, P.p.z, P.p.y, LEAVE) < LEAVE) return false; return game.leaveSpace(P, P.p.x, P.p.z); }
    if (sp.kind !== 'city') return false;
    for (const [, sv] of game.stationViews || []) { if (Math.hypot(sv.ox - P.p.x, sv.oz - P.p.z) > 700) continue; const l = sv.toLocal(P.p.x, P.p.y, P.p.z); const fy = stFloor(sv, l.x, l.z, l.y);
      if (fy == null || Math.abs(fy - l.y) > 0.6) continue; const f = floorObj(sv, l.x, l.z, l.y); if (f && isOpen(f) && coreDist(sv, l.x, l.z, fy, ENTER) >= ENTER) continue; const c = Math.cos(sv.yaw), s = Math.sin(sv.yaw), dx = Math.cos(P.yaw), dz = Math.sin(P.yaw); const yaw = Math.atan2(dx * s + dz * c, dx * c - dz * s);
      P.enterStation(sv, l.x, fy, l.z, yaw); game.cam.yaw = yaw; game.spaceLog?.push({ t: game.time, to: 'station', st: sv.st.id }); return true; }
    return false;
  };
  // speler in de stad zetten (start, laden van een opgeslagen positie)
  game.enterCity = (x, z, yaw = 0) => { const L = layer(); if (!L) return false; const fy = cityFloor(L, x, z); if (fy == null) return false; game.player.enterCity(L, x, fy, z, yaw); game.cam.yaw = yaw; game.camWorldOverride = null; return true; };
  game.spaceLog = [];
}
