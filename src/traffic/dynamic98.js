// 9.8 Dynamic Events: oorzaak van wachttijd (domino-/opvolgvertraging) en drukte-pieken.
// Een trein die stilstaat voor een rood sein krijgt een oorzaak: de trein vóór hem in hetzelfde blok/dezelfde richting
// ('knockOn', met de grondoorzaak van die trein doorgegeven), een gestoord sein ('signalFailure') of 'signal' (onbekend).
// Verloren seconden worden per oorzaak opgeteld (t.lost) zodat HUD/omroep/statistiek de echte keten kunnen tonen.
export const KNOCK_RANGE = 6000;
export function trainAhead(trains, t, range = KNOCK_RANGE) {
  let best = null, bd = range;
  for (const o of trains) { if (o === t || o.dir !== t.dir || o.inactive || o.state === 'gone') continue; const d = t.dir * (o.rearS - t.sFront); if (d > -5 && d < bd) { bd = d; best = o; } }
  return best;
}
// grondoorzaak van een trein zelf (zonder rekening te houden met de trein ervoor)
export function ownCause(o, T) {
  if (o.defectUntil > T) return 'defect';
  if (o.phys?.powerCap != null && o.phys.powerCap < 1) return 'defect';
  if (o.state === 'dwell' && o.dwellUntil > T && o.delay > 60) return 'dwell';
  if (o.delayCause) return o.delayCause.root;
  if (o.delay > 60) return 'delay';
  return 'traffic';
}
export function attributeWait(trains, t, T, failedSignalAhead = false) {
  if (failedSignalAhead) return { kind: 'signalFailure', root: 'signalFailure' };
  const a = trainAhead(trains, t);
  if (a) return { kind: 'knockOn', by: a.id, root: ownCause(a, T), depth: (a.delayCause?.kind === 'knockOn' ? (a.delayCause.depth || 1) : 0) + 1 };
  return { kind: 'signal', root: 'signal' };
}
export function accountWait(t, cause, dt) { t.delayCause = cause; t.lost = t.lost || {}; t.lost[cause.kind] = (t.lost[cause.kind] || 0) + dt; }
// drukte-piek (evenement, verstoorde aansluiting): factor op de instapvraag van één station
export function surgeAt(ctx, stId) { return Math.max(1, ctx?.crowdSurge?.[stId] || 1); }
