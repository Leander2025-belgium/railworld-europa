// 9.0 Omlopende wissels (stationswissels). Een wissel naar een stationsspoor ligt afbuigend zodra de beveiliging een rijweg
// naar dat spoor heeft ingesteld (in- of uitrit) of het spoor bezet is; anders rechtdoor. Omloop duurt ±3 s (elektrische wisselaandrijving).
export const THROW_S = 3;
export function pointsWanted(P, ilk) {
  if (!ilk) return false; const { st, tr } = P;
  for (const d of [1, -1]) { const r = ilk.rt?.(st, d); if (r && ((r.entry && r.entry.track === tr) || (r.exit && r.exit.track === tr))) return true; }
  return !!ilk.trackOcc?.get?.(tr.id)?.size;
}
export function updatePoints(P, trains, ilk, dt) {
  const want = pointsWanted(P, ilk) ? 1 : 0, k0 = P.k;
  P.k = want > P.k ? Math.min(1, P.k + dt / THROW_S) : Math.max(0, P.k - dt / THROW_S);
  if (P.k === k0 && P._set) return; P._set = true;
  const e = P.k * P.k * (3 - 2 * P.k); // zacht aanlopen/afremmen
  // rechtdoor (k=0): gebogen tong open, rechte tong aanliggend; afbuigend (k=1): omgekeerd
  for (const b of P.blades) b.rotation.y = b.userData.curved ? b.userData.aOpen * (1 - e) : b.userData.aOpen * e;
}
