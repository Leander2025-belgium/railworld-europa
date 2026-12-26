// Floating origin: alle renderposities = wereldpositie − ORIGIN, zodat de float32-precisie op 175 km goed blijft.
export const ORIGIN = { x: 0, z: 0 };
const anchored = new Set();
// registreer een object met een vaste wereldpositie (bx, by, bz)
export function anchor(obj, bx, bz, by = null) { obj.userData.wb = [bx, bz]; if (by != null) obj.position.y = by; obj.position.x = bx - ORIGIN.x; obj.position.z = bz - ORIGIN.z; anchored.add(obj); return obj; }
export function unanchor(obj) { anchored.delete(obj); }
export function setOrigin(x, z) {
  ORIGIN.x = Math.round(x / 100) * 100; ORIGIN.z = Math.round(z / 100) * 100;
  for (const o of anchored) { const [bx, bz] = o.userData.wb; o.position.x = bx - ORIGIN.x; o.position.z = bz - ORIGIN.z; }
}
export function maybeShift(wx, wz, limit = 2500) { if (Math.hypot(wx - ORIGIN.x, wz - ORIGIN.z) > limit) { setOrigin(wx, wz); return true; } return false; }
export const anchoredCount = () => anchored.size;
// RC2: bij het einde van een rit alle verankerde objecten van die scène loslaten. Anders hield deze globale set de hele wereld van elke
// vorige rit vast (nieuwe rit, overstap of keren zonder herladen: ~+150-300 MB per rit). keep = scène van de nieuwe wereld (naadloos).
export function unanchorTree(root, keep = null) {
  if (!root) return 0; let keepSet = null; if (keep) { keepSet = new Set(); keep.traverse?.((o) => keepSet.add(o)); }
  let n = 0; root.traverse?.((o) => { if (anchored.has(o) && !(keepSet && keepSet.has(o))) { anchored.delete(o); n++; } }); return n;
}
