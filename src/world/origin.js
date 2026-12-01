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
