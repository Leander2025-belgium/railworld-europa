// 9.7 Stations 5.0: perrondetails die in 9.6.2 ontbraken.
//  - Sectorborden (A, B, C, …) langs het perron, zoals in DE/AT/CH/NL/BE gebruikelijk; het aantal sectoren volgt de
//    perronlengte (ca. 1 sector per 50–70 m), niet een echte sectorindeling van het station (die staat niet in OSM).
//  - Bewegwijzering bij de trap naar de onderdoorgang: 'uitgang' in de landstaal (meertalig in BE/CH/LU) met pijl,
//    lift- en roltrappictogram waar die bestaan, in de huisstijlkleuren per land (NL geel/blauw, overige blauw/wit).
// Generieke stations: geen maatvaste reconstructie; zie LIMITATIONS.md.
import * as THREE from 'three';
import { boxByMat } from '../rendering/geo.js';
import { textTexture } from '../rendering/textures.js';
import { mat } from '../rendering/materials.js';

const EXIT = { BE: 'Uitgang · Sortie', NL: 'Uitgang', DE: 'Ausgang', AT: 'Ausgang', CH: 'Ausgang · Sortie', LU: 'Sortie · Ausgang', FR: 'Sortie', IT: 'Uscita', DK: 'Udgang', SE: 'Utgång', GB: 'Way out', ES: 'Salida', CZ: 'Východ', PL: 'Wyjście', HU: 'Kijárat' };
const STYLE = { NL: { bg: '#ffc917', fg: '#003082', border: '#003082' }, GB: { bg: '#ffffff', fg: '#1d1d1b', border: '#1d1d1b' } };
export const exitText = (cc) => EXIT[cc] || EXIT.DE;
export const signStyle = (cc) => STYLE[cc] || { bg: '#0a3d91', fg: '#ffffff', border: '#ffffff' };
export function sectorCount(L) { return Math.max(2, Math.min(7, Math.round(L / 60))); }
export function sectorLetters(L) { return 'ABCDEFG'.slice(0, sectorCount(L)).split(''); }

function board(sv, tex, w, h, side = 0) { // bord loodrecht op het perron; side 0 = beide kanten, +1/-1 = alleen de +x/-x-kant bedrukt
  const face = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.5, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.18 }), d = mat('dark');
  return boxByMat(0.05, h, w, [side >= 0 ? face : d, side <= 0 ? face : d, d, d, d, d]); // 10.0: 2 draw calls i.p.v. 6
}

export function platformDetails(sv, pl, PH, { canopyLen = 0, stairX = null, lift = false, esc = false } = {}) {
  const L = sv.st.platLen, cc = sv.cc || 'DE', sty = signStyle(cc), zc = (pl.lat0 + pl.lat1) / 2, w = pl.lat1 - pl.lat0, out = { sectors: [], exits: 0 };
  // sectorborden: hangend onder de luifel of op een paal
  const letters = sectorLetters(L), n = letters.length, roofed = (x) => canopyLen > 0 && Math.abs(x) < canopyLen / 2 - 1.5;
  const zs = w >= 6 ? zc - w * 0.3 : zc; // tegenover de lantaarns (zc + 0,3 w), weg van banken en klok
  letters.forEach((ch, i) => {
    const x = -L / 2 + (i + 0.5) * L / n; if (stairX != null && Math.abs(x - stairX) < 8) return; const canopy = roofed(x), y = canopy ? PH + 3.1 : PH + 2.9;
    const t = textTexture(ch, { w: 128, h: 128, size: 92, ...sty, bw: 6 }); sv.textures.push(t);
    const b = board(sv, t, 0.55, 0.55); b.position.set(x, y, zs); sv.group.add(b);
    if (!canopy) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, y - PH, 8), mat('galv')); p.position.set(x, PH + (y - PH) / 2 - 0.28, zs); sv.group.add(p); sv.block(x - 0.1, x + 0.1, zs - 0.1, zs + 0.1, PH, y, 'pole'); }
    else { const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0, 6), mat('galv')); r.position.set(x, y + 0.28 + 0.5, zs); sv.group.add(r); } // ophanging aan de luifel
    out.sectors.push({ ch, x });
  });
  // bewegwijzering naar de uitgang (beide looprichtingen, boven het looppad naast de trap)
  if (stairX != null && w >= 4) {
    const txt = exitText(cc) + (lift ? '  ♿' : '') + (esc ? '  ⇵' : '');
    for (const dir of [1, -1]) {
      const label = '↑ ' + txt; // pijl omhoog = rechtdoor (internationale bewegwijzeringsconventie); alleen leesbaar voor wie naar de trap loopt
      const t = textTexture(label, { w: 1024, h: 160, size: 84, ...sty, bw: 6 }); sv.textures.push(t);
      const x = stairX + dir * 14, canopy = roofed(x), b = board(sv, t, 2.6, 0.42, dir); b.position.set(x, (canopy ? PH + 3.4 : PH + 2.6), zc + w * 0.18); sv.group.add(b); out.exits++;
      if (!canopy) { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 2.4, 8), mat('galv')); p.position.set(x, PH + 1.2, zc + w * 0.18); sv.group.add(p); sv.block(x - 0.1, x + 0.1, zc + w * 0.18 - 0.1, zc + w * 0.18 + 0.1, PH, PH + 2.6, 'pole'); }
    }
  }
  return out;
}
