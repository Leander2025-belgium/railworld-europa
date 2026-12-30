// 10.2 Performance Engine: afstandsgrens voor fijne details (bv. dwarsliggers). three.js tekent een object zolang zijn
// omhullende bol in het beeld ligt, ook als het detail op die afstand kleiner is dan een pixel (meting 10.1: 120 000 driehoeken
// dwarsliggers per baanvak tot 1,6 km ver, ook in de schaduwkaart). Hier: een object krijgt een maximale afstand; voorbij die
// afstand (gemeten tot de rand van de omhullende bol) wordt het verborgen, met 10 % hysterese tegen knipperen.
// Objecten die uit de scène verdwijnen (zelf of via een afgebroken wereldblok) vallen vanzelf uit de lijst.
const TMP = { x: 0, y: 0, z: 0 };
// 10.2-fix (geheugenlek, gemeten +850 MB JS-heap na 12 km): wereldblokken worden als geheel uit de scène gehaald
// (world.js: scene.remove(ch.group)); de dwarsliggers houden dan nog hun ouder. Alleen wie nog aan een scène hangt, blijft.
const inScene = (o) => { let x = o; while (x.parent) x = x.parent; return x !== o && !!x.isScene; };
export function createDistCull() {
  const L = [];
  const C = {
    get size() { return L.length; },
    add(obj, far) { if (!obj || !(far > 0)) return obj; obj.userData.cullFar = far; L.push(obj); return obj; },
    // cam: {x,y,z} wereldpositie; scale: profielfactor (bv. 0,6 op mobiel); returns aantal verborgen
    update(cam, scale = 1) {
      let hidden = 0;
      for (let i = L.length - 1; i >= 0; i--) { const o = L[i]; if (!inScene(o)) { L.splice(i, 1); continue; }
        const bs = o.boundingSphere || o.geometry?.boundingSphere; let d;
        if (bs) { o.updateWorldMatrix?.(true, false); const e = o.matrixWorld.elements; TMP.x = bs.center.x + e[12]; TMP.y = bs.center.y + e[13]; TMP.z = bs.center.z + e[14]; d = Math.hypot(TMP.x - cam.x, TMP.y - cam.y, TMP.z - cam.z) - bs.radius; }
        else { const e = o.matrixWorld.elements; d = Math.hypot(e[12] - cam.x, e[13] - cam.y, e[14] - cam.z); }
        const far = o.userData.cullFar * scale; const vis = o.visible ? d < far : d < far * 0.9; if (o.visible !== vis) o.visible = vis; if (!vis) hidden++; }
      return hidden;
    },
  };
  return C;
}
export const DIST_CULL = createDistCull(); // gedeeld door wereld en renderer
